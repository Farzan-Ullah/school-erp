import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const timetableSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    dayOfWeek: { type: Number, required: true, min: 1, max: 7 },
    periodId: { type: mongoose.Schema.Types.ObjectId, ref: 'Period', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    room: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

timetableSchema.plugin(tenantScopePlugin);
timetableSchema.index(
  { tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, dayOfWeek: 1, periodId: 1 },
  { unique: true }
);
timetableSchema.index(
  { tenantId: 1, academicSessionId: 1, teacherId: 1, dayOfWeek: 1, periodId: 1 },
  { unique: true }
);

export const Timetable = mongoose.model('Timetable', timetableSchema);
