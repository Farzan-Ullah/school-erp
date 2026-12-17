import { z } from 'zod';

const guardianInlineSchema = z.object({
  fatherName: z.string().max(80).optional().default(''),
  motherName: z.string().max(80).optional().default(''),
  primaryGuardianName: z.string().min(1).max(80),
  relationship: z.string().max(40).optional().default('Father'),
  phone: z.string().min(5).max(25),
  alternatePhone: z.string().max(25).optional().default(''),
  email: z.string().email().optional().or(z.literal('')).default(''),
  occupation: z.string().max(80).optional().default(''),
  address: z.string().max(300).optional().default(''),
  emergencyContact: z.string().max(25).optional().default('')
});

export const createStudentSchema = z.object({
  admissionNumber: z.string().min(1).max(40),
  firstName: z.string().min(1).max(60),
  middleName: z.string().max(60).optional().default(''),
  lastName: z.string().max(60).optional().default(''),
  dob: z.coerce.date(),
  gender: z.enum(['male', 'female', 'other']),
  bloodGroup: z.string().max(10).optional().default(''),
  address: z.string().max(300).optional().default(''),
  city: z.string().max(80).optional().default(''),
  state: z.string().max(80).optional().default(''),
  pinCode: z.string().max(20).optional().default(''),
  admissionDate: z.coerce.date().optional(),
  currentSessionId: z.string().min(12),
  currentClassId: z.string().min(12),
  currentSectionId: z.string().min(12),
  rollNumber: z.coerce.number().int().positive().nullable().optional().default(null),
  previousSchool: z.string().max(120).optional().default(''),
  medicalNotes: z.string().max(400).optional().default(''),
  emergencyNotes: z.string().max(400).optional().default(''),
  guardian: guardianInlineSchema.optional()
});

export const updateStudentSchema = createStudentSchema
  .omit({ guardian: true })
  .extend({
    status: z.enum(['active', 'promoted', 'transferred', 'graduated', 'inactive']).optional()
  })
  .partial();

export const linkGuardianSchema = guardianInlineSchema.extend({
  isPrimary: z.boolean().optional().default(true),
  canPickup: z.boolean().optional().default(true),
  receivesNotifications: z.boolean().optional().default(true)
});

export const updateGuardianSchema = guardianInlineSchema
  .partial()
  .extend({
    isPrimary: z.boolean().optional(),
    canPickup: z.boolean().optional(),
    receivesNotifications: z.boolean().optional()
  });

export const promoteStudentSchema = z.object({
  toSessionId: z.string().min(12),
  toClassId: z.string().min(12),
  toSectionId: z.string().min(12),
  newRollNumber: z.coerce.number().int().positive().nullable().optional().default(null),
  promotionType: z.enum(['promoted', 'detained', 'graduated']).optional().default('promoted'),
  remarks: z.string().max(300).optional().default('')
});

export const transferStudentSchema = z.object({
  transferType: z.enum(['internal_section', 'external_tc']),
  toClassId: z.string().min(12).nullable().optional(),
  toSectionId: z.string().min(12).nullable().optional(),
  reason: z.string().max(300).optional().default(''),
  tcNumber: z.string().max(40).optional().default(''),
  effectiveDate: z.coerce.date().optional()
});

export const bulkGenerateIdCardsSchema = z.object({
  studentIds: z.array(z.string().min(12)).optional(),
  classId: z.string().min(12).optional(),
  sectionId: z.string().min(12).optional(),
  template: z.enum(['classic', 'modern']).optional().default('classic')
});
