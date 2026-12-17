import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const expenseSchema = new mongoose.Schema(
  {
    voucherNumber: { type: String, required: true, trim: true },
    expenseCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExpenseCategory', required: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', default: null },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'cheque'],
      default: 'cash'
    },
    expenseDate: { type: Date, required: true, default: Date.now },
    receiptFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    status: { type: String, enum: ['recorded', 'reversed'], default: 'recorded' },
    reversalReason: { type: String, default: '' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

expenseSchema.plugin(tenantScopePlugin);
expenseSchema.index({ tenantId: 1, voucherNumber: 1 }, { unique: true });
expenseSchema.index({ tenantId: 1, expenseDate: -1 });

export const Expense = mongoose.model('Expense', expenseSchema);
