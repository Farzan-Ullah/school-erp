import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Receipt, RefreshCw, Repeat, Search, XCircle } from 'lucide-react';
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
  Input,
  Label,
  Modal,
  Skeleton
} from '../../components/common/ui.jsx';

export function PlatformSubscriptionsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [paymentModalSub, setPaymentModalSub] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('manual');
  const [transactionRef, setTransactionRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  const [changePlanSub, setChangePlanSub] = useState(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState('standard');
  const [selectedCycle, setSelectedCycle] = useState('monthly');

  const { data, isLoading } = useQuery({
    queryKey: ['platform-subscriptions', statusFilter],
    queryFn: async () =>
      (await apiClient.get('/platform/subscriptions', { params: { status: statusFilter || undefined } })).data.data
  });

  const { data: plans } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: async () => (await apiClient.get('/platform/plans')).data.data
  });

  const { data: payments, isLoading: paymentsLoading } = useQuery({
    queryKey: ['platform-payments'],
    queryFn: async () => (await apiClient.get('/platform/payments')).data.data
  });

  function invalidatePlatformBilling() {
    ['platform-subscriptions', 'platform-tenants', 'platform-payments', 'platform-dashboard-stats'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  }

  const renewMutation = useMutation({
    mutationFn: async ({ tenantId, billingCycle }) =>
      apiClient.post(`/platform/subscriptions/${tenantId}/renew`, billingCycle ? { billingCycle } : {}),
    onSuccess: () => {
      invalidatePlatformBilling();
      toast.success('Subscription renewed');
    },
    onError: (err) => toast.error('Renewal failed', getErrorMessage(err))
  });

  const changePlanMutation = useMutation({
    mutationFn: async ({ tenantId, planCode, billingCycle }) =>
      apiClient.post(`/platform/subscriptions/${tenantId}/change-plan`, { planCode, billingCycle }),
    onSuccess: () => {
      invalidatePlatformBilling();
      toast.success('Subscription plan updated');
      setChangePlanSub(null);
    },
    onError: (err) => toast.error('Plan update failed', getErrorMessage(err))
  });

  const cancelMutation = useMutation({
    mutationFn: async (tenantId) => apiClient.post(`/platform/subscriptions/${tenantId}/cancel`, {}),
    onSuccess: () => {
      invalidatePlatformBilling();
      toast.success('Subscription cancelled');
    },
    onError: (err) => toast.error('Cancel failed', getErrorMessage(err))
  });

  const paymentMutation = useMutation({
    mutationFn: async (payload) => apiClient.post('/platform/payments', payload),
    onSuccess: () => {
      invalidatePlatformBilling();
      toast.success('SaaS payment recorded');
      setPaymentModalSub(null);
      setTransactionRef('');
      setPaymentNotes('');
    },
    onError: (err) => toast.error('Payment recording failed', getErrorMessage(err))
  });

  const filteredSubs = (data || []).filter((sub) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      sub.tenantId?.name?.toLowerCase().includes(q) ||
      sub.tenantId?.subdomain?.toLowerCase().includes(q) ||
      sub.planId?.name?.toLowerCase().includes(q)
    );
  });

  function openPaymentModal(sub) {
    setPaymentModalSub(sub);
    setPaymentAmount(String(sub.amount ?? 0));
    setPaymentMethod('manual');
    setTransactionRef('');
    setPaymentNotes('');
  }

  function openChangePlanModal(sub) {
    setChangePlanSub(sub);
    setSelectedPlanCode(sub.planId?.code || 'standard');
    setSelectedCycle(sub.billingCycle || 'monthly');
  }

  function handleRecordPayment(e) {
    e.preventDefault();
    if (!paymentModalSub?.tenantId?._id) return;
    paymentMutation.mutate({
      tenantId: paymentModalSub.tenantId._id,
      subscriptionId: paymentModalSub._id,
      amount: Number(paymentAmount || 0),
      currency: paymentModalSub.currency || 'INR',
      paymentMethod,
      transactionRef,
      notes: paymentNotes
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Subscriptions &amp; SaaS Billing</h1>
        <p className="text-xs text-muted-foreground">
          Monitor trials, billing cycles, expiries, plan updates, renewals, and SaaS invoices across all schools.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Filter by school or subdomain..."
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="trialing">Trialing</option>
          <option value="grace_period">Grace Period</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">School</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Cycle</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Expires</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredSubs.map((sub) => {
                    const endDate = sub.endDate ? new Date(sub.endDate) : null;
                    const daysLeft = endDate ? Math.ceil((endDate.getTime() - Date.now()) / 86400000) : null;
                    const isMutableActive = ['active', 'trialing', 'grace_period'].includes(sub.status);
                    return (
                      <tr key={sub._id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{sub.tenantId?.name || '—'}</p>
                          <p className="font-mono text-xs text-muted-foreground">{sub.tenantId?.subdomain}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">{sub.planId?.name || '—'}</td>
                        <td className="px-4 py-3 text-xs capitalize">{sub.billingCycle}</td>
                        <td className="px-4 py-3 text-xs">
                          {sub.currency} {sub.amount}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              sub.status === 'active'
                                ? 'success'
                                : sub.status === 'trialing'
                                  ? 'default'
                                  : 'destructive'
                            }
                            className="capitalize"
                          >
                            {String(sub.status || '').replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <p>{endDate ? endDate.toLocaleDateString() : '—'}</p>
                          {daysLeft !== null && (
                            <p className="text-[11px]">
                              {daysLeft >= 0 ? `${daysLeft}d remaining` : `Expired ${Math.abs(daysLeft)}d ago`}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => renewMutation.mutate({ tenantId: sub.tenantId?._id })}
                              loading={renewMutation.isPending}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Renew
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openChangePlanModal(sub)}>
                              <Repeat className="h-3.5 w-3.5" />
                              Cycle
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openPaymentModal(sub)}>
                              <CreditCard className="h-3.5 w-3.5" />
                              Payment
                            </Button>
                            {isMutableActive && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => cancelMutation.mutate(sub.tenantId?._id)}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4 text-primary" />
            Recent SaaS Invoices &amp; Payments
          </CardTitle>
          <CardDescription>Platform subscription billing history separate from school fee collection.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {paymentsLoading ? (
            <div className="p-4">
              <Skeleton className="h-32 w-full" />
            </div>
          ) : !payments?.length ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No SaaS payments recorded yet. Use the Payment button on any subscription row to log an invoice.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Invoice #</th>
                    <th className="px-4 py-2.5 font-medium">School</th>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-4 py-2.5 font-medium">Method</th>
                    <th className="px-4 py-2.5 font-medium">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p._id}>
                      <td className="px-4 py-2.5 font-mono font-medium">{p.invoiceNumber}</td>
                      <td className="px-4 py-2.5">
                        {p.tenantId?.name || '—'}{' '}
                        <span className="font-mono text-muted-foreground">({p.tenantId?.subdomain})</span>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5 capitalize">{String(p.paymentMethod || '').replace('_', ' ')}</td>
                      <td className="px-4 py-2.5 font-medium">
                        {p.currency} {p.amount}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={p.status === 'paid' ? 'success' : 'secondary'}>{p.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(changePlanSub)}
        onClose={() => setChangePlanSub(null)}
        title="Update Plan / Billing Cycle"
        description={changePlanSub?.tenantId?.name || ''}
      >
        <div className="space-y-3">
          <div>
            <Label>Plan</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selectedPlanCode}
              onChange={(e) => setSelectedPlanCode(e.target.value)}
            >
              {(plans || []).map((p) => (
                <option key={p._id} value={p.code}>
                  {p.name} ({p.currency} {p.monthlyPrice}/mo · {p.annualPrice}/yr)
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Billing Cycle</Label>
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selectedCycle}
              onChange={(e) => setSelectedCycle(e.target.value)}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setChangePlanSub(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={changePlanMutation.isPending}
              onClick={() =>
                changePlanMutation.mutate({
                  tenantId: changePlanSub?.tenantId?._id,
                  planCode: selectedPlanCode,
                  billingCycle: selectedCycle
                })
              }
            >
              Save Plan
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(paymentModalSub)}
        onClose={() => setPaymentModalSub(null)}
        title="Record SaaS Subscription Payment"
        description={paymentModalSub?.tenantId?.name || ''}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Amount ({paymentModalSub?.currency || 'INR'})</Label>
              <Input
                type="number"
                min="0"
                required
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
            </div>
            <div>
              <Label>Payment Method</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="manual">Manual</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="gateway">Gateway</option>
              </select>
            </div>
          </div>
          <div>
            <Label>Transaction Reference</Label>
            <Input
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
              placeholder="UTR / Txn ID"
            />
          </div>
          <div>
            <Label>Notes</Label>
            <Input value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="Monthly renewal" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPaymentModalSub(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={paymentMutation.isPending}>
              Record Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function PlatformAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['platform-audit-logs'],
    queryFn: async () => (await apiClient.get('/platform/audit-logs')).data.data
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Platform Audit Logs</h1>
        <p className="text-xs text-muted-foreground">Immutable record of Super Admin and tenant provisioning events.</p>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Time</th>
                    <th className="px-4 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">School</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(data || []).map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{log.action}</td>
                      <td className="px-4 py-3 text-xs">{log.actorId?.email || 'Self-Service'}</td>
                      <td className="px-4 py-3 text-xs">{log.tenantId?.name || 'Platform'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
