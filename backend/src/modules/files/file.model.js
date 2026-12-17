import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const fileSchema = new mongoose.Schema(
  {
    storageProvider: {
      type: String,
      enum: ['local', 's3', 'cloudinary'],
      default: 'local'
    },
    storageKey: {
      type: String,
      required: true,
      trim: true
    },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    module: { type: String, required: true, trim: true },
    visibility: { type: String, enum: ['private'], default: 'private' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

fileSchema.plugin(tenantScopePlugin);
fileSchema.index({ tenantId: 1, storageKey: 1 }, { unique: true });
fileSchema.index({ tenantId: 1, module: 1 });

export const File = mongoose.model('File', fileSchema);
