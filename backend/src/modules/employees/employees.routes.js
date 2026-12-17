import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize, authorizeAny } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { createUploadMiddleware } from '../../middleware/upload.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Employee } from './employee.model.js';
import { EmployeeSalaryRecord } from './employeeSalaryRecord.model.js';
import { TeacherAssignment } from './teacherAssignment.model.js';
import { EmployeeDocument } from './employeeDocument.model.js';
import { EmployeeLeave } from './employeeLeave.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { Timetable } from '../academics/timetable.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { GeneratedDocument } from '../files/generatedDocument.model.js';
import { assertStaffQuota } from '../../services/planLimits.service.js';
import {
  createSignedDownloadToken,
  readPrivateFileBuffer,
  savePrivateFile
} from '../../services/storage.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { seedDefaultTeachers } from '../../services/schoolSeed.service.js';
import { generateEmployeeIdCardsPdfBuffer } from './employeeIdCard.service.js';
import {
  autoSyncAttendanceToPendingSalaries,
  cancelSalaryRecord,
  createSingleSalaryRecord,
  generateMonthlyPayroll,
  getMonthlyStaffAttendanceMap,
  paySalaryRecord,
  recalculatePendingSalariesFromAttendance,
  syncPendingSalariesForEmployeeStructure
} from './salary.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { badRequest, notFound } from '../../utils/AppError.js';
import {
  bulkGenerateEmployeeIdCardsSchema,
  createEmployeeSchema,
  createLeaveSchema,
  createSalaryRecordSchema,
  createTeacherAssignmentSchema,
  generatePayrollSchema,
  paySalarySchema,
  recalculateAttendancePayrollSchema,
  reviewLeaveSchema,
  updateEmployeeSchema,
  updateSalaryStructureSchema
} from './employees.validation.js';

const router = Router();
const upload = createUploadMiddleware({ maxMb: 5 });
const photoUpload = createUploadMiddleware({ imagesOnly: true, maxMb: 3 });

async function enrichEmployeesForIdCard(tenantId, employees) {
  const results = [];
  for (const emp of employees) {
    let photoBuffer = null;
    if (emp.photoFileId) {
      try {
        const read = await readPrivateFileBuffer({ tenantId, fileId: emp.photoFileId });
        photoBuffer = read.buffer;
      } catch {
        photoBuffer = null;
      }
    }
    results.push({
      ...emp.toObject(),
      photoBuffer
    });
  }
  return results;
}

router.use(requireActiveTenant, authenticateTenant);

// Teaching staff filtered endpoint
router.get(
  '/teachers',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const teachers = await repo.find(
      { staffType: 'teaching', isDeleted: false, employmentStatus: 'active' },
      { sort: { firstName: 1 }, limit: 200 }
    );
    return sendSuccess(res, { data: teachers });
  })
);

router.post(
  '/teachers/seed-defaults',
  authorize('employees:create'),
  asyncHandler(async (req, res) => {
    const requested = req.body?.count ? Number(req.body.count) : 20;
    const targetCount = Number.isFinite(requested) ? Math.min(20, Math.max(1, Math.trunc(requested))) : 20;
    const result = await seedDefaultTeachers(req.tenant, targetCount);

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'employees',
      action: 'teachers_seeded',
      entityType: 'Employee',
      after: { createdCount: result.createdCount, totalTeachersCount: result.totalTeachersCount },
      req
    });

    return sendSuccess(res, {
      statusCode: 201,
      message:
        result.createdCount > 0
          ? `Seeded ${result.createdCount} teachers (total teaching staff: ${result.totalTeachersCount})`
          : `Already at ${result.totalTeachersCount} teaching staff`,
      data: result
    });
  })
);

router.get(
  '/teachers/assignments',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(TeacherAssignment, req.tenant._id);
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.teacherId) filter.teacherId = req.query.teacherId;
    if (req.query.classId) filter.classId = req.query.classId;
    const assignments = await repo.find(filter, {
      limit: 300,
      populate: [
        { path: 'teacherId', select: 'employeeCode firstName lastName' },
        { path: 'classId', select: 'name code' },
        { path: 'sectionId', select: 'name' },
        { path: 'subjectId', select: 'name code' }
      ]
    });
    return sendSuccess(res, { data: assignments });
  })
);

