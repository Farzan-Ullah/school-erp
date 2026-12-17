import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Timetable } from './timetable.model.js';
import { AcademicSession } from './academicSession.model.js';
import { SchoolClass } from './class.model.js';
import { Section } from './section.model.js';
import { Period } from './period.model.js';
import { Subject } from './subject.model.js';
import { Employee } from '../employees/employee.model.js';
import { TeacherAssignment } from '../employees/teacherAssignment.model.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';

const router = Router();

const createSlotSchema = z.object({
  academicSessionId: z.string().min(12),
  classId: z.string().min(12),
  sectionId: z.string().min(12),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  periodId: z.string().min(12),
  subjectId: z.string().min(12),
  teacherId: z.string().min(12),
  room: z.string().max(40).optional().default('')
});

const updateSlotSchema = createSlotSchema.partial();

async function ensureTeacherAssignment({
  tenantId,
  academicSessionId,
  teacherId,
  classId,
  sectionId,
  subjectId
}) {
  const assignRepo = new TenantRepository(TeacherAssignment, tenantId);
  const existingAssign = await assignRepo.findOne({
    academicSessionId,
    teacherId,
    classId,
    sectionId,
    subjectId
  });
  if (!existingAssign) {
    await assignRepo.create({
      academicSessionId,
      teacherId,
      classId,
      sectionId,
      subjectId,
      isClassTeacher: false
    });
  }
}

async function validateAndCheckSlotConflicts({ tenantId, payload, excludeSlotId = null }) {
  const [sess, cls, sec, period, subject, teacher] = await Promise.all([
    new TenantRepository(AcademicSession, tenantId).findById(payload.academicSessionId),
    new TenantRepository(SchoolClass, tenantId).findById(payload.classId),
    new TenantRepository(Section, tenantId).findById(payload.sectionId),
    new TenantRepository(Period, tenantId).findById(payload.periodId),
    new TenantRepository(Subject, tenantId).findById(payload.subjectId),
    new TenantRepository(Employee, tenantId).findOne({ _id: payload.teacherId, isDeleted: false })
  ]);

  if (!sess || !cls || !sec || !period || !subject || !teacher) {
    throw notFound('Session, class, section, period, subject, or teacher not found');
  }
  if (period.isBreak) {
    throw badRequest('Cannot schedule classes during a break period');
  }

  const ttRepo = new TenantRepository(Timetable, tenantId);
  const excludeFilter = excludeSlotId ? { _id: { $ne: excludeSlotId } } : {};

  const [classConflict, teacherConflict] = await Promise.all([
    ttRepo.findOne({
      ...excludeFilter,
      academicSessionId: sess._id,
      classId: cls._id,
      sectionId: sec._id,
      dayOfWeek: payload.dayOfWeek,
      periodId: period._id
    }),
    ttRepo.findOne({
      ...excludeFilter,
      academicSessionId: sess._id,
      teacherId: teacher._id,
      dayOfWeek: payload.dayOfWeek,
      periodId: period._id
    })
  ]);

  if (classConflict) {
    throw conflict(
      `${cls.name} - ${sec.name} already has a class scheduled in ${period.name}`,
      'TIMETABLE_CLASS_CONFLICT'
    );
  }
  if (teacherConflict) {
    throw conflict(
      `Teacher ${teacher.firstName} ${teacher.lastName} is already booked during ${period.name}`,
      'TIMETABLE_TEACHER_CONFLICT'
    );
  }

  return { sess, cls, sec, period, subject, teacher };
}

router.use(requireActiveTenant, authenticateTenant);

router.get(
  '/timetables',
  authorize('timetable:view'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.classId) filter.classId = req.query.classId;
    if (req.query.sectionId) filter.sectionId = req.query.sectionId;
    if (req.query.teacherId) filter.teacherId = req.query.teacherId;

    const slots = await new TenantRepository(Timetable, req.tenant._id).find(filter, {
      sort: { dayOfWeek: 1 },
      limit: 300,
      populate: [
        { path: 'classId', select: 'name code' },
        { path: 'sectionId', select: 'name' },
        { path: 'periodId', select: 'name startTime endTime order isBreak' },
        { path: 'subjectId', select: 'name code' },
        { path: 'teacherId', select: 'employeeCode firstName lastName' }
      ]
    });

    return sendSuccess(res, { data: slots });
  })
);

router.post(
  '/timetables',
  authorize('timetable:create'),
  validate({ body: createSlotSchema }),
  asyncHandler(async (req, res) => {
    const { sess, cls, sec, subject, teacher } = await validateAndCheckSlotConflicts({
      tenantId: req.tenant._id,
      payload: req.body
    });

    const ttRepo = new TenantRepository(Timetable, req.tenant._id);
    const slot = await ttRepo.create(req.body);

    await ensureTeacherAssignment({
      tenantId: req.tenant._id,
      academicSessionId: sess._id,
      teacherId: teacher._id,
      classId: cls._id,
      sectionId: sec._id,
      subjectId: subject._id
    });

    return sendSuccess(res, { statusCode: 201, message: 'Timetable slot scheduled', data: slot });
  })
);

router.patch(
  '/timetables/:id',
  authorize('timetable:update'),
  validate({ body: updateSlotSchema }),
  asyncHandler(async (req, res) => {
    const ttRepo = new TenantRepository(Timetable, req.tenant._id);
    const existing = await ttRepo.findById(req.params.id);
    if (!existing) throw notFound('Timetable slot not found');

    const merged = {
      academicSessionId: req.body.academicSessionId || String(existing.academicSessionId),
      classId: req.body.classId || String(existing.classId),
      sectionId: req.body.sectionId || String(existing.sectionId),
      dayOfWeek: req.body.dayOfWeek ?? existing.dayOfWeek,
      periodId: req.body.periodId || String(existing.periodId),
      subjectId: req.body.subjectId || String(existing.subjectId),
      teacherId: req.body.teacherId || String(existing.teacherId),
      room: req.body.room !== undefined ? req.body.room : existing.room
    };

    const { sess, cls, sec, subject, teacher } = await validateAndCheckSlotConflicts({
      tenantId: req.tenant._id,
      payload: merged,
      excludeSlotId: existing._id
    });

    await ttRepo.updateOneById(existing._id, { $set: merged });
    const updated = await ttRepo.findById(existing._id, {
      populate: [
        { path: 'classId', select: 'name code' },
        { path: 'sectionId', select: 'name' },
        { path: 'periodId', select: 'name startTime endTime order isBreak' },
        { path: 'subjectId', select: 'name code' },
        { path: 'teacherId', select: 'employeeCode firstName lastName' }
      ]
    });

    await ensureTeacherAssignment({
      tenantId: req.tenant._id,
      academicSessionId: sess._id,
      teacherId: teacher._id,
      classId: cls._id,
      sectionId: sec._id,
      subjectId: subject._id
    });

    return sendSuccess(res, { message: 'Timetable slot updated', data: updated });
  })
);

router.delete(
  '/timetables/:id',
  authorize('timetable:delete'),
  asyncHandler(async (req, res) => {
    const deleted = await new TenantRepository(Timetable, req.tenant._id).deleteOneById(req.params.id);
    if (!deleted) throw notFound('Timetable slot not found');
    return sendSuccess(res, { message: 'Timetable slot deleted' });
  })
);

export default router;
