import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_NAME: z.string().min(1).default('YourSchoolERP'),
  TRUSTED_BASE_DOMAINS: z
    .string()
    .min(1)
    .default('localhost,127.0.0.1,yourschoolerp.com')
    .transform((v) => {
      const list = v
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);
      if (process.env.RENDER_EXTERNAL_HOSTNAME) {
        list.push(process.env.RENDER_EXTERNAL_HOSTNAME.trim().toLowerCase());
      }
      if (process.env.RAILWAY_PUBLIC_DOMAIN) {
        list.push(process.env.RAILWAY_PUBLIC_DOMAIN.trim().toLowerCase());
      }
      return Array.from(new Set(list));
    }),
  AUTO_INDEX: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  ADMIN_SUBDOMAIN: z.string().min(1).default('admin').transform((v) => v.toLowerCase()),
  API_SUBDOMAIN: z.string().min(1).default('api').transform((v) => v.toLowerCase()),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/sms_saas_dev'),
  REDIS_URL: z.string().optional().default('redis://127.0.0.1:6379'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  PLATFORM_JWT_ACCESS_SECRET: z.string().min(32),
  PLATFORM_JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://admin.localhost:5173,http://*.localhost:5173')
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    ),
  SWAGGER_ENABLED: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
  SEED_SUPER_ADMIN_EMAIL: z.string().email().optional().default('superadmin@yourschoolerp.com'),
  SEED_SUPER_ADMIN_PASSWORD: z.string().min(8).optional().default('SuperAdmin@123456'),
  SEED_SUPER_ADMIN_NAME: z.string().optional().default('Platform Super Admin')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
