import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const homeworkSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    attachmentFileIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'File' }],
    assignedDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ['published', 'archived'], default: 'published' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

homeworkSchema.plugin(tenantScopePlugin);
homeworkSchema.index({ tenantId: 1, academicSessionId: 1, classId: 1, sectionId: 1, dueDate: -1 });

export const Homework = mongoose.model('Homework', homeworkSchema);
