import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import { ensureBookingPortalLink } from './guestPortalService.js';

export const DEFAULT_BOOKING_WA_MESSAGE =
  'Congratulations {name}! Your booking at {hotel} is confirmed.\nCheck-In: {checkIn} | Check-Out: {checkOut}\nBooking Ref: {ref}\nView your voucher: {voucherLink}';

export const DEFAULT_CHECKIN_WA_MESSAGE =
  'Welcome {name}! Your check-in at {hotel} (Room {roomNo}) is complete.\nTrack your live bill, orders & stay details anytime here: {profileLink}';

export type AutoWaKind = 'BOOKING' | 'CHECKIN';

interface PlaceholderValues {
  name: string;
  hotel: string;
  checkIn: string;
  checkOut: string;
  roomNo: string;
  ref: string;
  voucherLink: string;
  profileLink: string;
  link: string;
}

function getPublicFrontendBase(): string {
  const raw = (env.FRONTEND_URL || env.API_URL || 'https://pms.moteldivine.in').trim();
  return raw.replace(/\/$/, '');
}

function formatShortDate(iso: string): string {
  const parts = (iso || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !n)) return iso || '';
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1] ?? ''} ${y}`;
}

export function normalizeWaPhone(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits || digits.length < 10) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function interpolateTemplate(template: string, vars: PlaceholderValues): string {
  return String(template || '')
    .replace(/\{name\}/gi, vars.name)
    .replace(/\{hotel\}/gi, vars.hotel)
    .replace(/\{checkIn\}/gi, vars.checkIn)
    .replace(/\{checkOut\}/gi, vars.checkOut)
    .replace(/\{roomNo\}/gi, vars.roomNo)
    .replace(/\{room\}/gi, vars.roomNo)
    .replace(/\{ref\}/gi, vars.ref)
    .replace(/\{voucherLink\}/gi, vars.voucherLink)
    .replace(/\{profileLink\}/gi, vars.profileLink)
    .replace(/\{link\}/gi, vars.link);
}

/**
 * Resolves the hotel image set in HotMag WhatsApp Settings (`WhatsAppConfig.autoReplyImageUrl`).
 * Supports https:// URLs and self-hosted /uploads/... paths; falls back to the real exterior photo.
 */
export async function resolveHotelWhatsAppImageUrl(rawImg: string | null | undefined): Promise<string> {
  const candidate = String(rawImg || '').trim();
  const apiBase = (env.API_URL || getPublicFrontendBase()).replace(/\/$/, '');
  const feBase = getPublicFrontendBase();
  const fallback = `${feBase}/motel-divine-exterior.webp`;

  let url = '';
  if (/^https?:\/\//i.test(candidate)) {
    url = candidate;
  } else if (candidate.startsWith('/uploads/')) {
    url = `${apiBase}${candidate}`;
  } else if (candidate.startsWith('/')) {
    url = `${feBase}${candidate}`;
  }

  if (url) {
    try {
      const probe = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
      if (probe.ok) return url;
    } catch {
      // Fallback below
    }
  }
  return fallback;
}

async function dispatchWhatsAppMessage(params: {
  cfg: {
    provider: string;
    businessName: string;
    businessPhone: string;
    dotpeWabaNumber: string;
    dotpeApiKey: string;
    phoneNumberId: string;
    metaAccessToken: string;
    autoReplyImageUrl: string;
  };
  recipientPhone: string;
  bodyText: string;
  templateName: string;
  templateLang: string;
  templateHeader: string;
  templateParamsJson: string;
  vars: PlaceholderValues;
  tag: string;
}): Promise<{ ok: boolean; error?: string; imageUrlUsed: string; mode: 'TEMPLATE' | 'FREE_FORM' }> {
  const recipient = normalizeWaPhone(params.recipientPhone);
  if (!recipient) {
    return {
      ok: false,
      error: 'Guest phone number is blank or invalid — WhatsApp skipped.',
      imageUrlUsed: '',
      mode: 'FREE_FORM',
    };
  }

  const imageUrl = await resolveHotelWhatsAppImageUrl(params.cfg.autoReplyImageUrl);
  const useTemplate = Boolean(params.templateName.trim());

  if (params.cfg.provider === 'META' && params.cfg.phoneNumberId.trim() && params.cfg.metaAccessToken.trim()) {
    const endpoint = `https://graph.facebook.com/v21.0/${params.cfg.phoneNumberId.trim()}/messages`;
    const metaPayload = imageUrl
      ? {
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'image',
          image: { link: imageUrl, caption: params.bodyText },
        }
      : {
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'text',
          text: { preview_url: true, body: params.bodyText },
        };
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.cfg.metaAccessToken.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metaPayload),
    });
    const data = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
    return {
      ok: resp.ok,
      error: resp.ok ? undefined : `Meta HTTP ${resp.status}: ${data.error?.message || 'Send failed'}`.slice(0, 300),
      imageUrlUsed: imageUrl,
      mode: 'FREE_FORM',
    };
  }

  // Default: DotPe Enterprise WhatsApp API
  const rawWaba = (params.cfg.dotpeWabaNumber || params.cfg.businessPhone || '').replace(/\D/g, '');
  const wabaNumber = rawWaba.length === 10 ? `91${rawWaba}` : rawWaba;
  const apiKey = (params.cfg.dotpeApiKey || '').trim();
  if (!wabaNumber || !apiKey) {
    return {
      ok: false,
      error: 'DotPe WABA Number or API Key is not configured in HotMag WhatsApp Settings.',
      imageUrlUsed: imageUrl,
      mode: useTemplate ? 'TEMPLATE' : 'FREE_FORM',
    };
  }

  let endpoint = 'https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send/free-form';
  let bodyObj: Record<string, unknown>;

  if (useTemplate) {
    endpoint = 'https://api.dotpe.in/api/comm/public/enterprise/v1/wa/send';
    const templateParams: Record<string, unknown> = {};
    const headerRaw = params.templateHeader.trim();
    if (headerRaw) {
      templateParams.header = interpolateTemplate(headerRaw, params.vars);
    } else if (imageUrl) {
      templateParams.header = imageUrl;
    }

    let bodyParams: string[] = [];
    try {
      const parsed = JSON.parse(params.templateParamsJson || '[]');
      if (Array.isArray(parsed)) {
        bodyParams = parsed.map((p) => interpolateTemplate(String(p ?? ''), params.vars));
      }
    } catch {
      bodyParams = [];
    }
    if (bodyParams.length > 0) templateParams.body = bodyParams;

    bodyObj = {
      template: {
        name: params.templateName.trim(),
        language: params.templateLang.trim() || 'en',
      },
      source: 'hotmag',
      wabaNumber,
      recipients: [recipient],
      ...(Object.keys(templateParams).length > 0 ? { params: templateParams } : {}),
    };
  } else {
    bodyObj = imageUrl
      ? {
          wabaNumber,
          recipient,
          source: 'hotmag',
          clientRefId: `hm-${params.tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'image',
          image: { link: imageUrl, caption: params.bodyText },
        }
      : {
          wabaNumber,
          recipient,
          source: 'hotmag',
          clientRefId: `hm-${params.tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'text',
          text: { preview_url: true, body: params.bodyText },
        };
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Dotpe-Api-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyObj),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    error?: string;
  };
  const ok = resp.ok && data.status !== false;
  const rawErr = data.error || data.message || 'Send failed';
  const authHint =
    resp.status === 401 || resp.status === 422
      ? /authoriz/i.test(rawErr)
        ? ' (DotPe rejected the saved API key — update it in WhatsApp Setup & Logs)'
        : ''
      : '';
  return {
    ok,
    error: ok ? undefined : `DotPe HTTP ${resp.status}: ${rawErr}${authHint}`.slice(0, 300),
    imageUrlUsed: imageUrl,
    mode: useTemplate ? 'TEMPLATE' : 'FREE_FORM',
  };
}

