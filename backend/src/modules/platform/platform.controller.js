import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { Tenant } from '../tenants/tenant.model.js';
import { SubscriptionPlan } from '../subscriptions/subscriptionPlan.model.js';
import { Subscription } from '../subscriptions/subscription.model.js';
import { PlatformPayment } from '../subscriptions/platformPayment.model.js';
import { provisionSchoolTenant } from '../tenants/onboarding.service.js';
import { notFound } from '../../utils/AppError.js';
import * as platformService from './platform.service.js';

export const login = asyncHandler(async (req, res) => {
  const data = await platformService.loginPlatformUser({
    email: req.body.email,
    password: req.body.password,
    req
  });
  return sendSuccess(res, { message: 'Platform login successful', data });
});

export const refresh = asyncHandler(async (req, res) => {
  const data = await platformService.rotatePlatformRefreshToken({
    rawRefreshToken: req.body.refreshToken,
    req
  });
  return sendSuccess(res, { message: 'Platform token refreshed', data });
});

export const logout = asyncHandler(async (req, res) => {
  await platformService.logoutPlatformUser({
    rawRefreshToken: req.body?.refreshToken,
    platformUser: req.platformUser,
    req
  });
  return sendSuccess(res, { message: 'Logged out' });
});

export const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    data: {
      id: req.platformUser._id,
      name: req.platformUser.name,
      email: req.platformUser.email,
      role: req.platformUser.role
    }
  });
});

export const dashboardStats = asyncHandler(async (_req, res) => {
  const stats = await platformService.getPlatformDashboardStats();
  return sendSuccess(res, { data: stats });
});

export const listTenants = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const result = await platformService.listTenants({
    page,
    limit,
    status: req.query.status,
    search: req.query.search
  });
  return sendSuccess(res, { data: result.items, meta: result.meta });
});

export const createTenant = asyncHandler(async (req, res) => {
  const provisioned = await provisionSchoolTenant({
    ...req.body,
    actorPlatformUserId: req.platformUser._id,
    req
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'School created and onboarded successfully',
    data: provisioned
  });
});

export const getTenant = asyncHandler(async (req, res) => {
  const details = await platformService.getTenantDetails(req.params.id);
  return sendSuccess(res, { data: details });
});

export const updateTenant = asyncHandler(async (req, res) => {
  const updated = await Tenant.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!updated) throw notFound('School not found');
  return sendSuccess(res, { message: 'School updated', data: updated });
});

export const activateTenant = asyncHandler(async (req, res) => {
  const tenant = await platformService.setTenantStatus({
    id: req.params.id,
    status: 'active',
    actorId: req.platformUser._id,
    req
  });
  return sendSuccess(res, { message: 'School activated', data: tenant });
});

export const suspendTenant = asyncHandler(async (req, res) => {
  const tenant = await platformService.setTenantStatus({
    id: req.params.id,
    status: 'suspended',
    reason: req.body.reason,
    actorId: req.platformUser._id,
    req
  });
  return sendSuccess(res, { message: 'School suspended', data: tenant });
});

export const listPlans = asyncHandler(async (_req, res) => {
  const plans = await SubscriptionPlan.find().sort({ sortOrder: 1 }).lean();
  return sendSuccess(res, { data: plans });
});

export const createPlan = asyncHandler(async (req, res) => {
  const plan = await platformService.createSubscriptionPlan(req.body, req.platformUser._id, req);
  return sendSuccess(res, { statusCode: 201, message: 'Plan created', data: plan });
});

export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await platformService.updateSubscriptionPlan(req.params.id, req.body, req.platformUser._id, req);
  return sendSuccess(res, { message: 'Plan updated', data: plan });
});

export const listSubscriptions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [items, total] = await Promise.all([
    Subscription.find(filter)
      .populate('tenantId', 'name subdomain status')
      .populate('planId', 'name code monthlyPrice annualPrice')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Subscription.countDocuments(filter)
  ]);
  return sendSuccess(res, {
    data: items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  });
});

export const changePlan = asyncHandler(async (req, res) => {
  const result = await platformService.changeTenantPlan({
    tenantId: req.params.tenantId,
    planCode: req.body.planCode,
    billingCycle: req.body.billingCycle,
    actorId: req.platformUser._id,
    req
  });
  return sendSuccess(res, { message: 'Subscription plan updated', data: result });
});

export const renewSubscription = asyncHandler(async (req, res) => {
  const sub = await platformService.renewTenantSubscription({
    tenantId: req.params.tenantId,
    ...req.body,
    actorId: req.platformUser._id,
    req
  });
  return sendSuccess(res, { message: 'Subscription renewed', data: sub });
});

export const cancelSubscription = asyncHandler(async (req, res) => {
  const sub = await Subscription.findOneAndUpdate(
    { tenantId: req.params.tenantId, status: { $in: ['active', 'trialing', 'grace_period'] } },
    { $set: { status: 'cancelled', autoRenew: false } },
    { new: true }
  );
  if (!sub) throw notFound('Active subscription not found');
  return sendSuccess(res, { message: 'Subscription cancelled', data: sub });
});

export const listPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const [items, total] = await Promise.all([
    PlatformPayment.find()
      .populate('tenantId', 'name subdomain')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PlatformPayment.countDocuments()
  ]);
  return sendSuccess(res, {
    data: items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
  });
});

export const createPayment = asyncHandler(async (req, res) => {
  const payment = await platformService.recordPlatformPayment(req.body, req.platformUser._id, req);
  return sendSuccess(res, { statusCode: 201, message: 'Platform payment recorded', data: payment });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit } = parsePagination(req.query);
  const result = await platformService.listPlatformAuditLogs({ page, limit });
  return sendSuccess(res, { data: result.items, meta: result.meta });
});

export const getSettings = asyncHandler(async (_req, res) => {
  const settings = await platformService.getPlatformSettings();
  return sendSuccess(res, { data: settings });
});

export const upsertSetting = asyncHandler(async (req, res) => {
  const setting = await platformService.upsertPlatformSetting({
    key: req.body.key,
    value: req.body.value,
    category: req.body.category,
    actorId: req.platformUser._id
  });
  return sendSuccess(res, { message: 'Platform setting saved', data: setting });
});
