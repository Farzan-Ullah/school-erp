import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const vendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    gstNumber: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'General' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

vendorSchema.plugin(tenantScopePlugin);
vendorSchema.index({ tenantId: 1, name: 1 });

export const Vendor = mongoose.model('Vendor', vendorSchema);
