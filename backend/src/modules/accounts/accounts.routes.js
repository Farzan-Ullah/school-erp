import { Router } from 'express';
import { z } from 'zod';
import { requireActiveTenant } from '../../middleware/resolveTenant.js';
import { authenticateTenant } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireModule } from '../../middleware/requireModule.js';
import { validate } from '../../middleware/validate.js';
import { TenantRepository } from '../../repositories/TenantRepository.js';
import { Account } from './account.model.js';
import { ExpenseCategory } from './expenseCategory.model.js';
import { Vendor } from './vendor.model.js';
import { IncomeEntry } from './incomeEntry.model.js';
import { Expense } from './expense.model.js';
import { CashbookEntry } from './cashbookEntry.model.js';
import {
  createAccountWithOpening,
  getAccountsFinancialOverview,
  recordExpenseEntry,
  recordIncomeEntry,
  reverseExpenseEntry
} from './accounts.service.js';
import { autoSyncAttendanceToPendingSalaries } from '../employees/salary.service.js';
import {
  seedDefaultAccounts,
  seedDefaultExpenseCategories
} from '../../services/schoolSeed.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { notFound } from '../../utils/AppError.js';

const router = Router();

const createAccountSchema = z.object({
  name: z.string().min(2).max(80),
  accountType: z.enum(['cash', 'bank']),
  accountNumber: z.string().max(40).optional().default(''),
  bankName: z.string().max(80).optional().default(''),
  openingBalance: z.coerce.number().min(0).optional().default(0),
  isDefault: z.boolean().optional().default(false)
});

const createExpenseCatSchema = z.object({
  name: z.string().min(2).max(80),
  code: z.string().min(2).max(20),
  description: z.string().max(250).optional().default('')
});

const createVendorSchema = z.object({
  name: z.string().min(2).max(100),
  contactPerson: z.string().max(80).optional().default(''),
  phone: z.string().max(25).optional().default(''),
  email: z.string().email().optional().or(z.literal('')).default(''),
  address: z.string().max(250).optional().default(''),
  gstNumber: z.string().max(30).optional().default(''),
  category: z.string().max(60).optional().default('General')
});

const createIncomeSchema = z.object({
  accountId: z.string().min(12),
  sourceType: z.enum(['donation', 'grant', 'other']).optional().default('other'),
  amount: z.coerce.number().positive(),
  date: z.coerce.date().optional(),
  description: z.string().min(2).max(250)
});

const createExpenseSchema = z.object({
  expenseCategoryId: z.string().min(12),
  vendorId: z.string().min(12).nullable().optional(),
  accountId: z.string().min(12),
  title: z.string().min(2).max(160),
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'cheque']).optional().default('cash'),
  expenseDate: z.coerce.date().optional()
});

router.use(requireActiveTenant, authenticateTenant);
router.use(['/accounts', '/income', '/expense-categories', '/vendors', '/expenses', '/cashbook'], requireModule('accounts'));

// Cash & Bank Accounts
router.get(
  '/accounts/overview',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const salaryMonth = req.query.salaryMonth || new Date().toISOString().slice(0, 7);
    await autoSyncAttendanceToPendingSalaries({
      tenantId: req.tenant._id,
      salaryMonth
    });
    const overview = await getAccountsFinancialOverview({
      tenantId: req.tenant._id,
      salaryMonth,
      months: req.query.months || 6
    });
    return sendSuccess(res, { data: overview });
  })
);

router.get(
  '/accounts',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const accounts = await new TenantRepository(Account, req.tenant._id).find({}, { sort: { isDefault: -1, name: 1 } });
    return sendSuccess(res, { data: accounts });
  })
);

router.post(
  '/accounts/seed-defaults',
  authorize('accounts:create'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultAccounts(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} default account(s)`,
      data: result.items
    });
  })
);

router.post(
  '/accounts',
  authorize('accounts:create'),
  validate({ body: createAccountSchema }),
  asyncHandler(async (req, res) => {
    const account = await createAccountWithOpening({
      tenantId: req.tenant._id,
      data: req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Account created', data: account });
  })
);

router.patch(
  '/accounts/:id',
  authorize('accounts:update'),
  asyncHandler(async (req, res) => {
    const repo = new TenantRepository(Account, req.tenant._id);
    const updated = await repo.updateOneById(req.params.id, {
      $set: {
        ...(req.body.name ? { name: req.body.name } : {}),
        ...(req.body.isActive !== undefined ? { isActive: Boolean(req.body.isActive) } : {}),
        ...(req.body.isDefault !== undefined ? { isDefault: Boolean(req.body.isDefault) } : {})
      }
    });
    if (!updated) throw notFound('Account not found');
    return sendSuccess(res, { message: 'Account updated', data: updated });
  })
);

// Expense Categories & Vendors
router.get(
  '/expense-categories',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(ExpenseCategory, req.tenant._id).find({}, { sort: { name: 1 }, limit: 100 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/expense-categories/seed-defaults',
  authorize('accounts:manage'),
  asyncHandler(async (req, res) => {
    const result = await seedDefaultExpenseCategories(req.tenant._id);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Seeded ${result.createdCount} expense categories`,
      data: result.items
    });
  })
);

