import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const transportStopSchema = new mongoose.Schema(
  {
    routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportRoute', required: true },
    stopName: { type: String, required: true, trim: true },
    stopOrder: { type: Number, required: true, min: 1 },
    pickupTime: { type: String, trim: true, default: '' },
    dropTime: { type: String, trim: true, default: '' },
    monthlyFee: { type: Number, default: 0, min: 0 },
    landmark: { type: String, trim: true, default: '' }
  },
  { timestamps: true }
);

transportStopSchema.plugin(tenantScopePlugin);
transportStopSchema.index({ tenantId: 1, routeId: 1, stopOrder: 1 }, { unique: true });

export const TransportStop = mongoose.model('TransportStop', transportStopSchema);
