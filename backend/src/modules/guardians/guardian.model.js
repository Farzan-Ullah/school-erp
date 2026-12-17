import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const guardianSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    fatherName: { type: String, trim: true, default: '' },
    motherName: { type: String, trim: true, default: '' },
    primaryGuardianName: { type: String, required: true, trim: true },
    relationship: { type: String, trim: true, default: 'Father' },
    phone: { type: String, required: true, trim: true },
    alternatePhone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    occupation: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    emergencyContact: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

guardianSchema.plugin(tenantScopePlugin);
guardianSchema.index({ tenantId: 1, phone: 1 });
guardianSchema.index({ tenantId: 1, userId: 1 }, { sparse: true });

export const Guardian = mongoose.model('Guardian', guardianSchema);
