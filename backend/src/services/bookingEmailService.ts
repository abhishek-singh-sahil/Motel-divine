import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import { emitHotelEvent } from '../realtime/socketServer.js';
import { getUploadsRootDir } from './localStorageService.js';

let isSyncing = false;
let lastSyncAt: string | null = null;
let lastSyncError = '';

export function isImapConfigured(): boolean {
  const hasUser = Boolean(env.IMAP_USER.trim());
  const hasPass = Boolean(env.IMAP_PASS.trim());
  const hasOAuth = Boolean(
    env.IMAP_OAUTH_CLIENT_ID.trim() && env.IMAP_OAUTH_REFRESH_TOKEN.trim(),
  );
  return hasUser && (hasPass || hasOAuth);
}

export function getImapStatus() {
  return {
    configured: isImapConfigured(),
    host: env.IMAP_HOST,
    user: env.IMAP_USER ? env.IMAP_USER.trim() : '',
    authMode: env.IMAP_OAUTH_REFRESH_TOKEN.trim()
      ? 'OAUTH2'
      : env.IMAP_PASS.trim()
        ? 'PASSWORD'
        : 'NOT_SET',
    lastSyncAt,
    lastSyncError,
  };
}

function getEmailAttachmentsDir(): string {
  return path.join(getUploadsRootDir(), 'emails');
}

export function resolveEmailAttachmentPath(storagePath: string): string | null {
  const root = path.resolve(getEmailAttachmentsDir());
  const full = path.resolve(root, path.basename(storagePath));
  if (!full.startsWith(root + path.sep)) return null;
  return full;
}

async function fetchOAuthAccessToken(): Promise<string> {
  const params = new URLSearchParams({
    client_id: env.IMAP_OAUTH_CLIENT_ID.trim(),
    grant_type: 'refresh_token',
    refresh_token: env.IMAP_OAUTH_REFRESH_TOKEN.trim(),
    scope: 'offline_access https://outlook.office.com/IMAP.AccessAsUser.All',
  });
  if (env.IMAP_OAUTH_CLIENT_SECRET.trim()) {
    params.set('client_secret', env.IMAP_OAUTH_CLIENT_SECRET.trim());
  }
  const resp = await fetch(env.IMAP_OAUTH_TOKEN_URL.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    error_description?: string;
    error?: string;
  };
  if (!resp.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || `OAuth token failed (${resp.status})`);
  }
  return json.access_token;
}

function isAllowedBookingSender(fromEmail: string, fromName: string): boolean {
  const hay = `${fromEmail} ${fromName}`.toLowerCase();
  return (
    hay.includes('resavenue.com') ||
    hay.includes('resavenue') ||
    hay.includes('simplotel.com') ||
    hay.includes('simplotel') ||
    hay.includes('simpotel')
  );
}

function isBookingLifecycleSubject(subject: string): boolean {
  const s = (subject || '').toLowerCase();
  // Explicitly skip reports, security notices, abandoned carts, sign-ups & bounces
  const excluded = [
    'daily activity report',
    'system security',
    'new sign-up',
    'booking abandoned',
    'alert - booking abandoned',
    'delivery status',
    'undeliverable',
    'login alert',
    'password',
    'otp',
    'tds statement',
  ];
  if (excluded.some((bad) => s.includes(bad))) return false;

  const included = [
    'reservation email',
    'booking confirmation',
    'booking confirm',
    'simplotel booking',
    'cancellation email',
    'booking cancelled',
    'booking canceled',
    'modification email',
    'amended',
    'amendment',
    'voucher',
    'reservation',
    'booking',
  ];
  return included.some((ok) => s.includes(ok));
}

