import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentGuardianSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    guardianId: { type: mongoose.Schema.Types.ObjectId, ref: 'Guardian', required: true },
    relationship: { type: String, trim: true, default: 'Parent' },
    isPrimary: { type: Boolean, default: true },
    canPickup: { type: Boolean, default: true },
    receivesNotifications: { type: Boolean, default: true }
  },
  { timestamps: true }
);

studentGuardianSchema.plugin(tenantScopePlugin);
studentGuardianSchema.index({ tenantId: 1, studentId: 1, guardianId: 1 }, { unique: true });
studentGuardianSchema.index({ tenantId: 1, guardianId: 1 });

export const StudentGuardian = mongoose.model('StudentGuardian', studentGuardianSchema);
