import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feeInstallmentSchema = new mongoose.Schema(
  {
    studentFeeAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentFeeAssignment',
      required: true
    },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    feeCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeCategory', required: true },
    title: { type: String, required: true, trim: true },
    dueDate: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    lateFeeAmount: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'partial', 'paid', 'waived'],
      default: 'pending'
    }
  },
  { timestamps: true }
);

feeInstallmentSchema.plugin(tenantScopePlugin);
feeInstallmentSchema.index({ tenantId: 1, studentId: 1, dueDate: 1 });
feeInstallmentSchema.index({ tenantId: 1, studentFeeAssignmentId: 1 });

export const FeeInstallment = mongoose.model('FeeInstallment', feeInstallmentSchema);
