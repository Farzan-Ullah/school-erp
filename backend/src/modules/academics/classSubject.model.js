import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const classSubjectSchema = new mongoose.Schema(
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
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: true
    },
    maxMarks: { type: Number, default: 100, min: 1 },
    passMarks: { type: Number, default: 35, min: 0 },
    periodsPerWeek: { type: Number, default: 5, min: 1 }
  },
  { timestamps: true }
);

classSubjectSchema.plugin(tenantScopePlugin);
classSubjectSchema.index(
  { tenantId: 1, academicSessionId: 1, classId: 1, subjectId: 1 },
  { unique: true }
);

export const ClassSubject = mongoose.model('ClassSubject', classSubjectSchema);
