import { Router } from 'express';
import { requirePlatformRealm } from '../../middleware/resolveTenant.js';
import { authenticatePlatform } from '../../middleware/authenticate.js';
import { authorizePlatformRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import {
  changeSubscriptionPlanSchema,
  createPlanSchema,
  createPlatformPaymentSchema,
  platformLoginSchema,
  platformRefreshSchema,
  registerSchoolSchema,
  renewSubscriptionSchema,
  suspendTenantSchema,
  updatePlanSchema,
  updateTenantSchema
} from './platform.validation.js';
import * as controller from './platform.controller.js';

const router = Router();

router.use(requirePlatformRealm);

// Platform Auth
router.post('/auth/login', validate({ body: platformLoginSchema }), controller.login);
router.post('/auth/refresh', validate({ body: platformRefreshSchema }), controller.refresh);

router.use(authenticatePlatform);

router.post('/auth/logout', controller.logout);
router.get('/auth/me', controller.me);

// Dashboard & Read Views (super_admin & platform_support)
router.get('/dashboard/stats', controller.dashboardStats);
router.get('/tenants', controller.listTenants);
router.get('/tenants/:id', controller.getTenant);
router.get('/plans', controller.listPlans);
router.get('/subscriptions', controller.listSubscriptions);
router.get('/payments', controller.listPayments);
router.get('/audit-logs', controller.listAuditLogs);
router.get('/settings', controller.getSettings);

// Mutating Operations (super_admin only)
router.use(authorizePlatformRole('super_admin'));

router.post('/tenants', validate({ body: registerSchoolSchema }), controller.createTenant);
router.patch('/tenants/:id', validate({ body: updateTenantSchema }), controller.updateTenant);
router.post('/tenants/:id/activate', controller.activateTenant);
router.post('/tenants/:id/suspend', validate({ body: suspendTenantSchema }), controller.suspendTenant);

router.post('/plans', validate({ body: createPlanSchema }), controller.createPlan);
router.patch('/plans/:id', validate({ body: updatePlanSchema }), controller.updatePlan);

router.post(
  '/subscriptions/:tenantId/change-plan',
  validate({ body: changeSubscriptionPlanSchema }),
  controller.changePlan
);
router.post(
  '/subscriptions/:tenantId/renew',
  validate({ body: renewSubscriptionSchema }),
  controller.renewSubscription
);
router.post('/subscriptions/:tenantId/cancel', controller.cancelSubscription);

router.post('/payments', validate({ body: createPlatformPaymentSchema }), controller.createPayment);
router.put('/settings', controller.upsertSetting);

export default router;
