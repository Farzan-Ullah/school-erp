import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const biometricEventSchema = new mongoose.Schema(
  {
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'BiometricDevice', required: true },
    eventHash: { type: String, required: true },
    biometricCode: { type: String, required: true, trim: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    punchTime: { type: Date, required: true },
    punchType: { type: String, enum: ['in', 'out', 'unknown'], default: 'unknown' },
    rawPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    processedStatus: {
      type: String,
      enum: ['pending', 'processed', 'unmapped', 'duplicate', 'error'],
      default: 'pending'
    },
    errorMessage: { type: String, default: '' }
  },
  { timestamps: true }
);

biometricEventSchema.plugin(tenantScopePlugin);
biometricEventSchema.index({ tenantId: 1, deviceId: 1, eventHash: 1 }, { unique: true });
biometricEventSchema.index({ tenantId: 1, processedStatus: 1, punchTime: -1 });

export const BiometricEvent = mongoose.model('BiometricEvent', biometricEventSchema);
