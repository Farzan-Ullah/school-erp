import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const paymentAllocationSchema = new mongoose.Schema(
  {
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePayment', required: true },
    installmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeInstallment', required: true },
    studentFeeAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true
    },
    allocatedAmount: { type: Number, required: true, min: 0.01 }
  },
  { timestamps: true }
);

paymentAllocationSchema.plugin(tenantScopePlugin);
paymentAllocationSchema.index({ tenantId: 1, paymentId: 1 });
paymentAllocationSchema.index({ tenantId: 1, installmentId: 1 });

export const PaymentAllocation = mongoose.model('PaymentAllocation', paymentAllocationSchema);
