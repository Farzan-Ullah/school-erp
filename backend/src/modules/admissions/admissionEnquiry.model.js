import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const admissionEnquirySchema = new mongoose.Schema(
  {
    enquiryNumber: { type: String, required: true, trim: true },
    studentName: { type: String, required: true, trim: true },
    dob: { type: Date, default: null },
    gender: { type: String, enum: ['male', 'female', 'other'], default: 'male' },
    interestedClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicSession',
      required: true
    },
    parentName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    source: { type: String, enum: ['online', 'walk_in', 'referral'], default: 'walk_in' },
    status: {
      type: String,
      enum: ['new', 'contacted', 'visit_scheduled', 'verified', 'confirmed', 'converted', 'rejected'],
      default: 'new'
    },
    documentsVerified: { type: Boolean, default: false },
    followUps: [
      {
        note: { type: String, required: true },
        nextFollowUpDate: { type: Date, default: null },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    convertedStudentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null }
  },
  { timestamps: true }
);

admissionEnquirySchema.plugin(tenantScopePlugin);
admissionEnquirySchema.index({ tenantId: 1, enquiryNumber: 1 }, { unique: true });
admissionEnquirySchema.index({ tenantId: 1, status: 1 });

export const AdmissionEnquiry = mongoose.model('AdmissionEnquiry', admissionEnquirySchema);
