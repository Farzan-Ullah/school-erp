import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Student } from './student.model.js';
import { Guardian } from '../guardians/guardian.model.js';
import { StudentGuardian } from '../guardians/studentGuardian.model.js';
import { SchoolClass } from '../academics/class.model.js';
import { Section } from '../academics/section.model.js';
import { AcademicSession } from '../academics/academicSession.model.js';
import { ImportJob } from './importJob.model.js';
import { assertStudentQuota } from '../../services/planLimits.service.js';
import { savePrivateFile } from '../../services/storage.service.js';
import { badRequest, notFound } from '../../utils/AppError.js';

export const TEMPLATE_COLUMNS = [
  { header: 'admissionNumber', key: 'admissionNumber', width: 18 },
  { header: 'firstName', key: 'firstName', width: 16 },
  { header: 'middleName', key: 'middleName', width: 14 },
  { header: 'lastName', key: 'lastName', width: 16 },
  { header: 'dob', key: 'dob', width: 14 },
  { header: 'gender', key: 'gender', width: 10 },
  { header: 'bloodGroup', key: 'bloodGroup', width: 12 },
  { header: 'classCode', key: 'classCode', width: 12 },
  { header: 'sectionName', key: 'sectionName', width: 14 },
  { header: 'rollNumber', key: 'rollNumber', width: 12 },
  { header: 'fatherName', key: 'fatherName', width: 18 },
  { header: 'motherName', key: 'motherName', width: 18 },
  { header: 'primaryGuardianName', key: 'primaryGuardianName', width: 20 },
  { header: 'guardianPhone', key: 'guardianPhone', width: 16 },
  { header: 'guardianEmail', key: 'guardianEmail', width: 22 },
  { header: 'address', key: 'address', width: 26 },
  { header: 'city', key: 'city', width: 14 },
  { header: 'state', key: 'state', width: 14 },
  { header: 'pinCode', key: 'pinCode', width: 10 }
];

const importRowSchema = z.object({
  admissionNumber: z.string().min(1, 'admissionNumber is required').transform((v) => v.trim().toUpperCase()),
  firstName: z.string().min(1, 'firstName is required').transform((v) => v.trim()),
  middleName: z.string().optional().default(''),
  lastName: z.string().optional().default(''),
  dob: z.coerce.date({ invalid_type_error: 'Valid dob (YYYY-MM-DD) is required' }),
  gender: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .refine((v) => ['male', 'female', 'other'].includes(v), 'gender must be male, female, or other'),
  bloodGroup: z.string().optional().default(''),
  classCode: z.string().min(1, 'classCode is required').transform((v) => v.trim().toUpperCase()),
  sectionName: z.string().min(1, 'sectionName is required').transform((v) => v.trim().toUpperCase()),
  rollNumber: z
    .union([z.coerce.number().int().positive(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (v === '' || v === undefined || v === null ? null : Number(v))),
  fatherName: z.string().optional().default(''),
  motherName: z.string().optional().default(''),
  primaryGuardianName: z.string().optional().default(''),
  guardianPhone: z.string().optional().default(''),
  guardianEmail: z.string().optional().default(''),
  address: z.string().optional().default(''),
  city: z.string().optional().default(''),
  state: z.string().optional().default(''),
  pinCode: z.string().optional().default('')
});

export async function generateStudentTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Students');
  sheet.columns = TEMPLATE_COLUMNS;

  sheet.getRow(1).font = { bold: true };
  sheet.addRow({
    admissionNumber: 'ADM-2026-001',
    firstName: 'Aarav',
    middleName: '',
    lastName: 'Sharma',
    dob: '2018-05-14',
    gender: 'male',
    bloodGroup: 'B+',
    classCode: 'C1',
    sectionName: 'A',
    rollNumber: 1,
    fatherName: 'Rajesh Sharma',
    motherName: 'Neha Sharma',
    primaryGuardianName: 'Rajesh Sharma',
    guardianPhone: '9876543210',
    guardianEmail: 'rajesh@example.com',
    address: '12 Park Avenue',
    city: 'Pune',
    state: 'Maharashtra',
    pinCode: '411001'
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function parseSpreadsheetRows(buffer, originalName = '', columnMapping = {}) {
  const workbook = new ExcelJS.Workbook();
  const lower = originalName.toLowerCase();

  if (lower.endsWith('.csv')) {
    await workbook.csv.read(Readable.from(buffer));
  } else if (lower.endsWith('.xlsx')) {
    await workbook.xlsx.load(buffer);
  } else {
    throw badRequest('Only .xlsx and .csv files are supported');
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount < 2) {
    throw badRequest('Spreadsheet must contain a header row and at least one data row');
  }

  const headerRow = worksheet.getRow(1);
  const rawHeaders = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    rawHeaders[colNumber] = String(cell.value || '').trim();
  });

  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const mapped = {};
    let hasAnyValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const sourceHeader = rawHeaders[colNumber];
      if (!sourceHeader) return;
      const targetKey = columnMapping[sourceHeader] || sourceHeader;
      let val = cell.value;
      if (val && typeof val === 'object' && val.text) val = val.text;
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        hasAnyValue = true;
      }
      mapped[targetKey] = val === null || val === undefined ? '' : val instanceof Date ? val.toISOString().slice(0, 10) : String(val).trim();
    });
    if (hasAnyValue) {
      rows.push({ rowNumber, raw: mapped });
    }
  });

  return { headers: rawHeaders.filter(Boolean), rows };
}

