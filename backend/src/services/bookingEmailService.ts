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

function matchesBookingKeywords(subject: string, fromText: string, bodyText: string): boolean {
  const raw = env.IMAP_FILTER_KEYWORDS.trim();
  if (!raw || raw === '*') return true;
  const keywords = raw
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (keywords.length === 0) return true;
  const hay = `${subject} ${fromText} ${bodyText.slice(0, 1200)}`.toLowerCase();
  return keywords.some((kw) => hay.includes(kw));
}

function extractBookingRef(subject: string, bodyText: string): string {
  const combined = `${subject}\n${bodyText.slice(0, 2000)}`;
  const patterns = [
    /(?:Booking\s*(?:Ref(?:erence)?|No\.?|ID)|Confirmation\s*(?:No\.?|ID)|Arrival\s*Code)\s*[:#-]?\s*([A-Z0-9_-]{5,24})/i,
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

      // Fetch latest 60 messages by sequence range (fast, safe, low RAM on free VPS)
      const startSeq = Math.max(1, total - 59);
      const range = `${startSeq}:*`;
      const attDir = getEmailAttachmentsDir();
      await fs.mkdir(attDir, { recursive: true });

      for await (const msg of client.fetch(range, { uid: true, source: true })) {
        fetched += 1;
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

        if (!matchesBookingKeywords(subject, `${fromName} ${fromEmail}`, bodyText)) {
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
