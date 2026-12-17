import mongoose from 'mongoose';

const platformUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'platform_support'],
      default: 'super_admin'
    },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const PlatformUser = mongoose.model('PlatformUser', platformUserSchema);
