import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const importJobSchema = new mongoose.Schema(
  {
    jobType: { type: String, enum: ['students'], default: 'students' },
    sourceFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    errorReportFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    status: {
      type: String,
      enum: ['pending', 'validating', 'processing', 'completed', 'failed'],
      default: 'pending'
    },
    totalRows: { type: Number, default: 0 },
    successRows: { type: Number, default: 0 },
    failedRows: { type: Number, default: 0 },
    columnMapping: { type: mongoose.Schema.Types.Mixed, default: {} },
    rowErrors: { type: [mongoose.Schema.Types.Mixed], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

importJobSchema.plugin(tenantScopePlugin);
importJobSchema.index({ tenantId: 1, createdAt: -1 });

export const ImportJob = mongoose.model('ImportJob', importJobSchema);
