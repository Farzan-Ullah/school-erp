import { z } from 'zod';

export const createSessionSchema = z.object({
  name: z.string().min(4).max(40),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  isCurrent: z.boolean().optional().default(false),
  status: z.enum(['upcoming', 'active', 'archived']).optional().default('active')
});

export const updateSessionSchema = createSessionSchema.partial();

export const createClassSchema = z.object({
  name: z.string().min(1).max(60),
  code: z.string().min(1).max(20),
  levelOrder: z.coerce.number().int().min(0).max(20),
  isActive: z.boolean().optional().default(true)
});

export const updateClassSchema = createClassSchema.partial();

export const createSectionSchema = z.object({
  classId: z.string().min(12),
  name: z.string().min(1).max(20),
  capacity: z.coerce.number().int().min(1).max(200).optional().default(40),
  classTeacherId: z.string().min(12).nullable().optional(),
  isActive: z.boolean().optional().default(true)
});

export const updateSectionSchema = createSectionSchema.partial();

export const createSubjectSchema = z.object({
  name: z.string().min(1).max(80),
  code: z.string().min(1).max(20),
  type: z.enum(['core', 'elective', 'activity']).optional().default('core'),
  isActive: z.boolean().optional().default(true)
});

export const updateSubjectSchema = createSubjectSchema.partial();

export const upsertClassSubjectSchema = z.object({
  academicSessionId: z.string().min(12),
  classId: z.string().min(12),
  subjectId: z.string().min(12),
  maxMarks: z.coerce.number().int().min(1).optional().default(100),
  passMarks: z.coerce.number().int().min(0).optional().default(35),
  periodsPerWeek: z.coerce.number().int().min(1).max(30).optional().default(5)
});

export const createPeriodSchema = z.object({
  name: z.string().min(1).max(40),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  order: z.coerce.number().int().min(1),
  isBreak: z.boolean().optional().default(false)
});

export const updatePeriodSchema = createPeriodSchema.partial();

export const createHolidaySchema = z.object({
  academicSessionId: z.string().min(12),
  title: z.string().min(2).max(120),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  type: z.enum(['public', 'school', 'vacation']).optional().default('school'),
  description: z.string().max(300).optional().default('')
});

export const updateHolidaySchema = createHolidaySchema.partial();
