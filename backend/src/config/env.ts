import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_URL: z.string().default('http://localhost:4000'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  ALLOWED_ORIGINS: z.string().default(''),
  DATABASE_URL: z
    .string()
    .default('postgresql://hms_user:hms_password@localhost:5432/hospitality_hms?schema=public'),
  DIRECT_URL: z.string().default(''),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-key-change-in-production-64chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-key-change-in-production-64chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  RECEPTION_DESKTOP_KEY: z.string().default('hotmag_reception_2026'),
  WHATSAPP_VERIFY_TOKEN: z.string().default('hotmag_wa_verify_2026'),
  BUSINESS_ID: z.string().default(''),
  UPLOADS_DIR: z.string().default(''),
  // ResAvenue Channel Manager (env-driven; takes precedence over DB config when set)
  RESAVENUE_HOTEL_CODE: z.string().default(''),
  RESAVENUE_USERNAME: z.string().default(''),
  RESAVENUE_PASSWORD: z.string().default(''),
  RESAVENUE_ARI_PUSH_URL: z.string().default(''),
  RESAVENUE_RATE_PUSH_URL: z.string().default(''),
  RESAVENUE_OUTBOUND_AUTH_HEADER: z.string().default(''),
  // Free Hotmail/Outlook/Gmail IMAP Booking Email Reader
  IMAP_HOST: z.string().default('outlook.office365.com'),
  IMAP_PORT: z.coerce.number().int().positive().default(993),
  IMAP_SECURE: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  IMAP_USER: z.string().default(''),
  IMAP_PASS: z.string().default(''),
  IMAP_OAUTH_CLIENT_ID: z.string().default(''),
  IMAP_OAUTH_CLIENT_SECRET: z.string().default(''),
  IMAP_OAUTH_REFRESH_TOKEN: z.string().default(''),
  IMAP_OAUTH_TOKEN_URL: z
    .string()
    .default('https://login.microsoftonline.com/consumers/oauth2/v2.0/token'),
  IMAP_MAILBOX: z.string().default('INBOX'),
  IMAP_FILTER_KEYWORDS: z
    .string()
    .default('booking,reservation,resavenue,voucher,simplotel,makemytrip,goibibo,agoda,booking.com,oyo,airbnb,confirmation'),
  IMAP_POLL_INTERVAL_MS: z.coerce.number().int().min(30_000).default(120_000),
});

const parsed = envSchema.parse(process.env);

if (parsed.NODE_ENV === 'production') {
  if (
    parsed.JWT_ACCESS_SECRET.startsWith('dev-') ||
    parsed.JWT_REFRESH_SECRET.startsWith('dev-') ||
    parsed.JWT_ACCESS_SECRET.length < 32 ||
    parsed.JWT_REFRESH_SECRET.length < 32
  ) {
    throw new Error(
      'SECURITY ERROR: Strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (min 32 chars) are required in production.',
    );
  }
}

export const env = parsed;

export function getAllowedOrigins(): string[] {
  const list = [env.FRONTEND_URL, ...env.ALLOWED_ORIGINS.split(',')]
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return Array.from(new Set(list));
}
