import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const notificationLogSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true, trim: true },
    channel: { type: String, enum: ['in_app', 'email', 'sms', 'whatsapp'], required: true },
    recipient: { type: String, required: true, trim: true },
    provider: { type: String, default: 'internal' },
    status: { type: String, enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
    attempts: { type: Number, default: 1 },
    errorMessage: { type: String, default: '' },
    sentAt: { type: Date, default: null }
  },
  { timestamps: true }
);

notificationLogSchema.plugin(tenantScopePlugin);
notificationLogSchema.index({ tenantId: 1, createdAt: -1 });
notificationLogSchema.index({ tenantId: 1, status: 1 });

export const NotificationLog = mongoose.model('NotificationLog', notificationLogSchema);
