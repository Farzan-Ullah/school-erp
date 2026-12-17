import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentTransportAssignmentSchema = new mongoose.Schema(
  {
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportRoute', required: true },
    stopId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportStop', required: true },
    effectiveFrom: { type: Date, default: Date.now },
    effectiveTo: { type: Date, default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' }
  },
  { timestamps: true }
);

studentTransportAssignmentSchema.plugin(tenantScopePlugin);
studentTransportAssignmentSchema.index({ tenantId: 1, academicSessionId: 1, studentId: 1, status: 1 });

export const StudentTransportAssignment = mongoose.model(
  'StudentTransportAssignment',
  studentTransportAssignmentSchema
);