router.post(
  '/teachers/assignments',
  authorize('employees:manage'),
  validate({ body: createTeacherAssignmentSchema }),
  asyncHandler(async (req, res) => {
    const [teacher, sessionDoc, cls, sec] = await Promise.all([
      new TenantRepository(Employee, req.tenant._id).findById(req.body.teacherId),
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.academicSessionId),
      new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.classId),
      new TenantRepository(Section, req.tenant._id).findById(req.body.sectionId)
    ]);
    if (!teacher || !sessionDoc || !cls || !sec) {
      throw notFound('Teacher, session, class, or section not found in this school');
    }
    const repo = new TenantRepository(TeacherAssignment, req.tenant._id);
    const created = await repo.create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Teacher assigned', data: created });
  })
);

router.delete(
  '/teachers/assignments/:id',
  authorize('employees:manage'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(TeacherAssignment, req.tenant._id);
    const deleted = await repo.deleteOneById(req.params.id);
    if (!deleted) throw notFound('Assignment not found');
    return sendSuccess(res, { message: 'Teacher assignment removed' });
  })
);

// Employees CRUD
router.get(
  '/employees',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const { page, limit, sort } = parsePagination(req.query);
    const filter = { isDeleted: false };
    if (req.query.staffType) filter.staffType = req.query.staffType;
    if (req.query.employmentStatus) filter.employmentStatus = req.query.employmentStatus;
    if (req.query.search) {
      filter.$or = [
        { firstName: { $regex: req.query.search, $options: 'i' } },
        { lastName: { $regex: req.query.search, $options: 'i' } },
        { employeeCode: { $regex: req.query.search, $options: 'i' } },
        { phone: { $regex: req.query.search, $options: 'i' } }
      ];
    }
    const repo = new TenantRepository(Employee, req.tenant._id);
    const result = await repo.paginate(filter, { page, limit, sort });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/employees',
  authorize('employees:create'),
  validate({ body: createEmployeeSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const currentCount = await repo.countDocuments({ isDeleted: false });
    await assertStaffQuota({ tenant: req.tenant, currentStaffCount: currentCount });

    const payload = { ...req.body };
    if (!payload.biometricCode) delete payload.biometricCode;
    const employee = await repo.create(payload);
    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'employees',
      action: 'employee_created',
      entityType: 'Employee',
      entityId: employee._id,
      after: { employeeCode: employee.employeeCode, designation: employee.designation },
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Employee created', data: employee });
  })
);

// Salary & Payroll Management (registered before /employees/:id)
router.get(
  '/employees/salaries',
  authorizeAny('employees:view', 'accounts:view'),
  asyncHandler(async (req, res) => {
    if (req.query.salaryMonth) {
      await autoSyncAttendanceToPendingSalaries({
        tenantId: req.tenant._id,
        salaryMonth: req.query.salaryMonth,
        employeeIds: req.query.employeeId ? [req.query.employeeId] : null
      });
    }

    const repo = new TenantRepository(EmployeeSalaryRecord, req.tenant._id);
    const filter = {};
    if (req.query.salaryMonth) filter.salaryMonth = req.query.salaryMonth;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;

    const records = await repo.find(filter, {
      sort: { salaryMonth: -1, createdAt: -1 },
      limit: 500,
      populate: [
        { path: 'employeeId', select: 'employeeCode firstName lastName designation department staffType salaryDetails' },
        { path: 'accountId', select: 'name accountType' }
      ]
    });

    const summary = records.reduce(
      (acc, r) => {
        if (r.status === 'paid') {
          acc.totalPaid += r.netSalary;
          acc.paidCount += 1;
        } else if (r.status === 'pending') {
          acc.totalPending += r.netSalary;
          acc.pendingCount += 1;
        }
        if (r.status !== 'cancelled') {
          acc.totalNet += r.netSalary;
        }
        return acc;
      },
      { totalRecords: records.length, totalNet: 0, totalPaid: 0, totalPending: 0, paidCount: 0, pendingCount: 0 }
    );

    return sendSuccess(res, { data: { items: records, summary } });
  })
);

