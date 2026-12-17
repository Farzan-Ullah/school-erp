import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { GradingSystem } from './gradingSystem.model.js';
import { Examination } from './examination.model.js';
import { ExaminationResult } from './examinationResult.model.js';
import { Student } from '../students/student.model.js';
import { StudentAttendance } from '../attendance/studentAttendance.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { generateReportCardsPdfBuffer } from './reportCard.service.js';
import { seedDefaultGradingSystems } from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { notFound } from '../../utils/AppError.js';

const router = Router();

const DEFAULT_GRADING_SCALE = [
  { grade: 'A+', minPercent: 90, maxPercent: 100, gradePoint: 10, remark: 'Outstanding' },
  { grade: 'A', minPercent: 80, maxPercent: 89.99, gradePoint: 9, remark: 'Excellent' },
  { grade: 'B+', minPercent: 70, maxPercent: 79.99, gradePoint: 8, remark: 'Very Good' },
  { grade: 'B', minPercent: 60, maxPercent: 69.99, gradePoint: 7, remark: 'Good' },
  { grade: 'C', minPercent: 50, maxPercent: 59.99, gradePoint: 6, remark: 'Satisfactory' },
  { grade: 'D', minPercent: 35, maxPercent: 49.99, gradePoint: 5, remark: 'Pass' },
  { grade: 'F', minPercent: 0, maxPercent: 34.99, gradePoint: 0, remark: 'Needs Improvement' }
];

function resolveGrade(percent, scale = DEFAULT_GRADING_SCALE) {
  const rounded = Number(Number(percent || 0).toFixed(2));
  const match =
    scale.find((s) => rounded >= s.minPercent && rounded <= s.maxPercent) ||
    [...scale].sort((a, b) => b.minPercent - a.minPercent).find((s) => rounded >= s.minPercent);
  return match || { grade: '—', remark: '' };
}

const gradingSchema = z.object({
  name: z.string().min(2).max(80),
  isDefault: z.boolean().optional().default(false),
  scale: z
    .array(
      z.object({
        grade: z.string().min(1),
        minPercent: z.coerce.number().min(0).max(100),
        maxPercent: z.coerce.number().min(0).max(100),
        gradePoint: z.coerce.number().optional().default(0),
        remark: z.string().optional().default('')
      })
    )
    .min(1)
});

const examSchema = z.object({
  academicSessionId: z.string().min(12),
  name: z.string().min(2).max(100),
  examType: z.enum(['unit_test', 'mid_term', 'final', 'assessment']).default('unit_test'),
  classId: z.string().min(12),
  gradingSystemId: z.string().min(12).nullable().optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  status: z.enum(['draft', 'scheduled', 'marks_entered', 'published']).optional().default('scheduled')
});

const enterResultsSchema = z.object({
  replaceAllSubjects: z.boolean().optional().default(false),
  results: z
    .array(
      z.object({
        studentId: z.string().min(12),
        teacherComment: z.string().max(300).optional(),
        subjectMarks: z
          .array(
            z.object({
              subjectId: z.string().min(12),
              maxMarks: z.coerce.number().positive(),
              obtainedMarks: z.coerce.number().min(0),
              isAbsent: z.boolean().optional().default(false),
              remark: z.string().max(100).optional().default('')
            })
          )
          .min(1)
      })
    )
    .min(1)
});

router.use(requireActiveTenant, authenticateTenant);
router.use(['/grading-systems', '/examinations'], requireModule('examinations'));

