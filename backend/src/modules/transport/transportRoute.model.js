import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const transportRouteSchema = new mongoose.Schema(
  {
    routeCode: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null },
    helperName: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

transportRouteSchema.plugin(tenantScopePlugin);
transportRouteSchema.index({ tenantId: 1, routeCode: 1 }, { unique: true });

export const TransportRoute = mongoose.model('TransportRoute', transportRouteSchema);