router.post(
  '/employees/salaries/generate',
  authorizeAny('employees:manage', 'accounts:create', 'accounts:manage'),
  validate({ body: generatePayrollSchema }),
  asyncHandler(async (req, res) => {
    const result = await generateMonthlyPayroll({
      tenantId: req.tenant._id,
      salaryMonth: req.body.salaryMonth,
      employeeId: req.body.employeeId || null,
      bonus: req.body.bonus || 0,
      applyAttendanceDeduction: req.body.applyAttendanceDeduction !== false,
      notes: req.body.notes || '',
      userId: req.user._id,
      req
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: `Generated ${result.createdCount} salary records for ${result.salaryMonth}`,
      data: result
    });
  })
);

router.post(
  '/employees/salaries/recalculate-attendance',
  authorizeAny('employees:manage', 'accounts:create', 'accounts:manage'),
  validate({ body: recalculateAttendancePayrollSchema }),
  asyncHandler(async (req, res) => {
    const result = await recalculatePendingSalariesFromAttendance({
      tenantId: req.tenant._id,
      salaryMonth: req.body.salaryMonth,
      salaryId: req.body.salaryId || null,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, {
      message: `Synced attendance for ${result.updatedCount} pending salary record(s)`,
      data: result
    });
  })
);

router.get(
  '/employees/salaries/attendance-preview',
  authorizeAny('employees:view', 'accounts:view'),
  asyncHandler(async (req, res) => {
    const salaryMonth = req.query.salaryMonth || new Date().toISOString().slice(0, 7);
    const employeeIds = req.query.employeeId ? [req.query.employeeId] : null;
    const { daysInMonth, map } = await getMonthlyStaffAttendanceMap({
      tenantId: req.tenant._id,
      salaryMonth,
      employeeIds
    });
    const byEmployee = Object.fromEntries(map.entries());
    return sendSuccess(res, { data: { salaryMonth, daysInMonth, byEmployee } });
  })
);

router.post(
  '/employees/id-cards/bulk-generate',
  authorize('employees:export'),
  validate({ body: bulkGenerateEmployeeIdCardsSchema }),
  asyncHandler(async (req, res) => {
    const filter = { isDeleted: false, employmentStatus: 'active' };
    if (req.body.employeeIds?.length) filter._id = { $in: req.body.employeeIds };
    if (req.body.staffType) filter.staffType = req.body.staffType;
    if (req.body.department) filter.department = req.body.department;

    const employees = await new TenantRepository(Employee, req.tenant._id).find(filter, {
      sort: { employeeCode: 1 },
      limit: 200
    });
    if (!employees.length) throw notFound('No active employees found for ID card generation');

    const enriched = await enrichEmployeesForIdCard(req.tenant._id, employees);
    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateEmployeeIdCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      employees: enriched,
      template: req.body.template || 'classic'
    });

    const storedFile = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: pdfBuffer,
      originalName: `staff-id-cards-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      module: 'staff_id_cards',
      uploadedBy: req.user._id
    });

    const genDoc = await new TenantRepository(GeneratedDocument, req.tenant._id).create({
      docType: 'staff_bulk_id_cards',
      fileId: storedFile._id,
      referenceIds: employees.map((e) => e._id),
      status: 'ready',
      generatedBy: req.user._id
    });

    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: storedFile._id });
    return sendSuccess(res, {
      statusCode: 201,
      message: `Generated ${employees.length} staff ID card(s)`,
      data: {
        documentId: genDoc._id,
        fileId: storedFile._id,
        count: employees.length,
        downloadUrl: `/api/v1/files/signed/${token}`
      }
    });
  })
);

router.post(
  '/employees/salaries',
  authorizeAny('employees:manage', 'accounts:create', 'accounts:manage'),
  validate({ body: createSalaryRecordSchema }),
  asyncHandler(async (req, res) => {
    const created = await createSingleSalaryRecord({
      tenantId: req.tenant._id,
      data: req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Salary record created', data: created });
  })
);

router.post(
  '/employees/salaries/:salaryId/pay',
  authorizeAny('employees:approve', 'employees:manage', 'accounts:create', 'accounts:manage'),
  validate({ body: paySalarySchema }),
  asyncHandler(async (req, res) => {
    const updated = await paySalaryRecord({
      tenantId: req.tenant._id,
      salaryId: req.params.salaryId,
      data: {
        ...req.body,
        accountId: req.body.accountId || null
      },
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { message: 'Salary paid successfully', data: updated });
  })
);

router.post(
  '/employees/salaries/:salaryId/cancel',
  authorizeAny('employees:manage', 'accounts:manage'),
  asyncHandler(async (req, res) => {
    const updated = await cancelSalaryRecord({
      tenantId: req.tenant._id,
      salaryId: req.params.salaryId,
      reason: req.body?.reason || 'Cancelled',
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { message: 'Salary record cancelled', data: updated });
  })
);

router.get(
  '/employees/:id/salaries',
  authorizeAny('employees:view', 'accounts:view'),
  asyncHandler(async (req, res) => {
    const emp = await new TenantRepository(Employee, req.tenant._id).findOne({
      _id: req.params.id,
      isDeleted: false
    });
    if (!emp) throw notFound('Employee not found');

    const records = await new TenantRepository(EmployeeSalaryRecord, req.tenant._id).find(
      { employeeId: emp._id },
      { sort: { salaryMonth: -1, createdAt: -1 }, limit: 120 }
    );
    return sendSuccess(res, { data: records });
  })
);

router.patch(
  '/employees/:id/salary-structure',
  authorizeAny('employees:update', 'employees:manage', 'accounts:manage'),
  validate({ body: updateSalaryStructureSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, {
      $set: { salaryDetails: req.body }
    });
    if (!updated || updated.isDeleted) throw notFound('Employee not found');

    await syncPendingSalariesForEmployeeStructure({
      tenantId: req.tenant._id,
      employeeId: updated._id,
      salaryDetails: updated.salaryDetails
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'employees',
      action: 'salary_structure_updated',
      entityType: 'Employee',
      entityId: updated._id,
      after: { employeeCode: updated.employeeCode, salaryDetails: updated.salaryDetails },
      req
    });

    return sendSuccess(res, { message: 'Salary structure updated', data: updated });
  })
);

router.get(
  '/employees/:id/profile',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const employee = await new TenantRepository(Employee, req.tenant._id).findOne({
      _id: req.params.id,
      isDeleted: false
    });
    if (!employee) throw notFound('Employee not found');

    const salaryMonth = req.query.salaryMonth || new Date().toISOString().slice(0, 7);
    const [documents, leaves, salaries, assignments, timetableSlotsRaw, classTeacherSections, attPreview] =
      await Promise.all([
        new TenantRepository(EmployeeDocument, req.tenant._id).find(
          { employeeId: employee._id },
          { populate: { path: 'fileId', select: 'originalName mimeType sizeBytes createdAt' } }
        ),
        new TenantRepository(EmployeeLeave, req.tenant._id).find(
          { employeeId: employee._id },
          { sort: { startDate: -1 }, limit: 100 }
        ),
        new TenantRepository(EmployeeSalaryRecord, req.tenant._id).find(
          { employeeId: employee._id },
          { sort: { salaryMonth: -1, createdAt: -1 }, limit: 60 }
        ),
        new TenantRepository(TeacherAssignment, req.tenant._id).find(
          { teacherId: employee._id },
          {
            populate: [
              { path: 'academicSessionId', select: 'name' },
              { path: 'classId', select: 'name code' },
              { path: 'sectionId', select: 'name' },
              { path: 'subjectId', select: 'name code' }
            ]
          }
        ),
        new TenantRepository(Timetable, req.tenant._id).find(
          { teacherId: employee._id },
          {
            sort: { dayOfWeek: 1 },
            limit: 300,
            populate: [
              { path: 'academicSessionId', select: 'name' },
              { path: 'classId', select: 'name code' },
              { path: 'sectionId', select: 'name' },
              { path: 'periodId', select: 'name startTime endTime order isBreak' },
              { path: 'subjectId', select: 'name code' }
            ]
          }
        ),
        new TenantRepository(Section, req.tenant._id).find(
          { classTeacherId: employee._id },
          { populate: { path: 'classId', select: 'name code' } }
        ),
        getMonthlyStaffAttendanceMap({
          tenantId: req.tenant._id,
          salaryMonth,
          employeeIds: [employee._id]
        })
      ]);

    const timetableSlots = timetableSlotsRaw.slice().sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      return (a.periodId?.order || 0) - (b.periodId?.order || 0);
    });

    // Merge any pre-existing timetable subject allocations that do not yet have a TeacherAssignment doc
    const assignKeys = new Set(
      assignments.map(
        (a) =>
          `${a.academicSessionId?._id || a.academicSessionId}|${a.classId?._id || a.classId}|${
            a.sectionId?._id || a.sectionId
          }|${a.subjectId?._id || a.subjectId || ''}`
      )
    );
    const mergedAssignments = assignments.map((a) => (typeof a.toObject === 'function' ? a.toObject() : a));
    for (const slot of timetableSlots) {
      const key = `${slot.academicSessionId?._id || slot.academicSessionId}|${slot.classId?._id || slot.classId}|${
        slot.sectionId?._id || slot.sectionId
      }|${slot.subjectId?._id || slot.subjectId || ''}`;
      if (!assignKeys.has(key)) {
        assignKeys.add(key);
        mergedAssignments.push({
          _id: `tt-${slot._id}`,
          academicSessionId: slot.academicSessionId,
          teacherId: slot.teacherId,
          classId: slot.classId,
          sectionId: slot.sectionId,
          subjectId: slot.subjectId,
          isClassTeacher: false,
          fromTimetable: true
        });
      }
    }

    const photoUrl = employee.photoFileId
      ? `/api/v1/files/signed/${createSignedDownloadToken({
          tenantId: req.tenant._id,
          fileId: employee.photoFileId
        })}`
      : null;

    const attendanceSummary = attPreview.map.get(String(employee._id)) || {
      workingDaysInMonth: attPreview.daysInMonth,
      presentDays: 0,
      lateDays: 0,
      halfDays: 0,
      leaveDays: 0,
      absentDays: 0,
      absentEquivalentDays: 0,
      totalWorkingHours: 0
    };

    return sendSuccess(res, {
      data: {
        employee,
        photoUrl,
        documents,
        leaves,
        salaries,
        assignments: mergedAssignments,
        timetableSlots,
        classTeacherSections,
        salaryMonth,
        attendanceSummary
      }
    });
  })
);

router.post(
  '/employees/:id/photo',
  authorize('employees:update'),
  photoUpload.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Photo image is required');
    const repo = new TenantRepository(Employee, req.tenant._id);
    const emp = await repo.findOne({ _id: req.params.id, isDeleted: false });
    if (!emp) throw notFound('Employee not found');

    const stored = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      module: 'employee_photos',
      uploadedBy: req.user._id
    });

    await repo.updateOneById(emp._id, { $set: { photoFileId: stored._id } });
    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: stored._id });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Employee photo updated',
      data: { photoFileId: stored._id, photoUrl: `/api/v1/files/signed/${token}` }
    });
  })
);

router.get(
  '/employees/:id/id-card',
  authorize('employees:export'),
  asyncHandler(async (req, res) => {
    const employee = await new TenantRepository(Employee, req.tenant._id).findOne({
      _id: req.params.id,
      isDeleted: false
    });
    if (!employee) throw notFound('Employee not found');

    const enriched = await enrichEmployeesForIdCard(req.tenant._id, [employee]);
    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateEmployeeIdCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      employees: enriched,
      template: req.query.template === 'modern' ? 'modern' : 'classic'
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="staff-id-card-${employee.employeeCode}.pdf"`);
    return res.send(pdfBuffer);
  })
);

