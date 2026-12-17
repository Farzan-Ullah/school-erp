import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { FeeCategory } from './feeCategory.model.js';
import { FeeStructure } from './feeStructure.model.js';
import { StudentFeeAssignment } from './studentFeeAssignment.model.js';
import { FeeInstallment } from './feeInstallment.model.js';
import { FeePayment } from './feePayment.model.js';
import { PaymentAllocation } from './paymentAllocation.model.js';
import { FeeReceipt } from './feeReceipt.model.js';
import { FeeRefund } from './feeRefund.model.js';
import { Student } from '../students/student.model.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import {
  assignFeeStructure,
  collectFeePayment,
  processFeeRefund
} from './fees.service.js';
import { generateFeeReceiptPdfBuffer } from './feeReceipt.service.js';
import { seedDefaultFeeCategories } from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { conflict, notFound } from '../../utils/AppError.js';

const router = Router();

const createCategorySchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(20),
  type: z.enum(['admission', 'tuition', 'annual', 'exam', 'transport', 'activity', 'custom']).default('tuition'),
  description: z.string().max(250).optional().default('')
});

const createStructureSchema = z.object({
  academicSessionId: z.string().min(12),
  classId: z.string().min(12),
  name: z.string().min(2).max(100),
  frequency: z.enum(['monthly', 'quarterly', 'annual', 'one_time', 'custom']).default('monthly'),
  assignToClass: z.boolean().optional().default(false),
  items: z
    .array(
      z.object({
        feeCategoryId: z.string().min(12),
        title: z.string().min(2).max(100),
        amount: z.coerce.number().min(0),
        dueDate: z.coerce.date()
      })
    )
    .min(1)
});

const assignStructureSchema = z.object({
  feeStructureId: z.string().min(12),
  studentIds: z.array(z.string().min(12)).optional().default([]),
  classId: z.string().min(12).optional(),
  discountAmount: z.coerce.number().min(0).optional().default(0),
  concessionReason: z.string().max(200).optional().default('')
});

const collectPaymentSchema = z.object({
  studentId: z.string().min(12),
  academicSessionId: z.string().min(12),
  idempotencyKey: z.string().min(8).max(100),
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'online']).default('cash'),
  referenceNumber: z.string().max(80).optional().default(''),
  accountId: z.string().min(12),
  installmentIds: z.array(z.string().min(12)).optional().default([]),
  paymentDate: z.coerce.date().optional(),
  remarks: z.string().max(250).optional().default('')
});

const refundSchema = z.object({
  paymentId: z.string().min(12),
  accountId: z.string().min(12).optional(),
  refundMethod: z.enum(['cash', 'upi', 'bank_transfer', 'cheque']).default('cash'),
  reason: z.string().min(3).max(250)
});

router.use(requireActiveTenant, authenticateTenant);