router.post(
  '/expense-categories',
  authorize('accounts:manage'),
  validate({ body: createExpenseCatSchema }),
  asyncHandler(async (req, res) => {
    const cat = await new TenantRepository(ExpenseCategory, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Expense category created', data: cat });
  })
);

router.get(
  '/vendors',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const items = await new TenantRepository(Vendor, req.tenant._id).find({}, { sort: { name: 1 }, limit: 200 });
    return sendSuccess(res, { data: items });
  })
);

router.post(
  '/vendors',
  authorize('accounts:create'),
  validate({ body: createVendorSchema }),
  asyncHandler(async (req, res) => {
    const vendor = await new TenantRepository(Vendor, req.tenant._id).create(req.body);
    return sendSuccess(res, { statusCode: 201, message: 'Vendor added', data: vendor });
  })
);

// Income Entries
router.get(
  '/income',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const result = await new TenantRepository(IncomeEntry, req.tenant._id).paginate(
      {},
      {
        page,
        limit,
        sort: { date: -1 },
        populate: { path: 'accountId', select: 'name accountType' }
      }
    );
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/income',
  authorize('accounts:create'),
  validate({ body: createIncomeSchema }),
  asyncHandler(async (req, res) => {
    const income = await recordIncomeEntry({
      tenantId: req.tenant._id,
      data: req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Income recorded', data: income });
  })
);

// Expenses
router.get(
  '/expenses',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.expenseCategoryId) filter.expenseCategoryId = req.query.expenseCategoryId;

    const result = await new TenantRepository(Expense, req.tenant._id).paginate(filter, {
      page,
      limit,
      sort: { expenseDate: -1 },
      populate: [
        { path: 'expenseCategoryId', select: 'name code' },
        { path: 'vendorId', select: 'name' },
        { path: 'accountId', select: 'name accountType' }
      ]
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/expenses',
  authorize('accounts:create'),
  validate({ body: createExpenseSchema }),
  asyncHandler(async (req, res) => {
    const expense = await recordExpenseEntry({
      tenantId: req.tenant._id,
      data: req.body,
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { statusCode: 201, message: 'Expense recorded', data: expense });
  })
);

router.post(
  '/expenses/:id/reverse',
  authorize('accounts:approve'),
  asyncHandler(async (req, res) => {
    const reversed = await reverseExpenseEntry({
      tenantId: req.tenant._id,
      expenseId: req.params.id,
      reason: req.body?.reason || 'Voucher reversed',
      userId: req.user._id,
      req
    });
    return sendSuccess(res, { message: 'Expense reversed', data: reversed });
  })
);

// Daily Cashbook
router.get(
  '/cashbook',
  authorize('accounts:view'),
  asyncHandler(async (req, res) => {
    const { page, limit } = parsePagination(req.query);
    const filter = {};
    if (req.query.accountId) filter.accountId = req.query.accountId;
    if (req.query.entryType) filter.entryType = req.query.entryType;
    if (req.query.fromDate || req.query.toDate) {
      filter.entryDate = {};
      if (req.query.fromDate) filter.entryDate.$gte = new Date(`${req.query.fromDate}T00:00:00.000Z`);
      if (req.query.toDate) filter.entryDate.$lte = new Date(`${req.query.toDate}T23:59:59.999Z`);
    }

    const repo = new TenantRepository(CashbookEntry, req.tenant._id);
    const result = await repo.paginate(filter, {
      page,
      limit,
      sort: { entryDate: -1, createdAt: -1 },
      populate: { path: 'accountId', select: 'name accountType' }
    });

    const totalsAgg = await repo.aggregate([
      { $match: {} },
      {
        $group: {
          _id: '$entryType',
          total: { $sum: '$amount' }
        }
      }
    ]);
    const totalCredits = totalsAgg.find((t) => t._id === 'credit')?.total || 0;
    const totalDebits = totalsAgg.find((t) => t._id === 'debit')?.total || 0;

    return sendSuccess(res, {
      data: result.items,
      meta: {
        ...result.meta,
        totalCredits,
        totalDebits,
        netBalance: Number((totalCredits - totalDebits).toFixed(2))
      }
    });
  })
);

export default router;
