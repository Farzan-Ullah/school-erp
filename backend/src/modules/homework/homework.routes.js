import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Homework } from './homework.model.js';
import { Announcement } from './announcement.model.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { notFound } from '../../utils/AppError.js';

const router = Router();

const homeworkSchema = z.object({
  academicSessionId: z.string().min(12),
  classId: z.string().min(12),
  sectionId: z.string().min(12),
  subjectId: z.string().min(12),
  teacherId: z.string().min(12).nullable().optional(),
  title: z.string().min(2).max(140),
  description: z.string().min(2).max(2000),
  dueDate: z.coerce.date(),
  status: z.enum(['published', 'archived']).optional().default('published')
});

const announcementSchema = z.object({
  title: z.string().min(2).max(160),
  body: z.string().min(2).max(3000),
  category: z.enum(['general', 'holiday', 'event', 'exam', 'fee']).default('general'),
  audience: z.enum(['all', 'teachers', 'parents', 'specific_classes']).default('all'),
  targetClassIds: z.array(z.string().min(12)).optional().default([]),
  publishAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().nullable().optional()
});

router.use(requireActiveTenant, authenticateTenant);

// Homework
router.get(
  '/homework',
  authorize('homework:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.classId) filter.classId = req.query.classId;
    if (req.query.sectionId) filter.sectionId = req.query.sectionId;
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;

    const result = await new TenantRepository(Homework, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { dueDate: -1 },
      populate: [
        { path: 'classId', select: 'name code' },
        { path: 'sectionId', select: 'name' },
        { path: 'subjectId', select: 'name code' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/homework',
  authorize('homework:create'),
  validate({ body: homeworkSchema }),
  asyncHandler(async (req, res) => {
    const hw = await new TenantRepository(Homework, req.tenant._id).create({
      ...req.body,
      createdBy: req.user._id
    });
    return sendSuccess(res, { statusCode: 201, message: 'Homework published', data: hw });
  })
);

router.patch(
  '/homework/:id',
  authorize('homework:update'),
  validate({ body: homeworkSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(Homework, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Homework not found');
    return sendSuccess(res, { message: 'Homework updated', data: updated });
  })
);

router.delete(
  '/homework/:id',
  authorize('homework:delete'),
  asyncHandler(async (req, res) => {
    const deleted = await new TenantRepository(Homework, req.tenant._id).deleteOneById(req.params.id);
    if (!deleted) throw notFound('Homework not found');
    return sendSuccess(res, { message: 'Homework deleted' });
  })
);

// Announcements
router.get(
  '/announcements',
  authorize('announcements:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.category) filter.category = req.query.category;
    if (req.query.audience) filter.audience = req.query.audience;

    const result = await new TenantRepository(Announcement, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { publishAt: -1 }
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/announcements',
  authorize('announcements:create'),
  validate({ body: announcementSchema }),
  asyncHandler(async (req, res) => {
    const notice = await new TenantRepository(Announcement, req.tenant._id).create({
      ...req.body,
      createdBy: req.user._id
    });
    return sendSuccess(res, { statusCode: 201, message: 'Announcement published', data: notice });
  })
);

router.patch(
  '/announcements/:id',
  authorize('announcements:update'),
  validate({ body: announcementSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(Announcement, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Announcement not found');
    return sendSuccess(res, { message: 'Announcement updated', data: updated });
  })
);

router.delete(
  '/announcements/:id',
  authorize('announcements:delete'),
  asyncHandler(async (req, res) => {
    const deleted = await new TenantRepository(Announcement, req.tenant._id).deleteOneById(req.params.id);
    if (!deleted) throw notFound('Announcement not found');
    return sendSuccess(res, { message: 'Announcement deleted' });
  })
);

export default router;
