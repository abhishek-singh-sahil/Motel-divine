import crypto from 'node:crypto';
import argon2 from 'argon2';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireAuthOrDesktopKey, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import {
  getImapStatus,
  resolveEmailAttachmentPath,
  syncBookingEmailsNow,
} from '../services/bookingEmailService.js';
import { resolveUploadToPngDataUrl } from '../services/localStorageService.js';
import {
  processResAvenueWebhook,
  syncResAvenueInventory,
  triggerResAvenueInventorySync,
  triggerResAvenueRateSync,
} from '../services/resavenueService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysIso, todayIsoDate } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const router = Router();

function getSecretHint(val: string): string | null {
  if (!val || val.length < 4) return val ? '****' : null;
  return `••••${val.slice(-4)}`;
}

function getDynamicOrigin(req: {
  headers: Record<string, unknown>;
  protocol: string;
  get: (name: string) => string | undefined;
}): string {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (originHeader && originHeader.startsWith('http')) return originHeader.replace(/\/$/, '');
  const fwdProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : req.protocol;
  const fwdHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host');
  if (fwdHost) return `${fwdProto}://${fwdHost}`;
  return env.FRONTEND_URL.replace(/\/$/, '');
}

function signRoomVerifyToken(roomId: string, last4: string): string {
  const payload = `${roomId}.${last4}.${Date.now()}`;
  const sig = crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(payload)
    .digest('base64url');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

function verifyRoomToken(token: string | undefined, roomId: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  try {
    const payload = Buffer.from(parts[0], 'base64url').toString('utf8');
    const expected = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(parts[1]);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const [pRoomId, , tsStr] = payload.split('.');
    if (pRoomId !== roomId) return false;
    const age = Date.now() - Number(tsStr || 0);
    return age >= 0 && age < 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function getTodayStartIst(): Date {
  const today = todayIsoDate();
  return new Date(`${today}T00:00:00+05:30`);
}

function serializeWaConfig(cfg: Awaited<ReturnType<typeof prisma.whatsAppConfig.upsert>>) {
  let seq: unknown[] = [];
  let bodyParams: string[] = [];
  try {
    seq = JSON.parse(cfg.autoReplySequence || '[]');
  } catch {
    seq = [];
  }
  try {
    bodyParams = JSON.parse(cfg.dotpeTemplateBodyParams || '[]');
  } catch {
    bodyParams = [];
  }

  return {
    id: cfg.id,
    enabled: cfg.enabled,
    slug: cfg.slug,
    businessName: cfg.businessName,
    provider: cfg.provider,
    phoneNumberId: cfg.phoneNumberId,
    wabaId: cfg.wabaId,
    businessPhone: cfg.businessPhone,
    defaultMessage: cfg.defaultMessage,
    qrToken: cfg.qrToken,
    dotpeWabaNumber: cfg.dotpeWabaNumber,
    dotpeApiKeyConfigured: Boolean(cfg.dotpeApiKey),
    dotpeApiKeyHint: getSecretHint(cfg.dotpeApiKey),
    dotpeUseTemplate: cfg.dotpeUseTemplate,
    dotpeTemplateName: cfg.dotpeTemplateName,
    dotpeTemplateLanguage: cfg.dotpeTemplateLanguage,
    dotpeTemplateHeaderParam: cfg.dotpeTemplateHeaderParam,
    dotpeTemplateBodyParams: bodyParams,
    metaAccessTokenConfigured: Boolean(cfg.metaAccessToken),
    metaAccessTokenHint: getSecretHint(cfg.metaAccessToken),
    metaAppSecretConfigured: Boolean(cfg.metaAppSecret),
    metaAppSecretHint: getSecretHint(cfg.metaAppSecret),
    webhookVerifyToken: cfg.webhookVerifyToken,
    autoReplyEnabled: cfg.autoReplyEnabled,
    greetingMessage: cfg.greetingMessage,
    autoReplyImageUrl: cfg.autoReplyImageUrl,
    autoReplyButtonText: cfg.autoReplyButtonText,
    autoReplySequence: seq,
    autoReplyCustomUrl: cfg.autoReplyCustomUrl,
    lastAutoReplyStatus: cfg.lastAutoReplyStatus,
    lastAutoReplyError: cfg.lastAutoReplyError,
    lastAutoReplyAt: cfg.lastAutoReplyAt,
    spreadsheetId: cfg.spreadsheetId,
    spreadsheetTitle: cfg.spreadsheetTitle,
    spreadsheetUrl: cfg.spreadsheetUrl,
    sheetName: cfg.sheetName,
    headerSynced: cfg.headerSynced,
    updatedAt: cfg.updatedAt,
  };
}

function serializeCustomerLog(c: {
  id: string;
  phone: string;
  logDate: string;
  whatsappId: string;
  customerName: string;
  source: string;
  lastMessage: string;
  messages: string;
  messageCount: number;
  hasUnreadMessage: boolean;
  lastCoupon: string;
  lastOfferTitle: string;
  discountText: string;
  termsAndConditions: string;
  bookingId: string | null;
  bookedRoomName: string | null;
  bookingCheckedOut: boolean;
  printed: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
}) {
  let parsedMessages: { text: string; timestamp: string }[] = [];
  try {
    const arr = JSON.parse(c.messages || '[]');
    if (Array.isArray(arr)) parsedMessages = arr;
  } catch {
    parsedMessages = [];
  }
  if (parsedMessages.length === 0 && c.lastMessage) {
    parsedMessages = [{ text: c.lastMessage, timestamp: c.lastSeenAt.toISOString() }];
  }
  return {
    id: c.id,
    phone: c.phone,
    logDate: c.logDate,
    whatsappId: c.whatsappId,
    name: c.customerName,
    customerName: c.customerName,
    source: c.source,
    lastMessage: c.lastMessage,
    messages: parsedMessages,
    messageCount: Math.max(1, parsedMessages.length),
    hasUnreadMessage: c.hasUnreadMessage,
    couponCode: c.lastCoupon,
    lastCoupon: c.lastCoupon,
    offerTitle: c.lastOfferTitle,
    lastOfferTitle: c.lastOfferTitle,
    discountText: c.discountText,
    termsAndConditions: c.termsAndConditions,
    bookingId: c.bookingId,
    bookedRoomName: c.bookedRoomName,
    bookingCheckedOut: c.bookingCheckedOut,
    printed: c.printed,
    checkInTime: c.firstSeenAt.toISOString(),
    lastMessageAt: c.lastSeenAt.toISOString(),
    firstSeenAt: c.firstSeenAt.toISOString(),
    lastSeenAt: c.lastSeenAt.toISOString(),
  };
}

async function resolveActiveOffer() {
  const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const todayDay = dayNames[new Date().getDay()];
  const [todayOffer, defaultOffer] = await Promise.all([
    prisma.dailyOffer.findFirst({ where: { dayOfWeek: todayDay, isActive: true } }),
    prisma.dailyOffer.findFirst({ where: { dayOfWeek: 'DEFAULT', isActive: true } }),
  ]);
  const base = todayOffer ?? defaultOffer;
  if (!base) return null;

  let logoRaw = base.hotelLogoDataUrl || defaultOffer?.hotelLogoDataUrl || '';
  let qrRaw = base.paymentQrDataUrl || defaultOffer?.paymentQrDataUrl || '';
  if (!logoRaw) {
    const anyLogo = await prisma.dailyOffer.findFirst({
      where: { hotelLogoDataUrl: { not: '' } },
      orderBy: { dayOfWeek: 'asc' },
      select: { hotelLogoDataUrl: true },
    });
    logoRaw = anyLogo?.hotelLogoDataUrl || '';
  }
  if (!qrRaw) {
    const anyQr = await prisma.dailyOffer.findFirst({
      where: { paymentQrDataUrl: { not: '' } },
      orderBy: { dayOfWeek: 'asc' },
      select: { paymentQrDataUrl: true },
    });
    qrRaw = anyQr?.paymentQrDataUrl || '';
  }

  return {
    ...base,
    hotelLogoDataUrl: logoRaw,
    paymentQrDataUrl: qrRaw,
  };
}

async function buildLiveWelcomeSlip(log: ReturnType<typeof serializeCustomerLog>) {
  const offer = await resolveActiveOffer();
  const [paymentQrDataUrl, hotelLogoDataUrl] = await Promise.all([
    resolveUploadToPngDataUrl(offer?.paymentQrDataUrl),
    resolveUploadToPngDataUrl(offer?.hotelLogoDataUrl),
  ]);
  return {
    logId: log.id,
    name: log.customerName,
    phone: log.phone,
    couponCode: log.couponCode,
    offerTitle: offer?.title || log.offerTitle || 'Welcome to Motel Divine',
    discountText: offer?.discountText || log.discountText || '',
    termsAndConditions: offer?.termsAndConditions || log.termsAndConditions || '',
    validHours: offer?.validHours || 'Valid Today',
    paymentQrDataUrl,
    hotelLogoDataUrl,
    importantContacts: offer?.importantContacts || '',
    menuHighlights: offer?.menuHighlights || '',
    timestamp: log.checkInTime,
  };
}

async function sendDotPeAutoReply(params: {
  toPhone: string;
  customerName: string;
  couponCode: string;
  offerTitle: string;
}) {
  const cfg = await prisma.whatsAppConfig.findUnique({ where: { id: 'default' } });
  if (!cfg || !cfg.enabled || !cfg.autoReplyEnabled) return;
  if (cfg.provider !== 'DOTPE') return;

  const rawWaba = (cfg.dotpeWabaNumber || cfg.businessPhone || '').replace(/\D/g, '');
  const wabaNumber = rawWaba.length === 10 ? `91${rawWaba}` : rawWaba;
  const apiKey = (cfg.dotpeApiKey || '').trim();
  const rawRecipient = params.toPhone.replace(/\D/g, '');
  const recipient = rawRecipient.length === 10 ? `91${rawRecipient}` : rawRecipient;

  if (!wabaNumber || !apiKey || recipient.length < 10) {
    await prisma.whatsAppConfig.update({
      where: { id: 'default' },
      data: {
        lastAutoReplyStatus: 'FAILED',
        lastAutoReplyError: 'Missing DotPe WABA Number, API Key, or recipient phone.',
        lastAutoReplyAt: new Date(),
      },
    });
    return;
  }

  const dateStr = todayIsoDate();
  const resolveVars = (raw: string) =>
    String(raw || '')
      .replace(/\{name\}/gi, params.customerName || 'Guest')
      .replace(/\{date\}/gi, dateStr)
      .replace(/\{coupon\}/gi, params.couponCode || 'WELCOME')
      .replace(/\{offer\}/gi, params.offerTitle || 'Special Offer');

  try {
    let endpoint = 'https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send/free-form';
    let bodyObj: Record<string, unknown>;

    if (cfg.dotpeUseTemplate && cfg.dotpeTemplateName.trim()) {
      endpoint = 'https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send';
      const templateParams: Record<string, unknown> = {};
      if (cfg.dotpeTemplateHeaderParam?.trim()) {
        templateParams.header = resolveVars(cfg.dotpeTemplateHeaderParam.trim());
      }
      let parsedBodyParams: string[] = [];
      try {
        const arr = JSON.parse(cfg.dotpeTemplateBodyParams || '[]');
        if (Array.isArray(arr)) parsedBodyParams = arr.map((p) => resolveVars(String(p ?? '')));
      } catch {
        parsedBodyParams = [];
      }
      if (parsedBodyParams.length > 0) templateParams.body = parsedBodyParams;
      bodyObj = {
        template: {
          name: cfg.dotpeTemplateName.trim(),
          language: cfg.dotpeTemplateLanguage?.trim() || 'en',
        },
        source: 'hotmag',
        wabaNumber,
        recipients: [recipient],
        ...(Object.keys(templateParams).length > 0 ? { params: templateParams } : {}),
      };
    } else {
      const rawTpl =
        cfg.greetingMessage?.trim() ||
        `Welcome to ${cfg.businessName || 'Motel Divine International'}, {name}! Date: {date}. Your coupon code is {coupon}.`;
      let bodyText = resolveVars(rawTpl);
      if (params.couponCode && !/\{coupon\}/i.test(rawTpl)) {
        bodyText = `${bodyText}\nDate: ${dateStr}\nCoupon Code: ${params.couponCode}`;
      }

      const rawImg = (cfg.autoReplyImageUrl || '').trim();
      let cleanImage = '';
      if (/^https?:\/\//i.test(rawImg)) {
        cleanImage = rawImg;
      } else if (rawImg.startsWith('/uploads/') && env.API_URL) {
        cleanImage = `${env.API_URL.replace(/\/$/, '')}${rawImg}`;
      }
      if (cleanImage) {
        try {
          const probe = await fetch(cleanImage, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
          if (!probe.ok) cleanImage = '';
        } catch {
          cleanImage = '';
        }
      }

      bodyObj = cleanImage
        ? {
            wabaNumber,
            recipient,
            source: 'hotmag',
            clientRefId: `hm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: 'image',
            image: { link: cleanImage, caption: bodyText },
          }
        : {
            wabaNumber,
            recipient,
            source: 'hotmag',
            clientRefId: `hm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: 'text',
            text: { preview_url: true, body: bodyText },
          };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Dotpe-Api-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyObj),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: boolean;
      message?: string;
      error?: string;
    };
    const ok = res.ok && data.status !== false;
    await prisma.whatsAppConfig.update({
      where: { id: 'default' },
      data: {
        lastAutoReplyStatus: ok ? 'SENT' : 'FAILED',
        lastAutoReplyError: ok
          ? ''
          : `DotPe HTTP ${res.status}: ${data.error || data.message || 'Send failed'}`.slice(0, 300),
        lastAutoReplyAt: new Date(),
      },
    });
  } catch (err) {
    await prisma.whatsAppConfig.update({
      where: { id: 'default' },
      data: {
        lastAutoReplyStatus: 'FAILED',
        lastAutoReplyError: (err instanceof Error ? err.message : 'Network error calling DotPe').slice(0, 300),
        lastAutoReplyAt: new Date(),
      },
    });
  }
}

async function ingestIncomingWhatsAppMessage(payload: {
  phone: string;
  name: string;
  message: string;
  source: string;
  messageId?: string;
  whatsappId?: string;
  checkInDate?: string;
  checkOutDate?: string;
}) {
  const cleanPhone = String(payload.phone || '').trim() || 'Unknown';
  const cleanName = String(payload.name || '').trim() || 'WhatsApp Guest';
  const cleanMsg = String(payload.message || '').trim() || 'WhatsApp Check-in';
  const waId = payload.whatsappId || cleanPhone.replace(/\D/g, '');
  const now = new Date();
  const logDate = todayIsoDate();

  if (payload.messageId) {
    const existingLead = await prisma.whatsAppLead.findUnique({
      where: { messageId: payload.messageId },
    });
    if (existingLead) return existingLead;
  }

  const lead = await prisma.whatsAppLead.create({
    data: {
      messageId: payload.messageId || `wa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      phone: cleanPhone,
      whatsappId: waId,
      guestName: cleanName,
      source: payload.source || 'WHATSAPP',
      message: cleanMsg,
      checkInDate: payload.checkInDate || logDate,
      checkOutDate: payload.checkOutDate || logDate,
      status: 'NEW',
    },
  });

  if (cleanPhone !== 'Unknown') {
    const existingCustLog = await prisma.customerLog.findUnique({
      where: { phone_logDate: { phone: cleanPhone, logDate } },
    });

    if (existingCustLog) {
      // EXACT HOTMAG LOGIC: Same guest messaging on same day appends to messages[] dropdown (NO duplicate row!)
      let msgs: { text: string; timestamp: string }[] = [];
      try {
        const parsed = JSON.parse(existingCustLog.messages || '[]');
        if (Array.isArray(parsed)) msgs = parsed;
      } catch {
        msgs = [];
      }
      msgs.push({ text: cleanMsg, timestamp: now.toISOString() });

      const updatedRow = await prisma.customerLog.update({
        where: { id: existingCustLog.id },
        data: {
          customerName: cleanName !== 'WhatsApp Guest' ? cleanName : existingCustLog.customerName,
          lastMessage: cleanMsg,
          messages: JSON.stringify(msgs),
          messageCount: msgs.length,
          hasUnreadMessage: true,
          lastSeenAt: now,
        },
      });
      const serialized = serializeCustomerLog(updatedRow);
      emitHotelEvent('log:updated', serialized);
      emitHotelEvent('whatsapp:lead', lead);
      // Same-day repeat check-in prompt on desktop app instead of duplicate auto-print
      const slip = await buildLiveWelcomeSlip(serialized);
      emitHotelEvent('guest:confirm-reprint', {
        ...slip,
        repeatNotice: `${serialized.customerName} (${serialized.phone}) already checked in today.`,
      });
      return lead;
    }

    // First message today from this guest — create daily CustomerLog + coupon + live voice & thermal slip!
    const offer = await resolveActiveOffer();
    const dayLabel = offer?.dayOfWeek || 'DEFAULT';
    const prefix = (offer?.couponPrefix || 'DIVINE').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 12) || 'DIVINE';
    const coupon = `${prefix}-${dayLabel}-${Math.floor(1000 + Math.random() * 9000)}`;
    const firstMsgs = [{ text: cleanMsg, timestamp: now.toISOString() }];

    const createdRow = await prisma.customerLog.create({
      data: {
        phone: cleanPhone,
        logDate,
        whatsappId: waId,
        customerName: cleanName,
        source: payload.source || 'WhatsApp QR',
        lastMessage: cleanMsg,
        messages: JSON.stringify(firstMsgs),
        messageCount: 1,
        hasUnreadMessage: true,
        lastCoupon: coupon,
        lastOfferTitle: offer?.title || 'Welcome to Motel Divine',
        discountText: offer?.discountText || '',
        termsAndConditions: offer?.termsAndConditions || '',
        firstSeenAt: now,
        lastSeenAt: now,
      },
    });
    const serialized = serializeCustomerLog(createdRow);
    emitHotelEvent('log:created', serialized);
    emitHotelEvent('guest:welcome-voice', {
      id: serialized.id,
      name: serialized.customerName,
      phone: serialized.phone,
      source: serialized.source,
      checkInTime: serialized.checkInTime,
    });
    emitHotelEvent('guest:print-slip', await buildLiveWelcomeSlip(serialized));

    // Fire DotPe auto-reply asynchronously so webhook returns 200 immediately
    void sendDotPeAutoReply({
      toPhone: cleanPhone,
      customerName: cleanName,
      couponCode: coupon,
      offerTitle: offer?.title || 'Welcome to Motel Divine',
    });
  }

  emitHotelEvent('whatsapp:lead', lead);
  return lead;
}

// --- Public Webhooks (ResAvenue XML + Meta WhatsApp Cloud + DotPe + QR Lead) ---
router.post(
  '/webhooks/resavenue',
  asyncHandler(async (req, res) => {
    const rawXml = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '');
    const result = await processResAvenueWebhook(rawXml);
    res.status(result.statusCode).type('application/xml').send(result.xmlResponse);
  }),
);

// Meta Cloud API Webhook Verification (GET challenge)
router.get(
  '/webhooks/whatsapp',
  asyncHandler(async (req, res) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const cfg = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    const expected = cfg.webhookVerifyToken || env.WHATSAPP_VERIFY_TOKEN;
    const tb = Buffer.from(token);
    const eb = Buffer.from(expected);
    if (mode === 'subscribe' && tb.length === eb.length && crypto.timingSafeEqual(tb, eb)) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  }),
);

// Unified Incoming Webhook: Meta Cloud API, DotPe, or direct public QR submission
router.post(
  '/webhooks/whatsapp',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, any>;

    // 1) Meta Cloud API payload shape
    if (body.object === 'whatsapp_business_account' && Array.isArray(body.entry)) {
      let ingested = 0;
      for (const entry of body.entry) {
        for (const change of entry?.changes ?? []) {
          const val = change?.value ?? {};
          const contacts = Array.isArray(val.contacts) ? val.contacts : [];
          const messages = Array.isArray(val.messages) ? val.messages : [];
          for (const msg of messages) {
            const from = String(msg.from || '');
            const contact = contacts.find((c: any) => c.wa_id === from);
            const name = contact?.profile?.name || 'WhatsApp Guest';
            const text =
              msg?.text?.body || msg?.button?.text || msg?.interactive?.button_reply?.title || '';
            await ingestIncomingWhatsAppMessage({
              phone: from,
              whatsappId: from,
              name,
              message: text,
              source: 'META_CLOUD_API',
              messageId: msg.id,
            });
            ingested += 1;
          }
        }
      }
      res.status(200).json({ ok: true, ingested });
      return;
    }

    // 2) DotPe payload shape
    if (body.event || body.sender || body.mobile || body.customer_number || body.wa_id) {
      const phone = String(
        body.from || body.sender || body.mobile || body.customer_number || body.wa_id || body.phone || '',
      );
      const name = String(
        body.name || body.customer_name || body.profile_name || body.pushName || 'WhatsApp Guest',
      );
      const message = String(
        body.message?.text?.body ||
          (typeof body.message === 'string' ? body.message : '') ||
          body.text ||
          body.body ||
          '',
      );
      const lead = await ingestIncomingWhatsAppMessage({
        phone,
        name,
        message,
        source: body.source || 'DOTPE_WHATSAPP',
        messageId: body.message_id || body.id,
      });
      res.status(201).json({ ok: true, lead });
      return;
    }

    // 3) Direct Public QR Form submission
    const lead = await ingestIncomingWhatsAppMessage({
      phone: String(body.phone || 'Unknown'),
      name: String(body.name || 'WhatsApp Guest'),
      message: String(body.message || ''),
      checkInDate: typeof body.checkInDate === 'string' ? body.checkInDate : undefined,
      checkOutDate: typeof body.checkOutDate === 'string' ? body.checkOutDate : undefined,
      source: typeof body.source === 'string' ? body.source : 'WHATSAPP_QR',
    });
    res.status(201).json({ ok: true, lead });
  }),
);

// Dedicated DotPe Webhook (handles both inbound_messages AND DLR delivery status events)
router.post(
  '/webhooks/dotpe',
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, any>;

    // 1. Handle DotPe DLR delivery status callback (do NOT create a fake guest lead)
    if (body?.status?.jobid && body?.metadata) {
      const dlr = body.status;
      const rawStatus = String(dlr.status || '').toUpperCase();
      const mappedStatus = rawStatus === 'FAILED' ? 'FAILED' : rawStatus || 'SENT';
      const dlrError = dlr.errors ? JSON.stringify(dlr.errors).slice(0, 300) : '';
      const jobIdStr = `dotpe-${dlr.jobid}`;

      await prisma.scheduledWhatsAppReply
        .updateMany({
          where: { externalJobId: jobIdStr },
          data: {
            deliveryStatus: mappedStatus,
            ...(mappedStatus === 'FAILED' ? { status: 'FAILED', error: dlrError || 'Delivery failed' } : {}),
          },
        })
        .catch(() => undefined);

      await prisma.whatsAppConfig
        .update({
          where: { id: 'default' },
          data: {
            lastAutoReplyStatus: mappedStatus,
            lastAutoReplyError:
              mappedStatus === 'FAILED'
                ? dlrError || `Delivery failed for ${dlr.recipient || 'recipient'}`
                : '',
            lastAutoReplyAt: new Date(),
          },
        })
        .catch(() => undefined);

      res.status(200).json({ ok: true, dlr: mappedStatus });
      return;
    }

    // 2. Parse exact nested DotPe inbound_messages format (plus flat fallback)
    const dpMsg = body?.message && typeof body.message === 'object' ? body.message : null;
    const rawFrom = String(
      dpMsg?.from ||
        body.from ||
        body.sender ||
        body.mobile ||
        body.customer_number ||
        body.phone ||
        body.wa_id ||
        '',
    ).trim();
    const fromDigits = rawFrom.replace(/\D/g, '');
    if (!fromDigits) {
      // Ignore empty/ping webhook events so "Unknown" rows never pollute Customer Logs
      res.status(200).json({ ok: true, ignored: true });
      return;
    }
    const phone = `+${fromDigits}`;
    const name = String(
      dpMsg?.profileName ||
        dpMsg?.name ||
        body.name ||
        body.customer_name ||
        body.profile_name ||
        body.pushName ||
        'WhatsApp Guest',
    ).trim();
    const message = String(
      dpMsg?.body ||
        dpMsg?.text?.body ||
        dpMsg?.button?.text ||
        dpMsg?.button?.payload ||
        dpMsg?.interactive?.button_reply?.title ||
        dpMsg?.interactive?.list_reply?.title ||
        dpMsg?.image?.caption ||
        (typeof body.message === 'string' ? body.message : '') ||
        body.text ||
        body.body ||
        '[message received]',
    ).trim();
    const messageId =
      dpMsg?.id ||
      body.message_id ||
      body.id ||
      `dotpe-${body.timestamp || Date.now()}-${fromDigits}-${Math.random().toString(36).slice(2, 6)}`;

    const lead = await ingestIncomingWhatsAppMessage({
      phone,
      whatsappId: fromDigits,
      name,
      message,
      source: 'WhatsApp QR',
      messageId: String(messageId),
    });
    res.status(200).json({ ok: true, lead });
  }),
);

// --- Public Guest Room Assistant (/room/:token) with Check-In Phone Verification ---
async function findActiveCheckedInBookingForRoom(roomId: string) {
  const br = await prisma.bookingRoom.findFirst({
    where: {
      roomId,
      booking: { status: 'CHECKED_IN' },
    },
    include: { booking: true },
    orderBy: { stayDate: 'desc' },
  });
  return br?.booking ?? null;
}

router.get(
  '/public/room/:token',
  asyncHandler(async (req, res) => {
    const token = String(req.params.token);
    const room = await prisma.room.findFirst({
      where: { OR: [{ qrToken: token }, { roomNumber: token }] },
    });
    if (!room) throw Errors.notFound('Room QR not found');

    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const todayDay = dayNames[new Date().getDay()];
    const [offer, activeBooking] = await Promise.all([
      prisma.dailyOffer
        .findFirst({ where: { dayOfWeek: todayDay, isActive: true } })
        .then((o) => o ?? prisma.dailyOffer.findFirst({ where: { dayOfWeek: 'DEFAULT', isActive: true } })),
      findActiveCheckedInBookingForRoom(room.id),
    ]);

    const checkedIn = Boolean(activeBooking);
    const phoneSource = activeBooking?.arrivalCustomerMobile || activeBooking?.bookedByMobile || '';
    const hasPhone = phoneSource.replace(/\D/g, '').length >= 4;

    res.json({
      checkedIn,
      requiresPhoneVerification: checkedIn && hasPhone,
      checkOutAt: activeBooking?.checkOutDate || null,
      room: {
        id: room.id,
        roomNumber: room.roomNumber,
        categoryName: room.categoryName,
        floorNo: room.floorNo,
      },
      offer,
    });
  }),
);

router.post(
  '/public/room/:token/verify',
  validate({ body: z.object({ last4: z.string().trim().min(4).max(10) }) }),
  asyncHandler(async (req, res) => {
    const token = String(req.params.token);
    const { last4 } = req.body as { last4: string };
    const cleanLast4 = last4.replace(/\D/g, '').slice(-4);
    if (cleanLast4.length !== 4) {
      throw Errors.badRequest('Please enter the last 4 digits of your registered mobile number.');
    }

    const room = await prisma.room.findFirst({
      where: { OR: [{ qrToken: token }, { roomNumber: token }] },
    });
    if (!room) throw Errors.notFound('Room QR not found');

    const activeBooking = await findActiveCheckedInBookingForRoom(room.id);
    if (!activeBooking) {
      throw Errors.badRequest('No guest is currently checked into this room.');
    }

    const phones = [activeBooking.arrivalCustomerMobile, activeBooking.bookedByMobile]
      .map((p) => String(p || '').replace(/\D/g, ''))
      .filter((p) => p.length >= 4);

    const matched = phones.some((p) => p.endsWith(cleanLast4));
    if (!matched) {
      throw Errors.unauthorized('Last 4 digits do not match the checked-in guest phone number.');
    }

    res.json({
      verified: true,
      verifyToken: signRoomVerifyToken(room.id, cleanLast4),
      guestName: activeBooking.arrivalCustomerName || activeBooking.bookedByName,
      checkOutAt: activeBooking.checkOutDate,
    });
  }),
);

router.post(
  '/public/room-query/:token',
  validate({
    body: z.object({
      guestName: z.string().max(120).default('Guest'),
      category: z.string().max(60).default('General'),
      inputType: z.enum(['preset', 'voice', 'typed']).default('typed'),
      message: z.string().trim().min(1).max(600),
      verifyToken: z.string().max(512).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const room = await prisma.room.findFirst({
      where: { OR: [{ qrToken: String(req.params.token) }, { roomNumber: String(req.params.token) }] },
    });
    if (!room) throw Errors.notFound('Invalid Room QR code');

    const activeBooking = await findActiveCheckedInBookingForRoom(room.id);
    const { guestName, category, inputType, message, verifyToken } = req.body as {
      guestName: string;
      category: string;
      inputType: 'preset' | 'voice' | 'typed';
      message: string;
      verifyToken?: string;
    };

    const guestPhoneRaw = activeBooking?.arrivalCustomerMobile || activeBooking?.bookedByMobile || '';
    if (activeBooking && guestPhoneRaw.replace(/\D/g, '').length >= 4) {
      if (!verifyRoomToken(verifyToken, room.id)) {
        throw Errors.unauthorized('Please verify the last 4 digits of your booking phone number first.');
      }
    }

    const query = await prisma.roomQueryLog.create({
      data: {
        roomId: room.id,
        roomNumber: room.roomNumber,
        guestName: activeBooking?.arrivalCustomerName || activeBooking?.bookedByName || guestName,
        guestPhone: guestPhoneRaw,
        inputType,
        category,
        message,
        status: 'NEW',
      },
    });

    emitHotelEvent('room:query', query);
    emitHotelEvent('room:query-voice', {
      id: query.id,
      roomNumber: query.roomNumber,
      room: `Room ${query.roomNumber}`,
      guestName: query.guestName,
      name: query.guestName,
      category: query.category,
      message: query.message,
    });
    const activeOfferForSlip = await resolveActiveOffer();
    const [slipLogoPng, slipQrPng] = await Promise.all([
      resolveUploadToPngDataUrl(activeOfferForSlip?.hotelLogoDataUrl),
      resolveUploadToPngDataUrl(activeOfferForSlip?.paymentQrDataUrl),
    ]);
    emitHotelEvent('room:query-print', {
      slipType: 'room-query',
      queryId: query.id,
      roomNumber: query.roomNumber,
      category: query.category,
      message: query.message,
      name: query.guestName || 'Guest',
      phone: query.guestPhone || '-',
      hotelLogoDataUrl: slipLogoPng,
      importantContacts: activeOfferForSlip?.importantContacts || '',
      paymentQrDataUrl: slipQrPng,
      timestamp: query.createdAt.toISOString(),
    });
    res.status(201).json({ query });
  }),
);

router.get(
  '/public/wa/:slug',
  asyncHandler(async (_req, res) => {
    const config = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const offer =
      (await prisma.dailyOffer.findFirst({ where: { dayOfWeek: dayNames[new Date().getDay()], isActive: true } })) ??
      (await prisma.dailyOffer.findFirst({ where: { dayOfWeek: 'DEFAULT', isActive: true } }));

    res.json({
      slug: config.slug,
      businessName: config.businessName,
      businessPhone: config.businessPhone,
      defaultMessage: config.defaultMessage,
      greetingMessage: config.greetingMessage,
      enabled: config.enabled,
      offer,
    });
  }),
);

// --- Authenticated HotMag Management & Logs Endpoints ---
router.get(
  '/whatsapp/config',
  requireAuth,
  asyncHandler(async (req, res) => {
    const config = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    const origin = getDynamicOrigin(req);
    const publicWaUrl = `${origin}/wa/${config.slug}`;
    const phoneDigits = (config.businessPhone || config.dotpeWabaNumber || '').replace(/\D/g, '');
    const waMeUrl = phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(config.defaultMessage || 'Hello!')}`
      : '';
    const qrTarget = waMeUrl || publicWaUrl;
    const qrDataUrl = await QRCode.toDataURL(qrTarget, { width: 360, margin: 1 });
    const webhookUrl = `${origin}/api/channels/webhooks/whatsapp`;
    const dotpeWebhookUrl = `${origin}/api/channels/webhooks/dotpe`;
    res.json({
      config: {
        ...serializeWaConfig(config),
        webhookUrl,
        dotpeWebhookUrl,
        waMeUrl,
        qrTargetUrl: qrTarget,
        lastAutoReplyStatus: config.lastAutoReplyStatus,
        lastAutoReplyError: config.lastAutoReplyError,
        lastAutoReplyAt: config.lastAutoReplyAt,
      },
      publicWaUrl,
      waMeUrl,
      qrDataUrl,
    });
  }),
);

router.get(
  '/whatsapp/dotpe/templates',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const config = await prisma.whatsAppConfig.findUnique({ where: { id: 'default' } });
    if (!config || !config.dotpeApiKey?.trim()) {
      throw Errors.badRequest('Save your DotPe API Key first to fetch approved templates.');
    }
    const resp = await fetch(
      'https://api.dotpe.in/api/comm/public/enterprise/v1/templates?status=APPROVED',
      {
        method: 'GET',
        headers: {
          'Dotpe-Api-Key': config.dotpeApiKey.trim(),
        },
      },
    );
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || data.status === false) {
      const baseErr =
        data?.error || data?.message || `DotPe template fetch failed (HTTP ${resp.status})`;
      const hint =
        resp.status === 401 || resp.status === 422
          ? ' — Check/update your active DotPe API Key in HotMag WhatsApp Setup & Logs.'
          : '';
      throw Errors.badRequest(`${baseErr}${hint}`);
    }
    const rows = Array.isArray(data?.data) ? data.data : [];
    const templates = rows.map((t: any) => ({
      eventId: t.eventId ?? null,
      templateName: String(t.templateName || ''),
      templateStatus: String(t.templateStatus || 'APPROVED'),
      language: String(t.language || 'en'),
      templateCategory: String(t.templateCategory || ''),
      sampleText: String(t.sampleText || ''),
      components: t.components || {},
    }));
    res.json({ templates });
  }),
);

router.get(
  '/whatsapp/stats',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const todayStart = getTodayStartIst();
    const [totalLeads, todayLeads, totalLogs, todayLogs] = await Promise.all([
      prisma.whatsAppLead.count(),
      prisma.whatsAppLead.count({ where: { createdAt: { gte: todayStart } } }),
      prisma.customerLog.count(),
      prisma.customerLog.count({ where: { lastSeenAt: { gte: todayStart } } }),
    ]);
    res.json({
      stats: {
        totalLeads: Math.max(totalLeads, totalLogs),
        todayLeads: Math.max(todayLeads, todayLogs),
      },
    });
  }),
);

