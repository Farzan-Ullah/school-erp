import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const teacherAssignmentSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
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
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      default: null
    },
    isClassTeacher: { type: Boolean, default: false }
  },
  { timestamps: true }
);

teacherAssignmentSchema.plugin(tenantScopePlugin);
teacherAssignmentSchema.index(
  { tenantId: 1, academicSessionId: 1, teacherId: 1, classId: 1, sectionId: 1, subjectId: 1 },
  { unique: true }
);

export const TeacherAssignment = mongoose.model('TeacherAssignment', teacherAssignmentSchema);
