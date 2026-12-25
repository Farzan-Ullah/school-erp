import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { PlatformUser } from './platformUser.model.js';
import { PlatformSetting } from './platformSetting.model.js';
import { PlatformAuditLog } from './platformAuditLog.model.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { Tenant } from '../tenants/tenant.model.js';
import { SubscriptionPlan } from '../subscriptions/subscriptionPlan.model.js';
import { Subscription } from '../subscriptions/subscription.model.js';
import { PlatformPayment } from '../subscriptions/platformPayment.model.js';
import { User } from '../users/user.model.js';
import { SchoolMembership } from '../users/schoolMembership.model.js';
import { Student } from '../students/student.model.js';
import { Employee } from '../employees/employee.model.js';
import { File } from '../files/file.model.js';
import { generateOpaqueToken, sha256, verifyPassword } from '../../utils/crypto.js';
import { conflict, notFound, unauthorized } from '../../utils/AppError.js';
import { recordPlatformAudit } from '../../services/audit.service.js';

function signPlatformAccessToken(platformUser) {
  return jwt.sign(
    {
      sub: String(platformUser._id),
      realm: 'platform',
      role: platformUser.role,
      tokenVersion: platformUser.tokenVersion
    },
    env.PLATFORM_JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

async function issuePlatformTokenPair(platformUser, familyId = crypto.randomUUID(), req = null) {
  const accessToken = signPlatformAccessToken(platformUser);
  const rawRefresh = generateOpaqueToken(40);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId: platformUser._id,
    userModel: 'PlatformUser',
    tenantId: null,
    tokenHash: sha256(rawRefresh),
    familyId,
    expiresAt,
    ipAddress: req?.ip || '',
    userAgent: req?.headers?.['user-agent'] || ''
  });

  return { accessToken, refreshToken: rawRefresh, expiresAt };
}

export async function loginPlatformUser({ email, password, req }) {
  const user = await PlatformUser.findOne({ email });
  if (!user || !user.isActive) {
    throw unauthorized('Invalid platform credentials');
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw unauthorized('Invalid platform credentials');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issuePlatformTokenPair(user, crypto.randomUUID(), req);
  await recordPlatformAudit({
    actorId: user._id,
    action: 'platform_login',
    targetType: 'PlatformUser',
    targetId: user._id,
    req
  });

  return {
    ...tokens,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
}

export async function rotatePlatformRefreshToken({ rawRefreshToken, req }) {
  const tokenHash = sha256(rawRefreshToken);
  const existing = await RefreshToken.findOne({ tokenHash, userModel: 'PlatformUser' });
  if (!existing) {
    throw unauthorized('Invalid platform refresh token');
  }
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw unauthorized('Refresh token reuse detected. Session revoked.', 'TOKEN_REUSE_DETECTED');
  }
  if (existing.expiresAt <= new Date()) {
    throw unauthorized('Refresh token expired');
  }

  const user = await PlatformUser.findById(existing.userId);
  if (!user || !user.isActive) {
    throw unauthorized('Platform user inactive');
  }

  const newTokens = await issuePlatformTokenPair(user, existing.familyId, req);
  existing.revokedAt = new Date();
  existing.replacedByTokenHash = sha256(newTokens.refreshToken);
  await existing.save();

  return newTokens;
}

export async function logoutPlatformUser({ rawRefreshToken, platformUser, req }) {
  if (rawRefreshToken) {
    const tokenHash = sha256(rawRefreshToken);
    const existing = await RefreshToken.findOne({ tokenHash, userModel: 'PlatformUser' });
    if (existing) {
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
  }
  if (platformUser) {
    await recordPlatformAudit({
      actorId: platformUser._id,
      action: 'platform_logout',
      targetType: 'PlatformUser',
      targetId: platformUser._id,
      req
    });
  }
}

export async function getPlatformDashboardStats() {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    totalSchools,
    activeSchools,
    trialSchools,
    suspendedSchools,
    totalUsers,
    totalStudents,
    totalTeachers,
    activeSubscriptions,
    expiringSubscriptions,
    paidRevenueAgg,
    mrrAgg,
    storageAgg,
    recentTenants
  ] = await Promise.all([
    Tenant.countDocuments(),
    Tenant.countDocuments({ status: 'active' }),
    Tenant.countDocuments({ status: 'trial' }),
    Tenant.countDocuments({ status: { $in: ['suspended', 'deactivated'] } }),
    User.countDocuments(),
    Student.countDocuments({ isDeleted: false }, { bypassTenantScope: true }),
    Employee.countDocuments({ isDeleted: false, staffType: 'teaching' }, { bypassTenantScope: true }),
    Subscription.countDocuments({ status: { $in: ['active', 'trialing'] } }),
    Subscription.countDocuments({
      status: { $in: ['active', 'trialing'] },
      endDate: { $gte: now, $lte: in7Days }
    }),
    PlatformPayment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    Subscription.aggregate([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: null,
          mrr: {
            $sum: {
              $cond: [{ $eq: ['$billingCycle', 'annual'] }, { $divide: ['$amount', 12] }, '$amount']
            }
          }
        }
      }
    ]),
    File.aggregate([{ $group: { _id: null, total: { $sum: '$sizeBytes' } } }], {
      bypassTenantScope: true
    }),
    Tenant.find().sort({ createdAt: -1 }).limit(5).lean()
  ]);

  return {
    totalSchools,
    activeSchools,
    trialSchools,
    suspendedSchools,
    totalUsers,
    totalStudents,
    totalTeachers,
    activeSubscriptions,
    expiringSubscriptions,
    monthlyRecurringRevenue: Math.round(mrrAgg[0]?.mrr || 0),
    totalPlatformRevenue: paidRevenueAgg[0]?.total || 0,
    storageConsumptionBytes: storageAgg[0]?.total || 0,
    recentTenants
  };
}

