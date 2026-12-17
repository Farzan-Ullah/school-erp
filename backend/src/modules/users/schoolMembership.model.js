import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const schoolMembershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    status: {
      type: String,
      enum: ['active', 'invited', 'suspended'],
      default: 'active'
    },
    isDefault: {
      type: Boolean,
      default: false
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

schoolMembershipSchema.plugin(tenantScopePlugin);
schoolMembershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
schoolMembershipSchema.index({ userId: 1, status: 1 });

export const SchoolMembership = mongoose.model('SchoolMembership', schoolMembershipSchema);
