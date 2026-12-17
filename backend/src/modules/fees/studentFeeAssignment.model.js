import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentFeeAssignmentSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    feeStructureId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeStructure', required: true },
    grossAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    concessionReason: { type: String, default: '' },
    netPayableAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    refundedAmount: { type: Number, default: 0, min: 0 },
    balanceAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['unpaid', 'partial', 'paid'],
      default: 'unpaid'
    }
  },
  { timestamps: true }
);

studentFeeAssignmentSchema.plugin(tenantScopePlugin);
studentFeeAssignmentSchema.index(
  { tenantId: 1, academicSessionId: 1, studentId: 1, feeStructureId: 1 },
  { unique: true }
);

export const StudentFeeAssignment = mongoose.model('StudentFeeAssignment', studentFeeAssignmentSchema);