function extractBookingRef(subject: string, bodyText: string): string {
  // Prefer exact OTA/ResAvenue/Simplotel subject patterns first
  const subjectPatterns = [
    /#\s*([A-Z0-9][A-Z0-9_-]{4,28})/i,
    /\(((?:BK|MD|RM|CT|GH|AG)[A-Z0-9_-]{3,28})\)/i,
    /\((\d{5,20})\)/,
  ];
  for (const re of subjectPatterns) {
    const m = subject.match(re);
    if (m?.[1]) return m[1].trim();
  }
  const combined = `${subject}\n${bodyText.slice(0, 2000)}`;
  const patterns = [
    /(?:Booking\s*(?:Ref(?:erence)?|No\.?|ID)|Confirmation\s*(?:No\.?|ID)|Arrival\s*Code)\s*[:#-]?\s*([A-Z0-9_-]{5,28})/i,
    /\b(\d{4,6}_\d{4}-\d{2}-\d{2})\b/,
  ];
  for (const re of patterns) {
    const m = combined.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return '';
}

function sanitizeFilename(raw: string): string {
  const base = (raw || 'attachment.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'attachment.pdf';
}

export async function syncBookingEmailsNow(): Promise<{
  ok: boolean;
  fetched: number;
  saved: number;
  message: string;
}> {
  if (!isImapConfigured()) {
    return {
      ok: false,
      fetched: 0,
      saved: 0,
      message: 'IMAP is not configured yet. Add IMAP_USER and IMAP_PASS (or OAuth2 keys) in server .env.',
    };
  }
  if (isSyncing) {
    return { ok: true, fetched: 0, saved: 0, message: 'Sync already in progress.' };
  }

  isSyncing = true;
  let client: ImapFlow | null = null;
  let fetched = 0;
  let saved = 0;

  try {
    const authConfig = env.IMAP_OAUTH_REFRESH_TOKEN.trim()
      ? {
          user: env.IMAP_USER.trim(),
          accessToken: await fetchOAuthAccessToken(),
        }
      : {
          user: env.IMAP_USER.trim(),
          pass: env.IMAP_PASS.trim(),
        };

    client = new ImapFlow({
      host: env.IMAP_HOST.trim(),
      port: env.IMAP_PORT,
      secure: env.IMAP_SECURE,
      auth: authConfig,
      logger: false,
      socketTimeout: 30_000,
    });

    await client.connect();
    const lock = await client.getMailboxLock(env.IMAP_MAILBOX.trim() || 'INBOX');
    try {
      const mailboxStatus = client.mailbox;
      const total = mailboxStatus && typeof mailboxStatus === 'object' ? mailboxStatus.exists || 0 : 0;
      if (total === 0) {
        lastSyncAt = new Date().toISOString();
        lastSyncError = '';
        return { ok: true, fetched: 0, saved: 0, message: 'Inbox is empty.' };
      }

      // Fast server-side IMAP search strictly for ResAvenue & Simplotel senders
      const searchResult = await client.search(
        {
          or: [
            { from: 'resavenue.com' },
            { from: 'simplotel.com' },
            { from: 'simpotel' },
          ],
        },
        { uid: true },
      );
      const allUids = Array.isArray(searchResult) ? searchResult : [];
      if (allUids.length === 0) {
        lastSyncAt = new Date().toISOString();
        lastSyncError = '';
        return { ok: true, fetched: 0, saved: 0, message: 'No ResAvenue or Simplotel emails found.' };
      }

      // Inspect latest 160 matching messages by envelope first (ultra-fast, low RAM)
      const recentUids = allUids.slice(-160);
      const candidateUids: number[] = [];
      for await (const envMsg of client.fetch(recentUids, { uid: true, envelope: true }, { uid: true })) {
        fetched += 1;
        const fromEntry = envMsg.envelope?.from?.[0];
        const fromAddr = (fromEntry?.address || '').trim();
        const fromName = (fromEntry?.name || '').trim();
        const subject = (envMsg.envelope?.subject || '').trim();
        if (!isAllowedBookingSender(fromAddr, fromName)) continue;
        if (!isBookingLifecycleSubject(subject)) continue;
        candidateUids.push(envMsg.uid);
      }

      const attDir = getEmailAttachmentsDir();
      await fs.mkdir(attDir, { recursive: true });

      if (candidateUids.length > 0) {
        // Check already-stored UIDs first to avoid re-downloading big PDFs on every poll
        const existingRows = await prisma.bookingEmail.findMany({
          where: { uid: { in: candidateUids } },
          select: { uid: true },
        });
        const existingUidSet = new Set(existingRows.map((r) => r.uid).filter((u): u is number => u !== null));
        const newUids = candidateUids.filter((uid) => !existingUidSet.has(uid));

        if (newUids.length > 0) {
          for await (const msg of client.fetch(newUids, { uid: true, source: true }, { uid: true })) {
            if (!msg.source) continue;

            const parsed = await simpleParser(msg.source);
            const fromFirst = parsed.from?.value?.[0];
            const fromEmail = (fromFirst?.address || '').trim();
            const fromName = (fromFirst?.name || fromEmail || '').trim();
            const toField = parsed.to;
            const toEmail = Array.isArray(toField)
              ? toField.map((t) => t.text).join(', ')
              : toField?.text || '';
            const subject = (parsed.subject || '(No Subject)').trim();
            const bodyText = (parsed.text || '').trim();
            const bodyHtml = typeof parsed.html === 'string' ? parsed.html : '';
            const receivedAt = parsed.date ? new Date(parsed.date) : new Date();

            if (!isAllowedBookingSender(fromEmail, fromName) || !isBookingLifecycleSubject(subject)) {
              continue;
            }

            const messageId =
              (parsed.messageId || '').trim() ||
              `gen_${crypto
                .createHash('sha256')
                .update(`${fromEmail}|${subject}|${receivedAt.toISOString()}`)
                .digest('hex')
                .slice(0, 24)}`;

            const exists = await prisma.bookingEmail.findUnique({
              where: { messageId },
              select: { id: true },
            });
            if (exists) continue;

            const pdfAtts = (parsed.attachments || []).filter((att) => {
              const ct = (att.contentType || '').toLowerCase();
              const fn = (att.filename || '').toLowerCase();
              return ct === 'application/pdf' || fn.endsWith('.pdf');
            });

            const snippet = (bodyText || bodyHtml.replace(/<[^>]+>/g, ' '))
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 220);
            const bookingRef = extractBookingRef(subject, bodyText);

            const emailRow = await prisma.bookingEmail.create({
              data: {
                messageId,
                uid: msg.uid ?? null,
                fromName,
                fromEmail,
                toEmail,
                subject,
                snippet,
                bodyText,
                bodyHtml,
                bookingRef,
                receivedAt,
                hasPdf: pdfAtts.length > 0,
              },
            });

            for (const att of pdfAtts) {
              const safeName = sanitizeFilename(att.filename || 'booking.pdf');
              const storedName = `${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}_${safeName}`;
              const fullPath = path.join(attDir, storedName);
              await fs.writeFile(fullPath, att.content);
              await prisma.bookingEmailAttachment.create({
                data: {
                  emailId: emailRow.id,
                  filename: att.filename || 'booking.pdf',
                  contentType: att.contentType || 'application/pdf',
                  sizeBytes: att.content.length,
                  storagePath: storedName,
                },
              });
            }

            saved += 1;
          }
        }
      }
    } finally {
      lock.release();
    }

    lastSyncAt = new Date().toISOString();
    lastSyncError = '';
    if (saved > 0) {
      emitHotelEvent('booking-emails:updated', { saved, at: lastSyncAt });
    }
    return {
      ok: true,
      fetched,
      saved,
      message: saved > 0 ? `Fetched ${saved} new booking email(s).` : 'Inbox checked — no new booking emails.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'IMAP sync failed';
    lastSyncError = msg;
    logger.warn({ err: msg }, 'Booking email IMAP sync error');
    return { ok: false, fetched, saved, message: msg };
  } finally {
    isSyncing = false;
    if (client) {
      try {
        await client.logout();
      } catch {
        // ignore close error
      }
    }
  }
}

export function startBookingEmailPollingScheduler(): NodeJS.Timeout {
  // Initial gentle check shortly after boot (no-ops cleanly if IMAP not configured)
  setTimeout(() => {
    if (isImapConfigured()) {
      void syncBookingEmailsNow();
    }
  }, 15_000);

  return setInterval(() => {
    if (isImapConfigured()) {
      void syncBookingEmailsNow();
    }
  }, env.IMAP_POLL_INTERVAL_MS);
}
