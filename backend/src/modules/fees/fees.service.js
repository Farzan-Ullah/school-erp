import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { FeeStructure } from './feeStructure.model.js';
import { StudentFeeAssignment } from './studentFeeAssignment.model.js';
import { FeeInstallment } from './feeInstallment.model.js';
import { FeePayment } from './feePayment.model.js';
import { PaymentAllocation } from './paymentAllocation.model.js';
import { FeeReceipt } from './feeReceipt.model.js';
import { FeeRefund } from './feeRefund.model.js';
import { Student } from '../students/student.model.js';
import { IncomeEntry } from '../accounts/incomeEntry.model.js';
import { appendCashbookEntry } from '../accounts/accounts.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';

export async function assignFeeStructure({
  tenantId,
  feeStructureId,
  studentIds = [],
  classId = null,
  discountAmount = 0,
  concessionReason = '',
  userId,
  req
}) {
  const structure = await new TenantRepository(FeeStructure, tenantId).findById(feeStructureId);
  if (!structure) throw notFound('Fee structure not found');

  const studentRepo = new TenantRepository(Student, tenantId);
  let targetStudents = [];
  if (studentIds.length > 0) {
    targetStudents = await studentRepo.find({ _id: { $in: studentIds }, isDeleted: false }, { limit: 500 });
  } else if (classId) {
    targetStudents = await studentRepo.find(
      { currentClassId: classId, currentSessionId: structure.academicSessionId, isDeleted: false, status: 'active' },
      { limit: 500 }
    );
  }
  if (targetStudents.length === 0) throw notFound('No matching students found to assign fees');

  return withTransaction(async (session) => {
    const assignRepo = new TenantRepository(StudentFeeAssignment, tenantId);
    const instRepo = new TenantRepository(FeeInstallment, tenantId);
    const createdAssignments = [];

    for (const stu of targetStudents) {
      const existing = await assignRepo.findOne(
        {
          academicSessionId: structure.academicSessionId,
          studentId: stu._id,
          feeStructureId: structure._id
        },
        { session }
      );
      if (existing) continue;

      const grossAmount = Number(structure.totalAmount);
      const disc = Math.min(grossAmount, Number(discountAmount || 0));
      const netPayable = Number((grossAmount - disc).toFixed(2));

      const assignment = await assignRepo.create(
        {
          academicSessionId: structure.academicSessionId,
          studentId: stu._id,
          feeStructureId: structure._id,
          grossAmount,
          discountAmount: disc,
          concessionReason,
          netPayableAmount: netPayable,
          paidAmount: 0,
          balanceAmount: netPayable,
          status: netPayable === 0 ? 'paid' : 'unpaid'
        },
        session
      );

      let remainingDiscount = disc;
      const installmentDocs = structure.items.map((item) => {
        const itemAmt = Number(item.amount);
        const itemDisc = Math.min(itemAmt, remainingDiscount);
        remainingDiscount = Number((remainingDiscount - itemDisc).toFixed(2));
        const bal = Number((itemAmt - itemDisc).toFixed(2));
        return {
          studentFeeAssignmentId: assignment._id,
          studentId: stu._id,
          academicSessionId: structure.academicSessionId,
          feeCategoryId: item.feeCategoryId,
          title: item.title,
          dueDate: item.dueDate,
          amount: itemAmt,
          discountAmount: itemDisc,
          paidAmount: 0,
          balanceAmount: bal,
          status: bal === 0 ? 'waived' : 'pending'
        };
      });

      if (installmentDocs.length > 0) {
        await instRepo.create(installmentDocs, session);
      }

      createdAssignments.push(assignment);
    }

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'fees',
      action: 'fee_assigned',
      entityType: 'FeeStructure',
      entityId: structure._id,
      after: { assignedCount: createdAssignments.length },
      req,
      session
    });

    return createdAssignments;
  });
}

