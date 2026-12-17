import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Notification } from './notification.model.js';
import { NotificationLog } from './notificationLog.model.js';
import { dispatchNotification } from './notification.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { notFound } from '../../utils/AppError.js';

const router = Router();

const dispatchSchema = z.object({
  recipientUserId: z.string().min(12).nullable().optional(),
  recipientEmail: z.string().email().optional().or(z.literal('')).default(''),
  recipientPhone: z.string().max(25).optional().default(''),
  title: z.string().min(2).max(160),
  message: z.string().min(2).max(1000),
  type: z
    .enum([
      'student_absence',
      'fee_due',
      'fee_payment',
      'admission_confirmed',
      'homework_published',
      'exam_results',
      'announcement',
      'holiday',
      'general'
    ])
    .optional()
    .default('general'),
  channels: z.array(z.enum(['in_app', 'email', 'sms', 'whatsapp'])).min(1).default(['in_app'])
});

router.use(requireActiveTenant, authenticateTenant);

// Current user's in-app notifications
router.get(
  '/notifications',
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Notification, req.tenant._id);
    const [items, unreadCount] = await Promise.all([
      repo.find({ recipientUserId: req.user._id }, { sort: { createdAt: -1 }, limit: 50 }),
      repo.countDocuments({ recipientUserId: req.user._id, isRead: false })
    ]);
    return sendSuccess(res, { data: { items, unreadCount } });
  })
);

router.patch(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Notification, req.tenant._id);
    const existing = await repo.findOne({ _id: req.params.id, recipientUserId: req.user._id });
    if (!existing) throw notFound('Notification not found');
    const updated = await repo.updateOneById(existing._id, {
      $set: { isRead: true, readAt: new Date() }
    });
    return sendSuccess(res, { message: 'Marked as read', data: updated });
  })
);

router.post(
  '/notifications/mark-all-read',
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { tenantId: req.tenant._id, recipientUserId: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return sendSuccess(res, { message: 'All notifications marked as read' });
  })
);

router.post(
  '/notifications/dispatch',
  authorize('announcements:create'),
  validate({ body: dispatchSchema }),
  asyncHandler(async (req, res) => {
    const result = await dispatchNotification({
      tenantId: req.tenant._id,
      ...req.body,
      io: req.app.get('io')
    });
    return sendSuccess(res, { statusCode: 201, message: 'Notification dispatched', data: result });
  })
);

router.get(
  '/notifications/logs',
  authorize('audit_logs:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const result = await new TenantRepository(NotificationLog, req.tenant._id).paginate(
      {},
      { page, limit, sort: { createdAt: -1 } }
    );
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

export default router;
