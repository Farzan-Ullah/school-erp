import mongoose from 'mongoose';
import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Employee } from './employee.model.js';
import { EmployeeSalaryRecord } from './employeeSalaryRecord.model.js';
import { StaffAttendance } from '../attendance/staffAttendance.model.js';
import { Account } from '../accounts/account.model.js';
import { Expense } from '../accounts/expense.model.js';
import { ExpenseCategory } from '../accounts/expenseCategory.model.js';
import { appendCashbookEntry } from '../accounts/accounts.service.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';

export function computeNetSalary({ basic = 0, allowances = 0, bonus = 0, deductions = 0 }) {
  return Math.max(
    0,
    Number((Number(basic || 0) + Number(allowances || 0) + Number(bonus || 0) - Number(deductions || 0)).toFixed(2))
  );
}

export function getMonthRangeAndDays(salaryMonth) {
  const [yearStr, monthStr] = String(salaryMonth).split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));
  return { year, month, daysInMonth, startDate, endDate };
}

export async function getMonthlyStaffAttendanceMap({ tenantId, salaryMonth, employeeIds = null }) {
  const { daysInMonth, startDate, endDate } = getMonthRangeAndDays(salaryMonth);
  const attRepo = new TenantRepository(StaffAttendance, tenantId);

  const match = { date: { $gte: startDate, $lte: endDate } };
  if (Array.isArray(employeeIds) && employeeIds.length > 0) {
    match.employeeId = {
      $in: employeeIds.map((id) => new mongoose.Types.ObjectId(String(id)))
    };
  }

  const agg = await attRepo.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$employeeId',
        presentDays: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
        lateDays: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
        halfDays: { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
        leaveDays: { $sum: { $cond: [{ $eq: ['$status', 'leave'] }, 1, 0] } },
        absentDays: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        totalWorkingMinutes: { $sum: '$workingMinutes' }
      }
    }
  ]);

  const map = new Map();
  for (const row of agg) {
    const absentEquivalentDays = Number((row.absentDays + row.halfDays * 0.5).toFixed(2));
    map.set(String(row._id), {
      workingDaysInMonth: daysInMonth,
      presentDays: row.presentDays || 0,
      lateDays: row.lateDays || 0,
      halfDays: row.halfDays || 0,
      leaveDays: row.leaveDays || 0,
      absentDays: row.absentDays || 0,
      absentEquivalentDays,
      totalWorkingHours: Number(((row.totalWorkingMinutes || 0) / 60).toFixed(1))
    });
  }

  return { daysInMonth, map };
}

function buildCalculatedCompensation({
  basic = 0,
  allowances = 0,
  bonus = 0,
  fixedDeductions = 0,
  attendanceStats = null,
  daysInMonth = 30,
  applyAttendanceDeduction = true
}) {
  const cleanBasic = Number(basic || 0);
  const cleanAllow = Number(allowances || 0);
  const cleanBonus = Number(bonus || 0);
  const cleanFixedDed = Number(fixedDeductions || 0);

  const summary = attendanceStats || {
    workingDaysInMonth: daysInMonth,
    presentDays: 0,
    lateDays: 0,
    halfDays: 0,
    leaveDays: 0,
    absentDays: 0,
    absentEquivalentDays: 0,
    totalWorkingHours: 0
  };

  const dailyRate = summary.workingDaysInMonth > 0 ? (cleanBasic + cleanAllow) / summary.workingDaysInMonth : 0;
  const attendanceDeduction = applyAttendanceDeduction
    ? Number((summary.absentEquivalentDays * dailyRate).toFixed(2))
    : 0;
  const totalDeductions = Number((cleanFixedDed + attendanceDeduction).toFixed(2));
  const netSalary = computeNetSalary({
    basic: cleanBasic,
    allowances: cleanAllow,
    bonus: cleanBonus,
    deductions: totalDeductions
  });

  return {
    basic: cleanBasic,
    allowances: cleanAllow,
    bonus: cleanBonus,
    fixedDeductions: cleanFixedDed,
    attendanceDeduction,
    deductions: totalDeductions,
    netSalary,
    attendanceSummary: summary
  };
}

