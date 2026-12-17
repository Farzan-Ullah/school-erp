import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const employeeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    employeeCode: { type: String, required: true, trim: true, uppercase: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, trim: true, default: '' },
    photoFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    dob: { type: Date, default: null },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    qualification: { type: String, trim: true, default: '' },
    experienceYears: { type: Number, default: 0, min: 0 },
    designation: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: 'General' },
    staffType: {
      type: String,
      enum: ['teaching', 'non_teaching'],
      default: 'teaching'
    },
    joiningDate: { type: Date, default: Date.now },
    salaryDetails: {
      basic: { type: Number, default: 0, min: 0 },
      allowances: { type: Number, default: 0, min: 0 },
      deductions: { type: Number, default: 0, min: 0 },
      bankAccount: { type: String, default: '' }
    },
    biometricCode: { type: String, trim: true, default: undefined },
    employmentStatus: {
      type: String,
      enum: ['active', 'on_leave', 'resigned', 'terminated'],
      default: 'active'
    },
    isDeleted: { type: Boolean, default: false }
  },
  { timestamps: true }
);

employeeSchema.plugin(tenantScopePlugin);
employeeSchema.index({ tenantId: 1, employeeCode: 1 }, { unique: true });
employeeSchema.index(
  { tenantId: 1, biometricCode: 1 },
  { unique: true, partialFilterExpression: { biometricCode: { $type: 'string', $gt: '' } } }
);
employeeSchema.index({ tenantId: 1, staffType: 1, isDeleted: 1 });

export const Employee = mongoose.model('Employee', employeeSchema);
