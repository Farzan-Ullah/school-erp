import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const classSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    levelOrder: { type: Number, required: true, min: 0, max: 20 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

classSchema.plugin(tenantScopePlugin);
classSchema.index({ tenantId: 1, code: 1 }, { unique: true });
classSchema.index({ tenantId: 1, levelOrder: 1 });

export const SchoolClass = mongoose.model('SchoolClass', classSchema);
