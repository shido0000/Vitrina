import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  BASE_URL: z.string().default('http://localhost:3000'),
  CORS_ORIGIN: z.string().optional().default(''),
  ADMIN_EMAILS: z.string().optional().default(''),
  ADMIN_USERNAME: z.string().optional().default(''),
  ADMIN_PASSWORD: z.string().optional().default(''),

  S3_ENDPOINT: z.string().optional().default(''),
  S3_REGION: z.string().optional().default('us-east-1'),
  S3_ACCESS_KEY: z.string().optional().default(''),
  S3_SECRET_KEY: z.string().optional().default(''),
  S3_BUCKET: z.string().optional().default('marketplace'),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v === 'true'),

  PAYPAL_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYPAL_CLIENT_ID: z.string().optional().default(''),
  PAYPAL_SECRET: z.string().optional().default(''),
  PAYPAL_WEBHOOK_ID: z.string().optional().default(''),

  DEFAULT_CURRENCY: z.string().default('USD'),
  MANUAL_PAYMENT_INSTRUCTIONS: z
    .string()
    .default(
      'Transferir a:\nZelle: pagos@ejemplo.com (Titular: Vitrina Studio)\nUSDT (TRC20): Configurar en variables de entorno\nSube tu comprobante desde Mis solicitudes.',
    ),

  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('marketplace@example.com'),

  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_OWNER_CHAT_ID: z.string().optional().default(''),

  VAPID_PUBLIC: z.string().optional().default(''),
  VAPID_PRIVATE: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().optional().default('mailto:owner@example.com'),
});

export const env = envSchema.parse(process.env);

export const adminEmailSet = new Set(
  env.ADMIN_EMAILS.split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

export const isS3Configured = Boolean(
  env.S3_ENDPOINT && env.S3_ACCESS_KEY && env.S3_SECRET_KEY && env.S3_BUCKET,
);

export const isPayPalConfigured = Boolean(
  env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET,
);

export const isVapidConfigured = Boolean(env.VAPID_PUBLIC && env.VAPID_PRIVATE);
