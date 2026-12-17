import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const sectionSchema = new mongoose.Schema(
  {
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      required: true
    },
    name: { type: String, required: true, uppercase: true, trim: true },
    capacity: { type: Number, default: 40, min: 1 },
    classTeacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null
    },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

sectionSchema.plugin(tenantScopePlugin);
sectionSchema.index({ tenantId: 1, classId: 1, name: 1 }, { unique: true });

export const Section = mongoose.model('Section', sectionSchema);