/**
 * Fires automatically on booking creation (manual or ResAvenue) and direct check-in.
 * Always non-blocking and safe — never throws or interrupts the booking flow.
 */
export async function sendAutoWhatsAppForBooking(
  bookingId: string,
  kind: AutoWaKind,
  opts?: { isPrebookedCheckIn?: boolean },
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const cfg = await prisma.whatsAppConfig.findUnique({ where: { id: 'default' } });
    if (!cfg || !cfg.enabled) {
      return { sent: false, reason: 'WhatsApp integration is disabled.' };
    }
    if (kind === 'BOOKING' && !cfg.autoBookingWaEnabled) {
      return { sent: false, reason: 'Auto booking WhatsApp is turned off in Admin Settings.' };
    }
    if (kind === 'CHECKIN') {
      if (opts?.isPrebookedCheckIn && !cfg.autoPrebookedCheckinWaEnabled) {
        return { sent: false, reason: 'Pre-booked check-in WhatsApp is turned off.' };
      }
      if (!opts?.isPrebookedCheckIn && !cfg.autoCheckinWaEnabled) {
        return { sent: false, reason: 'Auto direct check-in WhatsApp is turned off in Admin Settings.' };
      }
    }

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { rooms: { include: { room: true } } },
    });
    if (!booking) return { sent: false, reason: 'Booking not found.' };

    const phone = (booking.arrivalCustomerMobile || booking.bookedByMobile || '').trim();
    if (!normalizeWaPhone(phone)) {
      return { sent: false, reason: 'No valid guest mobile number on booking.' };
    }

    const link = await ensureBookingPortalLink(prisma, bookingId);
    if (!link) return { sent: false, reason: 'Could not generate guest portal link.' };

    const feBase = getPublicFrontendBase();
    const profileLink = `${feBase}/guest/${link.portalCode}`;
    const voucherLink = `${feBase}/guest/${link.portalCode}/${link.bvSlug}`;
    const hotelName = cfg.businessName?.trim() || 'Motel Divine International';
    const roomNo =
      Array.from(
        new Set(booking.rooms.map((r) => r.roomNumberSnap || r.room.roomNumber)),
      ).join(', ') || 'Assigned';

    const vars: PlaceholderValues = {
      name: (booking.arrivalCustomerName || booking.bookedByName || 'Guest').trim(),
      hotel: hotelName,
      checkIn: formatShortDate(booking.checkInDate),
      checkOut: formatShortDate(booking.checkOutDate),
      roomNo,
      ref: booking.arrivalCode,
      voucherLink,
      profileLink,
      link: kind === 'BOOKING' ? voucherLink : profileLink,
    };

    const rawTemplate =
      kind === 'BOOKING'
        ? cfg.autoBookingWaMessage?.trim() || DEFAULT_BOOKING_WA_MESSAGE
        : cfg.autoCheckinWaMessage?.trim() || DEFAULT_CHECKIN_WA_MESSAGE;
    const bodyText = interpolateTemplate(rawTemplate, vars);

    const result = await dispatchWhatsAppMessage({
      cfg,
      recipientPhone: phone,
      bodyText,
      templateName:
        kind === 'BOOKING' ? cfg.autoBookingWaTemplateName : cfg.autoCheckinWaTemplateName,
      templateLang:
        kind === 'BOOKING' ? cfg.autoBookingWaTemplateLang : cfg.autoCheckinWaTemplateLang,
      templateHeader:
        kind === 'BOOKING' ? cfg.autoBookingWaTemplateHeader : cfg.autoCheckinWaTemplateHeader,
      templateParamsJson:
        kind === 'BOOKING' ? cfg.autoBookingWaTemplateParams : cfg.autoCheckinWaTemplateParams,
      vars,
      tag: kind.toLowerCase(),
    });

    await prisma.whatsAppConfig.update({
      where: { id: 'default' },
      data: {
        lastBookingWaStatus: result.ok ? `${kind}_SENT` : `${kind}_FAILED`,
        lastBookingWaError: result.ok ? '' : result.error || 'Send failed',
        lastBookingWaAt: new Date(),
      },
    });

    if (!result.ok) {
      logger.warn({ bookingId, kind, err: result.error }, 'Auto WhatsApp message failed');
    } else {
      logger.info({ bookingId, kind, mode: result.mode }, 'Auto WhatsApp message sent');
    }

    return { sent: result.ok, reason: result.error };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected auto-WhatsApp error';
    logger.warn({ bookingId, kind, err: msg }, 'Auto WhatsApp exception');
    try {
      await prisma.whatsAppConfig.update({
        where: { id: 'default' },
        data: {
          lastBookingWaStatus: `${kind}_FAILED`,
          lastBookingWaError: msg.slice(0, 300),
          lastBookingWaAt: new Date(),
        },
      });
    } catch {
      // ignore
    }
    return { sent: false, reason: msg };
  }
}

