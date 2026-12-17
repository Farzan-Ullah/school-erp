import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    type: {
      type: String,
      enum: ['core', 'elective', 'activity'],
      default: 'core'
    },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

subjectSchema.plugin(tenantScopePlugin);
subjectSchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const Subject = mongoose.model('Subject', subjectSchema);
