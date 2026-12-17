import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const transportFeeStructureSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportRoute', required: true },
    stopId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportStop', required: true },
    monthlyAmount: { type: Number, required: true, min: 0 },
    feeCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeCategory', default: null }
  },
  { timestamps: true }
);

transportFeeStructureSchema.plugin(tenantScopePlugin);
transportFeeStructureSchema.index(
  { tenantId: 1, academicSessionId: 1, routeId: 1, stopId: 1 },
  { unique: true }
);

export const TransportFeeStructure = mongoose.model('TransportFeeStructure', transportFeeStructureSchema);
