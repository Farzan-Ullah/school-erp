import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const periodSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    order: { type: Number, required: true, min: 1 },
    isBreak: { type: Boolean, default: false }
  },
  { timestamps: true }
);

periodSchema.plugin(tenantScopePlugin);
periodSchema.index({ tenantId: 1, order: 1 }, { unique: true });

export const Period = mongoose.model('Period', periodSchema);
