import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const employeeDocumentSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    documentType: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

employeeDocumentSchema.plugin(tenantScopePlugin);
employeeDocumentSchema.index({ tenantId: 1, employeeId: 1 });

export const EmployeeDocument = mongoose.model('EmployeeDocument', employeeDocumentSchema);
