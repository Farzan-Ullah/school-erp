import mongoose from 'mongoose';

const subscriptionPlanSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ''
    },
    monthlyPrice: {
      type: Number,
      required: true,
      min: 0
    },
    annualPrice: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    maxStudents: {
      type: Number,
      required: true,
      min: 1
    },
    maxStaff: {
      type: Number,
      required: true,
      min: 1
    },
    storageAllowanceBytes: {
      type: Number,
      required: true,
      min: 1024 * 1024
    },
    trialDays: {
      type: Number,
      default: 14,
      min: 0
    },
    enabledModules: {
      type: [String],
      default: ['students', 'academics', 'attendance', 'fees', 'parent_portal']
    },
    featureFlags: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    isActive: {
      type: Boolean,
      default: true
    },
    sortOrder: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

export const SubscriptionPlan = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);
