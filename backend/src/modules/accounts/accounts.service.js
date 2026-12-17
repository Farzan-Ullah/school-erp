import { withTransaction } from '../../database/withTransaction.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Account } from './account.model.js';
import { IncomeEntry } from './incomeEntry.model.js';
import { Expense } from './expense.model.js';
import { ExpenseCategory } from './expenseCategory.model.js';
import { CashbookEntry } from './cashbookEntry.model.js';
import { Employee } from '../employees/employee.model.js';
import { EmployeeSalaryRecord } from '../employees/employeeSalaryRecord.model.js';
import { FeeInstallment } from '../fees/feeInstallment.model.js';
import { FeePayment } from '../fees/feePayment.model.js';
import { recordTenantAudit } from '../../services/audit.service.js';
import { badRequest, conflict, notFound } from '../../utils/AppError.js';

export async function appendCashbookEntry({
  tenantId,
  accountId,
  entryType,
  category,
  referenceModel = '',
  referenceId = null,
  amount,
  description,
  entryDate = new Date(),
  userId = null,
  session = null
}) {
  const accountRepo = new TenantRepository(Account, tenantId);
  const account = await accountRepo.findOne({ _id: accountId, isActive: true }, { session });
  if (!account) throw notFound('Cash/Bank account not found or inactive');

  const delta = entryType === 'credit' ? Number(amount) : -Number(amount);
  const runningBalance = Number((account.currentBalance + delta).toFixed(2));

  await accountRepo.updateOneById(account._id, { $set: { currentBalance: runningBalance } }, { session });

  const cashbookRepo = new TenantRepository(CashbookEntry, tenantId);
  return cashbookRepo.create(
    {
      entryDate,
      accountId: account._id,
      entryType,
      category,
      referenceModel,
      referenceId,
      amount: Number(amount),
      runningBalance,
      description,
      createdBy: userId
    },
    session
  );
}

export async function createAccountWithOpening({ tenantId, data, userId, req }) {
  return withTransaction(async (session) => {
    const repo = new TenantRepository(Account, tenantId);
    const opening = Number(data.openingBalance || 0);
    if (data.isDefault) {
      await Account.updateMany({ tenantId }, { $set: { isDefault: false } }, session ? { session } : undefined);
    }
    const account = await repo.create(
      {
        ...data,
        openingBalance: opening,
        currentBalance: opening
      },
      session
    );

    if (opening > 0) {
      await new TenantRepository(CashbookEntry, tenantId).create(
        {
          entryDate: new Date(),
          accountId: account._id,
          entryType: 'credit',
          category: 'opening_adjustment',
          referenceModel: 'Account',
          referenceId: account._id,
          amount: opening,
          runningBalance: opening,
          description: `Opening balance for ${account.name}`,
          createdBy: userId
        },
        session
      );
    }

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'accounts',
      action: 'account_created',
      entityType: 'Account',
      entityId: account._id,
      after: { name: account.name, openingBalance: opening },
      req,
      session
    });

    return account;
  });
}

export async function recordIncomeEntry({ tenantId, data, userId, req }) {
  return withTransaction(async (session) => {
    const referenceCode = `INC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const incomeRepo = new TenantRepository(IncomeEntry, tenantId);
    const income = await incomeRepo.create(
      {
        referenceCode,
        sourceType: data.sourceType || 'other',
        accountId: data.accountId,
        amount: Number(data.amount),
        date: data.date || new Date(),
        description: data.description,
        recordedBy: userId
      },
      session
    );

    await appendCashbookEntry({
      tenantId,
      accountId: data.accountId,
      entryType: 'credit',
      category: 'income',
      referenceModel: 'IncomeEntry',
      referenceId: income._id,
      amount: income.amount,
      description: `Income (${referenceCode}): ${income.description}`,
      entryDate: income.date,
      userId,
      session
    });

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'accounts',
      action: 'income_recorded',
      entityType: 'IncomeEntry',
      entityId: income._id,
      after: { referenceCode, amount: income.amount },
      req,
      session
    });

    return income;
  });
}

export async function recordExpenseEntry({ tenantId, data, userId, req }) {
  return withTransaction(async (session) => {
    const cat = await new TenantRepository(ExpenseCategory, tenantId).findById(data.expenseCategoryId, { session });
    if (!cat) throw notFound('Expense category not found');

    const voucherNumber = `VCH-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const expenseRepo = new TenantRepository(Expense, tenantId);
    const expense = await expenseRepo.create(
      {
        voucherNumber,
        expenseCategoryId: cat._id,
        vendorId: data.vendorId || null,
        accountId: data.accountId,
        title: data.title,
        amount: Number(data.amount),
        paymentMethod: data.paymentMethod || 'cash',
        expenseDate: data.expenseDate || new Date(),
        status: 'recorded',
        recordedBy: userId
      },
      session
    );

    await appendCashbookEntry({
      tenantId,
      accountId: data.accountId,
      entryType: 'debit',
      category: 'expense',
      referenceModel: 'Expense',
      referenceId: expense._id,
      amount: expense.amount,
      description: `Expense (${voucherNumber}): ${expense.title}`,
      entryDate: expense.expenseDate,
      userId,
      session
    });

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'accounts',
      action: 'expense_recorded',
      entityType: 'Expense',
      entityId: expense._id,
      after: { voucherNumber, amount: expense.amount },
      req,
      session
    });

    return expense;
  });
}

