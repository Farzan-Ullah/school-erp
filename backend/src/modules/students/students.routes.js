import { Router } from 'express';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { createUploadMiddleware } from '../../middleware/upload.js';
import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Student } from './student.model.js';
import { Guardian } from '../guardians/guardian.model.js';
import { StudentGuardian } from '../guardians/studentGuardian.model.js';
import { StudentDocument } from './studentDocument.model.js';
import { StudentPromotion } from './studentPromotion.model.js';
import { StudentTransfer } from './studentTransfer.model.js';
import { ImportJob } from './importJob.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { GeneratedDocument } from '../files/generatedDocument.model.js';
import { User } from '../users/user.model.js';
import { SchoolMembership } from '../users/schoolMembership.model.js';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/userRole.model.js';
import { StudentAttendance } from '../attendance/studentAttendance.model.js';
import { FeeInstallment } from '../fees/feeInstallment.model.js';
import { FeePayment } from '../fees/feePayment.model.js';
import { ExaminationResult } from '../examinations/examinationResult.model.js';
import { StudentTransportAssignment } from '../transport/studentTransportAssignment.model.js';
import { hashPassword } from '../../utils/crypto.js';
import { assertStudentQuota } from '../../services/planLimits.service.js';
import {
  createSignedDownloadToken,
  readPrivateFileBuffer,
  savePrivateFile
} from '../../services/storage.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { seedDefaultStudents } from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { badRequest, notFound } from '../../utils/AppError.js';
import {
  commitStudentImport,
  generateStudentTemplateBuffer,
  parseSpreadsheetRows,
  validateStudentImportRows
} from './studentImport.service.js';
import { generateIdCardsPdfBuffer } from './idCard.service.js';
import {
  bulkGenerateIdCardsSchema,
  createStudentSchema,
  linkGuardianSchema,
  promoteStudentSchema,
  transferStudentSchema,
  updateGuardianSchema,
  updateStudentSchema
} from './students.validation.js';

const router = Router();
const docUpload = createUploadMiddleware({ maxMb: 10 });
const photoUpload = createUploadMiddleware({ imagesOnly: true, maxMb: 3 });

router.use(requireActiveTenant, authenticateTenant);

// Static sub-routes MUST precede /students/:id
router.post(
  '/students/seed-defaults',
  authorize('students:create'),
  asyncHandler(async (req, res) => {
    const perSec = req.body?.studentsPerSection ? Number(req.body.studentsPerSection) : 3;
    const result = await seedDefaultStudents(req.tenant, { studentsPerSection: perSec });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'students',
      action: 'students_seeded',
      entityType: 'Student',
      after: result,
      req
    });

    return sendSuccess(res, {
      statusCode: 201,
      message:
        result.createdCount > 0
          ? `Seeded ${result.createdCount} students across classes and sections (total: ${result.totalStudentsCount})`
          : `All classes & sections already populated (total: ${result.totalStudentsCount} students)`,
      data: result
    });
  })
);

router.get(
  '/students/import-template',
  authorize('students:create'),
  asyncHandler(async (_req, res) => {
    const buffer = await generateStudentTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="student-import-template.xlsx"');
    return res.send(buffer);
  })
);

