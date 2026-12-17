import { Router } from 'express';
import mongoose from 'mongoose';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { StudentAttendance } from './studentAttendance.model.js';
import { StaffAttendance } from './staffAttendance.model.js';
import { Student } from '../students/student.model.js';
import { Employee } from '../employees/employee.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { calculateWorkingMinutes } from '../../../../biometric-service/eventProcessor.js';
import { autoSyncAttendanceToPendingSalaries } from '../employees/salary.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { conflict, notFound } from '../../utils/AppError.js';
import {
  correctStudentAttendanceSchema,
  markStaffAttendanceSchema,
  markStudentAttendanceSchema
} from './attendance.validation.js';

const router = Router();

function toUtcMidnight(dateStr) {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

router.use(requireActiveTenant, authenticateTenant);

// Student Attendance
router.get(
  '/student-attendance',
  authorize('student_attendance:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StudentAttendance, req.tenant._id);
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.classId) filter.classId = req.query.classId;
    if (req.query.sectionId) filter.sectionId = req.query.sectionId;
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.date) {
      filter.date = toUtcMidnight(req.query.date);
    } else if (req.query.fromDate || req.query.toDate) {
      filter.date = {};
      if (req.query.fromDate) filter.date.$gte = toUtcMidnight(req.query.fromDate);
      if (req.query.toDate) filter.date.$lte = toUtcMidnight(req.query.toDate);
    }

    const items = await repo.find(filter, {
      sort: { date: -1 },
      limit: 500,
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName lastName rollNumber' },
        { path: 'classId', select: 'name code' },
        { path: 'sectionId', select: 'name' }
      ]
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/student-attendance',
  authorize('student_attendance:create'),
  validate({ body: markStudentAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const [sessionDoc, cls, sec] = await Promise.all([
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.academicSessionId),
      new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.classId),
      new TenantRepository(Section, req.tenant._id).findById(req.body.sectionId)
    ]);
    if (!sessionDoc || !cls || !sec) {
      throw notFound('Session, class, or section not found');
    }

    const normalizedDate = toUtcMidnight(req.body.date);
    const repo = new TenantRepository(StudentAttendance, req.tenant._id);
    const studentIds = req.body.records.map((r) => r.studentId);

    const existingRecords = await repo.find(
      { studentId: { $in: studentIds }, date: normalizedDate },
      { limit: 500 }
    );

    if (existingRecords.length > 0 && !req.body.allowOverwrite) {
      throw conflict(
        'Attendance already marked for one or more students on this date',
        'DUPLICATE_ATTENDANCE'
      );
    }

    const validStudents = await new TenantRepository(Student, req.tenant._id).find(
      { _id: { $in: studentIds }, isDeleted: false },
      { limit: 500 }
    );
    if (validStudents.length !== new Set(studentIds).size) {
      throw notFound('One or more students do not belong to this school');
    }

    const existingByStudent = new Map(existingRecords.map((r) => [String(r.studentId), r]));
    const saved = [];
    const absentStudentIds = [];

    for (const rec of req.body.records) {
      const existing = existingByStudent.get(String(rec.studentId));
      if (existing) {
        const updated = await repo.updateOneById(existing._id, {
          $set: {
            status: rec.status,
            remarks: rec.remarks,
            correctedBy: req.user._id,
            correctedAt: new Date()
          }
        });
        saved.push(updated);
      } else {
        const created = await repo.create({
          academicSessionId: sessionDoc._id,
          studentId: rec.studentId,
          classId: cls._id,
          sectionId: sec._id,
          date: normalizedDate,
          status: rec.status,
          remarks: rec.remarks,
          markedBy: req.user._id
        });
        saved.push(created);
      }

      if (rec.status === 'absent') {
        absentStudentIds.push(rec.studentId);
      }
    }

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'student_attendance',
      action: 'attendance_marked',
      entityType: 'StudentAttendance',
      after: { date: req.body.date, count: saved.length, absentCount: absentStudentIds.length },
      req
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: `Attendance saved for ${saved.length} students`,
      data: {
        count: saved.length,
        absentAlertsCount: absentStudentIds.length,
        records: saved
      }
    });
  })
);

router.patch(
  '/student-attendance/:id',
  authorize('student_attendance:update'),
  validate({ body: correctStudentAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StudentAttendance, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Attendance record not found');

    const updated = await repo.updateOneById(existing._id, {
      $set: {
        status: req.body.status,
        remarks: req.body.remarks,
        correctedBy: req.user._id,
        correctedAt: new Date()
      }
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'student_attendance',
      action: 'attendance_corrected',
      entityType: 'StudentAttendance',
      entityId: existing._id,
      before: { status: existing.status },
      after: { status: updated.status },
      req
    });

    return sendSuccess(res, { message: 'Attendance corrected', data: updated });
  })
);

