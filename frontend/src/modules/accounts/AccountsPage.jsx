import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  Edit3,
  GraduationCap,
  IndianRupee,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  Wallet,
  XCircle
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import { useToast } from '../../hooks/useAppHooks.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  KpiCard,
  Label,
  Modal,
  Pagination,
  Skeleton
} from '../../components/common/ui.jsx';

const PIE_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899'];
const PAGE_SIZE = 10;

const TABS = [
  { id: 'overview', label: 'Summary & Charts' },
  { id: 'fees', label: 'Student Fees & Income' },
  { id: 'salaries', label: 'Staff Salaries' },
  { id: 'expenses', label: 'Expenses & Bills' },
  { id: 'cashbook', label: 'Cashbook & Accounts' }
];

const TAB_ALIASES = {
  accounts: 'cashbook',
  income: 'fees'
};

function normalizeTab(raw) {
  if (!raw) return 'overview';
  const mapped = TAB_ALIASES[raw] || raw;
  return TABS.some((t) => t.id === mapped) ? mapped : 'overview';
}

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString()}`;
}

function paginateArray(items = [], page = 1, pageSize = PAGE_SIZE) {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    rows: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalItems
  };
}

export function AccountsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => normalizeTab(searchParams.get('tab')));
  const [salaryMonth, setSalaryMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Search, filter & pagination states
  const [feeSearch, setFeeSearch] = useState('');
  const [feeStatusFilter, setFeeStatusFilter] = useState('all');
  const [classFeesPage, setClassFeesPage] = useState(1);
  const [studentFeesPage, setStudentFeesPage] = useState(1);
  const [recentPaymentsPage, setRecentPaymentsPage] = useState(1);
  const [incomePage, setIncomePage] = useState(1);

  const [payrollSearch, setPayrollSearch] = useState('');
  const [payrollStatusFilter, setPayrollStatusFilter] = useState('all');
  const [payrollPage, setPayrollPage] = useState(1);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffPage, setStaffPage] = useState(1);

  const [expenseStatusFilter, setExpenseStatusFilter] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('');
  const [expensePage, setExpensePage] = useState(1);

  const [cashbookAccountFilter, setCashbookAccountFilter] = useState('');
  const [cashbookTypeFilter, setCashbookTypeFilter] = useState('');
  const [cashbookPage, setCashbookPage] = useState(1);

  // Modals
  const [accModal, setAccModal] = useState(false);
  const [expModal, setExpModal] = useState(false);
  const [incModal, setIncModal] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [salaryTargetEmp, setSalaryTargetEmp] = useState(null);
  const [payTargetRecord, setPayTargetRecord] = useState(null);
  const [singleSalaryOpen, setSingleSalaryOpen] = useState(false);

  const queryClient = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    const paramTab = normalizeTab(searchParams.get('tab'));
    if (searchParams.get('tab') && paramTab !== tab) {
      setTab(paramTab);
    }
  }, [searchParams, tab]);

  function selectTab(nextTab) {
    setTab(nextTab);
    setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab }, { replace: true });
  }

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['accounts-overview', salaryMonth],
    queryFn: async () =>
      (await apiClient.get('/accounts/overview', { params: { salaryMonth, months: 6 } })).data.data
  });
  const { data: accounts } = useQuery({
    queryKey: ['school-accounts'],
    queryFn: async () => (await apiClient.get('/accounts')).data.data
  });
  const { data: categories } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: async () => (await apiClient.get('/expense-categories')).data.data
  });
  const { data: cashbookResp, isLoading: cashbookLoading } = useQuery({
    queryKey: ['school-cashbook', cashbookPage, cashbookAccountFilter, cashbookTypeFilter],
    queryFn: async () =>
      (
        await apiClient.get('/cashbook', {
          params: {
            page: cashbookPage,
            limit: PAGE_SIZE,
            accountId: cashbookAccountFilter || undefined,
            entryType: cashbookTypeFilter || undefined
          }
        })
      ).data,
    enabled: tab === 'cashbook'
  });
  const { data: expensesResp, isLoading: expensesLoading } = useQuery({
    queryKey: ['school-expenses', expensePage, expenseStatusFilter, expenseCategoryFilter],
    queryFn: async () =>
      (
        await apiClient.get('/expenses', {
          params: {
            page: expensePage,
            limit: PAGE_SIZE,
            status: expenseStatusFilter || undefined,
            expenseCategoryId: expenseCategoryFilter || undefined
          }
        })
      ).data,
    enabled: tab === 'expenses'
  });
  const { data: incomesResp, isLoading: incomesLoading } = useQuery({
    queryKey: ['school-income', incomePage],
    queryFn: async () =>
      (await apiClient.get('/income', { params: { page: incomePage, limit: PAGE_SIZE } })).data,
    enabled: tab === 'fees'
  });
  const { data: salariesData, isLoading: salariesLoading } = useQuery({
    queryKey: ['employee-salaries', salaryMonth],
    queryFn: async () =>
      (await apiClient.get('/employees/salaries', { params: { salaryMonth } })).data.data,
    enabled: tab === 'salaries'
  });

  const accForm = useForm({ defaultValues: { accountType: 'cash', openingBalance: 0 } });
  const expForm = useForm({ defaultValues: { paymentMethod: 'cash' } });
  const incForm = useForm({ defaultValues: { sourceType: 'other' } });
  const catForm = useForm();
  const salaryStructForm = useForm({ defaultValues: { basic: 0, allowances: 0, deductions: 0, bankAccount: '' } });
  const singleSalaryForm = useForm({
    defaultValues: { salaryMonth, basic: 0, allowances: 0, bonus: 0, deductions: 0, notes: '' }
  });
  const payForm = useForm({ defaultValues: { paymentMethod: 'bank_transfer', accountId: '', notes: '' } });

  function invalidateFinancials() {
    [
      'accounts-overview',
      'employee-salaries',
      'employees',
      'school-accounts',
      'school-cashbook',
      'school-expenses',
      'school-income',
      'school-dashboard-overview'
    ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
  }

  const reverseExp = useMutation({
    mutationFn: async (id) => apiClient.post(`/expenses/${id}/reverse`, { reason: 'Reversed by accountant' }),
    onSuccess: () => {
      invalidateFinancials();
      toast.success('Expense reversed');
    },
    onError: (err) => toast.error('Reversal failed', getErrorMessage(err))
  });

  const seedAccountsMutation = useMutation({
    mutationFn: async () => apiClient.post('/accounts/seed-defaults'),
    onSuccess: (res) => {
      invalidateFinancials();
      toast.success('Default accounts ready', res.data.message);
    },
    onError: (err) => toast.error('Setup failed', getErrorMessage(err))
  });

  const seedExpCatsMutation = useMutation({
    mutationFn: async () => apiClient.post('/expense-categories/seed-defaults'),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
      toast.success('Default expense categories ready', res.data.message);
    },
    onError: (err) => toast.error('Setup failed', getErrorMessage(err))
  });

  const generatePayrollMutation = useMutation({
    mutationFn: async () => apiClient.post('/employees/salaries/generate', { salaryMonth }),
    onSuccess: (res) => {
      invalidateFinancials();
      toast.success('Monthly payroll processed', res.data.message);
    },
    onError: (err) => toast.error('Payroll generation failed', getErrorMessage(err))
  });

  const syncAttendanceMutation = useMutation({
    mutationFn: async () => apiClient.post('/employees/salaries/recalculate-attendance', { salaryMonth }),
    onSuccess: (res) => {
      invalidateFinancials();
      toast.success('Attendance synced to payroll', res.data.message);
    },
    onError: (err) => toast.error('Sync failed', getErrorMessage(err))
  });

  const cancelSalaryMutation = useMutation({
    mutationFn: async (salaryId) =>
      apiClient.post(`/employees/salaries/${salaryId}/cancel`, { reason: 'Cancelled from Accounts' }),
    onSuccess: () => {
      invalidateFinancials();
      toast.success('Salary record cancelled');
    },
    onError: (err) => toast.error('Cancel failed', getErrorMessage(err))
  });

  function openSalaryStructModal(emp) {
    setSalaryTargetEmp(emp);
    salaryStructForm.reset({
      basic: emp.basic || 0,
      allowances: emp.allowances || 0,
      deductions: emp.deductions || 0,
      bankAccount: emp.bankAccount || ''
    });
  }

  function openPayModal(record) {
    setPayTargetRecord(record);
    const defaultAcc = (accounts || []).find((a) => a.isDefault) || (accounts || [])[0];
    payForm.reset({
      paymentMethod: defaultAcc?.accountType === 'cash' ? 'cash' : 'bank_transfer',
      accountId: defaultAcc?._id || '',
      paidAt: new Date().toISOString().slice(0, 10),
      notes: ''
    });
  }

  async function onCreateAccount(values) {
    try {
      await apiClient.post('/accounts', values);
      invalidateFinancials();
      toast.success('Account created');
      accForm.reset({ accountType: 'cash', openingBalance: 0 });
      setAccModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onCreateExpense(values) {
    try {
      await apiClient.post('/expenses', values);
      invalidateFinancials();
      toast.success('Expense recorded');
      expForm.reset({ paymentMethod: 'cash' });
      setExpModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onCreateIncome(values) {
    try {
      await apiClient.post('/income', values);
      invalidateFinancials();
      toast.success('Income recorded');
      incForm.reset({ sourceType: 'other' });
      setIncModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onCreateCategory(values) {
    try {
      await apiClient.post('/expense-categories', values);
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
      toast.success('Expense category created');
      catForm.reset();
      setCatModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  async function onUpdateSalaryStructure(values) {
    if (!salaryTargetEmp) return;
    try {
      await apiClient.patch(`/employees/${salaryTargetEmp._id}/salary-structure`, {
        basic: Number(values.basic || 0),
        allowances: Number(values.allowances || 0),
        deductions: Number(values.deductions || 0),
        bankAccount: values.bankAccount || ''
      });
      invalidateFinancials();
      toast.success('Salary structure updated');
      setSalaryTargetEmp(null);
    } catch (err) {
      toast.error('Failed to update salary structure', getErrorMessage(err));
    }
  }

  async function onCreateSingleSalary(values) {
    try {
      await apiClient.post('/employees/salaries', {
        ...values,
        basic: Number(values.basic || 0),
        allowances: Number(values.allowances || 0),
        bonus: Number(values.bonus || 0),
        deductions: Number(values.deductions || 0)
      });
      invalidateFinancials();
      toast.success('Salary record created');
      setSingleSalaryOpen(false);
    } catch (err) {
      toast.error('Failed to create salary record', getErrorMessage(err));
    }
  }

  async function onPaySalary(values) {
    if (!payTargetRecord) return;
    try {
      await apiClient.post(`/employees/salaries/${payTargetRecord._id}/pay`, values);
      invalidateFinancials();
      toast.success('Salary paid and updated in Cashbook');
      setPayTargetRecord(null);
    } catch (err) {
      toast.error('Payment failed', getErrorMessage(err));
    }
  }

  // Computed metrics & paginated slices
  const balances = overview?.balances || { totalBalance: 0, totalCashBalance: 0, totalBankBalance: 0, accounts: [] };
  const feeSummary = overview?.fees?.summary || {
    totalBilled: 0,
    totalCollected: 0,
    totalPending: 0,
    overdueAmount: 0,
    overdueStudentsCount: 0,
    collectionRatePercent: 0
  };
  const salarySummary = overview?.salary?.summary || {
    totalActiveStaff: 0,
    estimatedMonthlyPayroll: 0,
    monthRecordsCount: 0,
    monthTotalNet: 0,
    monthPaidAmount: 0,
    monthPendingAmount: 0,
    monthPaidCount: 0,
    monthPendingCount: 0
  };

  const monthlyTrend = useMemo(() => overview?.monthlyTrend || [], [overview]);
  const periodTotals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let feeIn = 0;
    let otherIn = 0;
    let salaryOut = 0;
    let otherOut = 0;
    for (const m of monthlyTrend) {
      totalIn += m.totalIncome || 0;
      totalOut += m.totalExpense || 0;
      feeIn += m.feeCollection || 0;
      otherIn += m.otherIncome || 0;
      salaryOut += m.salaryExpense || 0;
      otherOut += m.otherExpense || 0;
    }
    return { totalIn, totalOut, net: totalIn - totalOut, feeIn, otherIn, salaryOut, otherOut };
  }, [monthlyTrend]);

  // Paginated Class & Student Fees
  const classFeesPaginated = useMemo(
    () => paginateArray(overview?.fees?.byClass || [], classFeesPage, 6),
    [overview, classFeesPage]
  );

  const filteredStudentFees = useMemo(() => {
    const q = feeSearch.trim().toLowerCase();
    return (overview?.fees?.studentLedger || []).filter((row) => {
      if (feeStatusFilter === 'overdue' && row.overdueCount === 0) return false;
      if (feeStatusFilter === 'pending' && row.pending <= 0) return false;
      if (feeStatusFilter === 'paid' && row.pending > 0) return false;
      if (!q) return true;
      return (
        row.studentName.toLowerCase().includes(q) ||
        row.admissionNumber.toLowerCase().includes(q) ||
        row.className.toLowerCase().includes(q)
      );
    });
  }, [overview, feeSearch, feeStatusFilter]);

  const studentFeesPaginated = useMemo(
    () => paginateArray(filteredStudentFees, studentFeesPage, PAGE_SIZE),
    [filteredStudentFees, studentFeesPage]
  );

  const recentPaymentsPaginated = useMemo(
    () => paginateArray(overview?.fees?.recentPayments || [], recentPaymentsPage, 8),
    [overview, recentPaymentsPage]
  );

  // Paginated Payroll & Staff Salary Setup
  const filteredPayroll = useMemo(() => {
    const q = payrollSearch.trim().toLowerCase();
    return (salariesData?.items || []).filter((r) => {
      if (payrollStatusFilter !== 'all' && r.status !== payrollStatusFilter) return false;
      if (!q) return true;
      const name = `${r.employeeId?.firstName || ''} ${r.employeeId?.lastName || ''}`.toLowerCase();
      const code = String(r.employeeId?.employeeCode || '').toLowerCase();
      const dept = String(r.employeeId?.department || '').toLowerCase();
      return name.includes(q) || code.includes(q) || dept.includes(q);
    });
  }, [salariesData, payrollSearch, payrollStatusFilter]);

  const payrollPaginated = useMemo(
    () => paginateArray(filteredPayroll, payrollPage, PAGE_SIZE),
    [filteredPayroll, payrollPage]
  );

  const staffStructures = useMemo(() => overview?.salary?.staffStructures || [], [overview]);
  const filteredStaffStructures = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffStructures.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q)
      );
    });
  }, [staffStructures, staffSearch]);

  const staffPaginated = useMemo(
    () => paginateArray(filteredStaffStructures, staffPage, PAGE_SIZE),
    [filteredStaffStructures, staffPage]
  );

  const cashbook = cashbookResp?.data || [];
  const cashbookMeta = cashbookResp?.meta || {};
  const expenses = expensesResp?.data || [];
  const expensesMeta = expensesResp?.meta || {};
  const incomes = incomesResp?.data || [];
  const incomesMeta = incomesResp?.meta || {};

  return (
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Accounts & Cashbook</h1>
          <p className="text-xs text-muted-foreground">
            Simple money overview for cash & bank balances, student fees, staff salaries, and daily bills.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setIncModal(true)}>
            <Plus className="h-4 w-4" />Record Income
          </Button>
          <Button variant="outline" onClick={() => setAccModal(true)}>
            <Plus className="h-4 w-4" />Add Account
          </Button>
          <Button onClick={() => setExpModal(true)}>
            <Plus className="h-4 w-4" />Record Expense
          </Button>
        </div>
      </div>

      {/* 4 Understandable Top Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Cash & Bank Available"
          value={formatInr(balances.totalBalance)}
          subtitle={`Cash: ${formatInr(balances.totalCashBalance)} · Bank: ${formatInr(balances.totalBankBalance)}`}
          icon={Wallet}
        />
        <KpiCard
          title="Money In (Last 6 Months)"
          value={formatInr(periodTotals.totalIn)}
          subtitle={`Fees: ${formatInr(periodTotals.feeIn)} · Other: ${formatInr(periodTotals.otherIn)}`}
          icon={ArrowDownLeft}
        />
        <KpiCard
          title="Money Out (Last 6 Months)"
          value={formatInr(periodTotals.totalOut)}
          subtitle={`Salaries: ${formatInr(periodTotals.salaryOut)} · Bills: ${formatInr(periodTotals.otherOut)}`}
          icon={ArrowUpRight}
        />
        <KpiCard
          title="Student Fee Recovery"
          value={`${feeSummary.collectionRatePercent}%`}
          subtitle={`Collected ${formatInr(feeSummary.totalCollected)} · Pending ${formatInr(feeSummary.totalPending)}`}
          icon={GraduationCap}
        />
      </div>

      {/* 5 Self-Explanatory Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {TABS.map((t) => (
          <Button key={t.id} size="sm" variant={tab === t.id ? 'default' : 'ghost'} onClick={() => selectTab(t.id)}>
            {t.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: SUMMARY & CHARTS */}
      {tab === 'overview' && (
        overviewLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Simple Financial Matrix */}
            <Card>
              <CardHeader>
                <CardTitle>At-a-Glance School Financial Matrix</CardTitle>
                <CardDescription>Plain-English summary of where your school stands right now</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5">What It Tracks</th>
                        <th className="px-4 py-2.5">Summary</th>
                        <th className="px-4 py-2.5 text-right">Amount / Status</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y text-xs">
                      <tr>
                        <td className="px-4 py-3 font-medium">Available School Funds</td>
                        <td className="px-4 py-3 text-muted-foreground">{balances.accounts.length} active cash & bank accounts</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatInr(balances.totalBalance)}</td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="ghost" onClick={() => selectTab('cashbook')}>
                            Open Cashbook <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">6-Month Net Cashflow (In - Out)</td>
                        <td className="px-4 py-3 text-muted-foreground">Money received minus salaries & expenses paid</td>
                        <td className="px-4 py-3 text-right font-semibold">
                          <span className={periodTotals.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}>
                            {periodTotals.net >= 0 ? '+' : ''}{formatInr(periodTotals.net)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Badge variant={periodTotals.net >= 0 ? 'success' : 'destructive'}>
                            {periodTotals.net >= 0 ? 'Surplus' : 'Deficit'}
                          </Badge>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Pending Student Fees</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {feeSummary.overdueStudentsCount} student(s) currently have overdue installments ({formatInr(feeSummary.overdueAmount)})
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-amber-600 dark:text-amber-400">
                          {formatInr(feeSummary.totalPending)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="ghost" onClick={() => selectTab('fees')}>
                            Fee Details <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Staff Payroll ({salaryMonth})</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {salarySummary.totalActiveStaff} active staff · Paid {salarySummary.monthPaidCount} · Pending {salarySummary.monthPendingCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">
                          {formatInr(salarySummary.monthPendingAmount > 0 ? salarySummary.monthPendingAmount : salarySummary.estimatedMonthlyPayroll)}
                          <span className="ml-1 font-normal text-muted-foreground">
                            {salarySummary.monthRecordsCount > 0 ? 'pending' : 'est./mo'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="ghost" onClick={() => selectTab('salaries')}>
                            Pay Salaries <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* 2 Clean Main Charts */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Monthly Money In vs Money Out
                  </CardTitle>
                  <CardDescription>Compare monthly fee & income collections against staff salaries & bills</CardDescription>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyTrend}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="label" className="text-xs" />
                      <YAxis className="text-xs" />
                      <Tooltip formatter={(val) => formatInr(val)} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="totalIncome" name="Money In (Fees & Income)" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="totalExpense" name="Money Out (Salaries & Bills)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Where Money Goes (Expenses)</CardTitle>
                  <CardDescription>Share of spending by category</CardDescription>
                </CardHeader>
                <CardContent className="h-72">
                  {(overview?.expenseByCategory || []).length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      No recorded expenses yet. Pay a salary or add an expense bill to view this chart.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={overview.expenseByCategory}
                          dataKey="amount"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={86}
                          paddingAngle={2}
                        >
                          {overview.expenseByCategory.map((entry, idx) => (
                            <Cell key={entry.code || idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val) => formatInr(val)} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Secondary Charts: Class Fees & Dept Payroll */}
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-6">
                <CardHeader>
                  <CardTitle>Student Fees by Class</CardTitle>
                  <CardDescription>Collected vs still pending in each class</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {(overview?.fees?.byClass || []).length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      Assign fee structures to students to see class-wise progress.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.fees.byClass}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="className" className="text-xs" />
                        <YAxis className="text-xs" />
                        <Tooltip formatter={(val) => formatInr(val)} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="collected" name="Collected" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="pending" name="Pending" fill="#f97316" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-6">
                <CardHeader>
                  <CardTitle>Monthly Salary Budget by Department</CardTitle>
                  <CardDescription>Total expected monthly salary per school department</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {(overview?.salary?.departmentBreakdown || []).length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      Add staff members with salaries to view department breakdown.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.salary.departmentBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis dataKey="department" className="text-xs" />
                        <YAxis className="text-xs" />
                        <Tooltip formatter={(val) => formatInr(val)} />
                        <Bar dataKey="monthlyPayroll" name="Monthly Salary Budget" fill="#6366f1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )
      )}

      {/* TAB 2: STUDENT FEES & INCOME */}
      {tab === 'fees' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard title="Total Fees Billed" value={formatInr(feeSummary.totalBilled)} subtitle="Assigned to students" icon={GraduationCap} />
            <KpiCard title="Collected So Far" value={formatInr(feeSummary.totalCollected)} subtitle={`${feeSummary.collectionRatePercent}% recovery`} icon={CheckCircle2} />
            <KpiCard title="Remaining Pending" value={formatInr(feeSummary.totalPending)} subtitle="Yet to be paid" icon={Wallet} />
            <KpiCard title="Overdue Amount" value={formatInr(feeSummary.overdueAmount)} subtitle={`${feeSummary.overdueStudentsCount} student(s) overdue`} icon={IndianRupee} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Class-Wise Fee Collection</CardTitle>
              <CardDescription>How much each class has paid vs pending</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Class</th>
                      <th className="px-4 py-2.5">Students</th>
                      <th className="px-4 py-2.5">Total Billed</th>
                      <th className="px-4 py-2.5">Collected</th>
                      <th className="px-4 py-2.5">Pending</th>
                      <th className="px-4 py-2.5 text-right">Recovery %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs">
                    {classFeesPaginated.rows.length === 0 ? (
                      <tr><td colSpan={6} className="px-4 py-5 text-center text-muted-foreground">No class fee assignments found yet.</td></tr>
                    ) : (
                      classFeesPaginated.rows.map((cls) => {
                        const pct = cls.billed > 0 ? ((cls.collected / cls.billed) * 100).toFixed(1) : '0.0';
                        return (
                          <tr key={cls.className}>
                            <td className="px-4 py-2.5 font-medium">{cls.className}</td>
                            <td className="px-4 py-2.5">{cls.studentCount}</td>
                            <td className="px-4 py-2.5">{formatInr(cls.billed)}</td>
                            <td className="px-4 py-2.5 text-emerald-600 dark:text-emerald-400">{formatInr(cls.collected)}</td>
                            <td className="px-4 py-2.5 font-semibold">{formatInr(cls.pending)}</td>
                            <td className="px-4 py-2.5 text-right font-medium">{pct}%</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={classFeesPaginated.page}
                totalPages={classFeesPaginated.totalPages}
                totalItems={classFeesPaginated.totalItems}
                pageSize={6}
                onPageChange={setClassFeesPage}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Student Fee Ledger</CardTitle>
                <CardDescription>Search any student or filter by payment status</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative w-56">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Name, Adm #, Class..."
                    className="pl-8"
                    value={feeSearch}
                    onChange={(e) => {
                      setFeeSearch(e.target.value);
                      setStudentFeesPage(1);
                    }}
                  />
                </div>
                <select
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  value={feeStatusFilter}
                  onChange={(e) => {
                    setFeeStatusFilter(e.target.value);
                    setStudentFeesPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending Balance</option>
                  <option value="overdue">Overdue Only</option>
                  <option value="paid">Fully Paid</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Adm #</th>
                      <th className="px-4 py-2.5">Student</th>
                      <th className="px-4 py-2.5">Class</th>
                      <th className="px-4 py-2.5">Total Fee</th>
                      <th className="px-4 py-2.5">Paid</th>
                      <th className="px-4 py-2.5">Balance Due</th>
                      <th className="px-4 py-2.5">Next Due</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs">
                    {studentFeesPaginated.rows.length === 0 ? (
                      <tr><td colSpan={8} className="px-4 py-5 text-center text-muted-foreground">No matching student fee records found.</td></tr>
                    ) : (
                      studentFeesPaginated.rows.map((row) => (
                        <tr key={row.studentId}>
                          <td className="px-4 py-2.5 font-mono">{row.admissionNumber}</td>
                          <td className="px-4 py-2.5 font-medium">
                            <Link to={`/students/${row.studentId}`} className="hover:underline">{row.studentName}</Link>
                          </td>
                          <td className="px-4 py-2.5">{row.className}</td>
                          <td className="px-4 py-2.5">{formatInr(row.billed)}</td>
                          <td className="px-4 py-2.5 text-emerald-600 dark:text-emerald-400">{formatInr(row.paid)}</td>
                          <td className="px-4 py-2.5 font-semibold">{formatInr(row.pending)}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">
                            {row.nextDueDate ? new Date(row.nextDueDate).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              variant={
                                row.pending === 0
                                  ? 'success'
                                  : row.overdueCount > 0
                                  ? 'destructive'
                                  : row.paid > 0
                                  ? 'warning'
                                  : 'secondary'
                              }
                            >
                              {row.pending === 0
                                ? 'Paid'
                                : row.overdueCount > 0
                                ? `Overdue (${row.overdueCount})`
                                : row.paid > 0
                                ? 'Partial'
                                : 'Pending'}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={studentFeesPaginated.page}
                totalPages={studentFeesPaginated.totalPages}
                totalItems={studentFeesPaginated.totalItems}
                pageSize={PAGE_SIZE}
                onPageChange={setStudentFeesPage}
              />
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Recent Fee Receipts</CardTitle>
                <CardDescription>Latest payments collected from students</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Student</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {recentPaymentsPaginated.rows.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-5 text-center text-muted-foreground">No fee receipts yet.</td></tr>
                    ) : (
                      recentPaymentsPaginated.rows.map((p) => (
                        <tr key={p._id}>
                          <td className="px-4 py-2.5">{new Date(p.paymentDate).toLocaleDateString()}</td>
                          <td className="px-4 py-2.5 font-medium">{p.studentId?.firstName} {p.studentId?.lastName} ({p.studentId?.admissionNumber})</td>
                          <td className="px-4 py-2.5 capitalize">{p.paymentMethod?.replace('_', ' ')}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-600 dark:text-emerald-400">{formatInr(p.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <Pagination
                  page={recentPaymentsPaginated.page}
                  totalPages={recentPaymentsPaginated.totalPages}
                  totalItems={recentPaymentsPaginated.totalItems}
                  pageSize={8}
                  onPageChange={setRecentPaymentsPage}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Other Income Entries</CardTitle>
                  <CardDescription>Donations, grants, and miscellaneous receipts</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => setIncModal(true)}><Plus className="h-3.5 w-3.5" />Add Income</Button>
              </CardHeader>
              <CardContent className="p-0">
                {incomesLoading ? (
                  <div className="p-4"><Skeleton className="h-40 w-full" /></div>
                ) : (
                  <>
                    <table className="w-full text-left text-xs">
                      <thead className="border-b bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="px-4 py-2.5">Date</th>
                          <th className="px-4 py-2.5">Source / Description</th>
                          <th className="px-4 py-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {incomes.length === 0 ? (
                          <tr><td colSpan={3} className="px-4 py-5 text-center text-muted-foreground">No other income recorded yet.</td></tr>
                        ) : (
                          incomes.map((i) => (
                            <tr key={i._id}>
                              <td className="px-4 py-2.5">{new Date(i.date).toLocaleDateString()}</td>
                              <td className="px-4 py-2.5">
                                <span className="font-medium capitalize">{i.sourceType?.replace('_', ' ')}</span> — {i.description}
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatInr(i.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                    <Pagination
                      page={incomesMeta.page || incomePage}
                      totalPages={incomesMeta.totalPages || 1}
                      totalItems={incomesMeta.total || incomes.length}
                      pageSize={PAGE_SIZE}
                      onPageChange={setIncomePage}
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: STAFF SALARIES */}
      {tab === 'salaries' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Label className="mb-0 text-xs">Salary Month</Label>
              <Input
                type="month"
                className="h-9 w-40"
                value={salaryMonth}
                onChange={(e) => {
                  setSalaryMonth(e.target.value);
                  setPayrollPage(1);
                }}
              />
              <Badge variant="success">Auto-Synced</Badge>
              <span className="text-xs text-muted-foreground">
                Staff &amp; biometric attendance auto-updates pending salaries in Accounts.
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => syncAttendanceMutation.mutate()} loading={syncAttendanceMutation.isPending}>
                <RefreshCw className="h-4 w-4" />Re-sync Attendance
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  singleSalaryForm.reset({
                    employeeId: '',
                    salaryMonth,
                    basic: 0,
                    allowances: 0,
                    bonus: 0,
                    deductions: 0,
                    notes: ''
                  });
                  setSingleSalaryOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />Custom Salary
              </Button>
              <Button onClick={() => generatePayrollMutation.mutate()} loading={generatePayrollMutation.isPending}>
                <IndianRupee className="h-4 w-4" />Generate Payroll
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Active Staff"
              value={salarySummary.totalActiveStaff}
              subtitle={`Monthly base: ${formatInr(salarySummary.estimatedMonthlyPayroll)}`}
              icon={Users}
            />
            <KpiCard
              title={`Total Payroll (${salaryMonth})`}
              value={formatInr(salariesData?.summary?.totalNet || 0)}
              subtitle={`${salariesData?.summary?.totalRecords || 0} staff on sheet`}
              icon={IndianRupee}
            />
            <KpiCard
              title="Paid Already"
              value={formatInr(salariesData?.summary?.totalPaid || 0)}
              subtitle={`${salariesData?.summary?.paidCount || 0} completed`}
              icon={CheckCircle2}
            />
            <KpiCard
              title="Remaining to Pay"
              value={formatInr(salariesData?.summary?.totalPending || 0)}
              subtitle={`${salariesData?.summary?.pendingCount || 0} awaiting payout`}
              icon={Wallet}
            />
          </div>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Monthly Salary Sheet ({salaryMonth})</CardTitle>
                <CardDescription>Review attendance deductions and release salary payouts</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative w-52">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Filter employee..."
                    className="pl-8"
                    value={payrollSearch}
                    onChange={(e) => {
                      setPayrollSearch(e.target.value);
                      setPayrollPage(1);
                    }}
                  />
                </div>
                <select
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  value={payrollStatusFilter}
                  onChange={(e) => {
                    setPayrollStatusFilter(e.target.value);
                    setPayrollPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending Payment</option>
                  <option value="paid">Paid</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {salariesLoading ? (
                <div className="p-4"><Skeleton className="h-52 w-full" /></div>
              ) : (salariesData?.items || []).length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={IndianRupee}
                    title={`No salary sheet generated for ${salaryMonth}`}
                    description="Click Generate Payroll above to prepare salary payouts for all active employees using their base pay and attendance."
                    action={
                      <Button size="sm" onClick={() => generatePayrollMutation.mutate()} loading={generatePayrollMutation.isPending}>
                        Generate {salaryMonth} Payroll
                      </Button>
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Employee</th>
                          <th className="px-4 py-3">Attendance</th>
                          <th className="px-4 py-3">Earnings</th>
                          <th className="px-4 py-3">Deductions</th>
                          <th className="px-4 py-3">Final Pay</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {payrollPaginated.rows.map((r) => {
                          const att = r.attendanceSummary || {};
                          return (
                            <tr key={r._id}>
                              <td className="px-4 py-3 font-medium">
                                {r.employeeId?._id ? (
                                  <Link to={`/employees/${r.employeeId._id}`} className="hover:underline">
                                    {r.employeeId?.firstName} {r.employeeId?.lastName} ({r.employeeId?.employeeCode})
                                  </Link>
                                ) : (
                                  `${r.employeeId?.firstName || ''} ${r.employeeId?.lastName || ''}`
                                )}
                                <p className="text-xs font-normal text-muted-foreground">
                                  {r.employeeId?.designation} · {r.employeeId?.department}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                <span className="inline-flex items-center gap-1">
                                  <CalendarCheck2 className="h-3.5 w-3.5 text-muted-foreground" />
                                  Present: {att.presentDays || 0} · Half: {att.halfDays || 0} ·{' '}
                                  <span className={(att.absentDays || 0) > 0 ? 'font-semibold text-destructive' : ''}>
                                    Absent: {att.absentDays || 0}
                                  </span>
                                </span>
                                <p className="text-[11px] text-muted-foreground">{att.totalWorkingHours || 0} hrs logged</p>
                              </td>
                              <td className="px-4 py-3 text-xs">
                                Base: {formatInr(r.basic)}
                                <p className="text-[11px] text-muted-foreground">
                                  Allow: {formatInr(r.allowances)} · Bonus: {formatInr(r.bonus)}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs text-destructive">
                                {formatInr(r.deductions)}
                                {(r.attendanceDeduction || 0) > 0 && (
                                  <p className="text-[11px] text-muted-foreground">Absence cut: {formatInr(r.attendanceDeduction)}</p>
                                )}
                              </td>
                              <td className="px-4 py-3 font-semibold">{formatInr(r.netSalary)}</td>
                              <td className="px-4 py-3">
                                <Badge variant={r.status === 'paid' ? 'success' : r.status === 'pending' ? 'warning' : 'secondary'}>
                                  {r.status}
                                </Badge>
                                {r.status === 'paid' && r.paidAt && (
                                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    {new Date(r.paidAt).toLocaleDateString()}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right space-x-1">
                                {r.status === 'pending' && (
                                  <>
                                    <Button size="sm" onClick={() => openPayModal(r)}>Pay</Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      title="Cancel record"
                                      onClick={() => cancelSalaryMutation.mutate(r._id)}
                                      loading={cancelSalaryMutation.isPending}
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={payrollPaginated.page}
                    totalPages={payrollPaginated.totalPages}
                    totalItems={payrollPaginated.totalItems}
                    pageSize={PAGE_SIZE}
                    onPageChange={setPayrollPage}
                  />
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Staff Salary Setup ({filteredStaffStructures.length})</CardTitle>
                <CardDescription>Configure monthly base pay, allowances, and standard deductions</CardDescription>
              </div>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search code, name, dept..."
                  className="pl-8"
                  value={staffSearch}
                  onChange={(e) => {
                    setStaffSearch(e.target.value);
                    setStaffPage(1);
                  }}
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Employee</th>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5">Base Pay</th>
                      <th className="px-4 py-2.5">Allowances</th>
                      <th className="px-4 py-2.5">Deductions</th>
                      <th className="px-4 py-2.5">Net Monthly</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs">
                    {staffPaginated.rows.map((emp) => (
                      <tr key={emp._id}>
                        <td className="px-4 py-2.5 font-mono">{emp.employeeCode}</td>
                        <td className="px-4 py-2.5 font-medium">
                          <Link to={`/employees/${emp._id}`} className="hover:underline">{emp.name}</Link>
                          <p className="text-[11px] font-normal text-muted-foreground">{emp.designation}</p>
                        </td>
                        <td className="px-4 py-2.5">{emp.department}</td>
                        <td className="px-4 py-2.5">{formatInr(emp.basic)}</td>
                        <td className="px-4 py-2.5">{formatInr(emp.allowances)}</td>
                        <td className="px-4 py-2.5 text-destructive">{formatInr(emp.deductions)}</td>
                        <td className="px-4 py-2.5 font-semibold">{formatInr(emp.netMonthlySalary)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="outline" onClick={() => openSalaryStructModal(emp)}>
                            <Edit3 className="h-3.5 w-3.5" />Edit Salary
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={staffPaginated.page}
                totalPages={staffPaginated.totalPages}
                totalItems={staffPaginated.totalItems}
                pageSize={PAGE_SIZE}
                onPageChange={setStaffPage}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: EXPENSES & BILLS */}
      {tab === 'expenses' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                value={expenseCategoryFilter}
                onChange={(e) => {
                  setExpenseCategoryFilter(e.target.value);
                  setExpensePage(1);
                }}
              >
                <option value="">All Categories</option>
                {(categories || []).map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
              <select
                className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                value={expenseStatusFilter}
                onChange={(e) => {
                  setExpenseStatusFilter(e.target.value);
                  setExpensePage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="recorded">Recorded</option>
                <option value="reversed">Reversed</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              {(categories || []).length === 0 && (
                <Button variant="outline" size="sm" onClick={() => seedExpCatsMutation.mutate()} loading={seedExpCatsMutation.isPending}>
                  <Sparkles className="h-3.5 w-3.5" />Load Default Categories
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setCatModal(true)}>
                <Plus className="h-3.5 w-3.5" />New Category
              </Button>
              <Button size="sm" onClick={() => setExpModal(true)}>
                <Plus className="h-3.5 w-3.5" />Record Expense
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {expensesLoading ? (
                <div className="p-4"><Skeleton className="h-52 w-full" /></div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Voucher</th>
                          <th className="px-4 py-3">Title / Bill</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Paid From</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-xs">
                        {expenses.length === 0 ? (
                          <tr><td colSpan={8} className="px-4 py-6 text-center text-muted-foreground">No expenses match your filter.</td></tr>
                        ) : (
                          expenses.map((e) => (
                            <tr key={e._id}>
                              <td className="px-4 py-2.5">{new Date(e.expenseDate).toLocaleDateString()}</td>
                              <td className="px-4 py-2.5 font-mono">{e.voucherNumber}</td>
                              <td className="px-4 py-2.5 font-medium">{e.title}</td>
                              <td className="px-4 py-2.5">{e.expenseCategoryId?.name}</td>
                              <td className="px-4 py-2.5">{e.accountId?.name || '—'}</td>
                              <td className="px-4 py-2.5 font-semibold">{formatInr(e.amount)}</td>
                              <td className="px-4 py-2.5">
                                <Badge variant={e.status === 'recorded' ? 'success' : 'destructive'}>{e.status}</Badge>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {e.status === 'recorded' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      if (window.confirm(`Reverse expense voucher ${e.voucherNumber}?`)) {
                                        reverseExp.mutate(e._id);
                                      }
                                    }}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Reverse
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={expensesMeta.page || expensePage}
                    totalPages={expensesMeta.totalPages || 1}
                    totalItems={expensesMeta.total || expenses.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setExpensePage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: CASHBOOK & ACCOUNTS */}
      {tab === 'cashbook' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Cash & Bank Accounts ({(accounts || []).length})</h2>
              <div className="flex gap-2">
                {(accounts || []).length === 0 && (
                  <Button variant="outline" size="sm" onClick={() => seedAccountsMutation.mutate()} loading={seedAccountsMutation.isPending}>
                    <Sparkles className="h-3.5 w-3.5" />Load Default Accounts
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => setAccModal(true)}>
                  <Plus className="h-3.5 w-3.5" />Add Account
                </Button>
              </div>
            </div>
            {(accounts || []).length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="No Cash or Bank accounts yet"
                description="Create a Cash Counter or Bank Account (or load defaults) to track incoming fees and outgoing payments."
                action={
                  <Button size="sm" onClick={() => seedAccountsMutation.mutate()} loading={seedAccountsMutation.isPending}>
                    <Sparkles className="h-4 w-4" />Load Default Accounts
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(accounts || []).map((a) => (
                  <Card key={a._id}>
                    <CardContent className="space-y-1 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">{a.name}</span>
                        <div className="flex gap-1">
                          {a.isDefault && <Badge variant="success">Default</Badge>}
                          <Badge variant="secondary" className="capitalize">{a.accountType}</Badge>
                        </div>
                      </div>
                      <p className="text-muted-foreground">
                        Opening: <span className="text-foreground">{formatInr(a.openingBalance)}</span>
                      </p>
                      <p className="text-muted-foreground">
                        Current Balance: <strong className="text-sm text-foreground">{formatInr(a.currentBalance)}</strong>
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Daily Cashbook Ledger</CardTitle>
                <CardDescription>
                  Total Money In: {formatInr(cashbookMeta.totalCredits)} · Total Money Out: {formatInr(cashbookMeta.totalDebits)} · Net Balance:{' '}
                  <strong>{formatInr(cashbookMeta.netBalance)}</strong>
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  value={cashbookAccountFilter}
                  onChange={(e) => {
                    setCashbookAccountFilter(e.target.value);
                    setCashbookPage(1);
                  }}
                >
                  <option value="">All Accounts</option>
                  {(accounts || []).map((a) => (
                    <option key={a._id} value={a._id}>{a.name}</option>
                  ))}
                </select>
                <select
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs"
                  value={cashbookTypeFilter}
                  onChange={(e) => {
                    setCashbookTypeFilter(e.target.value);
                    setCashbookPage(1);
                  }}
                >
                  <option value="">All Transactions</option>
                  <option value="credit">Money In (Credit)</option>
                  <option value="debit">Money Out (Debit)</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {cashbookLoading ? (
                <div className="p-4"><Skeleton className="h-52 w-full" /></div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Account</th>
                          <th className="px-4 py-3">Details</th>
                          <th className="px-4 py-3">Direction</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3 text-right">Balance After</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y text-xs">
                        {cashbook.length === 0 ? (
                          <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">No cashbook entries recorded yet.</td></tr>
                        ) : (
                          cashbook.map((entry) => (
                            <tr key={entry._id}>
                              <td className="px-4 py-2.5">{new Date(entry.entryDate).toLocaleDateString()}</td>
                              <td className="px-4 py-2.5">{entry.accountId?.name}</td>
                              <td className="px-4 py-2.5">{entry.description}</td>
                              <td className="px-4 py-2.5">
                                <Badge variant={entry.entryType === 'credit' ? 'success' : 'destructive'}>
                                  {entry.entryType === 'credit' ? 'Money In' : 'Money Out'}
                                </Badge>
                              </td>
                              <td className={`px-4 py-2.5 font-semibold ${entry.entryType === 'credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive'}`}>
                                {entry.entryType === 'credit' ? '+' : '-'}{formatInr(entry.amount)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-medium">{formatInr(entry.runningBalance)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={cashbookMeta.page || cashbookPage}
                    totalPages={cashbookMeta.totalPages || 1}
                    totalItems={cashbookMeta.total || cashbook.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setCashbookPage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODALS */}
      <Modal open={accModal} onClose={() => setAccModal(false)} title="Create Cash/Bank Account">
        <form onSubmit={accForm.handleSubmit(onCreateAccount)} className="space-y-3">
          <div><Label>Account Name</Label><Input {...accForm.register('name', { required: true })} placeholder="Main Cash Counter" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...accForm.register('accountType')}>
                <option value="cash">Cash</option>
                <option value="bank">Bank</option>
              </select>
            </div>
            <div><Label>Opening Balance</Label><Input type="number" {...accForm.register('openingBalance')} /></div>
          </div>
          <div className="flex justify-end"><Button type="submit">Save Account</Button></div>
        </form>
      </Modal>

      <Modal open={catModal} onClose={() => setCatModal(false)} title="Create Expense Category">
        <form onSubmit={catForm.handleSubmit(onCreateCategory)} className="space-y-3">
          <div><Label>Name</Label><Input {...catForm.register('name', { required: true })} placeholder="Utilities" /></div>
          <div><Label>Code</Label><Input {...catForm.register('code', { required: true })} placeholder="UTIL" /></div>
          <div className="flex justify-end"><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={expModal} onClose={() => setExpModal(false)} title="Record Expense Bill">
        <form onSubmit={expForm.handleSubmit(onCreateExpense)} className="space-y-3">
          <div><Label>Description / Title</Label><Input {...expForm.register('title', { required: true })} placeholder="Electricity Bill" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...expForm.register('expenseCategoryId', { required: true })}>
                <option value="">Select</option>
                {(categories || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Paid From Account</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...expForm.register('accountId', { required: true })}>
                <option value="">Select</option>
                {(accounts || []).map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div><Label>Amount</Label><Input type="number" step="0.01" {...expForm.register('amount', { required: true })} /></div>
          <div className="flex justify-end"><Button type="submit">Record Expense</Button></div>
        </form>
      </Modal>

      <Modal open={incModal} onClose={() => setIncModal(false)} title="Record Other Income">
        <form onSubmit={incForm.handleSubmit(onCreateIncome)} className="space-y-3">
          <div><Label>Description</Label><Input {...incForm.register('description', { required: true })} placeholder="Annual Day Sponsorship" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Deposit Account</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...incForm.register('accountId', { required: true })}>
                <option value="">Select</option>
                {(accounts || []).map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
              </select>
            </div>
            <div><Label>Amount</Label><Input type="number" step="0.01" {...incForm.register('amount', { required: true })} /></div>
          </div>
          <div className="flex justify-end"><Button type="submit">Record Income</Button></div>
        </form>
      </Modal>

      <Modal
        open={Boolean(salaryTargetEmp)}
        onClose={() => setSalaryTargetEmp(null)}
        title={`Edit Salary — ${salaryTargetEmp?.name || ''}`}
      >
        <form onSubmit={salaryStructForm.handleSubmit(onUpdateSalaryStructure)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Base Pay</Label><Input type="number" min="0" {...salaryStructForm.register('basic', { required: true })} /></div>
            <div><Label>Allowances</Label><Input type="number" min="0" {...salaryStructForm.register('allowances')} /></div>
            <div><Label>Standard Deductions</Label><Input type="number" min="0" {...salaryStructForm.register('deductions')} /></div>
            <div><Label>Bank Account</Label><Input {...salaryStructForm.register('bankAccount')} placeholder="Bank account / IFSC" /></div>
          </div>
          <div className="rounded-md bg-muted/50 px-3 py-2 text-xs">
            Expected Monthly Take-Home:{' '}
            <span className="font-semibold">
              {formatInr(
                Math.max(
                  0,
                  Number(salaryStructForm.watch('basic') || 0) +
                    Number(salaryStructForm.watch('allowances') || 0) -
                    Number(salaryStructForm.watch('deductions') || 0)
                )
              )}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSalaryTargetEmp(null)}>Cancel</Button>
            <Button type="submit" loading={salaryStructForm.formState.isSubmitting}>Save Salary Setup</Button>
          </div>
        </form>
      </Modal>

      <Modal open={singleSalaryOpen} onClose={() => setSingleSalaryOpen(false)} title="Create Custom Salary Record">
        <form onSubmit={singleSalaryForm.handleSubmit(onCreateSingleSalary)} className="space-y-3">
          <div>
            <Label>Employee</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...singleSalaryForm.register('employeeId', {
                required: true,
                onChange: (ev) => {
                  const chosen = staffStructures.find((item) => item._id === ev.target.value);
                  if (chosen) {
                    singleSalaryForm.setValue('basic', chosen.basic || 0);
                    singleSalaryForm.setValue('allowances', chosen.allowances || 0);
                    singleSalaryForm.setValue('deductions', chosen.deductions || 0);
                  }
                }
              })}
            >
              <option value="">Select employee</option>
              {staffStructures.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.name} ({emp.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Salary Month</Label><Input type="month" {...singleSalaryForm.register('salaryMonth', { required: true })} /></div>
            <div><Label>Base Pay</Label><Input type="number" min="0" {...singleSalaryForm.register('basic', { required: true })} /></div>
            <div><Label>Allowances</Label><Input type="number" min="0" {...singleSalaryForm.register('allowances')} /></div>
            <div><Label>Bonus</Label><Input type="number" min="0" {...singleSalaryForm.register('bonus')} /></div>
            <div><Label>Fixed Deductions</Label><Input type="number" min="0" {...singleSalaryForm.register('deductions')} /></div>
            <div><Label>Notes</Label><Input {...singleSalaryForm.register('notes')} placeholder="Bonus / arrears note" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSingleSalaryOpen(false)}>Cancel</Button>
            <Button type="submit" loading={singleSalaryForm.formState.isSubmitting}>Create Record</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payTargetRecord)}
        onClose={() => setPayTargetRecord(null)}
        title={`Pay Salary — ${payTargetRecord?.employeeId?.firstName || ''} ${payTargetRecord?.employeeId?.lastName || ''}`}
      >
        <form onSubmit={payForm.handleSubmit(onPaySalary)} className="space-y-3">
          <div className="rounded-md bg-muted/50 px-3 py-2 text-xs">
            Month: <span className="font-mono font-medium">{payTargetRecord?.salaryMonth}</span> · Final Pay:{' '}
            <span className="font-semibold">{formatInr(payTargetRecord?.netSalary)}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Payment Method</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...payForm.register('paymentMethod')}>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div><Label>Payment Date</Label><Input type="date" {...payForm.register('paidAt')} /></div>
          </div>
          <div>
            <Label>Pay From Cash / Bank Account</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...payForm.register('accountId')}>
              <option value="">Track without Cashbook debit</option>
              {(accounts || []).map((acc) => (
                <option key={acc._id} value={acc._id}>
                  {acc.name} ({acc.accountType}) — {formatInr(acc.currentBalance)}
                </option>
              ))}
            </select>
          </div>
          <div><Label>Notes (optional)</Label><Input {...payForm.register('notes')} placeholder="NEFT ref / remarks" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayTargetRecord(null)}>Cancel</Button>
            <Button type="submit" loading={payForm.formState.isSubmitting}>Confirm Salary Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
