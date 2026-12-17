import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const generatedDocumentSchema = new mongoose.Schema(
  {
    docType: {
      type: String,
      enum: [
        'id_card',
        'bulk_id_cards',
        'staff_id_card',
        'staff_bulk_id_cards',
        'fee_receipt',
        'report_card',
        'report_export'
      ],
      required: true
    },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    referenceIds: [{ type: mongoose.Schema.Types.ObjectId }],
    status: {
      type: String,
      enum: ['queued', 'ready', 'failed'],
      default: 'ready'
    },
    errorMessage: { type: String, default: '' },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

generatedDocumentSchema.plugin(tenantScopePlugin);
generatedDocumentSchema.index({ tenantId: 1, docType: 1, createdAt: -1 });

export const GeneratedDocument = mongoose.model('GeneratedDocument', generatedDocumentSchema);
