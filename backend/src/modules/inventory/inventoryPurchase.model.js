import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const inventoryPurchaseSchema = new mongoose.Schema(
  {
    purchaseNumber: { type: String, required: true, trim: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventorySupplier', required: true },
    purchaseDate: { type: Date, required: true, default: Date.now },
    items: [
      {
        itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem', required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitCost: { type: Number, required: true, min: 0 },
        totalCost: { type: Number, required: true, min: 0 }
      }
    ],
    totalAmount: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

inventoryPurchaseSchema.plugin(tenantScopePlugin);
inventoryPurchaseSchema.index({ tenantId: 1, purchaseNumber: 1 }, { unique: true });

export const InventoryPurchase = mongoose.model('InventoryPurchase', inventoryPurchaseSchema);