router.post(
  '/students/bulk-import',
  authorize('students:create'),
  docUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Spreadsheet file (.xlsx or .csv) is required');
    const { academicSessionId, mode = 'preview' } = req.body;
    if (!academicSessionId) throw badRequest('academicSessionId is required');

    let columnMapping = {};
    if (req.body.columnMapping) {
      try {
        columnMapping =
          typeof req.body.columnMapping === 'string'
            ? JSON.parse(req.body.columnMapping)
            : req.body.columnMapping;
      } catch {
        throw badRequest('Invalid columnMapping JSON');
      }
    }

    if (mode === 'preview') {
      const { headers, rows } = await parseSpreadsheetRows(
        req.file.buffer,
        req.file.originalname,
        columnMapping
      );
      const validation = await validateStudentImportRows({
        tenantId: req.tenant._id,
        rows,
        academicSessionId
      });
      return sendSuccess(res, {
        message: 'Import preview validated',
        data: {
          headers,
          totalRows: validation.totalRows,
          validCount: validation.validCount,
          errorCount: validation.errorCount,
          previewRows: validation.validRows.slice(0, 50),
          errors: validation.errors
        }
      });
    }

    const job = await commitStudentImport({
      tenant: req.tenant,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      academicSessionId,
      columnMapping,
      userId: req.user._id
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'students',
      action: 'bulk_import_completed',
      entityType: 'ImportJob',
      entityId: job._id,
      after: { totalRows: job.totalRows, successRows: job.successRows, failedRows: job.failedRows },
      req
    });

    return sendSuccess(res, { statusCode: 201, message: 'Student import processed', data: job });
  })
);

router.get(
  '/students/import-jobs',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(ImportJob, req.tenant._id);
    const jobs = await repo.find({}, { sort: { createdAt: -1 }, limit: 50 });
    return sendSuccess(res, { data: jobs });
  })
);

router.get(
  '/students/import-jobs/:jobId',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(ImportJob, req.tenant._id);
    const job = await repo.findById(req.params.jobId);
    if (!job) throw notFound('Import job not found');
    return sendSuccess(res, { data: job });
  })
);

router.get(
  '/students/import-jobs/:jobId/error-report',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(ImportJob, req.tenant._id);
    const job = await repo.findById(req.params.jobId);
    if (!job) throw notFound('Import job not found');
    if (!job.errorReportFileId) throw notFound('No error report for this job');

    const { file, buffer } = await readPrivateFileBuffer({
      tenantId: req.tenant._id,
      fileId: job.errorReportFileId
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
    return res.send(buffer);
  })
);

