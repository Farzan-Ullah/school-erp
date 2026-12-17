import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const employeeSalaryRecordSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true
    },
    salaryMonth: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/
    },
    basic: { type: Number, default: 0, min: 0 },
    allowances: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    fixedDeductions: { type: Number, default: 0, min: 0 },
    attendanceDeduction: { type: Number, default: 0, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },
    attendanceSummary: {
      workingDaysInMonth: { type: Number, default: 30, min: 1 },
      presentDays: { type: Number, default: 0, min: 0 },
      lateDays: { type: Number, default: 0, min: 0 },
      halfDays: { type: Number, default: 0, min: 0 },
      leaveDays: { type: Number, default: 0, min: 0 },
      absentDays: { type: Number, default: 0, min: 0 },
      absentEquivalentDays: { type: Number, default: 0, min: 0 },
      totalWorkingHours: { type: Number, default: 0, min: 0 }
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'cancelled'],
      default: 'pending'
    },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'cash', 'upi', 'cheque'],
      default: 'bank_transfer'
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null
    },
    expenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Expense',
      default: null
    },
    voucherNumber: { type: String, trim: true, default: '' },
    paidAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

employeeSalaryRecordSchema.plugin(tenantScopePlugin);
employeeSalaryRecordSchema.index(
  { tenantId: 1, employeeId: 1, salaryMonth: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'paid'] } }
  }
);
employeeSalaryRecordSchema.index({ tenantId: 1, salaryMonth: 1, status: 1 });

export const EmployeeSalaryRecord = mongoose.model('EmployeeSalaryRecord', employeeSalaryRecordSchema);