export async function generateMonthlyPayroll({
  tenantId,
  salaryMonth,
  employeeId = null,
  bonus = 0,
  applyAttendanceDeduction = true,
  notes = '',
  userId,
  req
}) {
  const empRepo = new TenantRepository(Employee, tenantId);
  const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);

  const empFilter = { isDeleted: false, employmentStatus: 'active' };
  if (employeeId) empFilter._id = employeeId;

  const employees = await empRepo.find(empFilter, { sort: { employeeCode: 1 }, limit: 500 });
  if (employeeId && employees.length === 0) {
    throw notFound('Active employee not found');
  }

  const existingRecords = await salaryRepo.find(
    {
      salaryMonth,
      status: { $in: ['pending', 'paid'] },
      ...(employeeId ? { employeeId } : {})
    },
    { select: 'employeeId', limit: 500 }
  );
  const existingEmpIds = new Set(existingRecords.map((r) => String(r.employeeId)));

  const { daysInMonth, map: attMap } = await getMonthlyStaffAttendanceMap({
    tenantId,
    salaryMonth,
    employeeIds: employees.map((e) => e._id)
  });

  const docsToCreate = [];
  for (const emp of employees) {
    if (existingEmpIds.has(String(emp._id))) continue;
    const comp = buildCalculatedCompensation({
      basic: emp.salaryDetails?.basic || 0,
      allowances: emp.salaryDetails?.allowances || 0,
      bonus,
      fixedDeductions: emp.salaryDetails?.deductions || 0,
      attendanceStats: attMap.get(String(emp._id)) || null,
      daysInMonth,
      applyAttendanceDeduction
    });
    docsToCreate.push({
      employeeId: emp._id,
      salaryMonth,
      ...comp,
      status: 'pending',
      notes,
      createdBy: userId
    });
  }

  const created = docsToCreate.length > 0 ? await salaryRepo.create(docsToCreate) : [];

  if (created.length > 0) {
    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'employees',
      action: 'payroll_generated',
      entityType: 'EmployeeSalaryRecord',
      after: { salaryMonth, createdCount: created.length, applyAttendanceDeduction },
      req
    });
  }

  return {
    salaryMonth,
    createdCount: created.length,
    skippedCount: employees.length - created.length,
    records: created
  };
}

export async function createSingleSalaryRecord({ tenantId, data, userId, req }) {
  const emp = await new TenantRepository(Employee, tenantId).findOne({
    _id: data.employeeId,
    isDeleted: false
  });
  if (!emp) throw notFound('Employee not found');

  const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
  const existing = await salaryRepo.findOne({
    employeeId: emp._id,
    salaryMonth: data.salaryMonth,
    status: { $in: ['pending', 'paid'] }
  });
  if (existing) {
    throw conflict(`Salary record already exists for ${emp.employeeCode} in ${data.salaryMonth}`);
  }

  const { daysInMonth, map: attMap } = await getMonthlyStaffAttendanceMap({
    tenantId,
    salaryMonth: data.salaryMonth,
    employeeIds: [emp._id]
  });

  const comp = buildCalculatedCompensation({
    basic: data.basic,
    allowances: data.allowances,
    bonus: data.bonus,
    fixedDeductions: data.deductions,
    attendanceStats: attMap.get(String(emp._id)) || null,
    daysInMonth,
    applyAttendanceDeduction: data.applyAttendanceDeduction !== false
  });

  const created = await salaryRepo.create({
    employeeId: emp._id,
    salaryMonth: data.salaryMonth,
    ...comp,
    status: 'pending',
    notes: data.notes || '',
    createdBy: userId
  });

  await recordTenantAudit({
    tenantId,
    actorUserId: userId,
    module: 'employees',
    action: 'salary_record_created',
    entityType: 'EmployeeSalaryRecord',
    entityId: created._id,
    after: {
      employeeId: emp._id,
      salaryMonth: data.salaryMonth,
      netSalary: comp.netSalary,
      attendanceDeduction: comp.attendanceDeduction
    },
    req
  });

  return created;
}

