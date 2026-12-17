import { z } from 'zod';

export const platformLoginSchema = z.object({
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1)
});

export const platformRefreshSchema = z.object({
  refreshToken: z.string().min(10)
});

export const registerSchoolSchema = z.object({
  schoolName: z.string().min(2).max(120),
  subdomain: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/i, 'Invalid subdomain format'),
  schoolEmail: z.string().email(),
  phone: z.string().max(25).optional().default(''),
  address: z.string().max(300).optional().default(''),
  planCode: z.string().optional().default('standard'),
  billingCycle: z.enum(['monthly', 'annual']).optional().default('monthly'),
  adminFirstName: z.string().min(1).max(60),
  adminLastName: z.string().max(60).optional().default(''),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8)
});

export const updateTenantSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(25).optional(),
  address: z.string().max(300).optional(),
  limitsSnapshot: z
    .object({
      maxStudents: z.number().int().positive().optional(),
      maxStaff: z.number().int().positive().optional(),
      maxStorageBytes: z.number().int().positive().optional()
    })
    .optional()
});

export const suspendTenantSchema = z.object({
  reason: z.string().min(3).max(300).optional().default('Suspended by platform administrator')
});

export const createPlanSchema = z.object({
  code: z.string().min(2).max(32).regex(/^[a-z0-9_-]+$/i),
  name: z.string().min(2).max(64),
  description: z.string().max(300).optional().default(''),
  monthlyPrice: z.number().min(0),
  annualPrice: z.number().min(0),
  currency: z.string().min(3).max(5).optional().default('INR'),
  maxStudents: z.number().int().positive(),
  maxStaff: z.number().int().positive(),
  storageAllowanceBytes: z.number().int().positive(),
  trialDays: z.number().int().min(0).optional().default(14),
  enabledModules: z.array(z.string()).default([]),
  featureFlags: z.record(z.any()).optional().default({}),
  isActive: z.boolean().optional().default(true)
});

export const updatePlanSchema = createPlanSchema.partial().omit({ code: true });

export const changeSubscriptionPlanSchema = z.object({
  planCode: z.string().min(2),
  billingCycle: z.enum(['monthly', 'annual']).optional().default('monthly')
});

export const renewSubscriptionSchema = z.object({
  billingCycle: z.enum(['monthly', 'annual']).optional(),
  extendDays: z.number().int().min(1).max(365).optional(),
  gracePeriodDays: z.number().int().min(1).max(60).optional()
});

export const createPlatformPaymentSchema = z.object({
  tenantId: z.string().min(12),
  subscriptionId: z.string().min(12),
  amount: z.number().min(0),
  currency: z.string().optional().default('INR'),
  paymentMethod: z.enum(['card', 'upi', 'bank_transfer', 'manual', 'gateway']).default('manual'),
  transactionRef: z.string().optional().default(''),
  notes: z.string().optional().default('')
});
