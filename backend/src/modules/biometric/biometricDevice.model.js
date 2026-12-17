import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const biometricDeviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    manufacturer: {
      type: String,
      enum: ['zkteco', 'realtime', 'essl', 'generic_push'],
      required: true
    },
    model: { type: String, trim: true, default: '' },
    serialNumber: { type: String, required: true, trim: true, uppercase: true },
    ipAddress: { type: String, trim: true, default: '' },
    port: { type: Number, default: 4370 },
    connectionMode: {
      type: String,
      enum: ['tcp', 'rest', 'push', 'local_agent'],
      default: 'local_agent'
    },
    apiSecretHash: { type: String, required: true },
    connectionStatus: {
      type: String,
      enum: ['online', 'offline', 'error'],
      default: 'offline'
    },
    lastSyncAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

biometricDeviceSchema.plugin(tenantScopePlugin);
biometricDeviceSchema.index({ tenantId: 1, serialNumber: 1 }, { unique: true });

export const BiometricDevice = mongoose.model('BiometricDevice', biometricDeviceSchema);
