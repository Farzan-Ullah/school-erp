import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const vehicleSchema = new mongoose.Schema(
  {
    registrationNumber: { type: String, required: true, uppercase: true, trim: true },
    vehicleType: { type: String, enum: ['bus', 'van', 'auto'], default: 'bus' },
    model: { type: String, trim: true, default: '' },
    seatingCapacity: { type: Number, required: true, min: 1 },
    insuranceExpiry: { type: Date, default: null },
    permitExpiry: { type: Date, default: null },
    fitnessExpiry: { type: Date, default: null },
    status: { type: String, enum: ['active', 'maintenance', 'retired'], default: 'active' }
  },
  { timestamps: true }
);

vehicleSchema.plugin(tenantScopePlugin);
vehicleSchema.index({ tenantId: 1, registrationNumber: 1 }, { unique: true });

export const Vehicle = mongoose.model('Vehicle', vehicleSchema);
