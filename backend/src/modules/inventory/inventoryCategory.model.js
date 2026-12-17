import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const inventoryCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

inventoryCategorySchema.plugin(tenantScopePlugin);
inventoryCategorySchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const InventoryCategory = mongoose.model('InventoryCategory', inventoryCategorySchema);
