import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Guardian } from '../guardians/guardian.model.js';
import { StudentGuardian } from '../guardians/studentGuardian.model.js';
import { Student } from '../students/student.model.js';
import { StudentAttendance } from '../attendance/studentAttendance.model.js';
import { FeeInstallment } from '../fees/feeInstallment.model.js';
import { FeePayment } from '../fees/feePayment.model.js';
import { FeeReceipt } from '../fees/feeReceipt.model.js';
import { PaymentAllocation } from '../fees/paymentAllocation.model.js';
import { Examination } from '../examinations/examination.model.js';
import { ExaminationResult } from '../examinations/examinationResult.model.js';
import { Homework } from '../homework/homework.model.js';
import { Announcement } from '../homework/announcement.model.js';
import { StudentTransportAssignment } from '../transport/studentTransportAssignment.model.js';
import { TransportRoute } from '../transport/transportRoute.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { generateFeeReceiptPdfBuffer } from '../fees/feeReceipt.service.js';
import { generateReportCardsPdfBuffer } from '../examinations/reportCard.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { forbidden, notFound } from '../../utils/AppError.js';

const router = Router();

async function getLinkedStudentIds(tenantId, userId) {
  const guardians = await new TenantRepository(Guardian, tenantId).find({ userId }, { limit: 20 });
  if (!guardians.length) return [];
  const guardianIds = guardians.map((g) => g._id);
  const links = await new TenantRepository(StudentGuardian, tenantId).find(
    { guardianId: { $in: guardianIds } },
    { limit: 50 }
  );
  return links.map((l) => String(l.studentId));
}

async function verifyChildAccess(req, _res, next) {
  try {
    const allowedIds = await getLinkedStudentIds(req.tenant._id, req.user._id);
    if (!allowedIds.includes(String(req.params.studentId))) {
      return next(forbidden('You can only access your linked children', 'PARENT_ACCESS_DENIED'));
    }
    const student = await new TenantRepository(Student, req.tenant._id).findOne(
      { _id: req.params.studentId, isDeleted: false },
      {
        populate: [
          { path: 'currentSessionId', select: 'name' },
          { path: 'currentClassId', select: 'name code' },
          { path: 'currentSectionId', select: 'name' }
        ]
      }
    );
    if (!student) return next(notFound('Student not found'));
    req.linkedStudent = student;
    return next();
  } catch (err) {
    return next(err);
  }
}

router.use(requireActiveTenant, authenticateTenant);
router.use('/parent', authorize('parent_portal:view'));

router.get(
  '/parent/children',
  asyncHandler(async (req, res) => {
    const allowedIds = await getLinkedStudentIds(req.tenant._id, req.user._id);
    if (!allowedIds.length) return sendSuccess(res, { data: [] });

    const children = await new TenantRepository(Student, req.tenant._id).find(
      { _id: { $in: allowedIds }, isDeleted: false },
      {
        limit: 50,
        populate: [
          { path: 'currentSessionId', select: 'name' },
          { path: 'currentClassId', select: 'name code' },
          { path: 'currentSectionId', select: 'name' }
        ]
      }
    );
    return sendSuccess(res, { data: children });
  })
);

router.get(
  '/parent/announcements',
  asyncHandler(async (req, res) => {
    const allowedIds = await getLinkedStudentIds(req.tenant._id, req.user._id);
    const children = allowedIds.length
      ? await new TenantRepository(Student, req.tenant._id).find({ _id: { $in: allowedIds } }, { limit: 50 })
      : [];
    const childClassIds = children.map((c) => c.currentClassId);

    const announcements = await new TenantRepository(Announcement, req.tenant._id).find(
      {
        $or: [
          { audience: { $in: ['all', 'parents'] } },
          { audience: 'specific_classes', targetClassIds: { $in: childClassIds } }
        ]
      },
      { sort: { publishAt: -1 }, limit: 100 }
    );
    return sendSuccess(res, { data: announcements });
  })
);

// Child-scoped routes guarded by verifyChildAccess
router.get(
  '/parent/children/:studentId/profile',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    return sendSuccess(res, { data: req.linkedStudent });
  })
);

router.get(
  '/parent/children/:studentId/attendance',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const filter = { studentId: req.linkedStudent._id };
    if (req.query.fromDate || req.query.toDate) {
      filter.date = {};
      if (req.query.fromDate) filter.date.$gte = new Date(`${req.query.fromDate}T00:00:00.000Z`);
      if (req.query.toDate) filter.date.$lte = new Date(`${req.query.toDate}T00:00:00.000Z`);
    }

    const records = await new TenantRepository(StudentAttendance, req.tenant._id).find(filter, {
      sort: { date: -1 },
      limit: 200
    });

    const totalDays = records.length;
    const presentDays = records.filter((r) => r.status === 'present' || r.status === 'late').length;
    const absentDays = records.filter((r) => r.status === 'absent').length;
    const percentage = totalDays > 0 ? Number(((presentDays / totalDays) * 100).toFixed(1)) : 0;

    return sendSuccess(res, {
      data: {
        summary: { totalDays, presentDays, absentDays, percentage },
        records
      }
    });
  })
);

router.get(
  '/parent/children/:studentId/fees',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const installments = await new TenantRepository(FeeInstallment, req.tenant._id).find(
      { studentId: req.linkedStudent._id },
      { sort: { dueDate: 1 }, limit: 200, populate: { path: 'feeCategoryId', select: 'name code' } }
    );
    const totalPending = installments.reduce((sum, i) => sum + Number(i.balanceAmount || 0), 0);
    const totalPaid = installments.reduce((sum, i) => sum + Number(i.paidAmount || 0), 0);

    return sendSuccess(res, {
      data: {
        summary: { totalPending, totalPaid },
        installments
      }
    });
  })
);

