import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentTransferSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    academicSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true },
    fromClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    fromSectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    toClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', default: null },
    toSectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', default: null },
    transferType: {
      type: String,
      enum: ['internal_section', 'external_tc'],
      required: true
    },
    reason: { type: String, default: '' },
    tcNumber: { type: String, default: '' },
    effectiveDate: { type: Date, default: Date.now },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

studentTransferSchema.plugin(tenantScopePlugin);
studentTransferSchema.index({ tenantId: 1, studentId: 1, effectiveDate: -1 });

export const StudentTransfer = mongoose.model('StudentTransfer', studentTransferSchema);
