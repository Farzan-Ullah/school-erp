import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const inventoryItemSchema = new mongoose.Schema(
  {
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryCategory', required: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    unit: { type: String, enum: ['pcs', 'box', 'kg', 'set', 'pack'], default: 'pcs' },
    currentStock: { type: Number, default: 0, min: 0 },
    minStockLevel: { type: Number, default: 5, min: 0 },
    unitCost: { type: Number, default: 0, min: 0 },
    location: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

inventoryItemSchema.plugin(tenantScopePlugin);
inventoryItemSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
inventoryItemSchema.index({ tenantId: 1, currentStock: 1 });

export const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema);
