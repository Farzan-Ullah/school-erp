import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentSchema = new mongoose.Schema(
  {
    admissionNumber: { type: String, required: true, trim: true, uppercase: true },
    firstName: { type: String, required: true, trim: true },
    middleName: { type: String, trim: true, default: '' },
    lastName: { type: String, trim: true, default: '' },
    dob: { type: Date, required: true },
    gender: { type: String, enum: ['male', 'female', 'other'], required: true },
    bloodGroup: { type: String, trim: true, default: '' },
    photoFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'File', default: null },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pinCode: { type: String, trim: true, default: '' },
    admissionDate: { type: Date, default: Date.now },
    currentSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    currentClassId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SchoolClass',
      required: true
    },
    currentSectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      required: true
    },
    rollNumber: { type: Number, default: null },
    previousSchool: { type: String, trim: true, default: '' },
    medicalNotes: { type: String, trim: true, default: '' },
    emergencyNotes: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['active', 'promoted', 'transferred', 'graduated', 'inactive'],
      default: 'active'
    },
    isDeleted: { type: Boolean, default: false }
  },
  { timestamps: true }
);

studentSchema.plugin(tenantScopePlugin);
studentSchema.index({ tenantId: 1, admissionNumber: 1 }, { unique: true });
studentSchema.index(
  { tenantId: 1, currentSessionId: 1, currentClassId: 1, currentSectionId: 1, rollNumber: 1 },
  { unique: true, partialFilterExpression: { rollNumber: { $type: 'number' }, isDeleted: false } }
);
studentSchema.index({ tenantId: 1, firstName: 1, lastName: 1 });

export const Student = mongoose.model('Student', studentSchema);