router.get(
  '/employees/:id',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const employee = await repo.findOne({ _id: req.params.id, isDeleted: false });
    if (!employee) throw notFound('Employee not found');
    return sendSuccess(res, { data: employee });
  })
);

router.patch(
  '/employees/:id',
  authorize('employees:update'),
  validate({ body: updateEmployeeSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const payload = { ...req.body };
    if (payload.biometricCode === '') delete payload.biometricCode;
    const updated = await repo.updateOneById(req.params.id, { $set: payload });
    if (!updated || updated.isDeleted) throw notFound('Employee not found');

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'employees',
      action: 'employee_updated',
      entityType: 'Employee',
      entityId: updated._id,
      after: { employeeCode: updated.employeeCode, designation: updated.designation, employmentStatus: updated.employmentStatus },
      req
    });

    return sendSuccess(res, { message: 'Employee updated', data: updated });
  })
);

router.delete(
  '/employees/:id',
  authorize('employees:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Employee, req.tenant._id);
    const deleted = await repo.updateOneById(req.params.id, { $set: { isDeleted: true } });
    if (!deleted) throw notFound('Employee not found');
    return sendSuccess(res, { message: 'Employee archived' });
  })
);

// Employee Leaves
router.get(
  '/employees/:id/leaves',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const empRepo = new TenantRepository(Employee, req.tenant._id);
    const emp = await empRepo.findOne({ _id: req.params.id, isDeleted: false });
    if (!emp) throw notFound('Employee not found');

    const leaveRepo = new TenantRepository(EmployeeLeave, req.tenant._id);
    const leaves = await leaveRepo.find({ employeeId: emp._id }, { sort: { startDate: -1 }, limit: 100 });
    return sendSuccess(res, { data: leaves });
  })
);

