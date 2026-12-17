import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentAttendanceSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      required: true
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      required: true
    },
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ['present', 'absent', 'late', 'leave'],
      required: true
    },
    remarks: { type: String, trim: true, default: '' },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    correctedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

studentAttendanceSchema.plugin(tenantScopePlugin);
studentAttendanceSchema.index({ tenantId: 1, studentId: 1, date: 1 }, { unique: true });
studentAttendanceSchema.index({ tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, date: 1 });

export const StudentAttendance = mongoose.model('StudentAttendance', studentAttendanceSchema);
