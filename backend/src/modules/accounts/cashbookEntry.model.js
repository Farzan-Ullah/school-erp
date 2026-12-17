import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const cashbookEntrySchema = new mongoose.Schema(
  {
    entryDate: { type: Date, required: true, default: Date.now },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    entryType: { type: String, enum: ['credit', 'debit'], required: true },
    category: {
      type: String,
      enum: ['fee_collection', 'fee_refund', 'income', 'expense', 'expense_reversal', 'opening_adjustment'],
      required: true
    },
    referenceModel: { type: String, default: '' },
    referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    amount: { type: Number, required: true, min: 0.01 },
    runningBalance: { type: Number, required: true },
    description: { type: String, required: true, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

cashbookEntrySchema.plugin(tenantScopePlugin);
cashbookEntrySchema.index({ tenantId: 1, accountId: 1, entryDate: -1, createdAt: -1 });

export const CashbookEntry = mongoose.model('CashbookEntry', cashbookEntrySchema);
