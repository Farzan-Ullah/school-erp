import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const academicSessionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['upcoming', 'active', 'archived'],
      default: 'active'
    }
  },
  { timestamps: true }
);

academicSessionSchema.plugin(tenantScopePlugin);
academicSessionSchema.index({ tenantId: 1, name: 1 }, { unique: true });

export const AcademicSession = mongoose.model('AcademicSession', academicSessionSchema);
