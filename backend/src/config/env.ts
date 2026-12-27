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
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  CLOUDINARY_FOLDER: z.string().default('motel-divine'),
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