export async function recalculatePendingSalariesFromAttendance({
  tenantId,
  salaryMonth,
  salaryId = null,
  employeeIds = null,
  userId = null,
  req = null,
  recordAudit = true
}) {
  const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
  const filter = { salaryMonth, status: 'pending' };
  if (salaryId) filter._id = salaryId;
  if (Array.isArray(employeeIds) && employeeIds.length > 0) {
    filter.employeeId = { $in: employeeIds };
  }

  const pendingRecords = await salaryRepo.find(filter, { limit: 500 });
  if (pendingRecords.length === 0) {
    return { salaryMonth, updatedCount: 0, records: [] };
  }

  const { daysInMonth, map: attMap } = await getMonthlyStaffAttendanceMap({
    tenantId,
    salaryMonth,
    employeeIds: pendingRecords.map((r) => r.employeeId)
  });

  const updatedRecords = [];
  for (const rec of pendingRecords) {
    // Preserve manually specified fixed deductions or fall back cleanly if older record lacked fixedDeductions
    const fixedDeductions =
      typeof rec.fixedDeductions === 'number' && (rec.fixedDeductions > 0 || rec.attendanceDeduction > 0)
        ? rec.fixedDeductions
        : rec.deductions || 0;

    const comp = buildCalculatedCompensation({
      basic: rec.basic,
      allowances: rec.allowances,
      bonus: rec.bonus,
      fixedDeductions,
      attendanceStats: attMap.get(String(rec.employeeId)) || null,
      daysInMonth,
      applyAttendanceDeduction: true
    });

    const updated = await salaryRepo.updateOneById(rec._id, { $set: comp });
    updatedRecords.push(updated);
  }

  if (recordAudit && userId && updatedRecords.length > 0) {
    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'employees',
      action: 'salary_attendance_synced',
      entityType: 'EmployeeSalaryRecord',
      after: { salaryMonth, updatedCount: updatedRecords.length },
      req
    });
  }

  return {
    salaryMonth,
    updatedCount: updatedRecords.length,
    records: updatedRecords
  };
}

export async function autoSyncAttendanceToPendingSalaries({
  tenantId,
  salaryMonth,
  employeeIds = null
}) {
  if (!salaryMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(salaryMonth)) {
    return { salaryMonth, updatedCount: 0, records: [] };
  }
  return recalculatePendingSalariesFromAttendance({
    tenantId,
    salaryMonth,
    employeeIds,
    recordAudit: false
  });
}

export async function syncPendingSalariesForEmployeeStructure({
  tenantId,
  employeeId,
  salaryDetails = {}
}) {
  const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
  const pendingRecords = await salaryRepo.find(
    { employeeId, status: 'pending' },
    { limit: 100 }
  );
  if (pendingRecords.length === 0) return { updatedCount: 0 };

  let updatedCount = 0;
  for (const rec of pendingRecords) {
    const { daysInMonth, map: attMap } = await getMonthlyStaffAttendanceMap({
      tenantId,
      salaryMonth: rec.salaryMonth,
      employeeIds: [employeeId]
    });
    const comp = buildCalculatedCompensation({
      basic: salaryDetails.basic ?? rec.basic,
      allowances: salaryDetails.allowances ?? rec.allowances,
      bonus: rec.bonus,
      fixedDeductions: salaryDetails.deductions ?? rec.fixedDeductions,
      attendanceStats: attMap.get(String(employeeId)) || null,
      daysInMonth,
      applyAttendanceDeduction: true
    });
    await salaryRepo.updateOneById(rec._id, { $set: comp });
    updatedCount += 1;
  }
  return { updatedCount };
}

