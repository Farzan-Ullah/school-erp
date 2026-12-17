import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { AdmissionEnquiry } from './admissionEnquiry.model.js';
import { Student } from '../students/student.model.js';
import { Guardian } from '../guardians/guardian.model.js';
import { StudentGuardian } from '../guardians/studentGuardian.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { assertStudentQuota } from '../../services/planLimits.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { conflict, notFound } from '../../utils/AppError.js';

const router = Router();

const createEnquirySchema = z.object({
  studentName: z.string().min(2).max(100),
  dob: z.coerce.date().nullable().optional(),
  gender: z.enum(['male', 'female', 'other']).optional().default('male'),
  interestedClassId: z.string().min(12),
  academicSessionId: z.string().min(12),
  parentName: z.string().min(2).max(100),
  phone: z.string().min(5).max(25),
  email: z.string().email().optional().or(z.literal('')).default(''),
  address: z.string().max(300).optional().default(''),
  source: z.enum(['online', 'walk_in', 'referral']).optional().default('walk_in')
});

const updateEnquirySchema = z.object({
  status: z
    .enum(['new', 'contacted', 'visit_scheduled', 'verified', 'confirmed', 'rejected'])
    .optional(),
  documentsVerified: z.boolean().optional(),
  interestedClassId: z.string().min(12).optional()
});

const followUpSchema = z.object({
  note: z.string().min(2).max(400),
  nextFollowUpDate: z.coerce.date().nullable().optional()
});

const convertEnquirySchema = z.object({
  admissionNumber: z.string().min(1).max(40),
  sectionId: z.string().min(12),
  dob: z.coerce.date().optional(),
  rollNumber: z.coerce.number().int().positive().nullable().optional().default(null)
});

router.use(requireActiveTenant, authenticateTenant);
router.use('/admissions', requireModule('admissions'));

router.get(
  '/admissions/enquiries',
  authorize('admissions:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      filter.$or = [
        { studentName: { $regex: req.query.search, $options: 'i' } },
        { parentName: { $regex: req.query.search, $options: 'i' } },
        { phone: { $regex: req.query.search, $options: 'i' } },
        { enquiryNumber: { $regex: req.query.search, $options: 'i' } }
      ];
    }
    const result = await new TenantRepository(AdmissionEnquiry, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { createdAt: -1 },
      populate: [
        { path: 'interestedClassId', select: 'name code' },
        { path: 'academicSessionId', select: 'name' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/admissions/enquiries',
  authorize('admissions:create'),
  validate({ body: createEnquirySchema }),
  asyncHandler(async (req, res) => {
    const [cls, sess] = await Promise.all([
      new TenantRepository(SchoolClass, req.tenant._id).findById(req.body.interestedClassId),
      new TenantRepository(AcademicSession, req.tenant._id).findById(req.body.academicSessionId)
    ]);
    if (!cls || !sess) throw notFound('Class or academic session not found');

    const enquiryNumber = `ENQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const enquiry = await new TenantRepository(AdmissionEnquiry, req.tenant._id).create({
      ...req.body,
      enquiryNumber
    });

    return sendSuccess(res, { statusCode: 201, message: 'Admission enquiry created', data: enquiry });
  })
);

router.patch(
  '/admissions/enquiries/:id',
  authorize('admissions:update'),
  validate({ body: updateEnquirySchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AdmissionEnquiry, req.tenant._id);
    const existing = await repo.findById(req.params.id);
    if (!existing) throw notFound('Admission enquiry not found');
    if (existing.status === 'converted') {
      throw conflict('Converted enquiries cannot change status');
    }
    const updated = await repo.updateOneById(existing._id, { $set: req.body });
    return sendSuccess(res, { message: 'Enquiry updated', data: updated });
  })
);

router.post(
  '/admissions/enquiries/:id/follow-ups',
  authorize('admissions:update'),
  validate({ body: followUpSchema }),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(AdmissionEnquiry, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, {
      $push: {
        followUps: {
          note: req.body.note,
          nextFollowUpDate: req.body.nextFollowUpDate || null,
          addedBy: req.user._id,
          createdAt: new Date()
        }
      }
    });
    if (!updated) throw notFound('Admission enquiry not found');
    return sendSuccess(res, { message: 'Follow-up recorded', data: updated });
  })
);

router.post(
  '/admissions/enquiries/:id/convert',
  authorize('admissions:approve'),
  validate({ body: convertEnquirySchema }),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (session) => {
      const enqRepo = new TenantRepository(AdmissionEnquiry, req.tenant._id);
      const enquiry = await enqRepo.findById(req.params.id, { session });
      if (!enquiry) throw notFound('Admission enquiry not found');
      if (enquiry.status === 'converted') {
        throw conflict('Enquiry has already been converted to a student record');
      }

      const section = await new TenantRepository(Section, req.tenant._id).findById(req.body.sectionId, {
        session
      });
      if (!section || String(section.classId) !== String(enquiry.interestedClassId)) {
        throw notFound('Valid section for the interested class not found');
      }

      const studentRepo = new TenantRepository(Student, req.tenant._id);
      const currentCount = await studentRepo.countDocuments({ isDeleted: false }, { session });
      await assertStudentQuota({ tenant: req.tenant, currentStudentCount: currentCount });

      const parts = enquiry.studentName.trim().split(/\s+/);
      const firstName = parts[0];
      const lastName = parts.slice(1).join(' ');

      const student = await studentRepo.create(
        {
          admissionNumber: req.body.admissionNumber.trim().toUpperCase(),
          firstName,
          lastName,
          dob: req.body.dob || enquiry.dob || new Date('2019-01-01'),
          gender: enquiry.gender || 'male',
          address: enquiry.address,
          currentSessionId: enquiry.academicSessionId,
          currentClassId: enquiry.interestedClassId,
          currentSectionId: section._id,
          rollNumber: req.body.rollNumber
        },
        session
      );

      const guardian = await new TenantRepository(Guardian, req.tenant._id).create(
        {
          primaryGuardianName: enquiry.parentName,
          phone: enquiry.phone,
          email: enquiry.email,
          address: enquiry.address
        },
        session
      );

      await new TenantRepository(StudentGuardian, req.tenant._id).create(
        {
          studentId: student._id,
          guardianId: guardian._id,
          relationship: 'Parent',
          isPrimary: true
        },
        session
      );

      const updatedEnquiry = await enqRepo.updateOneById(
        enquiry._id,
        { $set: { status: 'converted', convertedStudentId: student._id } },
        { session }
      );

      await recordTenantAudit({
        tenantId: req.tenant._id,
        actorUserId: req.user._id,
        module: 'admissions',
        action: 'enquiry_converted_to_student',
        entityType: 'Student',
        entityId: student._id,
        after: { enquiryNumber: enquiry.enquiryNumber, admissionNumber: student.admissionNumber },
        req,
        session
      });

      return { enquiry: updatedEnquiry, student, guardian };
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Enquiry converted to student successfully',
      data: result
    });
  })
);

export default router;
