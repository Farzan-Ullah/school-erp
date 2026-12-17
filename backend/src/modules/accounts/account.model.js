import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const accountSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    accountType: { type: String, enum: ['cash', 'bank'], required: true },
    accountNumber: { type: String, trim: true, default: '' },
    bankName: { type: String, trim: true, default: '' },
    openingBalance: { type: Number, default: 0 },
    currentBalance: { type: Number, default: 0 },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

accountSchema.plugin(tenantScopePlugin);
accountSchema.index({ tenantId: 1, name: 1 }, { unique: true });

export const Account = mongoose.model('Account', accountSchema);