export async function reverseExpenseEntry({ tenantId, expenseId, reason = 'Reversed', userId, req }) {
  if (!reason || reason.trim().length < 2) {
    throw badRequest('Reversal reason is required');
  }
  return withTransaction(async (session) => {
    const expenseRepo = new TenantRepository(Expense, tenantId);
    const existing = await expenseRepo.findById(expenseId, { session });
    if (!existing) throw notFound('Expense voucher not found');
    if (existing.status === 'reversed') {
      throw conflict('Expense voucher is already reversed');
    }

    const updated = await expenseRepo.updateOneById(
      existing._id,
      { $set: { status: 'reversed', reversalReason: reason.trim() } },
      { session }
    );

    await appendCashbookEntry({
      tenantId,
      accountId: existing.accountId,
      entryType: 'credit',
      category: 'expense_reversal',
      referenceModel: 'Expense',
      referenceId: existing._id,
      amount: existing.amount,
      description: `Reversal (${existing.voucherNumber}): ${reason.trim()}`,
      entryDate: new Date(),
      userId,
      session
    });

    await recordTenantAudit({
      tenantId,
      actorUserId: userId,
      module: 'accounts',
      action: 'expense_reversed',
      entityType: 'Expense',
      entityId: existing._id,
      after: { reason },
      req,
      session
    });

    return updated;
  });
}

function buildRecentMonths(count = 6) {
  const now = new Date();
  const months = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    months.push({ key, label, start: d });
  }
  return months;
}

