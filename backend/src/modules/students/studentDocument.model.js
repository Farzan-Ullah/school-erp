import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentDocumentSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    documentType: {
      type: String,
      enum: ['birth_certificate', 'tc', 'aadhaar', 'photo', 'other'],
      default: 'other'
    },
    title: { type: String, required: true, trim: true },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
    verified: { type: Boolean, default: false },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

studentDocumentSchema.plugin(tenantScopePlugin);
studentDocumentSchema.index({ tenantId: 1, studentId: 1 });

export const StudentDocument = mongoose.model('StudentDocument', studentDocumentSchema);
