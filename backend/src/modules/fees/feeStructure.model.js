import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const feeStructureSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      required: true
    },
    name: { type: String, required: true, trim: true },
    frequency: {
      type: String,
      enum: ['monthly', 'quarterly', 'annual', 'one_time', 'custom'],
      default: 'monthly'
    },
    items: [
      {
        feeCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeCategory', required: true },
        title: { type: String, required: true, trim: true },
        amount: { type: Number, required: true, min: 0 },
        dueDate: { type: Date, required: true }
      }
    ],
    totalAmount: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

feeStructureSchema.plugin(tenantScopePlugin);
feeStructureSchema.index(
  { tenantId: 1, academicSessionId: 1, classId: 1, name: 1 },
  { unique: true }
);

export const FeeStructure = mongoose.model('FeeStructure', feeStructureSchema);