export async function getAccountsFinancialOverview({
  tenantId,
  salaryMonth = new Date().toISOString().slice(0, 7),
  months = 6
}) {
  const monthBuckets = buildRecentMonths(Math.min(12, Math.max(3, Number(months) || 6)));
  const startDate = monthBuckets[0].start;
  const now = new Date();

  const accRepo = new TenantRepository(Account, tenantId);
  const cbRepo = new TenantRepository(CashbookEntry, tenantId);
  const expRepo = new TenantRepository(Expense, tenantId);
  const incRepo = new TenantRepository(IncomeEntry, tenantId);
  const empRepo = new TenantRepository(Employee, tenantId);
  const salRepo = new TenantRepository(EmployeeSalaryRecord, tenantId);
  const instRepo = new TenantRepository(FeeInstallment, tenantId);
  const feePayRepo = new TenantRepository(FeePayment, tenantId);
  const catRepo = new TenantRepository(ExpenseCategory, tenantId);

  const [
    accounts,
    cashbookTotals,
    feeMonthlyAgg,
    incomeMonthlyAgg,
    expenseMonthlyAgg,
    standaloneSalaryAgg,
    salaryCategory,
    expenseByCategoryAgg,
    employees,
    monthSalaries,
    feeTotalsAgg,
    feeByClassAgg,
    studentLedgerAgg,
    recentFeePayments
  ] = await Promise.all([
    accRepo.find({ isActive: true }, { sort: { isDefault: -1, name: 1 }, limit: 50 }),
    cbRepo.aggregate([{ $group: { _id: '$entryType', total: { $sum: '$amount' } } }]),
    feePayRepo.aggregate([
      { $match: { status: 'completed', paymentDate: { $gte: startDate } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paymentDate' } }, total: { $sum: '$amount' } } }
    ]),
    incRepo.aggregate([
      { $match: { date: { $gte: startDate } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }
    ]),
    expRepo.aggregate([
      { $match: { status: 'recorded', expenseDate: { $gte: startDate } } },
      {
        $group: {
          _id: {
            month: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } },
            categoryId: '$expenseCategoryId'
          },
          total: { $sum: '$amount' }
        }
      }
    ]),
    salRepo.aggregate([
      { $match: { status: 'paid', expenseId: null, paidAt: { $gte: startDate } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, total: { $sum: '$netSalary' } } }
    ]),
    catRepo.findOne({ code: 'SAL' }),
    expRepo.aggregate([
      { $match: { status: 'recorded' } },
      { $group: { _id: '$expenseCategoryId', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
      {
        $lookup: {
          from: 'expensecategories',
          localField: '_id',
          foreignField: '_id',
          as: 'cat'
        }
      },
      { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          categoryId: '$_id',
          name: { $ifNull: ['$cat.name', 'Uncategorized'] },
          code: { $ifNull: ['$cat.code', 'OTHER'] },
          amount: 1,
          count: 1
        }
      },
      { $sort: { amount: -1 } }
    ]),
    empRepo.find(
      { isDeleted: false, employmentStatus: 'active' },
      { sort: { employeeCode: 1 }, limit: 500 }
    ),
    salRepo.find(
      { salaryMonth, status: { $ne: 'cancelled' } },
      {
        sort: { createdAt: -1 },
        limit: 500,
        populate: { path: 'employeeId', select: 'employeeCode firstName lastName designation department' }
      }
    ),
    instRepo.aggregate([
      { $match: { status: { $ne: 'waived' } } },
      {
        $group: {
          _id: null,
          totalPaid: { $sum: '$paidAmount' },
          totalPending: { $sum: '$balanceAmount' },
          overdueAmount: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ['$balanceAmount', 0] }, { $lt: ['$dueDate', now] }] },
                '$balanceAmount',
                0
              ]
            }
          }
        }
      }
    ]),
    instRepo.aggregate([
      { $match: { status: { $ne: 'waived' } } },
      {
        $lookup: {
          from: 'students',
          localField: 'studentId',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $group: {
          _id: '$student.currentClassId',
          collected: { $sum: '$paidAmount' },
          pending: { $sum: '$balanceAmount' },
          studentIds: { $addToSet: '$studentId' }
        }
      },
      {
        $lookup: {
          from: 'schoolclasses',
          localField: '_id',
          foreignField: '_id',
          as: 'cls'
        }
      },
      { $unwind: { path: '$cls', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          classId: '$_id',
          className: { $ifNull: ['$cls.name', 'Unassigned'] },
          levelOrder: { $ifNull: ['$cls.levelOrder', 99] },
          collected: 1,
          pending: 1,
          billed: { $add: ['$collected', '$pending'] },
          studentCount: { $size: '$studentIds' }
        }
      },
      { $sort: { levelOrder: 1 } }
    ]),
    instRepo.aggregate([
      { $match: { status: { $ne: 'waived' } } },
      {
        $group: {
          _id: '$studentId',
          paid: { $sum: '$paidAmount' },
          pending: { $sum: '$balanceAmount' },
          overdueCount: {
            $sum: {
              $cond: [{ $and: [{ $gt: ['$balanceAmount', 0] }, { $lt: ['$dueDate', now] }] }, 1, 0]
            }
          },
          nextDueDate: {
            $min: {
              $cond: [{ $gt: ['$balanceAmount', 0] }, '$dueDate', null]
            }
          }
        }
      },
      {
        $lookup: {
          from: 'students',
          localField: '_id',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $lookup: {
          from: 'schoolclasses',
          localField: 'student.currentClassId',
          foreignField: '_id',
          as: 'cls'
        }
      },
      { $unwind: { path: '$cls', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          studentId: '$_id',
          admissionNumber: '$student.admissionNumber',
          studentName: { $trim: { input: { $concat: ['$student.firstName', ' ', { $ifNull: ['$student.lastName', ''] }] } } },
          className: { $ifNull: ['$cls.name', '—'] },
          paid: 1,
          pending: 1,
          billed: { $add: ['$paid', '$pending'] },
          overdueCount: 1,
          nextDueDate: 1
        }
      },
      { $sort: { pending: -1, paid: -1 } },
      { $limit: 500 }
    ]),
    feePayRepo.find(
      { status: 'completed' },
      {
        sort: { paymentDate: -1 },
        limit: 50,
        populate: [
          { path: 'studentId', select: 'admissionNumber firstName lastName' },
          { path: 'accountId', select: 'name accountType' }
        ]
      }
    )
  ]);

  const totalCashBalance = accounts
    .filter((a) => a.accountType === 'cash')
    .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0);
  const totalBankBalance = accounts
    .filter((a) => a.accountType === 'bank')
    .reduce((sum, a) => sum + Number(a.currentBalance || 0), 0);

  const totalCredits = cashbookTotals.find((c) => c._id === 'credit')?.total || 0;
  const totalDebits = cashbookTotals.find((c) => c._id === 'debit')?.total || 0;

  const salaryCatId = salaryCategory ? String(salaryCategory._id) : null;
  const feeMonthMap = new Map(feeMonthlyAgg.map((x) => [x._id, x.total]));
  const incMonthMap = new Map(incomeMonthlyAgg.map((x) => [x._id, x.total]));
  const standaloneSalMap = new Map(standaloneSalaryAgg.map((x) => [x._id, x.total]));

  const monthlyTrend = monthBuckets.map((bucket) => {
    const feeCollection = Number((feeMonthMap.get(bucket.key) || 0).toFixed(2));
    const otherIncome = Number((incMonthMap.get(bucket.key) || 0).toFixed(2));

    let salaryViaExp = 0;
    let otherExpense = 0;
    for (const row of expenseMonthlyAgg) {
      if (row._id.month !== bucket.key) continue;
      if (salaryCatId && String(row._id.categoryId) === salaryCatId) {
        salaryViaExp += row.total;
      } else {
        otherExpense += row.total;
      }
    }
    const salaryExpense = Number((salaryViaExp + (standaloneSalMap.get(bucket.key) || 0)).toFixed(2));
    const totalIncome = Number((feeCollection + otherIncome).toFixed(2));
    const totalExpense = Number((salaryExpense + otherExpense).toFixed(2));

    return {
      month: bucket.key,
      label: bucket.label,
      feeCollection,
      otherIncome,
      totalIncome,
      salaryExpense,
      otherExpense: Number(otherExpense.toFixed(2)),
      totalExpense,
      netCashflow: Number((totalIncome - totalExpense).toFixed(2))
    };
  });

  // Department payroll summary from active staff salary structures
  const deptMap = new Map();
  let estimatedMonthlyPayroll = 0;
  const staffStructures = employees.map((emp) => {
    const basic = Number(emp.salaryDetails?.basic || 0);
    const allowances = Number(emp.salaryDetails?.allowances || 0);
    const deductions = Number(emp.salaryDetails?.deductions || 0);
    const netMonthlySalary = Math.max(0, basic + allowances - deductions);
    estimatedMonthlyPayroll += netMonthlySalary;

    const dept = emp.department || 'General';
    const existingDept = deptMap.get(dept) || { department: dept, staffCount: 0, monthlyPayroll: 0 };
    existingDept.staffCount += 1;
    existingDept.monthlyPayroll += netMonthlySalary;
    deptMap.set(dept, existingDept);

    return {
      _id: emp._id,
      employeeCode: emp.employeeCode,
      name: `${emp.firstName} ${emp.lastName || ''}`.trim(),
      designation: emp.designation,
      department: dept,
      staffType: emp.staffType,
      basic,
      allowances,
      deductions,
      netMonthlySalary,
      bankAccount: emp.salaryDetails?.bankAccount || ''
    };
  });

  const salaryStats = monthSalaries.reduce(
    (acc, r) => {
      acc.monthTotalNet += r.netSalary;
      if (r.status === 'paid') {
        acc.monthPaidAmount += r.netSalary;
        acc.monthPaidCount += 1;
      } else if (r.status === 'pending') {
        acc.monthPendingAmount += r.netSalary;
        acc.monthPendingCount += 1;
      }
      return acc;
    },
    {
      salaryMonth,
      totalActiveStaff: employees.length,
      estimatedMonthlyPayroll,
      monthRecordsCount: monthSalaries.length,
      monthTotalNet: 0,
      monthPaidAmount: 0,
      monthPendingAmount: 0,
      monthPaidCount: 0,
      monthPendingCount: 0
    }
  );

  const feeSummaryRaw = feeTotalsAgg[0] || { totalPaid: 0, totalPending: 0, overdueAmount: 0 };
  const totalBilled = Number((feeSummaryRaw.totalPaid + feeSummaryRaw.totalPending).toFixed(2));
  const totalCollected = Number(feeSummaryRaw.totalPaid.toFixed(2));
  const totalPending = Number(feeSummaryRaw.totalPending.toFixed(2));

  return {
    balances: {
      totalBalance: Number((totalCashBalance + totalBankBalance).toFixed(2)),
      totalCashBalance: Number(totalCashBalance.toFixed(2)),
      totalBankBalance: Number(totalBankBalance.toFixed(2)),
      accounts
    },
    cashbook: {
      totalCredits: Number(totalCredits.toFixed(2)),
      totalDebits: Number(totalDebits.toFixed(2)),
      netBalance: Number((totalCredits - totalDebits).toFixed(2))
    },
    monthlyTrend,
    expenseByCategory: expenseByCategoryAgg,
    salary: {
      summary: salaryStats,
      departmentBreakdown: Array.from(deptMap.values()).sort((a, b) => b.monthlyPayroll - a.monthlyPayroll),
      staffStructures
    },
    fees: {
      summary: {
        totalBilled,
        totalCollected,
        totalPending,
        overdueAmount: Number((feeSummaryRaw.overdueAmount || 0).toFixed(2)),
        overdueStudentsCount: studentLedgerAgg.filter((s) => s.overdueCount > 0).length,
        collectionRatePercent: totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0
      },
      byClass: feeByClassAgg,
      studentLedger: studentLedgerAgg,
      recentPayments: recentFeePayments
    }
  };
}
