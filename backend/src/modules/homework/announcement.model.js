import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['general', 'holiday', 'event', 'exam', 'fee'],
      default: 'general'
    },
    audience: {
      type: String,
      enum: ['all', 'teachers', 'parents', 'specific_classes'],
      default: 'all'
    },
    targetClassIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass' }],
    attachmentFileIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'File' }],
    publishAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

announcementSchema.plugin(tenantScopePlugin);
announcementSchema.index({ tenantId: 1, publishAt: -1 });

export const Announcement = mongoose.model('Announcement', announcementSchema);
