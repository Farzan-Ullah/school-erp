import { z } from 'zod';

export const createEmployeeSchema = z.object({
  employeeCode: z.string().min(1).max(30),
  firstName: z.string().min(1).max(60),
  lastName: z.string().max(60).optional().default(''),
  gender: z.enum(['male', 'female', 'other']),
  dob: z.coerce.date().nullable().optional(),
  phone: z.string().min(5).max(25),
  email: z.string().email().optional().or(z.literal('')).default(''),
  address: z.string().max(300).optional().default(''),
  qualification: z.string().max(120).optional().default(''),
  experienceYears: z.coerce.number().min(0).max(60).optional().default(0),
  designation: z.string().min(1).max(80),
  department: z.string().max(80).optional().default('General'),
  staffType: z.enum(['teaching', 'non_teaching']).optional().default('teaching'),
  joiningDate: z.coerce.date().optional(),
  biometricCode: z.string().max(40).optional(),
  salaryDetails: z
    .object({
      basic: z.coerce.number().min(0).optional().default(0),
      allowances: z.coerce.number().min(0).optional().default(0),
      deductions: z.coerce.number().min(0).optional().default(0),
      bankAccount: z.string().max(60).optional().default('')
    })
    .optional(),
  employmentStatus: z.enum(['active', 'on_leave', 'resigned', 'terminated']).optional().default('active')
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const createTeacherAssignmentSchema = z.object({
  academicSessionId: z.string().min(12),
  teacherId: z.string().min(12),
  classId: z.string().min(12),
  sectionId: z.string().min(12),
  subjectId: z.string().min(12).nullable().optional().default(null),
  isClassTeacher: z.boolean().optional().default(false)
});

export const createLeaveSchema = z.object({
  leaveType: z.enum(['casual', 'sick', 'earned', 'unpaid']).default('casual'),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  totalDays: z.coerce.number().min(0.5),
  reason: z.string().min(3).max(400)
});

export const reviewLeaveSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reviewNote: z.string().max(300).optional().default('')
});

export const updateSalaryStructureSchema = z.object({
  basic: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).optional().default(0),
  deductions: z.coerce.number().min(0).optional().default(0),
  bankAccount: z.string().max(60).optional().default('')
});

export const generatePayrollSchema = z.object({
  salaryMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM format'),
  employeeId: z.string().min(12).optional().nullable(),
  bonus: z.coerce.number().min(0).optional().default(0),
  applyAttendanceDeduction: z.boolean().optional().default(true),
  notes: z.string().max(300).optional().default('')
});

export const createSalaryRecordSchema = z.object({
  employeeId: z.string().min(12),
  salaryMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM format'),
  basic: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).optional().default(0),
  bonus: z.coerce.number().min(0).optional().default(0),
  deductions: z.coerce.number().min(0).optional().default(0),
  applyAttendanceDeduction: z.boolean().optional().default(true),
  notes: z.string().max(300).optional().default('')
});

export const recalculateAttendancePayrollSchema = z.object({
  salaryMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM format'),
  salaryId: z.string().min(12).optional().nullable()
});

export const bulkGenerateEmployeeIdCardsSchema = z.object({
  employeeIds: z.array(z.string().min(12)).optional(),
  staffType: z.enum(['teaching', 'non_teaching']).optional(),
  department: z.string().max(80).optional(),
  template: z.enum(['classic', 'modern']).optional().default('classic')
});

export const paySalarySchema = z.object({
  accountId: z.string().min(12).optional().nullable().or(z.literal('')),
  paymentMethod: z.enum(['bank_transfer', 'cash', 'upi', 'cheque']).optional().default('bank_transfer'),
  paidAt: z.coerce.date().optional(),
  notes: z.string().max(300).optional().default('')
});