router.post(
  '/whatsapp/qr/regenerate',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const qrToken = crypto.randomBytes(12).toString('base64url');
    const updated = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', qrToken },
      update: { qrToken },
    });
    const origin = getDynamicOrigin(req);
    const publicWaUrl = `${origin}/wa/${updated.slug}`;
    res.json({ ok: true, config: serializeWaConfig(updated), publicWaUrl });
  }),
);

router.get(
  '/whatsapp/qr/download',
  requireAuth,
  asyncHandler(async (req, res) => {
    const format = req.query.format === 'svg' ? 'svg' : 'png';
    const config = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });
    const origin = getDynamicOrigin(req);
    const phoneDigits = (config.businessPhone || config.dotpeWabaNumber || '').replace(/\D/g, '');
    const waMeUrl = phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(config.defaultMessage || 'Hello!')}`
      : `${origin}/wa/${config.slug}`;
    if (format === 'svg') {
      const svg = await QRCode.toString(waMeUrl, { type: 'svg', margin: 1, width: 600 });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Disposition', 'attachment; filename="motel-divine-whatsapp-qr.svg"');
      res.send(svg);
      return;
    }
    const png = await QRCode.toBuffer(waMeUrl, { type: 'png', margin: 1, width: 600 });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', 'attachment; filename="motel-divine-whatsapp-qr.png"');
    res.send(png);
  }),
);

router.put(
  '/whatsapp/config',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const existing = await prisma.whatsAppConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
    });

    const data: Record<string, unknown> = {};
    const strFields = [
      'slug',
      'businessName',
      'provider',
      'phoneNumberId',
      'wabaId',
      'businessPhone',
      'defaultMessage',
      'dotpeWabaNumber',
      'dotpeTemplateName',
      'dotpeTemplateLanguage',
      'dotpeTemplateHeaderParam',
      'webhookVerifyToken',
      'greetingMessage',
      'autoReplyImageUrl',
      'autoReplyButtonText',
      'autoReplyCustomUrl',
      'spreadsheetId',
      'spreadsheetTitle',
      'spreadsheetUrl',
      'sheetName',
    ];
    for (const f of strFields) {
      if (typeof body[f] === 'string' && body[f].length <= 2000) {
        data[f] = body[f];
      }
    }
    if (typeof data.slug === 'string') {
      data.slug = data.slug.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 80) || 'motel-divine';
    }
    if (typeof body.enabled === 'boolean') data.enabled = body.enabled;
    if (typeof body.autoReplyEnabled === 'boolean') data.autoReplyEnabled = body.autoReplyEnabled;
    if (typeof body.dotpeUseTemplate === 'boolean') data.dotpeUseTemplate = body.dotpeUseTemplate;
    if (typeof body.dotpeApiKey === 'string' && body.dotpeApiKey.trim()) {
      data.dotpeApiKey = body.dotpeApiKey.trim();
    }
    if (typeof body.metaAccessToken === 'string' && body.metaAccessToken.trim()) {
      data.metaAccessToken = body.metaAccessToken.trim();
    }
    if (typeof body.metaAppSecret === 'string' && body.metaAppSecret.trim()) {
      data.metaAppSecret = body.metaAppSecret.trim();
    }
    if (Array.isArray(body.autoReplySequence)) {
      data.autoReplySequence = JSON.stringify(body.autoReplySequence);
    }
    if (Array.isArray(body.dotpeTemplateBodyParams)) {
      data.dotpeTemplateBodyParams = JSON.stringify(body.dotpeTemplateBodyParams);
    }

    const updated = await prisma.whatsAppConfig.update({
      where: { id: existing.id },
      data,
    });
    res.json({ config: serializeWaConfig(updated) });
  }),
);

router.post(
  '/rooms/:id/rotate-qr',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const newToken = crypto.randomBytes(12).toString('base64url');
    const room = await prisma.room.update({
      where: { id },
      data: { qrToken: newToken },
    });
    res.json({ room });
  }),
);

router.get(
  '/whatsapp/leads',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const todayOnly = req.query.today === '1' || req.query.today === 'true';

    const where: Record<string, unknown> = {};
    if (todayOnly) {
      where.createdAt = { gte: getTodayStartIst() };
    }
    if (search) {
      where.OR = [
        { phone: { contains: search, mode: 'insensitive' } },
        { guestName: { contains: search, mode: 'insensitive' } },
        { message: { contains: search, mode: 'insensitive' } },
      ];
    }

    const leads = await prisma.whatsAppLead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: todayOnly ? 100 : 250,
    });
    res.json({ leads });
  }),
);

router.get(
  '/customer-logs',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const todayOnly = req.query.today === '1' || req.query.today === 'true';
    const where: Record<string, unknown> = {};
    if (todayOnly) where.logDate = todayIsoDate();
    if (search) {
      where.OR = [
        { phone: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
        { lastCoupon: { contains: search, mode: 'insensitive' } },
        { lastMessage: { contains: search, mode: 'insensitive' } },
      ];
    }
    const rows = await prisma.customerLog.findMany({
      where,
      orderBy: { lastSeenAt: 'desc' },
      take: 250,
    });
    res.json({ logs: rows.map(serializeCustomerLog) });
  }),
);

router.post(
  '/customer-logs/:id/mark-read',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const row = await prisma.customerLog.update({
      where: { id: String(req.params.id) },
      data: { hasUnreadMessage: false },
    });
    const serialized = serializeCustomerLog(row);
    emitHotelEvent('log:updated', serialized);
    res.json({ ok: true, log: serialized });
  }),
);

router.post(
  '/customer-logs/:id/reprint',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const row = await prisma.customerLog.findUnique({ where: { id: String(req.params.id) } });
    if (!row) throw Errors.notFound('Customer log not found');
    const serialized = serializeCustomerLog(row);
    const slip = await buildLiveWelcomeSlip(serialized);
    emitHotelEvent('guest:print-slip', slip);
    res.json({ ok: true, slip });
  }),
);

router.post(
  '/customer-logs/:id/ack',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const updated = await prisma.customerLog.updateMany({
      where: { id },
      data: { printed: true },
    });
    if (updated.count === 0) {
      await prisma.whatsAppLead.updateMany({
        where: { id },
        data: { voiceAnnounced: true, printed: true },
      });
    }
    res.json({ ok: true });
  }),
);

router.get(
  '/offers/active',
  requireAuthOrDesktopKey,
  asyncHandler(async (_req, res) => {
    const offer = await resolveActiveOffer();
    if (!offer) {
      res.json({ offer: null });
      return;
    }
    const [hotelLogoDataUrl, paymentQrDataUrl] = await Promise.all([
      resolveUploadToPngDataUrl(offer.hotelLogoDataUrl),
      resolveUploadToPngDataUrl(offer.paymentQrDataUrl),
    ]);
    res.json({
      offer: {
        ...offer,
        offerTitle: offer.title,
        hotelLogoDataUrl,
        paymentQrDataUrl,
      },
    });
  }),
);

router.post(
  '/room-queries/:id/replay-voice',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const q = await prisma.roomQueryLog.findUnique({ where: { id: String(req.params.id) } });
    if (!q) throw Errors.notFound('Room query not found');
    emitHotelEvent('room:query-voice', {
      id: q.id,
      roomNumber: q.roomNumber,
      room: `Room ${q.roomNumber}`,
      guestName: q.guestName,
      name: q.guestName,
      category: q.category,
      message: q.message,
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/room-queries/:id/reprint',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const q = await prisma.roomQueryLog.findUnique({ where: { id: String(req.params.id) } });
    if (!q) throw Errors.notFound('Room query not found');
    const offer = await resolveActiveOffer();
    const [slipLogoPng, slipQrPng] = await Promise.all([
      resolveUploadToPngDataUrl(offer?.hotelLogoDataUrl),
      resolveUploadToPngDataUrl(offer?.paymentQrDataUrl),
    ]);
    emitHotelEvent('room:query-print', {
      slipType: 'room-query',
      queryId: q.id,
      roomNumber: q.roomNumber,
      category: q.category,
      message: q.message,
      name: q.guestName || 'Guest',
      phone: q.guestPhone || '-',
      hotelLogoDataUrl: slipLogoPng,
      importantContacts: offer?.importantContacts || '',
      paymentQrDataUrl: slipQrPng,
      timestamp: q.createdAt.toISOString(),
      reprint: true,
    });
    res.json({ ok: true });
  }),
);

router.get(
  '/scheduled-replies',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const replies = await prisma.scheduledWhatsAppReply.findMany({
      orderBy: { sendAt: 'desc' },
      take: 150,
    });
    res.json({ replies });
  }),
);

router.post(
  '/whatsapp/leads/simulate',
  requireAuth,
  validate({
    body: z.object({
      phone: z.string().min(5),
      guestName: z.string().min(1),
      message: z.string().default('Need 1 AC room for today'),
      checkInDate: z.string().default(todayIsoDate()),
      checkOutDate: z.string().default(todayIsoDate()),
      source: z.string().default('WHATSAPP_DIRECT'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      phone: string;
      guestName: string;
      message: string;
      checkInDate: string;
      checkOutDate: string;
      source: string;
    };
    const lead = await ingestIncomingWhatsAppMessage({
      phone: body.phone,
      name: body.guestName,
      message: body.message,
      checkInDate: body.checkInDate,
      checkOutDate: body.checkOutDate,
      source: body.source,
    });
    res.status(201).json({ lead });
  }),
);

router.get(
  '/resavenue/logs',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [config, logs, syncLogs, ratePlans, categories] = await Promise.all([
      prisma.resAvenueConfig.upsert({
        where: { id: 'default' },
        create: { id: 'default' },
        update: {},
      }),
      prisma.resAvenueLog.findMany({ orderBy: { receivedAt: 'desc' }, take: 150 }),
      prisma.resAvenueSyncLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
      prisma.resAvenueRatePlanMap.findMany({ orderBy: { ratePlanCode: 'asc' } }),
      prisma.roomCategory.findMany({ orderBy: { code: 'asc' } }),
    ]);

    const origin = getDynamicOrigin(req);
    const safeConfig = {
      id: config.id,
      enabled: config.enabled,
      hotelCode: config.hotelCode,
      hotelName: config.hotelName,
      username: config.username,
      passwordConfigured: Boolean(config.passwordHash),
      verifyInboundAuth: config.verifyInboundAuth,
      autoSyncInventory: config.autoSyncInventory,
      ariPushUrl: config.ariPushUrl,
      ratePushUrl: config.ratePushUrl,
      outboundAuthHeaderConfigured: Boolean(config.outboundAuthHeader),
      outboundUsername: config.outboundUsername,
      outboundPasswordConfigured: Boolean(config.outboundPassword),
      lastSyncAt: config.lastSyncAt,
      lastSyncStatus: config.lastSyncStatus,
      lastSyncError: config.lastSyncError,
      updatedAt: config.updatedAt,
    };

    res.json({
      config: safeConfig,
      endpoints: {
        webhookEndpoint: `${origin}/api/channels/webhooks/resavenue`,
        legacyEndpoint: `${origin}/webapi/bookings-update`,
      },
      logs,
      syncLogs,
      ratePlans,
      categories,
    });
  }),
);

router.put(
  '/resavenue/config',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      enabled: z.boolean().optional(),
      hotelCode: z.string().trim().max(32).optional(),
      hotelName: z.string().trim().max(120).optional(),
      username: z.string().trim().max(160).optional(),
      password: z.string().max(160).optional(),
      verifyInboundAuth: z.boolean().optional(),
      autoSyncInventory: z.boolean().optional(),
      ariPushUrl: z.string().trim().max(500).optional(),
      ratePushUrl: z.string().trim().max(500).optional(),
      outboundAuthHeader: z.string().trim().max(400).optional(),
      outboundUsername: z.string().trim().max(160).optional(),
      outboundPassword: z.string().max(160).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, any>;
    const data: Record<string, unknown> = {};
    for (const k of [
      'enabled',
      'hotelCode',
      'hotelName',
      'username',
      'verifyInboundAuth',
      'autoSyncInventory',
      'ariPushUrl',
      'ratePushUrl',
      'outboundUsername',
    ]) {
      if (body[k] !== undefined) data[k] = body[k];
    }
    if (typeof body.password === 'string' && body.password.trim()) {
      data.passwordHash = await argon2.hash(body.password.trim());
    }
    if (typeof body.outboundAuthHeader === 'string' && body.outboundAuthHeader.trim()) {
      data.outboundAuthHeader = body.outboundAuthHeader.trim();
    }
    if (typeof body.outboundPassword === 'string' && body.outboundPassword.trim()) {
      data.outboundPassword = body.outboundPassword.trim();
    }
    const config = await prisma.resAvenueConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...data },
      update: data,
    });
    res.json({
      config: {
        id: config.id,
        enabled: config.enabled,
        hotelCode: config.hotelCode,
        hotelName: config.hotelName,
        username: config.username,
        passwordConfigured: Boolean(config.passwordHash),
        verifyInboundAuth: config.verifyInboundAuth,
        autoSyncInventory: config.autoSyncInventory,
        ariPushUrl: config.ariPushUrl,
        ratePushUrl: config.ratePushUrl,
        outboundAuthHeaderConfigured: Boolean(config.outboundAuthHeader),
        outboundUsername: config.outboundUsername,
        outboundPasswordConfigured: Boolean(config.outboundPassword),
        lastSyncAt: config.lastSyncAt,
        lastSyncStatus: config.lastSyncStatus,
        lastSyncError: config.lastSyncError,
      },
    });
  }),
);

// Rate Plan Mapping CRUD (e.g. 1703 -> EP)
router.get(
  '/resavenue/rate-plans',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const ratePlans = await prisma.resAvenueRatePlanMap.findMany({ orderBy: { ratePlanCode: 'asc' } });
    res.json({ ratePlans });
  }),
);

router.post(
  '/resavenue/rate-plans',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      ratePlanCode: z.string().trim().min(1).max(32),
      ratePlanName: z.string().trim().min(1).max(80),
      mealPlan: z.enum(['EP', 'CP', 'MAP', 'AP']).default('EP'),
      isActive: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const ratePlan = await prisma.resAvenueRatePlanMap.create({ data: req.body });
    res.status(201).json({ ratePlan });
  }),
);

router.patch(
  '/resavenue/rate-plans/:id',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      ratePlanName: z.string().trim().min(1).max(80).optional(),
      mealPlan: z.enum(['EP', 'CP', 'MAP', 'AP']).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const ratePlan = await prisma.resAvenueRatePlanMap.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ ratePlan });
  }),
);

router.delete(
  '/resavenue/rate-plans/:id',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    await prisma.resAvenueRatePlanMap.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  }),
);

// Manual full inventory push to ResAvenue
router.post(
  '/resavenue/sync-now',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      days: z.coerce.number().int().min(1).max(31).default(14),
    }).optional(),
  }),
  asyncHandler(async (req, res) => {
    const days = Number(req.body?.days || 14);
    const startDate = todayIsoDate();
    const endDate = addDaysIso(startDate, days - 1);
    const result = await syncResAvenueInventory({
      trigger: 'MANUAL_FULL_SYNC',
      startDate,
      endDate,
      force: true,
    });
    res.json({ ok: true, ...result, startDate, endDate });
  }),
);

// Authenticated test inbound push using real DB category & future date
router.post(
  '/resavenue/test-inbound',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      roomCategoryCode: z.string().trim().optional(),
      checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      resStatus: z.enum(['Commit', 'Cancel']).default('Commit'),
      bookingRef: z.string().trim().optional(),
    }).optional(),
  }),
  asyncHandler(async (req, res) => {
    const cat = req.body?.roomCategoryCode
      ? await prisma.roomCategory.findUnique({ where: { code: req.body.roomCategoryCode } })
      : await prisma.roomCategory.findFirst({ where: { isActive: true }, orderBy: { code: 'asc' } });
    const cfg = await prisma.resAvenueConfig.findUnique({ where: { id: 'default' } });
    const checkIn = req.body?.checkIn || addDaysIso(todayIsoDate(), 1);
    const checkOut = req.body?.checkOut || addDaysIso(checkIn, 1);
    const ref = req.body?.bookingRef || `TEST-${Date.now().toString().slice(-6)}`;
    const ratePlan = await prisma.resAvenueRatePlanMap.findFirst({ where: { isActive: true } });

    const xml = `<?xml version="1.0" encoding="UTF-8"?><OTA_HotelResNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05" EchoToken="TEST-${Date.now()}" ResStatus="${req.body?.resStatus || 'Commit'}"><POS><Source><RequestorID ID="Resavenue Channel Manager"/><Authentication><UserName>${cfg?.username || ''}</UserName><Password></Password><hotelcode>${cfg?.hotelCode || '260'}</hotelcode></Authentication><BookingChannel Type="Simplotel"><CompanyName>Simplotel</CompanyName></BookingChannel></Source></POS><HotelReservations><HotelReservation><UniqueID ID="${ref}" Type="14" OTA_ID="TEST"/><RoomStays><RoomStay><BasicPropertyInfo HotelCode="${cfg?.hotelCode || '260'}" HotelName="${cfg?.hotelName || 'Motel Divine International'}"/><RatePlans><RatePlan RatePlanCode="${ratePlan?.ratePlanCode || ''}" RatePlanName="${ratePlan?.ratePlanName || 'EP Plan'}"/></RatePlans><RoomTypes><RoomType NumberOfUnits="1" RoomTypeCode="${cat?.resavenueRoomTypeCode || cat?.code || 'AC'}"><RoomDescription Name="${cat?.resavenueRoomName || cat?.name || 'AC'}"/></RoomType></RoomTypes><GuestCounts><GuestCount AgeQualifyingCode="10" Count="2"/></GuestCounts><TimeSpan Start="${checkIn}" End="${checkOut}"/></RoomStay></RoomStays><ResGuests><ResGuest><Profiles><ProfileInfo><Profile><Customer><PersonName><GivenName>ResAvenue</GivenName><Surname>TestGuest</Surname></PersonName><Telephone PhoneNumber="9999999999"/></Customer></Profile></ProfileInfo></Profiles></ResGuest></ResGuests><ResGlobalInfo><Total TotalBookingAmount="${cat?.defaultRate || 2000}" CurrencyCode="INR"><PayableToHotel>${cat?.defaultRate || 2000}</PayableToHotel><PayStatus>Test</PayStatus></Total></ResGlobalInfo><PayAtHotel>Y</PayAtHotel></HotelReservation></HotelReservations></OTA_HotelResNotifRQ>`;

    const result = await processResAvenueWebhook(xml, { skipAuth: true });
    res.status(result.statusCode).json({ ok: result.ok, bookingRef: ref, xmlResponse: result.xmlResponse });
  }),
);

