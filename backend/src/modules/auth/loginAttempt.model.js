import mongoose from 'mongoose';

const loginAttemptSchema = new mongoose.Schema(
  {
    identifier: { type: String, required: true, lowercase: true, trim: true },
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null },
    ipAddress: { type: String, default: '' },
    success: { type: Boolean, required: true },
    reason: { type: String, default: '' },
    attemptedAt: { type: Date, default: Date.now }
  },
  { timestamps: false }
);

loginAttemptSchema.index({ identifier: 1, attemptedAt: -1 });
loginAttemptSchema.index({ attemptedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const LoginAttempt = mongoose.model('LoginAttempt', loginAttemptSchema);