export async function collectFeePayment({
  tenantId,
  studentId,
  academicSessionId,
  idempotencyKey,
  amount,
  paymentMethod = 'cash',
  referenceNumber = '',
  accountId,
  installmentIds = [],
  paymentDate = new Date(),
  remarks = '',
  userId,
  req
}) {
  // Idempotency fast-path: return existing completed payment & receipt without double-charging
  const existingPayment = await new TenantRepository(FeePayment, tenantId).findOne({ idempotencyKey });
  if (existingPayment) {
    const [receipt, allocations] = await Promise.all([
      new TenantRepository(FeeReceipt, tenantId).findOne({ paymentId: existingPayment._id }),
      new TenantRepository(PaymentAllocation, tenantId).find(
        { paymentId: existingPayment._id },
        { populate: { path: 'installmentId', select: 'title dueDate' } }
      )
    ]);
    return { payment: existingPayment, receipt, allocations, idempotentReplay: true };
  }

  return withTransaction(async (session) => {
    // Re-check inside transaction
    const paymentRepo = new TenantRepository(FeePayment, tenantId);
    const dupCheck = await paymentRepo.findOne({ idempotencyKey }, { session });
    if (dupCheck) {
      const receipt = await new TenantRepository(FeeReceipt, tenantId).findOne(
        { paymentId: dupCheck._id },
        { session }
      );
      return { payment: dupCheck, receipt, allocations: [], idempotentReplay: true };
    }

    const student = await new TenantRepository(Student, tenantId).findOne(
      { _id: studentId, isDeleted: false },
      { session }
    );
    if (!student) throw notFound('Student not found');

    const instRepo = new TenantRepository(FeeInstallment, tenantId);
    const filter = {
      studentId: student._id,
      academicSessionId,
      balanceAmount: { $gt: 0 },
      status: { $in: ['pending', 'partial'] }
    };
    if (installmentIds.length > 0) {
      filter._id = { $in: installmentIds };
    }

    const openInstallments = await instRepo.find(filter, { sort: { dueDate: 1 }, limit: 200, session });
    if (openInstallments.length === 0) {
      throw badRequest('No pending fee installments found for this student', null, 'NO_PENDING_FEES');
    }

    const totalOpenBalance = Number(
      openInstallments.reduce((sum, inst) => sum + Number(inst.balanceAmount), 0).toFixed(2)
    );
    const payAmt = Number(amount);

    if (payAmt > totalOpenBalance) {
      throw badRequest(
        `Payment amount (${payAmt}) exceeds total pending balance (${totalOpenBalance})`,
        null,
        'OVERPAYMENT_NOT_ALLOWED'
      );
    }

    const payment = await paymentRepo.create(
      {
        studentId: student._id,
        academicSessionId,
        idempotencyKey,
        amount: payAmt,
        paymentMethod,
        referenceNumber,
        accountId,
        paymentDate,
        status: 'completed',
        collectedBy: userId,
        remarks
      },
      session
    );

    const allocRepo = new TenantRepository(PaymentAllocation, tenantId);
    const assignRepo = new TenantRepository(StudentFeeAssignment, tenantId);
    let remainingToAllocate = payAmt;
    const allocations = [];
    const assignmentDeltas = new Map();

    for (const inst of openInstallments) {
      if (remainingToAllocate <= 0) break;
      const alloc = Number(Math.min(remainingToAllocate, inst.balanceAmount).toFixed(2));
      if (alloc <= 0) continue;

      const newPaid = Number((inst.paidAmount + alloc).toFixed(2));
      const newBal = Number((inst.balanceAmount - alloc).toFixed(2));
      const newStatus = newBal === 0 ? 'paid' : 'partial';

      await instRepo.updateOneById(
        inst._id,
        { $set: { paidAmount: newPaid, balanceAmount: newBal, status: newStatus } },
        { session }
      );

      const allocDoc = await allocRepo.create(
        {
          paymentId: payment._id,
          installmentId: inst._id,
          studentFeeAssignmentId: inst.studentFeeAssignmentId,
          allocatedAmount: alloc
        },
        session
      );
      allocations.push(allocDoc);

      const aKey = String(inst.studentFeeAssignmentId);
      assignmentDeltas.set(aKey, Number(((assignmentDeltas.get(aKey) || 0) + alloc).toFixed(2)));
      remainingToAllocate = Number((remainingToAllocate - alloc).toFixed(2));
    }

    for (const [assignmentId, deltaPaid] of assignmentDeltas.entries()) {
      const assign = await assignRepo.findById(assignmentId, { session });
      if (assign) {
        const newPaid = Number((assign.paidAmount + deltaPaid).toFixed(2));
        const newBal = Math.max(0, Number((assign.netPayableAmount - newPaid).toFixed(2)));
        const newStatus = newBal === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
        await assignRepo.updateOneById(
          assign._id,
          { $set: { paidAmount: newPaid, balanceAmount: newBal, status: newStatus } },
          { session }
        );
      }
    }

    const receiptNumber = `RCPT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const receipt = await new TenantRepository(FeeReceipt, tenantId).create(
      {
        receiptNumber,
        paymentId: payment._id,
        studentId: student._id,
        issuedAt: new Date(),
        status: 'valid'
      },
      session
    );

    const incomeRef = `FEE-${receiptNumber}`;
    await new TenantRepository(IncomeEntry, tenantId).create(
      {
        referenceCode: incomeRef,
        sourceType: 'fee_payment',
        sourceId: payment._id,
        accountId,
        amount: payAmt,
        date: paymentDate,
        description: `Fee collection ${receiptNumber} (${student.admissionNumber})`,
        recordedBy: userId
      },
      session
    );

    await appendCashbookEntry({
      tenantId,
      accountId,
      entryType: 'credit',
      category: 'fee_collection',
      referenceModel: 'FeePayment',
      referenceId: payment._id,
      amount: payAmt,
      description: `Fee Receipt ${receiptNumber} - ${student.firstName} ${student.lastName || ''}`.trim(),
      entryDate: paymentDate,
      userId,
      session
    });

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'fees',
      action: 'fee_payment_collected',
      entityType: 'FeePayment',
      entityId: payment._id,
      after: { receiptNumber, amount: payAmt, studentId: student._id },
      req,
      session
    });

    return { payment, receipt, allocations, idempotentReplay: false };
  });
}

export async function processFeeRefund({
  tenantId,
  paymentId,
  accountId,
  refundMethod = 'cash',
  reason,
  userId,
  req
}) {
  return withTransaction(async (session) => {
    const paymentRepo = new TenantRepository(FeePayment, tenantId);
    const payment = await paymentRepo.findById(paymentId, { session });
    if (!payment) throw notFound('Fee payment not found');
    if (payment.status === 'reversed') {
      throw conflict('This payment has already been refunded/reversed');
    }

    const refundNumber = `RFND-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const refund = await new TenantRepository(FeeRefund, tenantId).create(
      {
        refundNumber,
        paymentId: payment._id,
        studentId: payment.studentId,
        amount: payment.amount,
        refundMethod,
        accountId: accountId || payment.accountId,
        reason,
        approvedBy: userId,
        processedBy: userId,
        refundedAt: new Date()
      },
      session
    );

    const allocRepo = new TenantRepository(PaymentAllocation, tenantId);
    const instRepo = new TenantRepository(FeeInstallment, tenantId);
    const assignRepo = new TenantRepository(StudentFeeAssignment, tenantId);

    const allocations = await allocRepo.find({ paymentId: payment._id }, { limit: 200, session });
    const assignmentDeltas = new Map();

    for (const alloc of allocations) {
      const inst = await instRepo.findById(alloc.installmentId, { session });
      if (inst) {
        const newPaid = Math.max(0, Number((inst.paidAmount - alloc.allocatedAmount).toFixed(2)));
        const newBal = Number((inst.amount - inst.discountAmount + inst.lateFeeAmount - newPaid).toFixed(2));
        const newStatus = newPaid === 0 ? 'pending' : newBal > 0 ? 'partial' : 'paid';
        await instRepo.updateOneById(
          inst._id,
          { $set: { paidAmount: newPaid, balanceAmount: newBal, status: newStatus } },
          { session }
        );
      }
      const aKey = String(alloc.studentFeeAssignmentId);
      assignmentDeltas.set(aKey, Number(((assignmentDeltas.get(aKey) || 0) + alloc.allocatedAmount).toFixed(2)));
    }

    for (const [assignmentId, deltaReversed] of assignmentDeltas.entries()) {
      const assign = await assignRepo.findById(assignmentId, { session });
      if (assign) {
        const newPaid = Math.max(0, Number((assign.paidAmount - deltaReversed).toFixed(2)));
        const newRefunded = Number((assign.refundedAmount + deltaReversed).toFixed(2));
        const newBal = Number((assign.netPayableAmount - newPaid).toFixed(2));
        const newStatus = newPaid === 0 ? 'unpaid' : newBal > 0 ? 'partial' : 'paid';
        await assignRepo.updateOneById(
          assign._id,
          {
            $set: {
              paidAmount: newPaid,
              refundedAmount: newRefunded,
              balanceAmount: newBal,
              status: newStatus
            }
          },
          { session }
        );
      }
    }

    await paymentRepo.updateOneById(
      payment._id,
      { $set: { status: 'reversed', reversedByRefundId: refund._id } },
      { session }
    );

    const receiptRepo = new TenantRepository(FeeReceipt, tenantId);
    const receipt = await receiptRepo.findOne({ paymentId: payment._id }, { session });
    if (receipt) {
      await receiptRepo.updateOneById(receipt._id, { $set: { status: 'cancelled' } }, { session });
    }

    await appendCashbookEntry({
      tenantId,
      accountId: accountId || payment.accountId,
      entryType: 'debit',
      category: 'fee_refund',
      referenceModel: 'FeeRefund',
      referenceId: refund._id,
      amount: payment.amount,
      description: `Fee Refund ${refundNumber}: ${reason}`,
      entryDate: new Date(),
      userId,
      session
    });

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'fees',
      action: 'fee_payment_refunded',
      entityType: 'FeeRefund',
      entityId: refund._id,
      after: { refundNumber, paymentId: payment._id, amount: payment.amount },
      req,
      session
    });

    return refund;
  });
}
