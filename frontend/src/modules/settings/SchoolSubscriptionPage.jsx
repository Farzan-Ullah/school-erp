import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  HardDrive,
  Layers,
  Receipt,
  ShieldCheck,
  Users
} from 'lucide-react';
import { apiClient } from '../../services/apiClient.js';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton
} from '../../components/common/ui.jsx';

function formatBytes(bytes = 0) {
  if (!bytes) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getPercent(used = 0, max = 0) {
  if (!max || max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

function formatDate(dateVal) {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleDateString();
}

function statusVariant(status) {
  if (status === 'active') return 'success';
  if (status === 'trialing' || status === 'trial') return 'default';
  return 'destructive';
}

function UsageBar({ label, icon: Icon, usedLabel, limitLabel, percent }) {
  const highUsage = percent >= 85;
  return (
    <Card>
      <CardContent className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Icon className="h-4 w-4 text-primary" />
            {label}
          </span>
          <span className="text-xs font-semibold">{percent}%</span>
        </div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-semibold">{usedLabel}</span>
          <span className="text-xs text-muted-foreground">of {limitLabel}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full transition-all ${highUsage ? 'bg-destructive' : 'bg-primary'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </CardContent>
    </Card>
  );
}

export function SchoolSubscriptionPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['school-subscription'],
    queryFn: async () => (await apiClient.get('/school/subscription')).data.data
  });

  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (isError || !data) {
    return (
      <EmptyState
        icon={CreditCard}
        title="Subscription details unavailable"
        description="Unable to load your school's subscription status right now."
      />
    );
  }

  const { school, subscription, plan, limits, usage, subscriptionHistory = [], payments = [] } = data;
  const studentPct = getPercent(usage?.students, limits?.maxStudents);
  const staffPct = getPercent(usage?.staff, limits?.maxStaff);
  const storagePct = getPercent(usage?.storageBytes, limits?.maxStorageBytes);
  const modules = plan?.enabledModules || [];
  const featureEntries = Object.entries(plan?.featureFlags || {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Subscription &amp; Plan</h1>
          <p className="text-xs text-muted-foreground">
            Track active SaaS plan, renewal dates, resource limits, and invoices for{' '}
            <span className="font-mono font-medium">{school?.subdomain}.yourschoolerp.com</span>.
          </p>
        </div>
        {subscription && (
          <Badge variant={statusVariant(subscription.status)} className="capitalize">
            {subscription.status.replace('_', ' ')}
          </Badge>
        )}
      </div>

      {(subscription?.isExpiringSoon || subscription?.isExpired || subscription?.status === 'grace_period') && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">
              {subscription.isExpired
                ? 'Subscription period has ended'
                : subscription.status === 'grace_period'
                  ? 'Subscription is in grace period'
                  : `Subscription expires in ${subscription.daysRemaining} day(s)`}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              Please contact your SaaS platform administrator to renew and avoid service interruption.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" />
                  {plan?.name || 'Standard'} Plan
                </CardTitle>
                <CardDescription>{plan?.description || 'Assigned SaaS school subscription plan.'}</CardDescription>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold">
                  {subscription?.currency || plan?.currency || 'INR'}{' '}
                  {subscription?.amount ?? plan?.monthlyPrice ?? 0}
                </p>
                <p className="text-[11px] capitalize text-muted-foreground">
                  {subscription?.billingCycle || 'monthly'} billing
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 border-t pt-4 text-xs sm:grid-cols-4">
            <div>
              <p className="text-muted-foreground">School Status</p>
              <p className="mt-1 font-semibold capitalize">{school?.status || '—'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Cycle Start</p>
              <p className="mt-1 font-semibold">{formatDate(subscription?.startDate)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Renewal / Expiry</p>
              <p className="mt-1 font-semibold">{formatDate(subscription?.endDate)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Days Remaining</p>
              <p className="mt-1 font-semibold">
                {subscription?.daysRemaining === null || subscription?.daysRemaining === undefined
                  ? '—'
                  : subscription.daysRemaining >= 0
                    ? `${subscription.daysRemaining} days`
                    : `Expired ${Math.abs(subscription.daysRemaining)}d ago`}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-primary" />
              Portal Workspace
            </CardTitle>
            <CardDescription>Tenant identity &amp; trial window</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">School Name</span>
              <span className="font-medium">{school?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subdomain</span>
              <span className="font-mono font-medium">{school?.subdomain}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Portal Users</span>
              <span className="font-semibold">{usage?.activeUsers ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Trial Ends</span>
              <span className="font-medium">{formatDate(subscription?.trialEndsAt)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <UsageBar
          label="Students Quota"
          icon={Users}
          usedLabel={`${usage?.students ?? 0} students`}
          limitLabel={`${limits?.maxStudents ?? 0}`}
          percent={studentPct}
        />
        <UsageBar
          label="Teachers & Staff Quota"
          icon={ShieldCheck}
          usedLabel={`${usage?.staff ?? 0} staff`}
          limitLabel={`${limits?.maxStaff ?? 0}`}
          percent={staffPct}
        />
        <UsageBar
          label="Storage Allowance"
          icon={HardDrive}
          usedLabel={formatBytes(usage?.storageBytes || 0)}
          limitLabel={formatBytes(limits?.maxStorageBytes || 0)}
          percent={storagePct}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Unlocked Modules &amp; Features</CardTitle>
            <CardDescription>Capabilities included in your current plan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {modules.length === 0 ? (
                <p className="text-xs text-muted-foreground">No module restrictions configured.</p>
              ) : (
                modules.map((mod) => (
                  <Badge key={mod} variant="secondary" className="capitalize">
                    <CheckCircle2 className="mr-1 h-3 w-3 text-emerald-600" />
                    {mod.replace(/_/g, ' ')}
                  </Badge>
                ))
              )}
            </div>

            {featureEntries.length > 0 && (
              <div className="grid gap-2 border-t pt-3 sm:grid-cols-2">
                {featureEntries.map(([flag, enabled]) => (
                  <div key={flag} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                    <span className="capitalize text-muted-foreground">
                      {flag.replace(/([A-Z])/g, ' $1').trim()}
                    </span>
                    <Badge variant={enabled ? 'success' : 'secondary'}>{enabled ? 'Enabled' : 'Locked'}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-primary" />
              SaaS Subscription Invoices
            </CardTitle>
            <CardDescription>Recorded platform subscription payments for your school.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {payments.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No SaaS invoices recorded yet. Trial or manual activations appear once billed by the platform.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-y bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Invoice #</th>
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
                        <td className="px-4 py-2.5 text-muted-foreground">{formatDate(p.paidAt || p.createdAt)}</td>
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
      </div>

      {subscriptionHistory.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subscription Cycle History</CardTitle>
            <CardDescription>All plan assignments and renewals linked to this school.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Plan</th>
                    <th className="px-4 py-2.5 font-medium">Billing Cycle</th>
                    <th className="px-4 py-2.5 font-medium">Start</th>
                    <th className="px-4 py-2.5 font-medium">End</th>
                    <th className="px-4 py-2.5 font-medium">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {subscriptionHistory.map((item) => (
                    <tr key={item._id}>
                      <td className="px-4 py-2.5 font-medium">{item.planId?.name || 'Standard'}</td>
                      <td className="px-4 py-2.5 capitalize">{item.billingCycle}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{formatDate(item.startDate)}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{formatDate(item.endDate)}</td>
                      <td className="px-4 py-2.5">
                        {item.currency} {item.amount}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={statusVariant(item.status)} className="capitalize">
                          {String(item.status || '').replace('_', ' ')}
                        </Badge>
                      </td>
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
