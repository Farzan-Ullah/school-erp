import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const examinationResultSchema = new mongoose.Schema(
  {
    examinationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Examination', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    subjectMarks: [
      {
        subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
        maxMarks: { type: Number, required: true, min: 1 },
        obtainedMarks: { type: Number, required: true, min: 0 },
        grade: { type: String, default: '' },
        isAbsent: { type: Boolean, default: false },
        remark: { type: String, default: '' }
      }
    ],
    totalMaxMarks: { type: Number, required: true, min: 0 },
    totalObtainedMarks: { type: Number, required: true, min: 0 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    overallGrade: { type: String, default: '' },
    attendancePresentDays: { type: Number, default: 0 },
    attendanceTotalDays: { type: Number, default: 0 },
    teacherComment: { type: String, default: '' },
    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

examinationResultSchema.plugin(tenantScopePlugin);
examinationResultSchema.index({ tenantId: 1, examinationId: 1, studentId: 1 }, { unique: true });

export const ExaminationResult = mongoose.model('ExaminationResult', examinationResultSchema);