// Fee Categories
router.get(
  '/fees/categories',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(FeeCategory, req.tenant._id).find({}, { sort: { name: 1 }, limit: 100 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/fees/categories/seed-defaults',
  authorize('fees:manage'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultFeeCategories(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} fee categories`,
      data: result.items
    });
  })
);

router.post(
  '/fees/categories',
  authorize('fees:manage'),
  validate({ body: createCategorySchema }),
  asyncHandler(async (req, res) => {
    const item = await new TenantRepository(FeeCategory, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Fee category created', data: item });
  })
);

// Fee Structures
router.get(
  '/fees/structures',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.classId) filter.classId = req.query.classId;
    const items = await new TenantRepository(FeeStructure, req.tenant._id).find(filter, {
      sort: { createdAt: -1 },
      limit: 100,
      populate: [
        { path: 'academicSessionId', select: 'name' },
        { path: 'classId', select: 'name code' }
      ]
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/fees/structures',
  authorize('fees:manage'),
  validate({ body: createStructureSchema }),
  asyncHandler(async (req, res) => {
    const { assignToClass, ...structureData } = req.body;
    const totalAmount = Number(
      structureData.items.reduce((sum, i) => sum + Number(i.amount), 0).toFixed(2)
    );
    const structure = await new TenantRepository(FeeStructure, req.tenant._id).create({
      ...structureData,
      totalAmount
    });

    let assignedCount = 0;
    if (assignToClass) {
      try {
        const created = await assignFeeStructure({
          tenantId: req.tenant._id,
          feeStructureId: structure._id,
          classId: structure.classId,
          userId: req.user._id,
          req
        });
        assignedCount = created.length;
      } catch {
        assignedCount = 0;
      }
    }

    return sendSuccess(res, {
      statusCode: 201,
      message: assignedCount > 0 ? `Fee structure created & assigned to ${assignedCount} student(s)` : 'Fee structure created',
      data: structure
    });
  })
);

router.delete(
  '/fees/structures/:id',
  authorize('fees:manage'),
  asyncHandler(async (req, res) => {
    const structRepo = new TenantRepository(FeeStructure, req.tenant._id);
    const existing = await structRepo.findById(req.params.id);
    if (!existing) throw notFound('Fee structure not found');

    const usedCount = await new TenantRepository(StudentFeeAssignment, req.tenant._id).countDocuments({
      feeStructureId: existing._id
    });
    if (usedCount > 0) {
      throw conflict('Cannot delete a fee structure already assigned to students');
    }

    await structRepo.deleteOneById(existing._id);
    return sendSuccess(res, { message: 'Fee structure deleted' });
  })
);

// Assignments & Dues
router.get(
  '/fees/assignments',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.status) filter.status = req.query.status;
    const items = await new TenantRepository(StudentFeeAssignment, req.tenant._id).find(filter, {
      limit: 200,
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName lastName' },
        { path: 'feeStructureId', select: 'name frequency' }
      ]
    });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/fees/assignments',
  authorize('fees:manage'),
  validate({ body: assignStructureSchema }),
  asyncHandler(async (req, res) => {
    const created = await assignFeeStructure({
      tenantId: req.tenant._id,
      ...req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: `Assigned fee structure to ${created.length} student(s)`,
      data: created
    });
  })
);

router.get(
  '/fees/dues',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.academicSessionId) filter.academicSessionId = req.query.academicSessionId;
    if (req.query.onlyPending !== 'false') {
      filter.balanceAmount = { $gt: 0 };
    }
    const items = await new TenantRepository(FeeInstallment, req.tenant._id).find(filter, {
      sort: { dueDate: 1 },
      limit: 500,
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName lastName currentClassId' },
        { path: 'feeCategoryId', select: 'name code' }
      ]
    });
    return sendSuccess(res, { data: items });
  })
);

router.get(
  '/fees/defaulters',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const repo = new TenantRepository(FeeInstallment, req.tenant._id);
    const defaulters = await repo.aggregate([
      {
        $match: {
          balanceAmount: { $gt: 0 },
          dueDate: { $lt: now },
          status: { $in: ['pending', 'partial'] }
        }
      },
      {
        $group: {
          _id: '$studentId',
          overdueInstallments: { $sum: 1 },
          totalDue: { $sum: '$balanceAmount' },
          earliestDueDate: { $min: '$dueDate' }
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
        $lookup: {
          from: 'schoolclasses',
          localField: 'student.currentClassId',
          foreignField: '_id',
          as: 'cls'
        }
      },
      { $unwind: { path: '$cls', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'sections',
          localField: 'student.currentSectionId',
          foreignField: '_id',
          as: 'sec'
        }
      },
      { $unwind: { path: '$sec', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          studentId: '$_id',
          admissionNumber: '$student.admissionNumber',
          name: { $concat: ['$student.firstName', ' ', '$student.lastName'] },
          className: { $ifNull: ['$cls.name', '—'] },
          sectionName: { $ifNull: ['$sec.name', ''] },
          overdueInstallments: 1,
          totalDue: 1,
          earliestDueDate: 1
        }
      },
      { $sort: { totalDue: -1 } }
    ]);

    return sendSuccess(res, { data: defaulters });
  })
);

// Payments, Receipts & Refunds
router.get(
  '/fees/payments',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.status) filter.status = req.query.status;

    const result = await new TenantRepository(FeePayment, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { paymentDate: -1 },
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName lastName' },
        { path: 'accountId', select: 'name accountType' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/fees/payments',
  authorize('fees:create'),
  validate({ body: collectPaymentSchema }),
  asyncHandler(async (req, res) => {
    const result = await collectFeePayment({
      tenantId: req.tenant._id,
      ...req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, {
      statusCode: result.idempotentReplay ? 200 : 201,
      message: result.idempotentReplay
        ? 'Duplicate request ignored (idempotent replay)'
        : 'Fee payment collected',
      data: result
    });
  })
);

router.get(
  '/fees/receipts',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      const q = String(req.query.search).trim();
      const matchedStudents = await new TenantRepository(Student, req.tenant._id).find(
        {
          isDeleted: false,
          $or: [
            { firstName: { $regex: q, $options: 'i' } },
            { lastName: { $regex: q, $options: 'i' } },
            { admissionNumber: { $regex: q, $options: 'i' } }
          ]
        },
        { select: '_id', limit: 100 }
      );
      const ids = matchedStudents.map((s) => s._id);
      filter.$or = [
        { receiptNumber: { $regex: q, $options: 'i' } },
        ...(ids.length > 0 ? [{ studentId: { $in: ids } }] : [])
      ];
    }

    const result = await new TenantRepository(FeeReceipt, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { issuedAt: -1 },
      populate: [
        { path: 'studentId', select: 'admissionNumber firstName lastName' },
        { path: 'paymentId', select: 'amount paymentMethod paymentDate status' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.get(
  '/fees/receipts/:id/pdf',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const receipt = await new TenantRepository(FeeReceipt, req.tenant._id).findById(req.params.id, {
      populate: [
        { path: 'paymentId' },
        { path: 'studentId', select: 'admissionNumber firstName middleName lastName' }
      ]
    });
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
      student: receipt.studentId,
      allocations
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${receipt.receiptNumber}.pdf"`);
    return res.send(pdfBuffer);
  })
);