export async function validateStudentImportRows({ tenantId, rows, academicSessionId }) {
  const sessionDoc = await new TenantRepository(AcademicSession, tenantId).findById(academicSessionId);
  if (!sessionDoc) throw notFound('Academic session not found');

  const [classes, sections, existingStudents] = await Promise.all([
    new TenantRepository(SchoolClass, tenantId).find({}, { limit: 200 }),
    new TenantRepository(Section, tenantId).find({}, { limit: 500 }),
    new TenantRepository(Student, tenantId).find({}, { projection: 'admissionNumber', limit: 20000 })
  ]);

  const classMap = new Map(classes.map((c) => [c.code.toUpperCase(), c]));
  const sectionMap = new Map(
    sections.map((s) => [`${String(s.classId)}::${s.name.toUpperCase()}`, s])
  );
  const existingAdmissionSet = new Set(existingStudents.map((s) => s.admissionNumber.toUpperCase()));
  const seenInFile = new Set();

  const validRows = [];
  const errors = [];

  for (const { rowNumber, raw } of rows) {
    const parsed = importRowSchema.safeParse(raw);
    if (!parsed.success) {
      errors.push({
        rowNumber,
        admissionNumber: raw.admissionNumber || '',
        errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
      });
      continue;
    }

    const data = parsed.data;
    const rowIssues = [];

    if (existingAdmissionSet.has(data.admissionNumber)) {
      rowIssues.push(`Duplicate admissionNumber "${data.admissionNumber}" already exists in school`);
    }
    if (seenInFile.has(data.admissionNumber)) {
      rowIssues.push(`Duplicate admissionNumber "${data.admissionNumber}" appears multiple times in file`);
    }
    seenInFile.add(data.admissionNumber);

    const cls = classMap.get(data.classCode);
    if (!cls) {
      rowIssues.push(`Unknown classCode "${data.classCode}"`);
    }

    const sec = cls ? sectionMap.get(`${String(cls._id)}::${data.sectionName}`) : null;
    if (cls && !sec) {
      rowIssues.push(`Section "${data.sectionName}" not found under class "${data.classCode}"`);
    }

    if (rowIssues.length > 0) {
      errors.push({ rowNumber, admissionNumber: data.admissionNumber, errors: rowIssues });
      continue;
    }

    validRows.push({
      rowNumber,
      student: {
        admissionNumber: data.admissionNumber,
        firstName: data.firstName,
        middleName: data.middleName,
        lastName: data.lastName,
        dob: data.dob,
        gender: data.gender,
        bloodGroup: data.bloodGroup,
        address: data.address,
        city: data.city,
        state: data.state,
        pinCode: data.pinCode,
        currentSessionId: sessionDoc._id,
        currentClassId: cls._id,
        currentSectionId: sec._id,
        rollNumber: data.rollNumber
      },
      guardian:
        data.primaryGuardianName || data.fatherName || data.guardianPhone
          ? {
              fatherName: data.fatherName,
              motherName: data.motherName,
              primaryGuardianName: data.primaryGuardianName || data.fatherName || data.motherName || 'Guardian',
              phone: data.guardianPhone || '0000000000',
              email: data.guardianEmail,
              address: data.address
            }
          : null
    });
  }

  return {
    totalRows: rows.length,
    validCount: validRows.length,
    errorCount: errors.length,
    validRows,
    errors
  };
}

