import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feeRefundSchema = new mongoose.Schema(
  {
    refundNumber: { type: String, required: true, trim: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePayment', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    refundMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'cheque'],
      default: 'cash'
    },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    reason: { type: String, required: true, trim: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    refundedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

feeRefundSchema.plugin(tenantScopePlugin);
feeRefundSchema.index({ tenantId: 1, refundNumber: 1 }, { unique: true });
feeRefundSchema.index({ tenantId: 1, paymentId: 1 });

export const FeeRefund = mongoose.model('FeeRefund', feeRefundSchema);