router.get(
  '/room-queries',
  requireAuthOrDesktopKey,
  asyncHandler(async (_req, res) => {
    const queries = await prisma.roomQueryLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ queries });
  }),
);

router.patch(
  '/room-queries/:id/status',
  requireAuthOrDesktopKey,
  validate({ body: z.object({ status: z.enum(['NEW', 'IN_PROGRESS', 'COMPLETED']) }) }),
  asyncHandler(async (req, res) => {
    const query = await prisma.roomQueryLog.update({
      where: { id: String(req.params.id) },
      data: { status: req.body.status },
    });
    emitHotelEvent('room:query-updated', query);
    res.json({ query });
  }),
);

router.post(
  '/room-queries/:id/ack-print',
  requireAuthOrDesktopKey,
  asyncHandler(async (req, res) => {
    const query = await prisma.roomQueryLog.update({
      where: { id: String(req.params.id) },
      data: { printed: true, voiceAnnounced: true },
    });
    emitHotelEvent('room:query-updated', query);
    res.json({ ok: true, query });
  }),
);

router.get(
  '/offers',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const offers = await prisma.dailyOffer.findMany({ orderBy: { dayOfWeek: 'asc' } });
    res.json({ offers });
  }),
);

router.post(
  '/offers',
  requireAuth,
  requireRole('ADMIN', 'MANAGER'),
  validate({
    body: z.object({
      dayOfWeek: z.string().default('DEFAULT'),
      title: z.string().min(1),
      description: z.string().default(''),
      discountText: z.string().default(''),
      couponPrefix: z.string().default('DIVINE'),
      validHours: z.string().default('12:00 PM – 11:00 PM'),
      printDelayMinutes: z.coerce.number().int().min(0).max(1440).default(0),
      landingPageUrl: z.string().default(''),
      paymentQrDataUrl: z.string().default(''),
      hotelLogoDataUrl: z.string().default(''),
      menuHighlights: z.string().default(''),
      importantContacts: z.string().default(''),
      termsAndConditions: z.string().default(''),
      roomType: z.string().default('AC'),
      offerPrice: z.coerce.number().min(0).default(0),
      activeDate: z.string().default(todayIsoDate()),
      isActive: z.boolean().default(true),
      applyMediaToAllDays: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const raw = req.body as {
      dayOfWeek: string;
      title: string;
      description: string;
      discountText: string;
      couponPrefix: string;
      validHours: string;
      printDelayMinutes: number;
      landingPageUrl: string;
      paymentQrDataUrl: string;
      hotelLogoDataUrl: string;
      menuHighlights: string;
      importantContacts: string;
      termsAndConditions: string;
      roomType: string;
      offerPrice: number;
      activeDate: string;
      isActive: boolean;
      applyMediaToAllDays?: boolean;
    };
    const { applyMediaToAllDays, ...data } = raw;
    const offer = await prisma.dailyOffer.upsert({
      where: { dayOfWeek: data.dayOfWeek },
      create: data,
      update: data,
    });
    if (applyMediaToAllDays) {
      const allDays = [
        'MONDAY',
        'TUESDAY',
        'WEDNESDAY',
        'THURSDAY',
        'FRIDAY',
        'SATURDAY',
        'SUNDAY',
        'DEFAULT',
      ];
      await Promise.all(
        allDays
          .filter((d) => d !== data.dayOfWeek)
          .map((day) =>
            prisma.dailyOffer.upsert({
              where: { dayOfWeek: day },
              create: {
                dayOfWeek: day,
                activeDate: data.activeDate || todayIsoDate(),
                title: data.title,
                discountText: data.discountText,
                couponPrefix: data.couponPrefix,
                validHours: data.validHours,
                hotelLogoDataUrl: data.hotelLogoDataUrl,
                paymentQrDataUrl: data.paymentQrDataUrl,
                importantContacts: data.importantContacts,
                termsAndConditions: data.termsAndConditions,
                isActive: true,
              },
              update: {
                hotelLogoDataUrl: data.hotelLogoDataUrl,
                paymentQrDataUrl: data.paymentQrDataUrl,
              },
            }),
          ),
      );
    }
    res.status(201).json({ offer });
  }),
);

router.get(
  '/ota-rates',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const rates = await prisma.otaRateConfig.findMany({ orderBy: { category: 'asc' } });
    res.json({ rates });
  }),
);

