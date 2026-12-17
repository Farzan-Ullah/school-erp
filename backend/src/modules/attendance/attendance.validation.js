import { z } from 'zod';

export const markStudentAttendanceSchema = z.object({
  academicSessionId: z.string().min(12),
  classId: z.string().min(12),
  sectionId: z.string().min(12),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  allowOverwrite: z.boolean().optional().default(false),
  records: z
    .array(
      z.object({
        studentId: z.string().min(12),
        status: z.enum(['present', 'absent', 'late', 'leave']),
        remarks: z.string().max(200).optional().default('')
      })
    )
    .min(1)
});

export const correctStudentAttendanceSchema = z.object({
  status: z.enum(['present', 'absent', 'late', 'leave']),
  remarks: z.string().max(200).optional().default('')
});

export const markStaffAttendanceSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  records: z
    .array(
      z.object({
        employeeId: z.string().min(12),
        status: z.enum(['present', 'absent', 'half_day', 'late', 'leave']),
        checkInAt: z.coerce.date().nullable().optional(),
        checkOutAt: z.coerce.date().nullable().optional(),
        remarks: z.string().max(200).optional().default('')
      })
    )
    .min(1)
});
