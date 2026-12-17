import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useForm, useFieldArray } from 'react-hook-form';
import {
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wallet
} from 'lucide-react';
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

const PAGE_SIZE = 10;

function formatInr(val) {
  return `INR ${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

export function FeesPage() {
  const permissions = useSelector((s) => s.auth.permissions || []);
  const canCollect = permissions.includes('fees:create');
  const canManage = permissions.includes('fees:manage');
  const canRefund = permissions.includes('fees:approve');

  const [tab, setTab] = useState('collect');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [lastReceipt, setLastReceipt] = useState(null);

  // Receipts filters & pagination (server-side)
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptStatus, setReceiptStatus] = useState('');
  const [receiptPage, setReceiptPage] = useState(1);

  // Overdue & Structures pagination (client-side)
  const [overdueSearch, setOverdueSearch] = useState('');
  const [overdueClassFilter, setOverdueClassFilter] = useState('');
  const [overduePage, setOverduePage] = useState(1);
  const [structPage, setStructPage] = useState(1);

  // Modals
  const [catModal, setCatModal] = useState(false);
  const [structModal, setStructModal] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [refundTarget, setRefundTarget] = useState(null);

  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: reportSummary } = useQuery({
    queryKey: ['fee-reports-summary'],
    queryFn: async () => (await apiClient.get('/fees/reports')).data.data
  });
  const { data: studentsResp } = useQuery({
    queryKey: ['students-for-fees', studentSearch, studentClassFilter],
    queryFn: async () =>
      (
        await apiClient.get('/students', {
          params: {
            limit: 100,
            status: 'active',
            search: studentSearch || undefined,
            classId: studentClassFilter || undefined
          }
        })
      ).data
  });
  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });
  const { data: classes } = useQuery({
    queryKey: ['school-classes'],
    queryFn: async () => (await apiClient.get('/classes')).data.data
  });
  const { data: accounts } = useQuery({
    queryKey: ['school-accounts'],
    queryFn: async () => (await apiClient.get('/accounts')).data.data
  });
  const { data: categories } = useQuery({
    queryKey: ['fee-categories'],
    queryFn: async () => (await apiClient.get('/fees/categories')).data.data
  });
  const { data: structures } = useQuery({
    queryKey: ['fee-structures'],
    queryFn: async () => (await apiClient.get('/fees/structures')).data.data
  });

  const { data: studentDues, isLoading: duesLoading } = useQuery({
    queryKey: ['student-fee-dues', selectedStudentId],
    queryFn: async () =>
      (await apiClient.get('/fees/dues', { params: { studentId: selectedStudentId } })).data.data,
    enabled: Boolean(selectedStudentId)
  });

  const { data: receiptsResp, isLoading: receiptsLoading } = useQuery({
    queryKey: ['fee-receipts', receiptPage, receiptSearch, receiptStatus],
    queryFn: async () =>
      (
        await apiClient.get('/fees/receipts', {
          params: {
            page: receiptPage,
            limit: PAGE_SIZE,
            search: receiptSearch || undefined,
            status: receiptStatus || undefined
          }
        })
      ).data,
    enabled: tab === 'receipts'
  });

  const { data: defaulters, isLoading: defaultersLoading } = useQuery({
    queryKey: ['fee-defaulters'],
    queryFn: async () => (await apiClient.get('/fees/defaulters')).data.data,
    enabled: tab === 'defaulters'
  });

  const payForm = useForm({ defaultValues: { paymentMethod: 'cash', amount: '', accountId: '' } });
  const catForm = useForm({ defaultValues: { type: 'tuition' } });
  const structForm = useForm({
    defaultValues: {
      frequency: 'monthly',
      assignToClass: true,
      items: [{ feeCategoryId: '', title: '', amount: '', dueDate: '' }]
    }
  });
  const { fields: structItems, append: appendStructItem, remove: removeStructItem } = useFieldArray({
    control: structForm.control,
    name: 'items'
  });
  const assignForm = useForm({ defaultValues: { discountAmount: 0 } });
  const refundForm = useForm({ defaultValues: { refundMethod: 'cash', reason: '' } });

  const students = useMemo(() => studentsResp?.data || [], [studentsResp]);
  const defaultAccountId = useMemo(() => {
    const def = (accounts || []).find((a) => a.isDefault) || (accounts || [])[0];
    return def?._id || '';
  }, [accounts]);

  useEffect(() => {
    if (defaultAccountId && !payForm.getValues('accountId')) {
      payForm.setValue('accountId', defaultAccountId);
    }
  }, [defaultAccountId, payForm]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentClassFilter && (s.currentClassId?._id || s.currentClassId) !== studentClassFilter) {
        return false;
      }
      if (!q) return true;
      const fullName = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
      return fullName.includes(q) || String(s.admissionNumber || '').toLowerCase().includes(q);
    });
  }, [students, studentSearch, studentClassFilter]);

  const selectedStudent = students.find((s) => s._id === selectedStudentId);
  const totalPending = useMemo(
    () => (studentDues || []).reduce((sum, i) => sum + Number(i.balanceAmount || 0), 0),
    [studentDues]
  );

  function invalidateFees() {
    [
      'fee-reports-summary',
      'student-fee-dues',
      'fee-receipts',
      'fee-defaulters',
      'fee-structures',
      'fee-categories',
      'accounts-overview',
      'school-dashboard-overview'
    ].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
  }

  const seedCategoriesMutation = useMutation({
    mutationFn: async () => apiClient.post('/fees/categories/seed-defaults'),
    onSuccess: (res) => {
      invalidateFees();
      toast.success('Fee categories seeded', res.data.message);
    },
    onError: (err) => toast.error('Seed failed', getErrorMessage(err))
  });

  const deleteStructureMutation = useMutation({
    mutationFn: async (id) => apiClient.delete(`/fees/structures/${id}`),
    onSuccess: () => {
      invalidateFees();
      toast.success('Fee plan deleted');
    },
    onError: (err) => toast.error('Cannot delete fee plan', getErrorMessage(err))
  });

  async function onCollectPayment(values) {
    if (!selectedStudent) return;
    try {
      const idempotencyKey = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `pay-${Date.now()}-${Math.random()}`;
      const res = await apiClient.post('/fees/payments', {
        studentId: selectedStudent._id,
        academicSessionId: selectedStudent.currentSessionId?._id || selectedStudent.currentSessionId,
        idempotencyKey,
        amount: Number(values.amount),
        paymentMethod: values.paymentMethod,
        referenceNumber: values.referenceNumber || '',
        accountId: values.accountId,
        remarks: values.remarks || ''
      });
      invalidateFees();
      const issued = res.data.data?.receipt;
      setLastReceipt({
        _id: issued?._id,
        receiptNumber: issued?.receiptNumber,
        amount: Number(values.amount),
        studentName: `${selectedStudent.firstName} ${selectedStudent.lastName || ''}`.trim()
      });
      toast.success('Payment collected', `Receipt ${issued?.receiptNumber} issued.`);
      payForm.reset({
        paymentMethod: values.paymentMethod || 'cash',
        accountId: values.accountId || defaultAccountId,
        amount: '',
        referenceNumber: '',
        remarks: ''
      });
    } catch (err) {
      toast.error('Payment failed', getErrorMessage(err));
    }
  }

  async function onProcessRefund(values) {
    if (!refundTarget) return;
    try {
      await apiClient.post('/fees/refunds', {
        paymentId: refundTarget.paymentId?._id,
        refundMethod: values.refundMethod,
        accountId: values.accountId || undefined,
        reason: values.reason
      });
      invalidateFees();
      toast.success('Fee refund processed');
      refundForm.reset({ refundMethod: 'cash', reason: '' });
      setRefundTarget(null);
    } catch (err) {
      toast.error('Refund failed', getErrorMessage(err));
    }
  }

  async function downloadReceiptPdf(receiptId) {
    try {
      const res = await apiClient.get(`/fees/receipts/${receiptId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      window.open(url, '_blank');
    } catch (err) {
      toast.error('Failed to open receipt', getErrorMessage(err));
    }
  }

  async function onCreateCategory(values) {
    try {
      await apiClient.post('/fees/categories', values);
      invalidateFees();
      toast.success('Fee category added');
      catForm.reset({ type: 'tuition' });
      setCatModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  function openStructureModal() {
    const activeSess = (sessions || []).find((s) => s.isCurrent) || sessions?.[0];
    structForm.reset({
      academicSessionId: activeSess?._id || '',
      classId: classes?.[0]?._id || '',
      name: '',
      frequency: 'monthly',
      assignToClass: true,
      items: [
        {
          feeCategoryId: categories?.[0]?._id || '',
          title: '',
          amount: '',
          dueDate: new Date().toISOString().slice(0, 10)
        }
      ]
    });
    setStructModal(true);
  }

  async function onCreateStructure(values) {
    try {
      const res = await apiClient.post('/fees/structures', {
        academicSessionId: values.academicSessionId,
        classId: values.classId,
        name: values.name,
        frequency: values.frequency,
        assignToClass: Boolean(values.assignToClass),
        items: (values.items || []).map((item) => ({
          feeCategoryId: item.feeCategoryId,
          title: item.title,
          amount: Number(item.amount),
          dueDate: item.dueDate
        }))
      });
      invalidateFees();
      toast.success('Fee plan saved', res.data.message);
      setStructModal(false);
    } catch (err) {
      toast.error('Failed', getErrorMessage(err));
    }
  }

  function openAssignModal(structure = null) {
    assignForm.reset({
      feeStructureId: structure?._id || structures?.[0]?._id || '',
      classId: structure?.classId?._id || structure?.classId || classes?.[0]?._id || '',
      discountAmount: 0,
      concessionReason: ''
    });
    setAssignModal(true);
  }

  async function onAssignStructure(values) {
    try {
      const res = await apiClient.post('/fees/assignments', {
        feeStructureId: values.feeStructureId,
        classId: values.classId,
        discountAmount: Number(values.discountAmount || 0),
        concessionReason: values.concessionReason || ''
      });
      invalidateFees();
      toast.success('Fees assigned', res.data.message);
      setAssignModal(false);
    } catch (err) {
      toast.error('Assignment failed', getErrorMessage(err));
    }
  }

  function jumpToCollectStudent(stuId, admissionNo = '') {
    setStudentClassFilter('');
    setStudentSearch(admissionNo || '');
    setSelectedStudentId(stuId);
    setLastReceipt(null);
    setTab('collect');
  }

  // Receipts pagination data
  const receipts = receiptsResp?.data || [];
  const receiptsMeta = receiptsResp?.meta || { page: 1, totalPages: 1, total: receipts.length, limit: PAGE_SIZE };

  // Overdue students filter & pagination
  const filteredOverdue = useMemo(() => {
    const q = overdueSearch.trim().toLowerCase();
    return (defaulters || []).filter((d) => {
      if (overdueClassFilter && d.className !== overdueClassFilter) return false;
      if (!q) return true;
      return (
        String(d.name || '').toLowerCase().includes(q) ||
        String(d.admissionNumber || '').toLowerCase().includes(q)
      );
    });
  }, [defaulters, overdueSearch, overdueClassFilter]);

  const overdueTotalPages = Math.max(1, Math.ceil(filteredOverdue.length / PAGE_SIZE));
  const safeOverduePage = Math.min(overduePage, overdueTotalPages);
  const pagedOverdue = filteredOverdue.slice(
    (safeOverduePage - 1) * PAGE_SIZE,
    safeOverduePage * PAGE_SIZE
  );

  // Fee plans pagination
  const allStructures = structures || [];
  const structTotalPages = Math.max(1, Math.ceil(allStructures.length / PAGE_SIZE));
  const safeStructPage = Math.min(structPage, structTotalPages);
  const pagedStructures = allStructures.slice((safeStructPage - 1) * PAGE_SIZE, safeStructPage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Fees &amp; Receipts</h1>
          <p className="text-xs text-muted-foreground">
            Simple fee collection, instant PDF receipts, overdue tracking, and class fee plans.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && (
            <Button variant="outline" onClick={openStructureModal}>
              <Plus className="h-4 w-4" />
              New Fee Plan
            </Button>
          )}
          {canManage && (
            <Button variant="outline" onClick={() => openAssignModal()}>
              Assign to Class
            </Button>
          )}
          <Button onClick={() => setTab('collect')}>
            <IndianRupee className="h-4 w-4" />
            Collect Fee
          </Button>
        </div>
      </div>

      {/* 4 Clear Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Fees Collected"
          value={formatInr(reportSummary?.totalCollected)}
          subtitle="Completed payments received"
          icon={CheckCircle2}
        />
        <KpiCard
          title="Pending Fee Balance"
          value={formatInr(reportSummary?.totalOutstanding)}
          subtitle="Awaiting collection across students"
          icon={Wallet}
        />
        <KpiCard
          title="Overdue Students"
          value={reportSummary?.overdueStudentsCount ?? 0}
          subtitle="Click Overdue tab to follow up"
          icon={AlertTriangle}
        />
        <KpiCard
          title="Receipts Issued"
          value={reportSummary?.validReceiptsCount ?? 0}
          subtitle={`Refunded: ${formatInr(reportSummary?.totalRefunded)}`}
          icon={Receipt}
        />
      </div>

      {/* Simplified Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2">
        {[
          { key: 'collect', label: '1. Collect Fee' },
          { key: 'receipts', label: '2. Receipts & Refunds' },
          { key: 'defaulters', label: '3. Overdue Students' },
          { key: 'structures', label: '4. Fee Plans & Setup' }
        ].map((t) => (
          <Button
            key={t.key}
            size="sm"
            variant={tab === t.key ? 'default' : 'ghost'}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: COLLECT FEE */}
      {tab === 'collect' && (
        <div className="space-y-4">
          {lastReceipt && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Payment of <strong>{formatInr(lastReceipt.amount)}</strong> received for{' '}
                  <strong>{lastReceipt.studentName}</strong> · Receipt{' '}
                  <strong className="font-mono">{lastReceipt.receiptNumber}</strong>
                </span>
              </div>
              {lastReceipt._id && (
                <Button size="sm" variant="outline" onClick={() => downloadReceiptPdf(lastReceipt._id)}>
                  <Receipt className="h-3.5 w-3.5" />
                  Print / Download PDF
                </Button>
              )}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Student Picker + Pending Installments */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Step 1: Choose Student &amp; Review Dues</CardTitle>
                <CardDescription>Search by name or admission number, then review pending fees</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div className="relative sm:col-span-2">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Type student name or admission no..."
                      className="pl-8"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Filter students by class"
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={studentClassFilter}
                    onChange={(e) => setStudentClassFilter(e.target.value)}
                  >
                    <option value="">All Classes</option>
                    {(classes || []).map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label>Select Student ({filteredStudents.length} matching)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={selectedStudentId}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setLastReceipt(null);
                    }}
                  >
                    <option value="">Choose a student...</option>
                    {filteredStudents.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.admissionNumber} — {s.firstName} {s.lastName} ({s.currentClassId?.name}
                        {s.currentSectionId?.name ? ` - ${s.currentSectionId.name}` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedStudent && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3.5 py-2.5 text-xs">
                    <div>
                      <span className="font-semibold">
                        {selectedStudent.firstName} {selectedStudent.lastName}
                      </span>{' '}
                      · <span className="font-mono">{selectedStudent.admissionNumber}</span> ·{' '}
                      <span>
                        {selectedStudent.currentClassId?.name} - {selectedStudent.currentSectionId?.name}
                      </span>
                    </div>
                    <Link
                      to={`/students/${selectedStudent._id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      Open Profile →
                    </Link>
                  </div>
                )}

                {selectedStudentId &&
                  (duesLoading ? (
                    <Skeleton className="h-40 w-full" />
                  ) : !(studentDues || []).length ? (
                    <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                      All assigned fees are cleared for this student.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b bg-muted/40 text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2.5">Fee Item</th>
                            <th className="px-3 py-2.5">Due Date</th>
                            <th className="px-3 py-2.5 text-right">Balance</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5 text-right">Quick Fill</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {studentDues.map((inst) => {
                            const isOverdue = new Date(inst.dueDate) < new Date() && inst.balanceAmount > 0;
                            return (
                              <tr key={inst._id} className="hover:bg-muted/20">
                                <td className="px-3 py-2.5">
                                  <p className="font-medium">{inst.title}</p>
                                  <p className="text-[11px] text-muted-foreground">{inst.feeCategoryId?.name}</p>
                                </td>
                                <td className={`px-3 py-2.5 ${isOverdue ? 'font-medium text-destructive' : ''}`}>
                                  {new Date(inst.dueDate).toLocaleDateString('en-IN')}
                                </td>
                                <td className="px-3 py-2.5 text-right font-semibold">
                                  {formatInr(inst.balanceAmount)}
                                </td>
                                <td className="px-3 py-2.5">
                                  <Badge variant={isOverdue ? 'destructive' : 'secondary'} className="capitalize">
                                    {isOverdue ? 'overdue' : inst.status}
                                  </Badge>
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => payForm.setValue('amount', String(inst.balanceAmount))}
                                  >
                                    Fill
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
              </CardContent>
            </Card>

            {/* Right: Simplified Payment Box */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <IndianRupee className="h-4 w-4 text-primary" />
                  Step 2: Record Payment
                </CardTitle>
                <CardDescription>Auto-allocates to oldest pending installments first</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={payForm.handleSubmit(onCollectPayment)} className="space-y-3.5">
                  <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3 text-xs">
                    <span className="text-muted-foreground">Total Pending Balance</span>
                    <strong className="text-base">{formatInr(totalPending)}</strong>
                  </div>

                  {totalPending > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => payForm.setValue('amount', String(totalPending))}
                      >
                        Pay Full Due ({formatInr(totalPending)})
                      </Button>
                      {(studentDues || [])[0] && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            payForm.setValue('amount', String(studentDues[0].balanceAmount))
                          }
                        >
                          Next Installment ({formatInr(studentDues[0].balanceAmount)})
                        </Button>
                      )}
                    </div>
                  )}

                  <div>
                    <Label>Amount Receiving *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      {...payForm.register('amount', { required: true })}
                      placeholder="0.00"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Deposit Account *</Label>
                      <select
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        {...payForm.register('accountId', { required: true })}
                      >
                        <option value="">Select account</option>
                        {(accounts || []).map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.name} ({a.accountType})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Payment Method</Label>
                      <select
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        {...payForm.register('paymentMethod')}
                      >
                        <option value="cash">Cash</option>
                        <option value="upi">UPI</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="cheque">Cheque</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Reference No (Optional)</Label>
                      <Input {...payForm.register('referenceNumber')} placeholder="UTR / Cheque #" />
                    </div>
                    <div>
                      <Label>Note (Optional)</Label>
                      <Input {...payForm.register('remarks')} placeholder="Paid by parent" />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canCollect || !selectedStudentId || totalPending <= 0}
                    loading={payForm.formState.isSubmitting}
                  >
                    Collect Payment &amp; Issue Receipt
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: RECEIPTS & REFUNDS */}
      {tab === 'receipts' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search receipt no or student..."
                className="pl-8"
                value={receiptSearch}
                onChange={(e) => {
                  setReceiptSearch(e.target.value);
                  setReceiptPage(1);
                }}
              />
            </div>
            <select
              aria-label="Filter receipts by status"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={receiptStatus}
              onChange={(e) => {
                setReceiptStatus(e.target.value);
                setReceiptPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="valid">Valid</option>
              <option value="cancelled">Refunded / Cancelled</option>
            </select>
          </div>

          <Card>
            <CardContent className="p-0">
              {receiptsLoading ? (
                <div className="p-4"><Skeleton className="h-48 w-full" /></div>
              ) : receipts.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No fee receipts found.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Receipt No</th>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3">Date &amp; Method</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {receipts.map((r) => (
                          <tr key={r._id} className="hover:bg-muted/20">
                            <td className="px-4 py-3 font-mono text-xs">{r.receiptNumber}</td>
                            <td className="px-4 py-3 text-xs">
                              <p className="font-medium">
                                {r.studentId?.firstName} {r.studentId?.lastName}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {r.studentId?.admissionNumber}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {r.issuedAt ? new Date(r.issuedAt).toLocaleDateString('en-IN') : '—'} ·{' '}
                              <span className="uppercase">{r.paymentId?.paymentMethod || 'cash'}</span>
                            </td>
                            <td className="px-4 py-3 text-right text-xs font-semibold">
                              {formatInr(r.paymentId?.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={r.status === 'valid' ? 'success' : 'destructive'} className="capitalize">
                                {r.status === 'valid' ? 'Issued' : 'Refunded'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button size="sm" variant="outline" onClick={() => downloadReceiptPdf(r._id)}>
                                  <Receipt className="h-3.5 w-3.5" /> PDF
                                </Button>
                                {r.status === 'valid' && canRefund && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      refundForm.reset({
                                        refundMethod: r.paymentId?.paymentMethod || 'cash',
                                        accountId: defaultAccountId,
                                        reason: ''
                                      });
                                      setRefundTarget(r);
                                    }}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Refund
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={receiptsMeta.page || receiptPage}
                    totalPages={receiptsMeta.totalPages || 1}
                    totalItems={receiptsMeta.total ?? receipts.length}
                    pageSize={receiptsMeta.limit || PAGE_SIZE}
                    onPageChange={setReceiptPage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: OVERDUE STUDENTS */}
      {tab === 'defaulters' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search student or admission no..."
                className="pl-8"
                value={overdueSearch}
                onChange={(e) => {
                  setOverdueSearch(e.target.value);
                  setOverduePage(1);
                }}
              />
            </div>
            <select
              aria-label="Filter overdue by class"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={overdueClassFilter}
              onChange={(e) => {
                setOverdueClassFilter(e.target.value);
                setOverduePage(1);
              }}
            >
              <option value="">All Classes</option>
              {(classes || []).map((c) => (
                <option key={c._id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <Card>
            <CardContent className="p-0">
              {defaultersLoading ? (
                <div className="p-4"><Skeleton className="h-48 w-full" /></div>
              ) : pagedOverdue.length === 0 ? (
                <p className="p-8 text-center text-xs text-muted-foreground">No overdue student balances found.</p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Adm No</th>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3">Class</th>
                          <th className="px-4 py-3">Overdue Items</th>
                          <th className="px-4 py-3">Since</th>
                          <th className="px-4 py-3 text-right">Total Due</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {pagedOverdue.map((d) => (
                          <tr key={d.studentId} className="hover:bg-muted/20">
                            <td className="px-4 py-3 font-mono text-xs">{d.admissionNumber}</td>
                            <td className="px-4 py-3 font-medium">{d.name}</td>
                            <td className="px-4 py-3 text-xs">
                              {d.className || '—'}{d.sectionName ? ` - ${d.sectionName}` : ''}
                            </td>
                            <td className="px-4 py-3 text-xs">{d.overdueInstallments}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {d.earliestDueDate ? new Date(d.earliestDueDate).toLocaleDateString('en-IN') : '—'}
                            </td>
                            <td className="px-4 py-3 text-right text-xs font-semibold text-destructive">
                              {formatInr(d.totalDue)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => jumpToCollectStudent(d.studentId, d.admissionNumber)}
                              >
                                Collect Fee
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={safeOverduePage}
                    totalPages={overdueTotalPages}
                    totalItems={filteredOverdue.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setOverduePage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: FEE PLANS & SETUP */}
      {tab === 'structures' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">
              Configure fee categories once, create a class fee plan, and assign it to students in one step.
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => seedCategoriesMutation.mutate()}
                  loading={seedCategoriesMutation.isPending}
                >
                  <Sparkles className="h-3.5 w-3.5" />Seed Categories
                </Button>
                <Button size="sm" variant="outline" onClick={() => setCatModal(true)}>
                  <Plus className="h-3.5 w-3.5" />Add Category
                </Button>
                <Button size="sm" onClick={openStructureModal}>
                  <Plus className="h-3.5 w-3.5" />New Fee Plan
                </Button>
              </div>
            )}
          </div>

          {/* Active Categories Pill Bar */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Fee Categories ({(categories || []).length})</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {(categories || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No fee categories yet. Click Seed Categories to initialize Tuition, Admission, Exam &amp; Transport fees.
                </p>
              ) : (
                categories.map((cat) => (
                  <Badge key={cat._id} variant="secondary" className="gap-1.5 py-1">
                    <span>{cat.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">({cat.code})</span>
                  </Badge>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Class Fee Plans ({allStructures.length})</CardTitle>
              <CardDescription>Click Assign to apply a plan to active students in that class</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {pagedStructures.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title="No fee plans created yet"
                    description="Create a fee plan for a class to start generating student fee installments."
                    action={canManage && <Button size="sm" onClick={openStructureModal}>Create Fee Plan</Button>}
                  />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Plan Name</th>
                          <th className="px-4 py-3">Class &amp; Session</th>
                          <th className="px-4 py-3">Frequency</th>
                          <th className="px-4 py-3">Items</th>
                          <th className="px-4 py-3 text-right">Total Amount</th>
                          {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {pagedStructures.map((s) => (
                          <tr key={s._id} className="hover:bg-muted/20">
                            <td className="px-4 py-3 font-medium">{s.name}</td>
                            <td className="px-4 py-3 text-xs">
                              {s.classId?.name || '—'} · {s.academicSessionId?.name || ''}
                            </td>
                            <td className="px-4 py-3 text-xs capitalize">{s.frequency?.replace('_', ' ')}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {(s.items || []).map((it) => it.title).join(', ') || `${s.items?.length || 0} item(s)`}
                            </td>
                            <td className="px-4 py-3 text-right text-xs font-semibold">{formatInr(s.totalAmount)}</td>
                            {canManage && (
                              <td className="px-4 py-3 text-right">
                                <div className="flex justify-end gap-1.5">
                                  <Button size="sm" variant="outline" onClick={() => openAssignModal(s)}>
                                    Assign
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-destructive"
                                    onClick={() => deleteStructureMutation.mutate(s._id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={safeStructPage}
                    totalPages={structTotalPages}
                    totalItems={allStructures.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setStructPage}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create Fee Category Modal */}
      <Modal open={catModal} onClose={() => setCatModal(false)} title="Add Fee Category">
        <form onSubmit={catForm.handleSubmit(onCreateCategory)} className="space-y-3">
          <div><Label>Category Name *</Label><Input {...catForm.register('name', { required: true })} placeholder="Tuition Fee" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Code *</Label><Input {...catForm.register('code', { required: true })} placeholder="TUIT" /></div>
            <div>
              <Label>Type</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...catForm.register('type')}>
                <option value="tuition">Tuition</option>
                <option value="admission">Admission</option>
                <option value="annual">Annual</option>
                <option value="exam">Examination</option>
                <option value="transport">Transport</option>
                <option value="activity">Activity</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCatModal(false)}>Cancel</Button>
            <Button type="submit" loading={catForm.formState.isSubmitting}>Save Category</Button>
          </div>
        </form>
      </Modal>

      {/* Create Fee Plan Modal (supports multiple items + optional instant assignment) */}
      <Modal open={structModal} onClose={() => setStructModal(false)} title="Create Class Fee Plan" maxWidth="max-w-2xl">
        <form onSubmit={structForm.handleSubmit(onCreateStructure)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Academic Session *</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...structForm.register('academicSessionId', { required: true })}>
                {(sessions || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Class *</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...structForm.register('classId', { required: true })}>
                {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Fee Plan Name *</Label>
              <Input {...structForm.register('name', { required: true })} placeholder="Term 1 Tuition Plan" />
            </div>
            <div>
              <Label>Billing Frequency</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...structForm.register('frequency')}>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
                <option value="one_time">One Time</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between">
              <Label className="mb-0">Installment Line Items</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  appendStructItem({
                    feeCategoryId: categories?.[0]?._id || '',
                    title: '',
                    amount: '',
                    dueDate: new Date().toISOString().slice(0, 10)
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Line Item
              </Button>
            </div>
            {structItems.map((field, index) => (
              <div key={field.id} className="grid gap-2 rounded-md border p-2.5 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    {...structForm.register(`items.${index}.feeCategoryId`, { required: true })}
                  >
                    {(categories || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <Input
                    placeholder="Title (e.g. April Tuition)"
                    {...structForm.register(`items.${index}.title`, { required: true })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    placeholder="Amount"
                    {...structForm.register(`items.${index}.amount`, { required: true })}
                  />
                </div>
                <div className="flex gap-1 sm:col-span-3">
                  <Input type="date" {...structForm.register(`items.${index}.dueDate`, { required: true })} />
                  {structItems.length > 1 && (
                    <Button type="button" size="icon" variant="ghost" onClick={() => removeStructItem(index)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" {...structForm.register('assignToClass')} />
            Assign this plan immediately to all active students in the selected class
          </label>

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => setStructModal(false)}>Cancel</Button>
            <Button type="submit" loading={structForm.formState.isSubmitting}>Save Fee Plan</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Fee Plan Modal */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Assign Fee Plan to Class">
        <form onSubmit={assignForm.handleSubmit(onAssignStructure)} className="space-y-3">
          <div>
            <Label>Fee Plan *</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('feeStructureId', { required: true })}>
              {(structures || []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.classId?.name} · {formatInr(s.totalAmount)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Class *</Label>
            <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...assignForm.register('classId', { required: true })}>
              {(classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Discount / Concession (Optional)</Label><Input type="number" {...assignForm.register('discountAmount')} /></div>
            <div><Label>Concession Reason</Label><Input {...assignForm.register('concessionReason')} placeholder="Sibling discount" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAssignModal(false)}>Cancel</Button>
            <Button type="submit" loading={assignForm.formState.isSubmitting}>Assign Fees</Button>
          </div>
        </form>
      </Modal>

      {/* Refund Confirmation Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Refund Receipt ${refundTarget?.receiptNumber || ''}`}
      >
        <form onSubmit={refundForm.handleSubmit(onProcessRefund)} className="space-y-3">
          <div className="rounded-lg bg-muted/50 p-3 text-xs">
            Refunding <strong>{formatInr(refundTarget?.paymentId?.amount)}</strong> for{' '}
            <strong>
              {refundTarget?.studentId?.firstName} {refundTarget?.studentId?.lastName}
            </strong>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Refund Method</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...refundForm.register('refundMethod')}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <Label>Debit Account (Optional)</Label>
              <select className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" {...refundForm.register('accountId')}>
                <option value="">Auto / None</option>
                {(accounts || []).map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label>Refund Reason *</Label>
            <Input {...refundForm.register('reason', { required: true, minLength: 3 })} placeholder="Duplicate payment / withdrawal" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit" variant="destructive" loading={refundForm.formState.isSubmitting}>
              Confirm Refund
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
