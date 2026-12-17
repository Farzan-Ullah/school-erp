import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const gradingSystemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
    scale: [
      {
        grade: { type: String, required: true, trim: true },
        minPercent: { type: Number, required: true, min: 0, max: 100 },
        maxPercent: { type: Number, required: true, min: 0, max: 100 },
        gradePoint: { type: Number, default: 0 },
        remark: { type: String, default: '' }
      }
    ]
  },
  { timestamps: true }
);

gradingSystemSchema.plugin(tenantScopePlugin);
gradingSystemSchema.index({ tenantId: 1, name: 1 }, { unique: true });

export const GradingSystem = mongoose.model('GradingSystem', gradingSystemSchema);
