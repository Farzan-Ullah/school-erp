import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const inventoryTransactionSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'InventoryItem', required: true },
    transactionType: {
      type: String,
      enum: ['stock_in', 'stock_out', 'adjustment'],
      required: true
    },
    quantityDelta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true, min: 0 },
    referenceType: {
      type: String,
      enum: ['purchase', 'issue', 'manual_adjustment'],
      required: true
    },
    referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    issuedTo: { type: String, trim: true, default: '' },
    remarks: { type: String, trim: true, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

inventoryTransactionSchema.plugin(tenantScopePlugin);
inventoryTransactionSchema.index({ tenantId: 1, itemId: 1, createdAt: -1 });

export const InventoryTransaction = mongoose.model('InventoryTransaction', inventoryTransactionSchema);
