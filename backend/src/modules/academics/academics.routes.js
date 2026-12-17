import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { AcademicSession } from './academicSession.model.js';
import { SchoolClass } from './class.model.js';
import { Section } from './section.model.js';
import { Subject } from './subject.model.js';
import { ClassSubject } from './classSubject.model.js';
import { Period } from './period.model.js';
import { Holiday } from './holiday.model.js';
import { badRequest, notFound } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  seedDefaultClasses,
  seedDefaultHolidays,
  seedDefaultPeriods,
  seedDefaultSessions,
  seedDefaultSubjects
} from '../../services/schoolSeed.service.js';
import {
  createClassSchema,
  createHolidaySchema,
  createPeriodSchema,
  createSectionSchema,
  createSessionSchema,
  createSubjectSchema,
  updateClassSchema,
  updateHolidaySchema,
  updatePeriodSchema,
  updateSectionSchema,
  updateSessionSchema,
  updateSubjectSchema,
  upsertClassSubjectSchema
} from './academics.validation.js';

const router = Router();

router.use(requireActiveTenant, authenticateTenant);

// Academic Sessions
router.get(
  '/academic-sessions',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AcademicSession, req.tenant._id);
    const sessions = await repo.find({}, { sort: { startDate: -1 }, limit: 50 });
    return sendSuccess(res, { data: sessions });
  })
);

router.post(
  '/academic-sessions/seed-defaults',
  authorize('academics:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultSessions(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} academic session(s)`,
      data: result.items
    });
  })
);

router.post(
  '/academic-sessions',
  authorize('academics:create'),
  validate({ body: createSessionSchema }),
  asyncHandler(async (req, res) => {
    if (req.body.endDate <= req.body.startDate) {
      throw badRequest('End date must be after start date');
    }
    const repo = new TenantRepository(AcademicSession, req.tenant._id);
    if (req.body.isCurrent) {
      await AcademicSession.updateMany({ tenantId: req.tenant._id }, { $set: { isCurrent: false } });
    }
    const session = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Academic session created', data: session });
  })
);

router.patch(
  '/academic-sessions/:id',
  authorize('academics:update'),
  validate({ body: updateSessionSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AcademicSession, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Academic session not found');

    const startDate = req.body.startDate || existing.startDate;
    const endDate = req.body.endDate || existing.endDate;
    if (endDate <= startDate) {
      throw badRequest('End date must be after start date');
    }

    if (req.body.isCurrent) {
      await AcademicSession.updateMany({ tenantId: req.tenant._id }, { $set: { isCurrent: false } });
    }
    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    return sendSuccess(res, { message: 'Academic session updated', data: updated });
  })
);

router.delete(
  '/academic-sessions/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AcademicSession, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Academic session not found');
    if (existing.isCurrent) {
      throw badRequest('Cannot delete the current active academic session');
    }
    await repo.deleteOneById(existing._id);
    return sendSuccess(res, { message: 'Academic session deleted' });
  })
);

router.post(
  '/academic-sessions/:id/set-current',
  authorize('academics:manage'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AcademicSession, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Academic session not found');
    await AcademicSession.updateMany({ tenantId: req.tenant._id }, { $set: { isCurrent: false } });
    const updated = await repo.updateOneById(existing._id, { $set: { isCurrent: true, status: 'active' } });
    return sendSuccess(res, { message: 'Current academic session updated', data: updated });
  })
);

// Classes (Nursery to Class 8)
router.get(
  '/classes',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolClass, req.tenant._id);
    const classes = await repo.find({}, { sort: { levelOrder: 1 }, limit: 100 });
    return sendSuccess(res, { data: classes });
  })
);

router.post(
  '/classes/seed-defaults',
  authorize('academics:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultClasses(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default classes (Nursery–Class 8)`,
      data: result.items
    });
  })
);

router.post(
  '/classes',
  authorize('academics:create'),
  validate({ body: createClassSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolClass, req.tenant._id);
    const cls = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Class created', data: cls });
  })
);

router.patch(
  '/classes/:id',
  authorize('academics:update'),
  validate({ body: updateClassSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolClass, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    if (!updated) throw notFound('Class not found');
    return sendSuccess(res, { message: 'Class updated', data: updated });
  })
);

router.delete(
  '/classes/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(SchoolClass, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Class not found');
    return sendSuccess(res, { message: 'Class deleted' });
  })
);

// Sections
router.get(
  '/sections',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Section, req.tenant._id);
    const filter = {};
    if (req.query.classId) filter.classId = req.query.classId;
    const sections = await repo.find(filter, {
      sort: { name: 1 },
      limit: 200,
      populate: [
        { path: 'classId', select: 'name code levelOrder' },
        { path: 'classTeacherId', select: 'firstName lastName employeeCode' }
      ]
    });
    return sendSuccess(res, { data: sections });
  })
);

router.post(
  '/sections',
  authorize('academics:create'),
  validate({ body: createSectionSchema }),
  asyncHandler(async (req, res) => {
    const classRepo = new TenantRepository(SchoolClass, req.tenant._id);
    const cls = await classRepo.findById(req.body.classId);
    if (!cls) throw notFound('Class not found in this school');

    const payload = { ...req.body };
    if (!payload.classTeacherId) payload.classTeacherId = null;

    const repo = new TenantRepository(Section, req.tenant._id);
    const section = await repo.create(payload);
    return sendSuccess(res, { statusCode: 201, message: 'Section created', data: section });
  })
);

