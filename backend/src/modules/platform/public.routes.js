import { Router } from 'express';
import { SubscriptionPlan } from '../subscriptions/subscriptionPlan.model.js';
import { provisionSchoolTenant } from '../tenants/onboarding.service.js';
import { validate } from '../../middleware/validate.js';
import { registerSchoolSchema } from './platform.validation.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { forbidden } from '../../utils/AppError.js';

const router = Router();

router.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
    return sendSuccess(res, { data: plans });
  })
);

router.post(
  '/schools/register',
  (req, _res, next) => {
    if (req.realm === 'tenant') {
      return next(forbidden('School registration must be performed on the main platform domain'));
    }
    return next();
  },
  validate({ body: registerSchoolSchema }),
  asyncHandler(async (req, res) => {
    const provisioned = await provisionSchoolTenant({
      ...req.body,
      req
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'School registered successfully',
      data: provisioned
    });
  })
);

export default router;
