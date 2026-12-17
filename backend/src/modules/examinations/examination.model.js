import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const examinationSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    name: { type: String, required: true, trim: true },
    examType: {
      type: String,
      enum: ['unit_test', 'mid_term', 'final', 'assessment'],
      default: 'unit_test'
    },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    gradingSystemId: { type: mongoose.Schema.Types.ObjectId, ref: 'GradingSystem', default: null },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'marks_entered', 'published'],
      default: 'scheduled'
    }
  },
  { timestamps: true }
);

examinationSchema.plugin(tenantScopePlugin);
examinationSchema.index(
  { tenantId: 1, academicSessionId: 1, classId: 1, name: 1 },
  { unique: true }
);

export const Examination = mongoose.model('Examination', examinationSchema);
