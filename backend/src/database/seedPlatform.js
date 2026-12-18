import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { Permission } from '../modules/roles/permission.model.js';
import { ALL_PERMISSIONS } from '../modules/roles/permissionCatalog.js';
import { SubscriptionPlan } from '../modules/subscriptions/subscriptionPlan.model.js';
import { Subscription } from '../modules/subscriptions/subscription.model.js';
import { Tenant } from '../modules/tenants/tenant.model.js';
import { PlatformUser } from '../modules/platform/platformUser.model.js';
import { hashPassword } from '../utils/crypto.js';

export const ALL_MODULE_KEYS = [
  'students',
  'academics',
  'attendance',
  'biometrics',
  'fees',
  'accounts',
  'inventory',
  'transport',
  'admissions',
  'examinations',
  'homework',
  'reports',
  'parent_portal'
];

const DEFAULT_PLANS = [
  {
    code: 'standard',
    name: 'Standard',
    description: 'All-in-one School ERP plan with all modules and features unlocked',
    monthlyPrice: 2999,
    annualPrice: 29990,
    currency: 'INR',
    maxStudents: 2000,
    maxStaff: 200,
    storageAllowanceBytes: 25 * 1024 * 1024 * 1024,
    trialDays: 14,
    enabledModules: ALL_MODULE_KEYS,
    featureFlags: {
      biometricSync: true,
      bulkImport: true,
      whatsappNotifications: true,
      customDomain: true
    },
    isActive: true,
    sortOrder: 1
  }
];

export async function seedPlatformData() {
  if (ALL_PERMISSIONS.length > 0) {
    await Permission.bulkWrite(
      ALL_PERMISSIONS.map((perm) => ({
        updateOne: {
          filter: { code: perm.code },
          update: { $set: perm },
          upsert: true
        }
      })),
      { ordered: false }
    );
  }

  if (DEFAULT_PLANS.length > 0) {
    await SubscriptionPlan.bulkWrite(
      DEFAULT_PLANS.map((plan) => ({
        updateOne: {
          filter: { code: plan.code },
          update: { $set: plan },
          upsert: true
        }
      })),
      { ordered: false }
    );
  }

  const standardPlan = await SubscriptionPlan.findOne({ code: 'standard' }).lean();
  const retiredCodes = ['starter', 'professional', 'enterprise'];
  const retiredPlans = await SubscriptionPlan.find({ code: { $in: retiredCodes } }).lean();
  if (standardPlan && retiredPlans.length > 0) {
    const retiredIds = retiredPlans.map((p) => p._id);
    const affectedSubs = await Subscription.find({ planId: { $in: retiredIds } }).lean();
    if (affectedSubs.length > 0) {
      await Subscription.updateMany(
        { planId: { $in: retiredIds } },
        { $set: { planId: standardPlan._id, amount: standardPlan.monthlyPrice } }
      );
      const affectedTenantIds = affectedSubs.map((s) => s.tenantId);
      await Tenant.updateMany(
        { _id: { $in: affectedTenantIds } },
        {
          $set: {
            limitsSnapshot: {
              maxStudents: standardPlan.maxStudents,
              maxStaff: standardPlan.maxStaff,
              maxStorageBytes: standardPlan.storageAllowanceBytes
            }
          }
        }
      );
    }
    await SubscriptionPlan.deleteMany({ _id: { $in: retiredIds } });
  }

  const existingAdmin = await PlatformUser.findOne({ email: env.SEED_SUPER_ADMIN_EMAIL.toLowerCase() });
  if (!existingAdmin) {
    const passwordHash = await hashPassword(env.SEED_SUPER_ADMIN_PASSWORD);
    await PlatformUser.create({
      name: env.SEED_SUPER_ADMIN_NAME,
      email: env.SEED_SUPER_ADMIN_EMAIL.toLowerCase(),
      passwordHash,
      role: 'super_admin',
      isActive: true
    });
    logger.info({ email: env.SEED_SUPER_ADMIN_EMAIL }, 'Seeded initial Super Admin');
  }
}

const isDirectRun = process.argv[1] && process.argv[1].endsWith('seedPlatform.js');
if (isDirectRun) {
  connectDatabase()
    .then(() => seedPlatformData())
    .then(() => {
      logger.info('Platform seed completed');
      return disconnectDatabase();
    })
    .catch((err) => {
      logger.error({ err }, 'Platform seed failed');
      process.exit(1);
    });
}
