import mongoose from 'mongoose';

export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'admin',
  'app',
  'auth',
  'mail',
  'smtp',
  'ftp',
  'cdn',
  'static',
  'assets',
  'billing',
  'support',
  'docs',
  'status',
  'blog',
  'staging',
  'dev',
  'test'
]);

const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    subdomain: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$/
    },
    customDomain: {
      type: String,
      trim: true,
      lowercase: true,
      default: undefined
    },
    customDomainVerified: {
      type: Boolean,
      default: false
    },
    status: {
      type: String,
      enum: ['trial', 'active', 'suspended', 'deactivated'],
      default: 'trial',
      index: true
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    logoUrl: {
      type: String,
      default: ''
    },
    branding: {
      primaryColor: { type: String, default: '#0f172a' },
      accentColor: { type: String, default: '#2563eb' }
    },
    currentSubscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      default: null
    },
    limitsSnapshot: {
      maxStudents: { type: Number, default: 200 },
      maxStaff: { type: Number, default: 30 },
      maxStorageBytes: { type: Number, default: 1024 * 1024 * 1024 }
    },
    suspensionReason: {
      type: String,
      default: ''
    },
    registeredAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

tenantSchema.index({ customDomain: 1 }, { unique: true, sparse: true });

export const Tenant = mongoose.model('Tenant', tenantSchema);
