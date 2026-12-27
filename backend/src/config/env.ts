import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_URL: z.string().default('http://localhost:4000'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .default('postgresql://hms_user:hms_password@localhost:5432/hospitality_hms?schema=public'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-key-change-in-production-64chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-key-change-in-production-64chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  RECEPTION_DESKTOP_KEY: z.string().default('hotmag_reception_2026'),
  WHATSAPP_VERIFY_TOKEN: z.string().default('hotmag_wa_verify_2026'),
});

export const env = envSchema.parse(process.env);
