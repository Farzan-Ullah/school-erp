import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feeCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    type: {
      type: String,
      enum: ['admission', 'tuition', 'annual', 'exam', 'transport', 'activity', 'custom'],
      default: 'tuition'
    },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

feeCategorySchema.plugin(tenantScopePlugin);
feeCategorySchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const FeeCategory = mongoose.model('FeeCategory', feeCategorySchema);