router.post(
  '/employees/:id/leaves',
  authorize('employees:update'),
  validate({ body: createLeaveSchema }),
  asyncHandler(async (req, res) => {
    const empRepo = new TenantRepository(Employee, req.tenant._id);
    const emp = await empRepo.findOne({ _id: req.params.id, isDeleted: false });
    if (!emp) throw notFound('Employee not found');

    if (req.body.endDate < req.body.startDate) {
      throw badRequest('End date cannot precede start date');
    }

    const leaveRepo = new TenantRepository(EmployeeLeave, req.tenant._id);
    const leave = await leaveRepo.create({ ...req.body, employeeId: emp._id });
    return sendSuccess(res, { statusCode: 201, message: 'Leave request submitted', data: leave });
  })
);

router.patch(
  '/employees/:id/leaves/:leaveId/review',
  authorize('employees:approve'),
  validate({ body: reviewLeaveSchema }),
  asyncHandler(async (req, res) => {
    const leaveRepo = new TenantRepository(EmployeeLeave, req.tenant._id);
    const existing = await leaveRepo.findOne({ _id: req.params.leaveId, employeeId: req.params.id });
    if (!existing) throw notFound('Leave request not found');

    const updated = await leaveRepo.updateOneById(existing._id, {
      $set: {
        status: req.body.status,
        reviewNote: req.body.reviewNote,
        reviewedBy: req.user._id,
        reviewedAt: new Date()
      }
    });
    return sendSuccess(res, { message: `Leave ${req.body.status}`, data: updated });
  })
);

