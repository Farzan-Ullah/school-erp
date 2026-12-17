import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const inventorySupplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

inventorySupplierSchema.plugin(tenantScopePlugin);
inventorySupplierSchema.index({ tenantId: 1, name: 1 });

export const InventorySupplier = mongoose.model('InventorySupplier', inventorySupplierSchema);