router.patch(
  '/sections/:id',
  authorize('academics:update'),
  validate({ body: updateSectionSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Section, req.tenant._id);
    if (req.body.classId) {
      const cls = await new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.classId);
      if (!cls) throw notFound('Class not found in this school');
    }
    const payload = { ...req.body };
    if (payload.classTeacherId === '') payload.classTeacherId = null;

    const updated = await repo.updateOneById(req.params.id, { $set: payload });
    if (!updated) throw notFound('Section not found');
    return sendSuccess(res, { message: 'Section updated', data: updated });
  })
);

router.delete(
  '/sections/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Section, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Section not found');
    return sendSuccess(res, { message: 'Section deleted' });
  })
);

// Subjects & Class-Subjects
router.get(
  '/subjects',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Subject, req.tenant._id);
    const subjects = await repo.find({}, { sort: { name: 1 }, limit: 200 });
    return sendSuccess(res, { data: subjects });
  })
);

router.post(
  '/subjects/seed-defaults',
  authorize('academics:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultSubjects(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default subjects`,
      data: result.items
    });
  })
);

router.post(
  '/subjects',
  authorize('academics:create'),
  validate({ body: createSubjectSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Subject, req.tenant._id);
    const subject = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Subject created', data: subject });
  })
);

router.patch(
  '/subjects/:id',
  authorize('academics:update'),
  validate({ body: updateSubjectSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Subject, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    if (!updated) throw notFound('Subject not found');
    return sendSuccess(res, { message: 'Subject updated', data: updated });
  })
);

router.delete(
  '/subjects/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Subject, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Subject not found');
    return sendSuccess(res, { message: 'Subject deleted' });
  })
);

router.get(
  '/class-subjects',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(ClassSubject, req.tenant._id);
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.classId) filter.classId = req.query.classId;
    const items = await repo.find(filter, {
      limit: 300,
      populate: [
        { path: 'classId', select: 'name code' },
        { path: 'subjectId', select: 'name code type' }
      ]
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/class-subjects',
  authorize('academics:manage'),
  validate({ body: upsertClassSubjectSchema }),
  asyncHandler(async (req, res) => {
    const [sessionDoc, classDoc, subjectDoc] = await Promise.all([
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.academicSessionId),
      new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.classId),
      new TenantRepository(Subject, req.tenant._id).findById(req.body.subjectId)
    ]);
    if (!sessionDoc || !classDoc || !subjectDoc) {
      throw notFound('Session, class, or subject not found in this school');
    }
    const repo = new TenantRepository(ClassSubject, req.tenant._id);
    const existing = await repo.findOne({
      academicSessionId: req.body.academicSessionId,
      classId: req.body.classId,
      subjectId: req.body.subjectId
    });
    const saved = existing
      ? await repo.updateOneById(existing._id, { $set: req.body })
      : await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Class subject assigned', data: saved });
  })
);

// Periods
router.get(
  '/periods',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Period, req.tenant._id);
    const periods = await repo.find({}, { sort: { order: 1 }, limit: 100 });
    return sendSuccess(res, { data: periods });
  })
);

router.post(
  '/periods/seed-defaults',
  authorize('academics:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultPeriods(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default bell periods`,
      data: result.items
    });
  })
);

router.post(
  '/periods',
  authorize('academics:create'),
  validate({ body: createPeriodSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Period, req.tenant._id);
    const period = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Period created', data: period });
  })
);

router.patch(
  '/periods/:id',
  authorize('academics:update'),
  validate({ body: updatePeriodSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Period, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    if (!updated) throw notFound('Period not found');
    return sendSuccess(res, { message: 'Period updated', data: updated });
  })
);

router.delete(
  '/periods/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Period, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Period not found');
    return sendSuccess(res, { message: 'Period deleted' });
  })
);

// Holidays
router.get(
  '/holidays',
  authorize('academics:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Holiday, req.tenant._id);
    const filter = req.query.academicSessionId ? { academicSessionId: req.query.academicSessionId } : {};
    const holidays = await repo.find(filter, {
      sort: { startDate: 1 },
      limit: 200,
      populate: { path: 'academicSessionId', select: 'name' }
    });
    return sendSuccess(res, { data: holidays });
  })
);

router.post(
  '/holidays/seed-defaults',
  authorize('academics:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultHolidays(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default holidays`,
      data: result.items
    });
  })
);

router.post(
  '/holidays',
  authorize('academics:create'),
  validate({ body: createHolidaySchema }),
  asyncHandler(async (req, res) => {
    if (req.body.endDate < req.body.startDate) {
      throw badRequest('Holiday end date cannot be before start date');
    }
    const repo = new TenantRepository(Holiday, req.tenant._id);
    const holiday = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Holiday added', data: holiday });
  })
);

router.patch(
  '/holidays/:id',
  authorize('academics:update'),
  validate({ body: updateHolidaySchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Holiday, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Holiday not found');

    const startDate = req.body.startDate || existing.startDate;
    const endDate = req.body.endDate || existing.endDate;
    if (endDate < startDate) {
      throw badRequest('Holiday end date cannot be before start date');
    }

    const updated = await repo.updateOneById(req.params.id, { $set: req.body });
    return sendSuccess(res, { message: 'Holiday updated', data: updated });
  })
);

router.delete(
  '/holidays/:id',
  authorize('academics:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Holiday, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Holiday not found');
    return sendSuccess(res, { message: 'Holiday deleted' });
  })
);

export default router;
