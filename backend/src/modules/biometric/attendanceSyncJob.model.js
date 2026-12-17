import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const attendanceSyncJobSchema = new mongoose.Schema(
  {
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'BiometricDevice', required: true },
    triggerType: {
      type: String,
      enum: ['scheduled', 'manual', 'local_agent'],
      default: 'manual'
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      default: 'running'
    },
    fetchedCount: { type: Number, default: 0 },
    insertedCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
    unmappedCount: { type: Number, default: 0 },
    errorMessage: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

attendanceSyncJobSchema.plugin(tenantScopePlugin);
attendanceSyncJobSchema.index({ tenantId: 1, deviceId: 1, startedAt: -1 });

export const AttendanceSyncJob = mongoose.model('AttendanceSyncJob', attendanceSyncJobSchema);