// Employee Documents
router.get(
  '/employees/:id/documents',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const docRepo = new TenantRepository(EmployeeDocument, req.tenant._id);
    const docs = await docRepo.find(
      { employeeId: req.params.id },
      { populate: { path: 'fileId', select: 'originalName mimeType sizeBytes createdAt' } }
    );
    return sendSuccess(res, { data: docs });
  })
);

router.post(
  '/employees/:id/documents',
  authorize('employees:update'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('File is required');
    const emp = await new TenantRepository(Employee, req.tenant._id).findById(req.params.id);
    if (!emp || emp.isDeleted) throw notFound('Employee not found');

    const stored = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      module: 'employee_documents',
      uploadedBy: req.user._id
    });

    const doc = await new TenantRepository(EmployeeDocument, req.tenant._id).create({
      employeeId: emp._id,
      documentType: req.body.documentType || 'other',
      title: req.body.title || req.file.originalname,
      fileId: stored._id,
      uploadedBy: req.user._id
    });
    return sendSuccess(res, { statusCode: 201, message: 'Employee document uploaded', data: doc });
  })
);

router.get(
  '/employees/:id/documents/:docId/download',
  authorize('employees:view'),
  asyncHandler(async (req, res) => {
    const doc = await new TenantRepository(EmployeeDocument, req.tenant._id).findOne({
      _id: req.params.docId,
      employeeId: req.params.id
    });
    if (!doc) throw notFound('Employee document not found');
    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: doc.fileId });
    return sendSuccess(res, { data: { downloadUrl: `/api/v1/files/signed/${token}` } });
  })
);

export default router;