router.get(
  '/parent/children/:studentId/payments',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const [payments, receipts] = await Promise.all([
      new TenantRepository(FeePayment, req.tenant._id).find(
        { studentId: req.linkedStudent._id },
        { sort: { paymentDate: -1 }, limit: 100 }
      ),
      new TenantRepository(FeeReceipt, req.tenant._id).find(
        { studentId: req.linkedStudent._id },
        { sort: { issuedAt: -1 }, limit: 100 }
      )
    ]);
    const receiptByPayment = new Map(receipts.map((r) => [String(r.paymentId), r]));
    const enriched = payments.map((p) => ({
      ...p.toObject(),
      receipt: receiptByPayment.get(String(p._id)) || null
    }));
    return sendSuccess(res, { data: enriched });
  })
);

router.get(
  '/parent/children/:studentId/receipts/:receiptId/pdf',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const receipt = await new TenantRepository(FeeReceipt, req.tenant._id).findOne(
      { _id: req.params.receiptId, studentId: req.linkedStudent._id },
      { populate: { path: 'paymentId' } }
    );
    if (!receipt) throw notFound('Fee receipt not found');

    const allocations = await new TenantRepository(PaymentAllocation, req.tenant._id).find(
      { paymentId: receipt.paymentId._id },
      { populate: { path: 'installmentId', select: 'title dueDate' } }
    );
    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateFeeReceiptPdfBuffer({
      tenant: req.tenant,
      settings,
      receipt,
      payment: receipt.paymentId,
      student: req.linkedStudent,
      allocations
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${receipt.receiptNumber}.pdf"`);
    return res.send(pdfBuffer);
  })
);

router.get(
  '/parent/children/:studentId/results',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const publishedExams = await new TenantRepository(Examination, req.tenant._id).find(
      { status: 'published' },
      { limit: 100 }
    );
    const publishedIds = publishedExams.map((e) => e._id);
    if (!publishedIds.length) return sendSuccess(res, { data: [] });

    const results = await new TenantRepository(ExaminationResult, req.tenant._id).find(
      { studentId: req.linkedStudent._id, examinationId: { $in: publishedIds } },
      {
        sort: { createdAt: -1 },
        limit: 50,
        populate: [
          { path: 'examinationId', select: 'name examType startDate endDate' },
          { path: 'subjectMarks.subjectId', select: 'name code' }
        ]
      }
    );
    return sendSuccess(res, { data: results });
  })
);

router.get(
  '/parent/children/:studentId/results/:examId/report-card',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const exam = await new TenantRepository(Examination, req.tenant._id).findOne(
      { _id: req.params.examId, status: 'published' },
      { populate: { path: 'academicSessionId', select: 'name' } }
    );
    if (!exam) throw notFound('Published examination not found');

    const resultDoc = await new TenantRepository(ExaminationResult, req.tenant._id).findOne(
      { examinationId: exam._id, studentId: req.linkedStudent._id },
      {
        populate: [
          { path: 'studentId', select: 'admissionNumber firstName middleName lastName rollNumber' },
          { path: 'classId', select: 'name' },
          { path: 'sectionId', select: 'name' },
          { path: 'subjectMarks.subjectId', select: 'name code' }
        ]
      }
    );
    if (!resultDoc) throw notFound('Result not found');

    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateReportCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      examination: exam,
      results: [resultDoc]
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="report-card-${exam._id}.pdf"`);
    return res.send(pdfBuffer);
  })
);

router.get(
  '/parent/children/:studentId/homework',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const hw = await new TenantRepository(Homework, req.tenant._id).find(
      {
        academicSessionId: req.linkedStudent.currentSessionId?._id || req.linkedStudent.currentSessionId,
        classId: req.linkedStudent.currentClassId?._id || req.linkedStudent.currentClassId,
        sectionId: req.linkedStudent.currentSectionId?._id || req.linkedStudent.currentSectionId,
        status: 'published'
      },
      {
        sort: { dueDate: -1 },
        limit: 100,
        populate: { path: 'subjectId', select: 'name code' }
      }
    );
    return sendSuccess(res, { data: hw });
  })
);

router.get(
  '/parent/children/:studentId/transport',
  verifyChildAccess,
  asyncHandler(async (req, res) => {
    const assignment = await new TenantRepository(StudentTransportAssignment, req.tenant._id).findOne(
      { studentId: req.linkedStudent._id, status: 'active' },
      {
        populate: [
          { path: 'routeId', select: 'routeCode name vehicleId driverId helperName' },
          { path: 'stopId', select: 'stopName pickupTime dropTime monthlyFee landmark' }
        ]
      }
    );
    if (!assignment) return sendSuccess(res, { data: null });

    let routeDetails = assignment.routeId;
    if (routeDetails?._id) {
      routeDetails = await new TenantRepository(TransportRoute, req.tenant._id).findById(routeDetails._id, {
        populate: [
          { path: 'vehicleId', select: 'registrationNumber vehicleType model' },
          { path: 'driverId', select: 'name phone' }
        ]
      });
    }

    return sendSuccess(res, {
      data: {
        ...assignment.toObject(),
        route: routeDetails
      }
    });
  })
);

export default router;
