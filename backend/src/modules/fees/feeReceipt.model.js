import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feeReceiptSchema = new mongoose.Schema(
  {
    receiptNumber: { type: String, required: true, trim: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeePayment', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    issuedAt: { type: Date, default: Date.now },
    pdfFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    status: { type: String, enum: ['valid', 'cancelled'], default: 'valid' }
  },
  { timestamps: true }
);

feeReceiptSchema.plugin(tenantScopePlugin);
feeReceiptSchema.index({ tenantId: 1, receiptNumber: 1 }, { unique: true });
feeReceiptSchema.index({ tenantId: 1, paymentId: 1 }, { unique: true });

export const FeeReceipt = mongoose.model('FeeReceipt', feeReceiptSchema);
