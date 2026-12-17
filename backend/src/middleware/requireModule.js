import { Subscription } from '../modules/subscriptions/subscription.model.js';
import { forbidden } from '../utils/AppError.js';

export function requireModule(moduleKey) {
  return async function checkSubscriptionModule(req, _res, next) {
    try {
      if (!req.tenant) {
        return next(forbidden('Tenant context required', 'TENANT_CONTEXT_REQUIRED'));
      }

      if (!req.tenant.currentSubscriptionId) {
        return next();
      }

      const sub = await Subscription.findById(req.tenant.currentSubscriptionId)
        .populate('planId')
        .lean();

      if (!sub) {
        return next(forbidden('No active subscription found', 'SUBSCRIPTION_INACTIVE'));
      }

      const allowedStatuses = new Set(['trialing', 'active', 'grace_period']);
      if (!allowedStatuses.has(sub.status)) {
        return next(
          forbidden(
            `Subscription is ${sub.status}. Please renew your plan to continue.`,
            'SUBSCRIPTION_INACTIVE'
          )
        );
      }

      const now = new Date();
      if (sub.status !== 'grace_period' && sub.endDate && new Date(sub.endDate) < now) {
        return next(
          forbidden('Subscription period has expired. Please renew your plan.', 'SUBSCRIPTION_EXPIRED')
        );
      }
      if (sub.status === 'grace_period' && sub.gracePeriodEndsAt && new Date(sub.gracePeriodEndsAt) < now) {
        return next(forbidden('Subscription grace period has ended.', 'SUBSCRIPTION_EXPIRED'));
      }

      const enabledModules = sub.planId?.enabledModules || [];
      if (!enabledModules.includes(moduleKey)) {
        return next(
          forbidden(
            `The "${moduleKey}" module is not included in your current (${sub.planId?.name || 'current'}) plan. Please upgrade.`,
            'MODULE_NOT_IN_PLAN'
          )
        );
      }

      req.subscription = sub;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