export async function sendTestAutoWhatsApp(params: {
  kind: AutoWaKind;
  phone: string;
  guestName?: string;
}): Promise<{ ok: boolean; error?: string; mode: string; imageUrlUsed: string; previewText: string }> {
  const cfg = await prisma.whatsAppConfig.upsert({
    where: { id: 'default' },
    create: { id: 'default' },
    update: {},
  });

  const feBase = getPublicFrontendBase();
  const profileLink = `${feBase}/guest/JAZ5qieccf`;
  const voucherLink = `${feBase}/guest/JAZ5qieccf/bv1`;
  const vars: PlaceholderValues = {
    name: params.guestName?.trim() || 'Abhishek Singh',
    hotel: cfg.businessName?.trim() || 'Motel Divine International',
    checkIn: formatShortDate(new Date().toISOString().slice(0, 10)),
    checkOut: formatShortDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10)),
    roomNo: '202',
    ref: 'MD-TEST01',
    voucherLink,
    profileLink,
    link: params.kind === 'BOOKING' ? voucherLink : profileLink,
  };

  const rawTemplate =
    params.kind === 'BOOKING'
      ? cfg.autoBookingWaMessage?.trim() || DEFAULT_BOOKING_WA_MESSAGE
      : cfg.autoCheckinWaMessage?.trim() || DEFAULT_CHECKIN_WA_MESSAGE;
  const previewText = interpolateTemplate(rawTemplate, vars);

  const result = await dispatchWhatsAppMessage({
    cfg,
    recipientPhone: params.phone,
    bodyText: previewText,
    templateName:
      params.kind === 'BOOKING' ? cfg.autoBookingWaTemplateName : cfg.autoCheckinWaTemplateName,
    templateLang:
      params.kind === 'BOOKING' ? cfg.autoBookingWaTemplateLang : cfg.autoCheckinWaTemplateLang,
    templateHeader:
      params.kind === 'BOOKING' ? cfg.autoBookingWaTemplateHeader : cfg.autoCheckinWaTemplateHeader,
    templateParamsJson:
      params.kind === 'BOOKING' ? cfg.autoBookingWaTemplateParams : cfg.autoCheckinWaTemplateParams,
    vars,
    tag: `test-${params.kind.toLowerCase()}`,
  });

  await prisma.whatsAppConfig.update({
    where: { id: 'default' },
    data: {
      lastBookingWaStatus: result.ok ? `TEST_${params.kind}_SENT` : `TEST_${params.kind}_FAILED`,
      lastBookingWaError: result.ok ? '' : result.error || 'Test send failed',
      lastBookingWaAt: new Date(),
    },
  });

  return { ...result, previewText };
}
