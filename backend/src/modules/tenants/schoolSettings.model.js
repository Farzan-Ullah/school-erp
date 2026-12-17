import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const schoolSettingsSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      unique: true
    },
    schoolName: { type: String, required: true, trim: true },
    affiliationNumber: { type: String, trim: true, default: '' },
    board: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    website: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pinCode: { type: String, trim: true, default: '' },
    logoUrl: { type: String, default: '' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    currency: { type: String, default: 'INR' },
    dateFormat: { type: String, default: 'DD/MM/YYYY' },
    branding: {
      primaryColor: { type: String, default: '#0f172a' },
      accentColor: { type: String, default: '#2563eb' },
      tagline: { type: String, default: '' }
    },
    notificationPreferences: {
      inAppEnabled: { type: Boolean, default: true },
      emailEnabled: { type: Boolean, default: false },
      smsEnabled: { type: Boolean, default: false },
      whatsappEnabled: { type: Boolean, default: false }
    },
    attendanceSettings: {
      autoAbsentAlert: { type: Boolean, default: false },
      workingHoursThresholdMinutes: { type: Number, default: 480 }
    }
  },
  { timestamps: true }
);

schoolSettingsSchema.plugin(tenantScopePlugin);

export const SchoolSettings = mongoose.model('SchoolSettings', schoolSettingsSchema);
