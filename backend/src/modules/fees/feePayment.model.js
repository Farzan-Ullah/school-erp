import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feePaymentSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    idempotencyKey: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'cheque', 'online'],
      default: 'cash'
    },
    referenceNumber: { type: String, trim: true, default: '' },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    paymentDate: { type: Date, required: true, default: Date.now },
    status: { type: String, enum: ['completed', 'reversed'], default: 'completed' },
    reversedByRefundId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeRefund', default: null },
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    remarks: { type: String, default: '' }
  },
  { timestamps: true }
);

feePaymentSchema.plugin(tenantScopePlugin);
feePaymentSchema.index({ tenantId: 1, idempotencyKey: 1 }, { unique: true });
feePaymentSchema.index({ tenantId: 1, studentId: 1, paymentDate: -1 });

export const FeePayment = mongoose.model('FeePayment', feePaymentSchema);