async function generateErrorReportBuffer(errors) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Import Errors');
  sheet.columns = [
    { header: 'Row Number', key: 'rowNumber', width: 14 },
    { header: 'Admission Number', key: 'admissionNumber', width: 20 },
    { header: 'Errors', key: 'errors', width: 65 }
  ];
  sheet.getRow(1).font = { bold: true };
  for (const err of errors) {
    sheet.addRow({
      rowNumber: err.rowNumber,
      admissionNumber: err.admissionNumber,
      errors: err.errors.join(' | ')
    });
  }
  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function commitStudentImport({
  tenant,
  buffer,
  originalName,
  mimeType,
  academicSessionId,
  columnMapping = {},
  userId
}) {
  const sourceFile = await savePrivateFile({
    tenantId: tenant._id,
    buffer,
    originalName,
    mimeType,
    module: 'student_imports',
    uploadedBy: userId
  });

  const { rows } = await parseSpreadsheetRows(buffer, originalName, columnMapping);
  const validation = await validateStudentImportRows({
    tenantId: tenant._id,
    rows,
    academicSessionId
  });

  const studentRepo = new TenantRepository(Student, tenant._id);
  const currentStudentCount = await studentRepo.countDocuments({ isDeleted: false });
  await assertStudentQuota({
    tenant,
    currentStudentCount,
    addingCount: validation.validRows.length
  });

  let errorReportFileId = null;
  if (validation.errors.length > 0) {
    const errBuf = await generateErrorReportBuffer(validation.errors);
    const errFile = await savePrivateFile({
      tenantId: tenant._id,
      buffer: errBuf,
      originalName: `import-errors-${Date.now()}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      module: 'student_import_errors',
      uploadedBy: userId
    });
    errorReportFileId = errFile._id;
  }

  let successRows = 0;

  if (validation.validRows.length > 0) {
    await withTransaction(async (session) => {
      const sRepo = new TenantRepository(Student, tenant._id);
      const gRepo = new TenantRepository(Guardian, tenant._id);
      const sgRepo = new TenantRepository(StudentGuardian, tenant._id);

      for (const item of validation.validRows) {
        const studentDoc = await sRepo.create(item.student, session);
        if (item.guardian) {
          const guardianDoc = await gRepo.create(item.guardian, session);
          await sgRepo.create(
            {
              studentId: studentDoc._id,
              guardianId: guardianDoc._id,
              relationship: 'Parent',
              isPrimary: true
            },
            session
          );
        }
        successRows += 1;
      }
    });
  }

  const jobRepo = new TenantRepository(ImportJob, tenant._id);
  const job = await jobRepo.create({
    jobType: 'students',
    sourceFileId: sourceFile._id,
    errorReportFileId,
    status: 'completed',
    totalRows: validation.totalRows,
    successRows,
    failedRows: validation.errors.length,
    columnMapping,
    rowErrors: validation.errors.slice(0, 200),
    createdBy: userId,
    completedAt: new Date()
  });

  return job;
}
