import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  AlertTriangle,
  Users,
  TrendingUp,
  GraduationCap,
  RefreshCw,
  ArrowRight,
  CreditCard,
  Layers,
  FileText
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiClient, getErrorMessage } from '../../services/apiClient.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton
} from '../../components/common/ui.jsx';

function formatCurrency(val) {
  return `INR ${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

function PlatformStatCard({ title, value, subtitle, icon: Icon, accent = 'default', to }) {
  const accentMap = {
    default: 'bg-muted/60 text-foreground',
    blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400'
  };

  const inner = (
    <Card className={to ? 'transition-colors hover:border-primary/40 hover:bg-muted/20' : ''}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground">{title}</p>
            <p className="mt-1.5 truncate text-2xl font-semibold tracking-tight">{value}</p>
            {subtitle && <p className="mt-1 truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {Icon && (
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accentMap[accent] || accentMap.default}`}>
              <Icon className="h-4 w-4" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function PlatformDashboardPage() {
  const { data: stats, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['platform-dashboard-stats'],
    queryFn: async () => (await apiClient.get('/platform/dashboard/stats')).data.data
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <h2 className="text-sm font-semibold text-destructive">Failed to load platform analytics</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {getErrorMessage(error, 'Unable to fetch dashboard statistics. Please try again.')}
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const chartData = [
    { name: 'Active', count: stats?.activeSchools || 0, fill: '#10b981' },
    { name: 'Trial', count: stats?.trialSchools || 0, fill: '#3b82f6' },
    { name: 'Suspended', count: stats?.suspendedSchools || 0, fill: '#f43f5e' }
  ];

  const hasAlerts = (stats?.expiringSubscriptions ?? 0) > 0 || (stats?.suspendedSchools ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Platform Overview</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Live SaaS metrics across all registered schools, subscriptions, and revenue.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/platform/schools"
            className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted/60"
          >
            <Building2 className="h-3.5 w-3.5 text-primary" /> Schools
          </Link>
          <Link
            to="/platform/subscriptions"
            className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted/60"
          >
            <CreditCard className="h-3.5 w-3.5 text-primary" /> Subscriptions
          </Link>
          <Link
            to="/platform/plans"
            className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted/60"
          >
            <Layers className="h-3.5 w-3.5 text-primary" /> Plans
          </Link>
          <Link
            to="/platform/audit-logs"
            className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted/60"
          >
            <FileText className="h-3.5 w-3.5 text-primary" /> Audit Logs
          </Link>
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {hasAlerts && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Platform Attention Needed
          </div>
          <div className="flex flex-wrap gap-2">
            {(stats?.expiringSubscriptions ?? 0) > 0 && (
              <Link
                to="/platform/subscriptions"
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted/50"
              >
                <span>{stats.expiringSubscriptions} subscription(s) expiring within 7 days</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
              </Link>
            )}
            {(stats?.suspendedSchools ?? 0) > 0 && (
              <Link
                to="/platform/schools"
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted/50"
              >
                <span>{stats.suspendedSchools} suspended or deactivated school(s)</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <PlatformStatCard
          title="Registered Schools"
          value={stats?.totalSchools ?? 0}
          subtitle={`${stats?.activeSchools ?? 0} active · ${stats?.trialSchools ?? 0} trial · ${stats?.suspendedSchools ?? 0} suspended`}
          icon={Building2}
          accent="blue"
          to="/platform/schools"
        />
        <PlatformStatCard
          title="Active Subscriptions"
          value={stats?.activeSubscriptions ?? 0}
          subtitle={`${stats?.expiringSubscriptions ?? 0} expiring within 7 days`}
          icon={CheckCircle2}
          accent="emerald"
          to="/platform/subscriptions"
        />
        <PlatformStatCard
          title="Monthly Recurring Revenue"
          value={formatCurrency(stats?.monthlyRecurringRevenue)}
          subtitle={`Total collected: ${formatCurrency(stats?.totalPlatformRevenue)}`}
          icon={TrendingUp}
          accent="emerald"
          to="/platform/subscriptions"
        />
        <PlatformStatCard
          title="Students Across Schools"
          value={(stats?.totalStudents ?? 0).toLocaleString('en-IN')}
          subtitle="Active enrolled students platform-wide"
          icon={GraduationCap}
          accent="violet"
        />
        <PlatformStatCard
          title="Teachers Across Schools"
          value={(stats?.totalTeachers ?? 0).toLocaleString('en-IN')}
          subtitle="Active teaching staff platform-wide"
          icon={Users}
          accent="blue"
        />
        <PlatformStatCard
          title="Platform Users"
          value={(stats?.totalUsers ?? 0).toLocaleString('en-IN')}
          subtitle="Total authenticated SaaS user accounts"
          icon={stats?.suspendedSchools ? AlertTriangle : Users}
          accent={stats?.suspendedSchools ? 'amber' : 'default'}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>School Status Distribution</CardTitle>
            <CardDescription>Current tenant lifecycle breakdown</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" className="text-xs" />
                <YAxis allowDecimals={false} className="text-xs" />
                <Tooltip />
                <Bar dataKey="count" name="Schools" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Recently Onboarded Schools</CardTitle>
              <CardDescription>Latest tenant registrations</CardDescription>
            </div>
            <Link to="/platform/schools" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3">
            {(stats?.recentTenants || []).length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No schools registered yet.</p>
            ) : (
              stats.recentTenants.map((tenant) => (
                <div key={tenant._id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{tenant.name}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {tenant.subdomain}.yourschoolerp.com
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge
                      variant={
                        tenant.status === 'active'
                          ? 'success'
                          : tenant.status === 'trial'
                          ? 'default'
                          : 'destructive'
                      }
                    >
                      {tenant.status}
                    </Badge>
                    {tenant.createdAt && (
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(tenant.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
