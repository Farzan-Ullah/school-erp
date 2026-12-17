import mongoose from 'mongoose';

const platformPaymentSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      required: true
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      default: 'INR'
    },
    paymentMethod: {
      type: String,
      enum: ['card', 'upi', 'bank_transfer', 'manual', 'gateway'],
      default: 'manual'
    },
    transactionRef: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'paid'
    },
    paidAt: { type: Date, default: Date.now },
    billingPeriodStart: { type: Date, default: null },
    billingPeriodEnd: { type: Date, default: null },
    notes: { type: String, default: '' }
  },
  { timestamps: true }
);

platformPaymentSchema.index({ tenantId: 1, createdAt: -1 });

export const PlatformPayment = mongoose.model('PlatformPayment', platformPaymentSchema);
