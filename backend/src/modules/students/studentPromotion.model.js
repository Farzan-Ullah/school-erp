import mongoose from 'mongoose';
import { tenantScopePlugin } from '../../database/tenantScopePlugin.js';

const studentPromotionSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    fromSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true },
    fromClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    fromSectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    toSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicSession', required: true },
    toClassId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    toSectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    newRollNumber: { type: Number, default: null },
    promotionType: {
      type: String,
      enum: ['promoted', 'detained', 'graduated'],
      default: 'promoted'
    },
    remarks: { type: String, default: '' },
    promotedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    promotedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

studentPromotionSchema.plugin(tenantScopePlugin);
studentPromotionSchema.index({ tenantId: 1, studentId: 1, fromSessionId: 1 }, { unique: true });

export const StudentPromotion = mongoose.model('StudentPromotion', studentPromotionSchema);