router.post(
  '/students/id-cards/bulk-generate',
  authorize('students:export'),
  validate({ body: bulkGenerateIdCardsSchema }),
  asyncHandler(async (req, res) => {
    const studentRepo = new TenantRepository(Student, req.tenant._id);
    const filter = { isDeleted: false, status: 'active' };
    if (req.body.studentIds?.length) filter._id = { $in: req.body.studentIds };
    if (req.body.classId) filter.currentClassId = req.body.classId;
    if (req.body.sectionId) filter.currentSectionId = req.body.sectionId;

    const students = await studentRepo.find(filter, {
      limit: 200,
      populate: [
        { path: 'currentSessionId', select: 'name' },
        { path: 'currentClassId', select: 'name code' },
        { path: 'currentSectionId', select: 'name' }
      ]
    });
    if (students.length === 0) throw notFound('No matching students found for ID cards');

    const enriched = await enrichStudentsForIdCard(req.tenant._id, students);
    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateIdCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      students: enriched,
      template: req.body.template
    });

    const storedFile = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: pdfBuffer,
      originalName: `student-id-cards-${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      module: 'id_cards',
      uploadedBy: req.user._id
    });

    const genDoc = await new TenantRepository(GeneratedDocument, req.tenant._id).create({
      docType: 'bulk_id_cards',
      fileId: storedFile._id,
      referenceIds: students.map((s) => s._id),
      status: 'ready',
      generatedBy: req.user._id
    });

    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: storedFile._id });
    return sendSuccess(res, {
      statusCode: 201,
      message: `Generated ${students.length} student ID cards`,
      data: {
        documentId: genDoc._id,
        fileId: storedFile._id,
        count: students.length,
        downloadUrl: `/api/v1/files/signed/${token}`
      }
    });
  })
);

async function enrichStudentsForIdCard(tenantId, students) {
  const sgRepo = new TenantRepository(StudentGuardian, tenantId);
  const studentIds = students.map((s) => s._id);
  const links = await sgRepo.find(
    { studentId: { $in: studentIds }, isPrimary: true },
    { limit: 500, populate: { path: 'guardianId', select: 'phone' } }
  );
  const phoneMap = new Map(links.map((l) => [String(l.studentId), l.guardianId?.phone || '']));

  const results = [];
  for (const s of students) {
    let photoBuffer = null;
    if (s.photoFileId) {
      try {
        const read = await readPrivateFileBuffer({ tenantId, fileId: s.photoFileId });
        photoBuffer = read.buffer;
      } catch {
        photoBuffer = null;
      }
    }
    results.push({
      ...s.toObject(),
      guardianPhone: phoneMap.get(String(s._id)) || '',
      photoBuffer
    });
  }
  return results;
}

// Student List & Registration
router.get(
  '/students',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const { page, limit, sort } = parsePagination(req.query);
    const filter = { isDeleted: false };
    if (req.query.sessionId) filter.currentSessionId = req.query.sessionId;
    if (req.query.classId) filter.currentClassId = req.query.classId;
    if (req.query.sectionId) filter.currentSectionId = req.query.sectionId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.gender) filter.gender = req.query.gender;
    if (req.query.search) {
      filter.$or = [
        { firstName: { $regex: req.query.search, $options: 'i' } },
        { middleName: { $regex: req.query.search, $options: 'i' } },
        { lastName: { $regex: req.query.search, $options: 'i' } },
        { admissionNumber: { $regex: req.query.search, $options: 'i' } }
      ];
    }

    const repo = new TenantRepository(Student, req.tenant._id);
    const result = await repo.paginate(filter, {
      page,
      limit,
      sort,
      populate: [
        { path: 'currentSessionId', select: 'name' },
        { path: 'currentClassId', select: 'name code' },
        { path: 'currentSectionId', select: 'name' }
      ]
    });

    const studentIds = result.items.map((s) => s._id);
    const guardianLinks = studentIds.length
      ? await new TenantRepository(StudentGuardian, req.tenant._id).find(
          { studentId: { $in: studentIds } },
          {
            sort: { isPrimary: -1, createdAt: 1 },
            limit: studentIds.length * 3,
            populate: { path: 'guardianId', select: 'primaryGuardianName phone email' }
          }
        )
      : [];

    const primaryGuardianMap = new Map();
    for (const link of guardianLinks) {
      const key = String(link.studentId);
      if (!primaryGuardianMap.has(key) && link.guardianId) {
        primaryGuardianMap.set(key, {
          name: link.guardianId.primaryGuardianName,
          phone: link.guardianId.phone,
          email: link.guardianId.email || '',
          relationship: link.relationship
        });
      }
    }

    const enrichedItems = result.items.map((item) => {
      const obj = typeof item.toObject === 'function' ? item.toObject() : item;
      return {
        ...obj,
        primaryGuardian: primaryGuardianMap.get(String(obj._id)) || null
      };
    });

    return sendSuccess(res, { data: enrichedItems, meta: result.meta });
  })
);

router.post(
  '/students',
  authorize('students:create'),
  validate({ body: createStudentSchema }),
  asyncHandler(async (req, res) => {
    const [sessionDoc, classDoc, sectionDoc] = await Promise.all([
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.currentSessionId),
      new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.currentClassId),
      new TenantRepository(Section, req.tenant._id).findById(req.body.currentSectionId)
    ]);
    if (!sessionDoc || !classDoc || !sectionDoc) {
      throw notFound('Academic session, class, or section not found in this school');
    }

    const repo = new TenantRepository(Student, req.tenant._id);
    const currentCount = await repo.countDocuments({ isDeleted: false });
    await assertStudentQuota({ tenant: req.tenant, currentStudentCount: currentCount });

    const created = await withTransaction(async (session) => {
      const sRepo = new TenantRepository(Student, req.tenant._id);
      const { guardian, ...studentFields } = req.body;
      const student = await sRepo.create(studentFields, session);

      if (guardian) {
        const gRepo = new TenantRepository(Guardian, req.tenant._id);
        const sgRepo = new TenantRepository(StudentGuardian, req.tenant._id);
        const guardianDoc = await gRepo.create(guardian, session);
        await sgRepo.create(
          {
            studentId: student._id,
            guardianId: guardianDoc._id,
            relationship: guardian.relationship || 'Parent',
            isPrimary: true
          },
          session
        );
      }
      return student;
    });

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'students',
      action: 'student_created',
      entityType: 'Student',
      entityId: created._id,
      after: { admissionNumber: created.admissionNumber },
      req
    });

    return sendSuccess(res, { statusCode: 201, message: 'Student registered', data: created });
  })
);

router.get(
  '/students/:id',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Student, req.tenant._id);
    const student = await repo.findOne(
      { _id: req.params.id, isDeleted: false },
      {
        populate: [
          { path: 'currentSessionId', select: 'name' },
          { path: 'currentClassId', select: 'name code' },
          { path: 'currentSectionId', select: 'name' }
        ]
      }
    );
    if (!student) throw notFound('Student not found');

    const [
      guardians,
      promotions,
      transfers,
      documents,
      attendanceRecords,
      installments,
      recentPayments,
      transport,
      examResults
    ] = await Promise.all([
      new TenantRepository(StudentGuardian, req.tenant._id).find(
        { studentId: student._id },
        { sort: { isPrimary: -1, createdAt: 1 }, populate: { path: 'guardianId' } }
      ),
      new TenantRepository(StudentPromotion, req.tenant._id).find(
        { studentId: student._id },
        {
          sort: { promotedAt: -1 },
          populate: [
            { path: 'fromSessionId', select: 'name' },
            { path: 'toSessionId', select: 'name' },
            { path: 'fromClassId', select: 'name' },
            { path: 'toClassId', select: 'name' },
            { path: 'fromSectionId', select: 'name' },
            { path: 'toSectionId', select: 'name' }
          ]
        }
      ),
      new TenantRepository(StudentTransfer, req.tenant._id).find(
        { studentId: student._id },
        {
          sort: { effectiveDate: -1 },
          populate: [
            { path: 'fromClassId', select: 'name' },
            { path: 'toClassId', select: 'name' },
            { path: 'fromSectionId', select: 'name' },
            { path: 'toSectionId', select: 'name' }
          ]
        }
      ),
      new TenantRepository(StudentDocument, req.tenant._id).find(
        { studentId: student._id },
        { sort: { createdAt: -1 }, populate: { path: 'fileId', select: 'originalName mimeType sizeBytes' } }
      ),
      new TenantRepository(StudentAttendance, req.tenant._id).find(
        { studentId: student._id },
        { sort: { date: -1 }, limit: 200 }
      ),
      new TenantRepository(FeeInstallment, req.tenant._id).find(
        { studentId: student._id },
        {
          sort: { dueDate: 1 },
          limit: 60,
          populate: [{ path: 'feeCategoryId', select: 'name' }, { path: 'academicSessionId', select: 'name' }]
        }
      ),
      new TenantRepository(FeePayment, req.tenant._id).find(
        { studentId: student._id },
        { sort: { paymentDate: -1 }, limit: 25 }
      ),
      new TenantRepository(StudentTransportAssignment, req.tenant._id).findOne(
        { studentId: student._id, status: 'active' },
        {
          populate: [
            { path: 'routeId', select: 'routeCode name' },
            { path: 'stopId', select: 'stopName pickupTime dropTime monthlyFee' }
          ]
        }
      ),
      new TenantRepository(ExaminationResult, req.tenant._id).find(
        { studentId: student._id },
        {
          sort: { createdAt: -1 },
          limit: 10,
          populate: [
            { path: 'examinationId', select: 'name examType startDate' },
            { path: 'subjectMarks.subjectId', select: 'name code' }
          ]
        }
      )
    ]);

    const photoUrl = student.photoFileId
      ? `/api/v1/files/signed/${createSignedDownloadToken({
          tenantId: req.tenant._id,
          fileId: student.photoFileId
        })}`
      : null;

    const attendanceCounts = attendanceRecords.reduce(
      (acc, r) => {
        acc.totalDays += 1;
        if (r.status === 'present') acc.present += 1;
        else if (r.status === 'late') acc.late += 1;
        else if (r.status === 'leave') acc.leave += 1;
        else if (r.status === 'absent') acc.absent += 1;
        return acc;
      },
      { totalDays: 0, present: 0, absent: 0, late: 0, leave: 0 }
    );
    const attendancePercentage = attendanceCounts.totalDays
      ? Math.round(((attendanceCounts.present + attendanceCounts.late) / attendanceCounts.totalDays) * 100)
      : 0;

    const now = new Date();
    const feeTotals = installments.reduce(
      (acc, inst) => {
        acc.totalBilled += Number(inst.amount || 0) - Number(inst.discountAmount || 0) + Number(inst.lateFeeAmount || 0);
        acc.totalPaid += Number(inst.paidAmount || 0);
        acc.totalPending += Number(inst.balanceAmount || 0);
        if (Number(inst.balanceAmount || 0) > 0 && new Date(inst.dueDate) < now) {
          acc.overdueCount += 1;
        }
        return acc;
      },
      { totalBilled: 0, totalPaid: 0, totalPending: 0, overdueCount: 0 }
    );

    return sendSuccess(res, {
      data: {
        student,
        photoUrl,
        guardians,
        promotions,
        transfers,
        documents,
        attendanceSummary: {
          ...attendanceCounts,
          percentage: attendancePercentage,
          recentRecords: attendanceRecords.slice(0, 15)
        },
        feeSummary: {
          ...feeTotals,
          installments,
          recentPayments
        },
        transport: transport || null,
        examResults
      }
    });
  })
);

router.patch(
  '/students/:id',
  authorize('students:update'),
  validate({ body: updateStudentSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Student, req.tenant._id);
    const existing = await repo.findOne({ _id: req.params.id, isDeleted: false });
    if (!existing) throw notFound('Student not found');

    if (req.body.currentSessionId) {
      const s = await new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.currentSessionId);
      if (!s) throw notFound('Academic session not found in this school');
    }
    if (req.body.currentClassId) {
      const c = await new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.currentClassId);
      if (!c) throw notFound('Class not found in this school');
    }
    if (req.body.currentSectionId) {
      const sec = await new TenantRepository(Section, req.tenant._id).findById(req.body.currentSectionId);
      if (!sec) throw notFound('Section not found in this school');
    }

    const updated = await repo.updateOneById(
      existing._id,
      { $set: req.body },
      {
        populate: [
          { path: 'currentSessionId', select: 'name' },
          { path: 'currentClassId', select: 'name code' },
          { path: 'currentSectionId', select: 'name' }
        ]
      }
    );

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'students',
      action: 'student_updated',
      entityType: 'Student',
      entityId: existing._id,
      after: req.body,
      req
    });

    return sendSuccess(res, { message: 'Student updated', data: updated });
  })
);

router.delete(
  '/students/:id',
  authorize('students:delete'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Student, req.tenant._id);
    const deleted = await repo.updateOneById(req.params.id, { $set: { isDeleted: true, status: 'inactive' } });
    if (!deleted) throw notFound('Student not found');

    await recordTenantAudit({
      tenantId: req.tenant._id,
      actorUserId: req.user._id,
      module: 'students',
      action: 'student_archived',
      entityType: 'Student',
      entityId: deleted._id,
      after: { admissionNumber: deleted.admissionNumber },
      req
    });

    return sendSuccess(res, { message: 'Student archived' });
  })
);

router.post(
  '/students/:id/photo',
  authorize('students:update'),
  photoUpload.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('Photo image file is required');
    const repo = new TenantRepository(Student, req.tenant._id);
    const student = await repo.findOne({ _id: req.params.id, isDeleted: false });
    if (!student) throw notFound('Student not found');

    const stored = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      module: 'student_photos',
      uploadedBy: req.user._id
    });

    const updated = await repo.updateOneById(student._id, { $set: { photoFileId: stored._id } });
    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: stored._id });
    return sendSuccess(res, {
      message: 'Student photo uploaded',
      data: {
        student: updated,
        photoUrl: `/api/v1/files/signed/${token}`
      }
    });
  })
);

// Guardians
router.get(
  '/students/:id/guardians',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const sgRepo = new TenantRepository(StudentGuardian, req.tenant._id);
    const links = await sgRepo.find(
      { studentId: req.params.id },
      { populate: { path: 'guardianId' } }
    );
    return sendSuccess(res, { data: links });
  })
);

router.post(
  '/students/:id/guardians',
  authorize('students:update'),
  validate({ body: linkGuardianSchema }),
  asyncHandler(async (req, res) => {
    const student = await new TenantRepository(Student, req.tenant._id).findOne({
      _id: req.params.id,
      isDeleted: false
    });
    if (!student) throw notFound('Student not found');

    const { isPrimary, canPickup, receivesNotifications, ...guardianData } = req.body;
    const guardian = await new TenantRepository(Guardian, req.tenant._id).create(guardianData);
    const link = await new TenantRepository(StudentGuardian, req.tenant._id).create({
      studentId: student._id,
      guardianId: guardian._id,
      relationship: guardianData.relationship,
      isPrimary,
      canPickup,
      receivesNotifications
    });

    return sendSuccess(res, { statusCode: 201, message: 'Guardian linked', data: { guardian, link } });
  })
);

router.patch(
  '/students/:id/guardians/:guardianId',
  authorize('students:update'),
  validate({ body: updateGuardianSchema }),
  asyncHandler(async (req, res) => {
    const sgRepo = new TenantRepository(StudentGuardian, req.tenant._id);
    const link = await sgRepo.findOne({ studentId: req.params.id, guardianId: req.params.guardianId });
    if (!link) throw notFound('Guardian link not found for this student');

    const { isPrimary, canPickup, receivesNotifications, relationship, ...guardianFields } = req.body;
    const gRepo = new TenantRepository(Guardian, req.tenant._id);
    const updatedGuardian =
      Object.keys(guardianFields).length > 0
        ? await gRepo.updateOneById(req.params.guardianId, { $set: guardianFields })
        : await gRepo.findById(req.params.guardianId);

    const linkUpdates = {};
    if (isPrimary !== undefined) linkUpdates.isPrimary = isPrimary;
    if (canPickup !== undefined) linkUpdates.canPickup = canPickup;
    if (receivesNotifications !== undefined) linkUpdates.receivesNotifications = receivesNotifications;
    if (relationship !== undefined) linkUpdates.relationship = relationship;

    const updatedLink =
      Object.keys(linkUpdates).length > 0
        ? await sgRepo.updateOneById(link._id, { $set: linkUpdates })
        : link;

    return sendSuccess(res, {
      message: 'Guardian updated',
      data: { guardian: updatedGuardian, link: updatedLink }
    });
  })
);

router.delete(
  '/students/:id/guardians/:guardianId',
  authorize('students:update'),
  asyncHandler(async (req, res) => {
    const sgRepo = new TenantRepository(StudentGuardian, req.tenant._id);
    const link = await sgRepo.findOne({ studentId: req.params.id, guardianId: req.params.guardianId });
    if (!link) throw notFound('Guardian link not found for this student');
    await sgRepo.deleteOneById(link._id);
    return sendSuccess(res, { message: 'Guardian unlinked from student' });
  })
);

// Enable Parent Portal login for a Guardian
router.post(
  '/students/:id/guardians/:guardianId/enable-portal',
  authorize('roles_users:create'),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password || password.length < 8) {
      throw badRequest('Valid email and password (min 8 chars) are required');
    }

    const sgRepo = new TenantRepository(StudentGuardian, req.tenant._id);
    const link = await sgRepo.findOne({ studentId: req.params.id, guardianId: req.params.guardianId });
    if (!link) throw notFound('Guardian link not found for this student');

    const guardianRepo = new TenantRepository(Guardian, req.tenant._id);
    const guardian = await guardianRepo.findById(req.params.guardianId);
    if (!guardian) throw notFound('Guardian not found');

    const parentRole = await new TenantRepository(Role, req.tenant._id).findOne({ slug: 'parent' });
    if (!parentRole) throw notFound('Parent role not found in school');

    const normalizedEmail = String(email).trim().toLowerCase();
    const result = await withTransaction(async (session) => {
      let user = await User.findOne({ email: normalizedEmail }).session(session || null);
      if (!user) {
        const passwordHash = await hashPassword(password);
        const [created] = await User.create(
          [
            {
              firstName: guardian.primaryGuardianName || 'Parent',
              lastName: '',
              email: normalizedEmail,
              phone: guardian.phone,
              passwordHash,
              isActive: true
            }
          ],
          session ? { session } : undefined
        );
        user = created;
      }

      const memRepo = new TenantRepository(SchoolMembership, req.tenant._id);
      const existingMem = await memRepo.findOne({ userId: user._id }, { session });
      if (!existingMem) {
        await memRepo.create({ userId: user._id, status: 'active', invitedBy: req.user._id }, session);
      }

      const urRepo = new TenantRepository(UserRole, req.tenant._id);
      const existingRole = await urRepo.findOne({ userId: user._id, roleId: parentRole._id }, { session });
      if (!existingRole) {
        await urRepo.create({ userId: user._id, roleId: parentRole._id, assignedBy: req.user._id }, session);
      }

      const updatedGuardian = await guardianRepo.updateOneById(
        guardian._id,
        { $set: { userId: user._id, email: normalizedEmail } },
        { session }
      );
      return { user: { id: user._id, email: user.email }, guardian: updatedGuardian };
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Parent portal access enabled',
      data: result
    });
  })
);

// Student Documents
router.get(
  '/students/:id/documents',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const docs = await new TenantRepository(StudentDocument, req.tenant._id).find(
      { studentId: req.params.id },
      { populate: { path: 'fileId', select: 'originalName mimeType sizeBytes' } }
    );
    return sendSuccess(res, { data: docs });
  })
);

router.post(
  '/students/:id/documents',
  authorize('students:update'),
  docUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw badRequest('File is required');
    const student = await new TenantRepository(Student, req.tenant._id).findOne({
      _id: req.params.id,
      isDeleted: false
    });
    if (!student) throw notFound('Student not found');

    const stored = await savePrivateFile({
      tenantId: req.tenant._id,
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      module: 'student_documents',
      uploadedBy: req.user._id
    });

    const doc = await new TenantRepository(StudentDocument, req.tenant._id).create({
      studentId: student._id,
      documentType: req.body.documentType || 'other',
      title: req.body.title || req.file.originalname,
      fileId: stored._id,
      uploadedBy: req.user._id
    });

    return sendSuccess(res, { statusCode: 201, message: 'Student document uploaded', data: doc });
  })
);

router.get(
  '/students/:id/documents/:docId/download',
  authorize('students:view'),
  asyncHandler(async (req, res) => {
    const doc = await new TenantRepository(StudentDocument, req.tenant._id).findOne({
      _id: req.params.docId,
      studentId: req.params.id
    });
    if (!doc) throw notFound('Student document not found');
    const token = createSignedDownloadToken({ tenantId: req.tenant._id, fileId: doc.fileId });
    return sendSuccess(res, { data: { downloadUrl: `/api/v1/files/signed/${token}` } });
  })
);

router.delete(
  '/students/:id/documents/:docId',
  authorize('students:update'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(StudentDocument, req.tenant._id);
    const deleted = await repo.deleteOne({ _id: req.params.docId, studentId: req.params.id });
    if (!deleted) throw notFound('Student document not found');
    return sendSuccess(res, { message: 'Student document removed' });
  })
);

// Promote & Transfer
router.post(
  '/students/:id/promote',
  authorize('students:update'),
  validate({ body: promoteStudentSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (session) => {
      const sRepo = new TenantRepository(Student, req.tenant._id);
      const student = await sRepo.findOne({ _id: req.params.id, isDeleted: false }, { session });
      if (!student) throw notFound('Student not found');

      const [toSess, toCls, toSec] = await Promise.all([
        new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.toSessionId, { session }),
        new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.toClassId, { session }),
        new TenantRepository(Section, req.tenant._id).findById(req.body.toSectionId, { session })
      ]);
      if (!toSess || !toCls || !toSec) {
        throw notFound('Target session, class, or section not found');
      }

      const promoRepo = new TenantRepository(StudentPromotion, req.tenant._id);
      const promo = await promoRepo.create(
        {
          studentId: student._id,
          fromSessionId: student.currentSessionId,
          fromClassId: student.currentClassId,
          fromSectionId: student.currentSectionId,
          toSessionId: toSess._id,
          toClassId: toCls._id,
          toSectionId: toSec._id,
          newRollNumber: req.body.newRollNumber,
          promotionType: req.body.promotionType,
          remarks: req.body.remarks,
          promotedBy: req.user._id
        },
        session
      );

      const updatedStudent = await sRepo.updateOneById(
        student._id,
        {
          $set: {
            currentSessionId: toSess._id,
            currentClassId: toCls._id,
            currentSectionId: toSec._id,
            rollNumber: req.body.newRollNumber,
            status: req.body.promotionType === 'graduated' ? 'graduated' : 'active'
          }
        },
        { session }
      );

      return { promotion: promo, student: updatedStudent };
    });

    return sendSuccess(res, { message: 'Student promoted successfully', data: result });
  })
);

router.post(
  '/students/:id/transfer',
  authorize('students:update'),
  validate({ body: transferStudentSchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (session) => {
      const sRepo = new TenantRepository(Student, req.tenant._id);
      const student = await sRepo.findOne({ _id: req.params.id, isDeleted: false }, { session });
      if (!student) throw notFound('Student not found');

      const transferRepo = new TenantRepository(StudentTransfer, req.tenant._id);
      const transfer = await transferRepo.create(
        {
          studentId: student._id,
          academicSessionId: student.currentSessionId,
          fromClassId: student.currentClassId,
          fromSectionId: student.currentSectionId,
          toClassId: req.body.toClassId || null,
          toSectionId: req.body.toSectionId || null,
          transferType: req.body.transferType,
          reason: req.body.reason,
          tcNumber: req.body.tcNumber,
          effectiveDate: req.body.effectiveDate || new Date(),
          processedBy: req.user._id
        },
        session
      );

      const updateFields =
        req.body.transferType === 'external_tc'
          ? { status: 'transferred' }
          : {
              ...(req.body.toClassId ? { currentClassId: req.body.toClassId } : {}),
              ...(req.body.toSectionId ? { currentSectionId: req.body.toSectionId } : {})
            };

      const updatedStudent = await sRepo.updateOneById(student._id, { $set: updateFields }, { session });
      return { transfer, student: updatedStudent };
    });

    return sendSuccess(res, { message: 'Student transfer processed', data: result });
  })
);

// Single Student ID Card PDF
router.get(
  '/students/:id/id-card',
  authorize('students:export'),
  asyncHandler(async (req, res) => {
    const student = await new TenantRepository(Student, req.tenant._id).findOne(
      { _id: req.params.id, isDeleted: false },
      {
        populate: [
          { path: 'currentSessionId', select: 'name' },
          { path: 'currentClassId', select: 'name code' },
          { path: 'currentSectionId', select: 'name' }
        ]
      }
    );
    if (!student) throw notFound('Student not found');

    const enriched = await enrichStudentsForIdCard(req.tenant._id, [student]);
    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateIdCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      students: enriched,
      template: req.query.template === 'modern' ? 'modern' : 'classic'
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="id-card-${student.admissionNumber}.pdf"`
    );
    return res.send(pdfBuffer);
  })
);

export default router;
