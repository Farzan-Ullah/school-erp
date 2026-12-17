import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const incomeEntrySchema = new mongoose.Schema(
  {
    referenceCode: { type: String, required: true, trim: true },
    sourceType: {
      type: String,
      enum: ['fee_payment', 'donation', 'grant', 'other'],
      default: 'other'
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, required: true, default: Date.now },
    description: { type: String, required: true, trim: true },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

incomeEntrySchema.plugin(tenantScopePlugin);
incomeEntrySchema.index({ tenantId: 1, date: -1 });
incomeEntrySchema.index({ tenantId: 1, referenceCode: 1 }, { unique: true });

export const IncomeEntry = mongoose.model('IncomeEntry', incomeEntrySchema);
