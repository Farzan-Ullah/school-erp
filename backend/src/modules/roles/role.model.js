import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    permissions: {
      type: [String],
      default: []
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

roleSchema.plugin(tenantScopePlugin);
roleSchema.index({ tenantId: 1, slug: 1 }, { unique: true });

export const Role = mongoose.model('Role', roleSchema);
