import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'annual'],
      default: 'monthly'
    },
    status: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'grace_period', 'expired', 'cancelled', 'suspended'],
      default: 'trialing'
    },
    startDate: { type: Date, required: true, default: Date.now },
    endDate: { type: Date, required: true },
    trialEndsAt: { type: Date, default: null },
    gracePeriodEndsAt: { type: Date, default: null },
    autoRenew: { type: Boolean, default: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' }
  },
  { timestamps: true }
);

subscriptionSchema.index({ tenantId: 1, status: 1 });
subscriptionSchema.index({ endDate: 1 });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