export async function listTenants({ page = 1, limit = 20, status, search }) {
  const filter = {};
  if (status) filter.status = status;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { subdomain: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Tenant.find(filter)
      .populate({
        path: 'currentSubscriptionId',
        populate: { path: 'planId', select: 'name code monthlyPrice annualPrice currency' }
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Tenant.countDocuments(filter)
  ]);

  const tenantIds = items.map((t) => t._id);
  const [studentCounts, staffCounts] =
    tenantIds.length > 0
      ? await Promise.all([
          Student.aggregate([
            { $match: { tenantId: { $in: tenantIds }, isDeleted: false } },
            { $group: { _id: '$tenantId', count: { $sum: 1 } } }
          ]),
          Employee.aggregate([
            { $match: { tenantId: { $in: tenantIds }, isDeleted: false } },
            { $group: { _id: '$tenantId', count: { $sum: 1 } } }
          ])
        ])
      : [[], []];

  const studentMap = new Map(studentCounts.map((s) => [String(s._id), s.count]));
  const staffMap = new Map(staffCounts.map((s) => [String(s._id), s.count]));

  const enrichedItems = items.map((t) => ({
    ...t,
    usage: {
      studentCount: studentMap.get(String(t._id)) || 0,
      staffCount: staffMap.get(String(t._id)) || 0
    }
  }));

  return {
    items: enrichedItems,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

export async function getTenantDetails(id) {
  const tenant = await Tenant.findById(id)
    .populate({ path: 'currentSubscriptionId', populate: { path: 'planId' } })
    .lean();
  if (!tenant) throw notFound('School not found');

  const [memberCount, studentCount, staffCount, storageAgg, subscriptions, payments] = await Promise.all([
    SchoolMembership.countDocuments({ tenantId: tenant._id, status: 'active' }),
    Student.countDocuments({ tenantId: tenant._id, isDeleted: false }, { bypassTenantScope: true }),
    Employee.countDocuments({ tenantId: tenant._id, isDeleted: false }, { bypassTenantScope: true }),
    File.aggregate([
      { $match: { tenantId: tenant._id } },
      { $group: { _id: null, total: { $sum: '$sizeBytes' } } }
    ]),
    Subscription.find({ tenantId: tenant._id }).populate('planId', 'name code').sort({ createdAt: -1 }).lean(),
    PlatformPayment.find({ tenantId: tenant._id }).sort({ createdAt: -1 }).limit(20).lean()
  ]);

  return {
    tenant,
    usage: {
      memberCount,
      studentCount,
      staffCount,
      storageUsedBytes: storageAgg[0]?.total || 0
    },
    subscriptions,
    payments
  };
}

export async function setTenantStatus({ id, status, reason = '', actorId, req }) {
  const tenant = await Tenant.findByIdAndUpdate(
    id,
    { $set: { status, suspensionReason: status === 'suspended' ? reason : '' } },
    { new: true }
  );
  if (!tenant) throw notFound('School not found');

  await recordPlatformAudit({
    actorId,
    action: `tenant_${status}`,
    targetType: 'Tenant',
    targetId: tenant._id,
    tenantId: tenant._id,
    metadata: { reason },
    req
  });

  return tenant;
}

export async function createSubscriptionPlan(data, actorId, req) {
  const existing = await SubscriptionPlan.findOne({ code: data.code.toLowerCase() }).lean();
  if (existing) throw conflict(`Plan code "${data.code}" already exists`);

  const plan = await SubscriptionPlan.create({ ...data, code: data.code.toLowerCase() });
  await recordPlatformAudit({
    actorId,
    action: 'plan_created',
    targetType: 'SubscriptionPlan',
    targetId: plan._id,
    metadata: { code: plan.code },
    req
  });
  return plan;
}

export async function updateSubscriptionPlan(id, data, actorId, req) {
  const plan = await SubscriptionPlan.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
  if (!plan) throw notFound('Subscription plan not found');

  await recordPlatformAudit({
    actorId,
    action: 'plan_updated',
    targetType: 'SubscriptionPlan',
    targetId: plan._id,
    metadata: data,
    req
  });
  return plan;
}

export async function changeTenantPlan({ tenantId, planCode, billingCycle, actorId, req }) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw notFound('School not found');

  const plan = await SubscriptionPlan.findOne({ code: planCode.toLowerCase(), isActive: true });
  if (!plan) throw notFound('Subscription plan not found');

  const now = new Date();
  const cycleDays = billingCycle === 'annual' ? 365 : 30;
  const endDate = new Date(now.getTime() + cycleDays * 24 * 60 * 60 * 1000);

  await Subscription.updateMany(
    { tenantId: tenant._id, status: { $in: ['trialing', 'active', 'grace_period'] } },
    { $set: { status: 'cancelled' } }
  );

  const sub = await Subscription.create({
    tenantId: tenant._id,
    planId: plan._id,
    billingCycle,
    status: 'active',
    startDate: now,
    endDate,
    amount: billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice,
    currency: plan.currency
  });

  tenant.currentSubscriptionId = sub._id;
  tenant.status = 'active';
  tenant.limitsSnapshot = {
    maxStudents: plan.maxStudents,
    maxStaff: plan.maxStaff,
    maxStorageBytes: plan.storageAllowanceBytes
  };
  await tenant.save();

  await recordPlatformAudit({
    actorId,
    action: 'subscription_plan_changed',
    targetType: 'Subscription',
    targetId: sub._id,
    tenantId: tenant._id,
    metadata: { planCode: plan.code, billingCycle },
    req
  });

  return { tenant, subscription: sub };
}

export async function renewTenantSubscription({ tenantId, billingCycle, extendDays, gracePeriodDays, actorId, req }) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw notFound('School not found');

  const sub = await Subscription.findById(tenant.currentSubscriptionId).populate('planId');
  if (!sub) throw notFound('No active subscription found for this school');

  const now = new Date();
  const baseDate = sub.endDate > now ? sub.endDate : now;

  if (gracePeriodDays) {
    sub.status = 'grace_period';
    sub.gracePeriodEndsAt = new Date(now.getTime() + gracePeriodDays * 86400000);
  } else {
    const cycle = billingCycle || sub.billingCycle;
    const days = extendDays || (cycle === 'annual' ? 365 : 30);
    sub.billingCycle = cycle;
    sub.endDate = new Date(baseDate.getTime() + days * 86400000);
    sub.status = 'active';
    sub.gracePeriodEndsAt = null;
    if (sub.planId) {
      sub.amount = cycle === 'annual' ? sub.planId.annualPrice : sub.planId.monthlyPrice;
    }
    if (tenant.status === 'suspended' || tenant.status === 'trial') {
      tenant.status = 'active';
      await tenant.save();
    }
  }

  await sub.save();

  await recordPlatformAudit({
    actorId,
    action: 'subscription_renewed',
    targetType: 'Subscription',
    targetId: sub._id,
    tenantId: tenant._id,
    metadata: { status: sub.status, endDate: sub.endDate },
    req
  });

  return sub;
}

export async function recordPlatformPayment(data, actorId, req) {
  const invoiceNumber = `SAAS-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const payment = await PlatformPayment.create({
    ...data,
    invoiceNumber,
    status: 'paid',
    paidAt: new Date()
  });

  await recordPlatformAudit({
    actorId,
    action: 'platform_payment_recorded',
    targetType: 'PlatformPayment',
    targetId: payment._id,
    tenantId: data.tenantId,
    metadata: { invoiceNumber, amount: data.amount },
    req
  });

  return payment;
}

export async function listPlatformAuditLogs({ page = 1, limit = 30 }) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    PlatformAuditLog.find()
      .populate('actorId', 'name email role')
      .populate('tenantId', 'name subdomain')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PlatformAuditLog.countDocuments()
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  };
}

export async function getPlatformSettings() {
  return PlatformSetting.find().lean();
}

export async function upsertPlatformSetting({ key, value, category = 'general', actorId }) {
  return PlatformSetting.findOneAndUpdate(
    { key },
    { $set: { value, category, updatedBy: actorId } },
    { upsert: true, new: true }
  );
}