// Grading Systems
router.get(
  '/grading-systems',
  authorize('examinations:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(GradingSystem, req.tenant._id).find({}, { limit: 50 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/grading-systems/seed-defaults',
  authorize('examinations:manage'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultGradingSystems(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default grading system`,
      data: result.items
    });
  })
);

router.post(
  '/grading-systems',
  authorize('examinations:manage'),
  validate({ body: gradingSchema }),
  asyncHandler(async (req, res) => {
    const gs = await new TenantRepository(GradingSystem, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Grading system created', data: gs });
  })
);

// Examinations
router.get(
  '/examinations',
  authorize('examinations:view'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.classId) filter.classId = req.query.classId;
    const exams = await new TenantRepository(Examination, req.tenant._id).find(filter, {
      sort: { startDate: -1 },
      limit: 100,
      populate: [
        { path: 'academicSessionId', select: 'name' },
        { path: 'classId', select: 'name code' },
        { path: 'gradingSystemId', select: 'name' }
      ]
    });
    return sendSuccess(res, { data: exams });
  })
);

router.post(
  '/examinations',
  authorize('examinations:create'),
  validate({ body: examSchema }),
  asyncHandler(async (req, res) => {
    const exam = await new TenantRepository(Examination, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Examination created', data: exam });
  })
);

router.patch(
  '/examinations/:id',
  authorize('examinations:update'),
  validate({ body: examSchema.partial() }),
  asyncHandler(async (req, res) => {
    const updated = await new TenantRepository(Examination, req.tenant._id).updateOneById(
      req.params.id,
      { $set: req.body }
    );
    if (!updated) throw notFound('Examination not found');
    return sendSuccess(res, { message: 'Examination updated', data: updated });
  })
);

// Enter / List Results
router.get(
  '/examinations/:id/results',
  authorize('examinations:view'),
  asyncHandler(async (req, res) => {
    const results = await new TenantRepository(ExaminationResult, req.tenant._id).find(
      { examinationId: req.params.id },
      {
        limit: 500,
        populate: [
          { path: 'studentId', select: 'admissionNumber firstName lastName rollNumber' },
          { path: 'sectionId', select: 'name' },
          { path: 'subjectMarks.subjectId', select: 'name code' }
        ]
      }
    );
    return sendSuccess(res, { data: results });
  })
);

router.post(
  '/examinations/:id/results',
  authorize('examinations:create'),
  validate({ body: enterResultsSchema }),
  asyncHandler(async (req, res) => {
    const examRepo = new TenantRepository(Examination, req.tenant._id);
    const exam = await examRepo.findById(req.params.id);
    if (!exam) throw notFound('Examination not found');

    let scale = DEFAULT_GRADING_SCALE;
    if (exam.gradingSystemId) {
      const gs = await new TenantRepository(GradingSystem, req.tenant._id).findById(exam.gradingSystemId);
      if (gs?.scale?.length) scale = gs.scale;
    }

    const resultRepo = new TenantRepository(ExaminationResult, req.tenant._id);
    const studentRepo = new TenantRepository(Student, req.tenant._id);
    const attRepo = new TenantRepository(StudentAttendance, req.tenant._id);

    const saved = [];
    for (const item of req.body.results) {
      const student = await studentRepo.findOne({ _id: item.studentId, isDeleted: false });
      if (!student) throw notFound(`Student ${item.studentId} not found`);

      const existing = await resultRepo.findOne({ examinationId: exam._id, studentId: student._id });
      const mergedBySubject = new Map();

      if (existing && !req.body.replaceAllSubjects) {
        for (const prev of existing.subjectMarks || []) {
          mergedBySubject.set(String(prev.subjectId), {
            subjectId: prev.subjectId,
            maxMarks: Number(prev.maxMarks),
            obtainedMarks: Number(prev.obtainedMarks),
            isAbsent: Boolean(prev.isAbsent),
            remark: prev.remark || ''
          });
        }
      }

      for (const sm of item.subjectMarks) {
        mergedBySubject.set(String(sm.subjectId), {
          subjectId: sm.subjectId,
          maxMarks: Number(sm.maxMarks),
          obtainedMarks: Number(sm.obtainedMarks),
          isAbsent: Boolean(sm.isAbsent),
          remark: sm.remark || ''
        });
      }

      let totalMax = 0;
      let totalObtained = 0;
      const computedSubjects = Array.from(mergedBySubject.values()).map((sm) => {
        const obtained = sm.isAbsent ? 0 : Math.min(sm.obtainedMarks, sm.maxMarks);
        totalMax += sm.maxMarks;
        totalObtained += obtained;
        const pct = sm.maxMarks > 0 ? (obtained / sm.maxMarks) * 100 : 0;
        const g = resolveGrade(pct, scale);
        return {
          ...sm,
          obtainedMarks: obtained,
          grade: sm.isAbsent ? 'AB' : g.grade,
          remark: sm.remark || g.remark
        };
      });

      const percentage = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
      const overall = resolveGrade(percentage, scale);

      const [presentDays, totalDays] = await Promise.all([
        attRepo.countDocuments({
          studentId: student._id,
          academicSessionId: exam.academicSessionId,
          status: { $in: ['present', 'late'] }
        }),
        attRepo.countDocuments({
          studentId: student._id,
          academicSessionId: exam.academicSessionId
        })
      ]);

      const payload = {
        examinationId: exam._id,
        studentId: student._id,
        classId: exam.classId,
        sectionId: student.currentSectionId,
        subjectMarks: computedSubjects,
        totalMaxMarks: totalMax,
        totalObtainedMarks: totalObtained,
        percentage,
        overallGrade: overall.grade,
        attendancePresentDays: presentDays,
        attendanceTotalDays: totalDays,
        teacherComment: item.teacherComment !== undefined ? item.teacherComment : existing?.teacherComment || '',
        enteredBy: req.user._id
      };

      const doc = existing
        ? await resultRepo.updateOneById(existing._id, { $set: payload })
        : await resultRepo.create(payload);
      saved.push(doc);
    }

    if (exam.status === 'draft' || exam.status === 'scheduled') {
      await examRepo.updateOneById(exam._id, { $set: { status: 'marks_entered' } });
    }

    return sendSuccess(res, { statusCode: 201, message: 'Examination results saved', data: saved });
  })
);

// Report Cards PDF
router.get(
  '/examinations/:id/report-cards',
  authorize('examinations:export'),
  asyncHandler(async (req, res) => {
    const exam = await new TenantRepository(Examination, req.tenant._id).findById(req.params.id, {
      populate: { path: 'academicSessionId', select: 'name' }
    });
    if (!exam) throw notFound('Examination not found');

    const filter = { examinationId: exam._id };
    if (req.query.studentId) filter.studentId = req.query.studentId;

    const results = await new TenantRepository(ExaminationResult, req.tenant._id).find(filter, {
      limit: 200,
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName middleName lastName rollNumber' },
        { path: 'classId', select: 'name' },
        { path: 'sectionId', select: 'name' },
        { path: 'subjectMarks.subjectId', select: 'name code' }
      ]
    });
    if (!results.length) throw notFound('No examination results found for report card generation');

    const settings = await new TenantRepository(SchoolSettings, req.tenant._id).findOne({});
    const pdfBuffer = await generateReportCardsPdfBuffer({
      tenant: req.tenant,
      settings,
      examination: exam,
      results
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="report-cards-${exam._id}.pdf"`);
    return res.send(pdfBuffer);
  })
);

export default router;