router.get(
  '/fees/refunds',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(FeeRefund, req.tenant._id).find(
      {},
      {
        sort: { refundedAt: -1 },
        limit: 100,
        populate: { path: 'studentId', select: 'admissionNumber firstName lastName' }
      }
    );
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/fees/refunds',
  authorize('fees:approve'),
  validate({ body: refundSchema }),
  asyncHandler(async (req, res) => {
    const refund = await processFeeRefund({
      tenantId: req.tenant._id,
      ...req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Fee refund processed', data: refund });
  })
);

router.get(
  '/fees/reports',
  authorize('fees:view'),
  asyncHandler(async (req, res) => {
    const payRepo = new TenantRepository(FeePayment, req.tenant._id);
    const instRepo = new TenantRepository(FeeInstallment, req.tenant._id);
    const recRepo = new TenantRepository(FeeReceipt, req.tenant._id);
    const refRepo = new TenantRepository(FeeRefund, req.tenant._id);
    const now = new Date();

    const [collectedAgg, outstandingAgg, overdueStudentIds, receiptCount, refundedAgg] = await Promise.all([
      payRepo.aggregate([
        { $match: { status: 'completed' } },
        {
          $group: {
            _id: '$paymentMethod',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        }
      ]),
      instRepo.aggregate([
        { $match: { balanceAmount: { $gt: 0 } } },
        { $group: { _id: null, totalOutstanding: { $sum: '$balanceAmount' } } }
      ]),
      instRepo.aggregate([
        { $match: { balanceAmount: { $gt: 0 }, dueDate: { $lt: now }, status: { $in: ['pending', 'partial'] } } },
        { $group: { _id: '$studentId' } },
        { $count: 'count' }
      ]),
      recRepo.countDocuments({ status: 'valid' }),
      refRepo.aggregate([{ $match: {} }, { $group: { _id: null, totalRefunded: { $sum: '$amount' } } }])
    ]);

    const totalCollected = collectedAgg.reduce((sum, c) => sum + c.totalAmount, 0);
    return sendSuccess(res, {
      data: {
        totalCollected,
        totalOutstanding: outstandingAgg[0]?.totalOutstanding || 0,
        overdueStudentsCount: overdueStudentIds[0]?.count || 0,
        validReceiptsCount: receiptCount,
        totalRefunded: refundedAgg[0]?.totalRefunded || 0,
        byPaymentMethod: collectedAgg
      }
    });
  })
);

export default router;