export async function paySalaryRecord({ tenantId, salaryId, data, userId, req }) {
  return withTransaction(async (session) => {
    const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
    const record = await salaryRepo.findById(salaryId, { session });
    if (!record) throw notFound('Salary record not found');
    if (record.status === 'paid') {
      throw conflict('Salary record is already paid');
    }
    if (record.status === 'cancelled') {
      throw badRequest('Cancelled salary record cannot be paid');
    }

    const emp = await new TenantRepository(Employee, tenantId).findById(record.employeeId, { session });
    if (!emp) throw notFound('Employee not found');

    const paidAt = data.paidAt ? new Date(data.paidAt) : new Date();
    const paymentMethod = data.paymentMethod || 'bank_transfer';
    const voucherNumber = `VCH-SAL-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    let expenseId = null;
    let accountId = null;

    if (data.accountId) {
      const account = await new TenantRepository(Account, tenantId).findOne(
        { _id: data.accountId, isActive: true },
        { session }
      );
      if (!account) throw notFound('Cash/Bank account not found or inactive');
      accountId = account._id;

      const catRepo = new TenantRepository(ExpenseCategory, tenantId);
      let salaryCat = await catRepo.findOne({ code: 'SAL' }, { session });
      if (!salaryCat) {
        salaryCat = await catRepo.create(
          {
            name: 'Staff Salaries',
            code: 'SAL',
            description: 'Teaching and non-teaching staff payroll'
          },
          session
        );
      }

      if (record.netSalary > 0) {
        const expense = await new TenantRepository(Expense, tenantId).create(
          {
            voucherNumber,
            expenseCategoryId: salaryCat._id,
            accountId: account._id,
            title: `Salary ${record.salaryMonth} - ${emp.firstName} ${emp.lastName || ''} (${emp.employeeCode})`.trim(),
            amount: record.netSalary,
            paymentMethod: paymentMethod === 'bank_transfer' ? 'bank_transfer' : paymentMethod,
            expenseDate: paidAt,
            status: 'recorded',
            recordedBy: userId
          },
          session
        );
        expenseId = expense._id;

        await appendCashbookEntry({
          tenantId,
          accountId: account._id,
          entryType: 'debit',
          category: 'expense',
          referenceModel: 'Expense',
          referenceId: expense._id,
          amount: record.netSalary,
          description: `Salary (${voucherNumber}): ${emp.employeeCode} (${record.salaryMonth})`,
          entryDate: paidAt,
          userId,
          session
        });
      }
    }

    const updated = await salaryRepo.updateOneById(
      record._id,
      {
        $set: {
          status: 'paid',
          paymentMethod,
          accountId,
          expenseId,
          voucherNumber,
          paidAt,
          paidBy: userId,
          ...(data.notes ? { notes: data.notes } : {})
        }
      },
      { session }
    );

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'employees',
      action: 'salary_paid',
      entityType: 'EmployeeSalaryRecord',
      entityId: record._id,
      after: {
        employeeCode: emp.employeeCode,
        salaryMonth: record.salaryMonth,
        netSalary: record.netSalary,
        voucherNumber,
        accountId
      },
      req,
      session
    });

    return updated;
  });
}

export async function cancelSalaryRecord({ tenantId, salaryId, reason = 'Cancelled', userId, req }) {
  const salaryRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
  const record = await salaryRepo.findById(salaryId);
  if (!record) throw notFound('Salary record not found');
  if (record.status === 'paid') {
    throw conflict('Paid salary records cannot be cancelled silently');
  }
  if (record.status === 'cancelled') {
    throw conflict('Salary record is already cancelled');
  }

  const updated = await salaryRepo.updateOneById(record._id, {
    $set: { status: 'cancelled', notes: reason || record.notes }
  });

  await recordTenantAudit({
    tenantId,
    actorUserId: userId,
    module: 'employees',
    action: 'salary_cancelled',
    entityType: 'EmployeeSalaryRecord',
    entityId: record._id,
    after: { salaryMonth: record.salaryMonth, reason },
    req
  });

  return updated;
}
