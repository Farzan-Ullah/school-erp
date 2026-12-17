import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const holidaySchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    title: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    type: {
      type: String,
      enum: ['public', 'school', 'vacation'],
      default: 'school'
    },
    description: { type: String, default: '' }
  },
  { timestamps: true }
);

holidaySchema.plugin(tenantScopePlugin);
holidaySchema.index({ tenantId: 1, academicSessionId: 1, startDate: 1 });

export const Holiday = mongoose.model('Holiday', holidaySchema);