router.post(
  '/ota-rates',
  requireAuth,
  validate({
    body: z.object({
      category: z.string().min(1),
      mealPlan: z.enum(['EP', 'CP', 'MAP', 'AP']).default('EP'),
      rate: z.coerce.number().min(0),
      startDate: z.string().default(todayIsoDate()),
      endDate: z.string().default(todayIsoDate()),
      slotLabel: z.string().default('MANUAL'),
    }),
  }),
  asyncHandler(async (req, res) => {
    const rate = await prisma.otaRateConfig.create({ data: req.body });
    triggerResAvenueInventorySync({
      trigger: 'OTA_RATE_UPDATED',
      startDate: rate.startDate,
      endDate: rate.endDate,
      categoryCodes: [rate.category],
    });
    triggerResAvenueRateSync({
      trigger: 'OTA_RATE_UPDATED',
      startDate: rate.startDate,
      endDate: rate.endDate,
      categoryCode: rate.category,
      rateOverride: rate.rate,
      mealPlan: rate.mealPlan,
    });
    res.status(201).json({ rate });
  }),
);

// --- Free Hotmail/Outlook/Gmail IMAP Booking Email Details & Attached PDFs ---
router.get(
  '/booking-emails',
  requireAuth,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const emails = await prisma.bookingEmail.findMany({
      where: search
        ? {
            OR: [
              { subject: { contains: search, mode: 'insensitive' } },
              { fromName: { contains: search, mode: 'insensitive' } },
              { fromEmail: { contains: search, mode: 'insensitive' } },
              { toEmail: { contains: search, mode: 'insensitive' } },
              { bookingRef: { contains: search, mode: 'insensitive' } },
              { bodyText: { contains: search, mode: 'insensitive' } },
              {
                attachments: {
                  some: {
                    filename: { contains: search, mode: 'insensitive' },
                  },
                },
              },
            ],
          }
        : undefined,
      include: {
        attachments: {
          select: { id: true, filename: true, contentType: true, sizeBytes: true },
        },
      },
      orderBy: { receivedAt: 'desc' },
      take: 250,
    });
    res.json({ status: getImapStatus(), emails });
  }),
);

router.get(
  '/booking-emails/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const email = await prisma.bookingEmail.findUnique({
      where: { id: String(req.params.id) },
      include: {
        attachments: {
          select: { id: true, filename: true, contentType: true, sizeBytes: true },
        },
      },
    });
    if (!email) throw Errors.notFound('Booking email not found');
    res.json({ email });
  }),
);

router.get(
  '/booking-emails/:id/attachments/:attId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const att = await prisma.bookingEmailAttachment.findFirst({
      where: { id: String(req.params.attId), emailId: String(req.params.id) },
    });
    if (!att) throw Errors.notFound('Attachment not found');
    const fullPath = resolveEmailAttachmentPath(att.storagePath);
    if (!fullPath) throw Errors.badRequest('Invalid attachment path');
    const safeName = att.filename.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', att.contentType || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.sendFile(fullPath, (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Attachment file missing' } });
      }
    });
  }),
);

router.post(
  '/booking-emails/sync',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const result = await syncBookingEmailsNow();
    res.json({ ...result, status: getImapStatus() });
  }),
);

export default router;
