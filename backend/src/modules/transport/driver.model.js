import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const driverSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    licenseNumber: { type: String, required: true, uppercase: true, trim: true },
    licenseExpiry: { type: Date, default: null },
    address: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

driverSchema.plugin(tenantScopePlugin);
driverSchema.index({ tenantId: 1, licenseNumber: 1 }, { unique: true });

export const Driver = mongoose.model('Driver', driverSchema);
