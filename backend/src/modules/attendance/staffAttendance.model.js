import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const staffAttendanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true
    },
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'late', 'leave'],
      required: true
    },
    checkInAt: { type: Date, default: null },
    checkOutAt: { type: Date, default: null },
    workingMinutes: { type: Number, default: 0, min: 0 },
    source: {
      type: String,
      enum: ['manual', 'biometric'],
      default: 'manual'
    },
    remarks: { type: String, trim: true, default: '' },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  },
  { timestamps: true }
);

staffAttendanceSchema.plugin(tenantScopePlugin);
staffAttendanceSchema.index({ tenantId: 1, employeeId: 1, date: 1 }, { unique: true });
staffAttendanceSchema.index({ tenantId: 1, date: -1 });

export const StaffAttendance = mongoose.model('StaffAttendance', staffAttendanceSchema);