router.get(
  '/student-attendance/report',
  authorize('student_attendance:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StudentAttendance, req.tenant._id);
    const match = {};
    if (req.query.classId && mongoose.Types.ObjectId.isValid(req.query.classId)) {
      match.classId = new mongoose.Types.ObjectId(req.query.classId);
    }
    if (req.query.sectionId && mongoose.Types.ObjectId.isValid(req.query.sectionId)) {
      match.sectionId = new mongoose.Types.ObjectId(req.query.sectionId);
    }
    if (req.query.fromDate || req.query.toDate) {
      match.date = {};
      if (req.query.fromDate) match.date.$gte = toUtcMidnight(req.query.fromDate);
      if (req.query.toDate) match.date.$lte = toUtcMidnight(req.query.toDate);
    }

    const summary = await repo.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$studentId',
          totalDays: { $sum: 1 },
          presentDays: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          absentDays: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          lateDays: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          leaveDays: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } }
        }
      },
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $project: {
          _id: 0,
          studentId: '$_id',
          admissionNumber: '$student.admissionNumber',
          name: { $concat: ['$student.firstName', ' ', '$student.lastName'] },
          totalDays: 1,
          presentDays: 1,
          absentDays: 1,
          lateDays: 1,
          leaveDays: 1,
          attendancePercent: {
            $round: [
              {
                $multiply: [
                  { $divide: [{ $add: ['$presentDays', '$lateDays'] }, { $max: ['$totalDays', 1] }] },
                  100
                ]
              },
              1
            ]
          }
        }
      },
      { $sort: { admissionNumber: 1 } }
    ]);

    return sendSuccess(res, { data: summary });
  })
);

// Staff Attendance
router.get(
  '/staff-attendance',
  authorize('staff_attendance:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StaffAttendance, req.tenant._id);
    const filter = {};
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    if (req.query.source) filter.source = req.query.source;
    if (req.query.date) {
      filter.date = toUtcMidnight(req.query.date);
    } else if (req.query.fromDate || req.query.toDate) {
      filter.date = {};
      if (req.query.fromDate) filter.date.$gte = toUtcMidnight(req.query.fromDate);
      if (req.query.toDate) filter.date.$lte = toUtcMidnight(req.query.toDate);
    }

    const items = await repo.find(filter, {
      sort: { date: -1 },
      limit: 500,
      populate: { path: 'employeeId', select: 'employeeCode firstName lastName designation department' }
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/staff-attendance',
  authorize('staff_attendance:create'),
  validate({ body: markStaffAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const normalizedDate = toUtcMidnight(req.body.date);
    const repo = new TenantRepository(StaffAttendance, req.tenant._id);
    const empIds = req.body.records.map((r) => r.employeeId);

    const employees = await new TenantRepository(Employee, req.tenant._id).find(
      { _id: { $in: empIds }, isDeleted: false },
      { limit: 500 }
    );
    if (employees.length !== new Set(empIds).size) {
      throw notFound('One or more employees not found in this school');
    }

    const results = [];
    for (const rec of req.body.records) {
      const workingMinutes = calculateWorkingMinutes(rec.checkInAt, rec.checkOutAt);
      const existing = await repo.findOne({ employeeId: rec.employeeId, date: normalizedDate });
      if (existing) {
        const updated = await repo.updateOneById(existing._id, {
          $set: {
            status: rec.status,
            checkInAt: rec.checkInAt ?? existing.checkInAt,
            checkOutAt: rec.checkOutAt ?? existing.checkOutAt,
            workingMinutes: workingMinutes || existing.workingMinutes,
            source: 'manual',
            remarks: rec.remarks,
            markedBy: req.user._id
          }
        });
        results.push(updated);
      } else {
        const created = await repo.create({
          employeeId: rec.employeeId,
          date: normalizedDate,
          status: rec.status,
          checkInAt: rec.checkInAt || null,
          checkOutAt: rec.checkOutAt || null,
          workingMinutes,
          source: 'manual',
          remarks: rec.remarks,
          markedBy: req.user._id
        });
        results.push(created);
      }
    }

    const salaryMonth = normalizedDate.toISOString().slice(0, 7);
    const syncResult = await autoSyncAttendanceToPendingSalaries({
      tenantId: req.tenant._id,
      salaryMonth,
      employeeIds: empIds
    });

    return sendSuccess(res, {
      statusCode: 201,
      message:
        syncResult.updatedCount > 0
          ? `Staff attendance saved & auto-synced to ${syncResult.updatedCount} payroll record(s)`
          : 'Staff attendance saved',
      data: results,
      meta: { payrollSyncedCount: syncResult.updatedCount, salaryMonth }
    });
  })
);

router.get(
  '/staff-attendance/report',
  authorize('staff_attendance:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StaffAttendance, req.tenant._id);
    const match = {};
    if (req.query.fromDate || req.query.toDate) {
      match.date = {};
      if (req.query.fromDate) match.date.$gte = toUtcMidnight(req.query.fromDate);
      if (req.query.toDate) match.date.$lte = toUtcMidnight(req.query.toDate);
    }

    const report = await repo.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$employeeId',
          totalDays: { $sum: 1 },
          presentDays: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
          lateDays: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
          absentDays: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
          totalWorkingMinutes: { $sum: '$workingMinutes' }
        }
      },
      {
        $lookup: {
          from: 'employees',
          localField: '_id',
          foreignField: '_id',
          as: 'employee'
        }
      },
      { $unwind: '$employee' },
      {
        $project: {
          _id: 0,
          employeeId: '$_id',
          employeeCode: '$employee.employeeCode',
          name: { $concat: ['$employee.firstName', ' ', '$employee.lastName'] },
          totalDays: 1,
          presentDays: 1,
          lateDays: 1,
          absentDays: 1,
          totalWorkingHours: { $round: [{ $divide: ['$totalWorkingMinutes', 60] }, 1] }
        }
      },
      { $sort: { employeeCode: 1 } }
    ]);

    return sendSuccess(res, { data: report });
  })
);

export default router;
