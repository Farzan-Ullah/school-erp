import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import {
  Users,
  GraduationCap,
  BookOpen,
  IndianRupee,
  Wallet,
  Package,
  Bus,
  CalendarCheck2,
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  UserPlus,
  BarChart3,
  Clock
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { apiClient } from '../../services/apiClient.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Pagination,
  Skeleton
} from '../../components/common/ui.jsx';

const ACTIVITY_PAGE_SIZE = 5;

function formatCurrency(val) {
  return `INR ${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
}

function formatCompactInr(val) {
  const num = Number(val || 0);
  if (Math.abs(num) >= 100000) return `${(num / 100000).toFixed(1)}L`;
  if (Math.abs(num) >= 1000) return `${(num / 1000).toFixed(0)}k`;
  return String(Math.round(num));
}

function humanizeSlug(str) {
  if (!str) return 'Activity';
  return String(str)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function ProgressBar({ value = 0, colorClass = 'bg-primary' }) {
  const pct = Math.min(100, Math.max(0, Number(value || 0)));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={`h-full rounded-full transition-all ${colorClass}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function StatCard({ title, value, subtitle, icon: Icon, accent = 'default', to, progress, progressLabel }) {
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
        {progress !== undefined && (
          <div className="mt-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{progressLabel || 'Progress'}</span>
              <span className="font-medium text-foreground">{Math.min(100, Math.max(0, Math.round(progress)))}%</span>
            </div>
            <ProgressBar
              value={progress}
              colorClass={
                accent === 'emerald'
                  ? 'bg-emerald-500'
                  : accent === 'amber'
                  ? 'bg-amber-500'
                  : accent === 'rose'
                  ? 'bg-rose-500'
                  : 'bg-primary'
              }
            />
          </div>
        )}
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

export function SchoolDashboardPage() {
  const tenant = useSelector((s) => s.auth.tenant);
  const permissions = useSelector((s) => s.auth.permissions || []);
  const can = (perm) => permissions.includes(perm);
  const canAcademics = can('academics:view');

  const [sessionId, setSessionId] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [activityPage, setActivityPage] = useState(1);

  const { data: sessions } = useQuery({
    queryKey: ['academic-sessions'],
    enabled: canAcademics,
    queryFn: async () => (await apiClient.get('/academic-sessions')).data.data
  });

  const { data: classes } = useQuery({
    queryKey: ['school-classes'],
    enabled: canAcademics,
    queryFn: async () => (await apiClient.get('/classes')).data.data
  });

  const { data: sections } = useQuery({
    queryKey: ['school-sections', classId],
    enabled: canAcademics && Boolean(classId),
    queryFn: async () => (await apiClient.get('/sections', { params: { classId } })).data.data
  });

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['school-dashboard-overview', tenant?.subdomain, sessionId, classId, sectionId],
    queryFn: async () =>
      (
        await apiClient.get('/dashboard/overview', {
          params: {
            sessionId: sessionId || undefined,
            classId: classId || undefined,
            sectionId: sectionId || undefined
          }
        })
      ).data.data
  });

  const activities = useMemo(() => data?.recentActivities || [], [data]);
  const activityTotalPages = Math.max(1, Math.ceil(activities.length / ACTIVITY_PAGE_SIZE));
  const safeActivityPage = Math.min(activityPage, activityTotalPages);
  const visibleActivities = useMemo(() => {
    const start = (safeActivityPage - 1) * ACTIVITY_PAGE_SIZE;
    return activities.slice(start, start + ACTIVITY_PAGE_SIZE);
  }, [activities, safeActivityPage]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  const totalStudents = data?.totalStudents ?? 0;
  const maxStudents = data?.limits?.maxStudents ?? 0;
  const studentCapPct = maxStudents > 0 ? (totalStudents / maxStudents) * 100 : 0;

  const stuAtt = data?.todayStudentAttendance || { present: 0, marked: 0 };
  const stuAttPct = stuAtt.marked > 0 ? Math.round((stuAtt.present / stuAtt.marked) * 100) : 0;

  const staffAtt = data?.todayStaffAttendance || { present: 0, marked: 0 };
  const staffAttPct = staffAtt.marked > 0 ? Math.round((staffAtt.present / staffAtt.marked) * 100) : 0;

  const monthlyNet = (data?.monthlyTotalIncome ?? 0) - (data?.monthlyExpenses ?? 0);
  const gender = data?.genderBreakdown || { male: 0, female: 0, other: 0 };
  const hasFilters = Boolean(sessionId || classId || sectionId);

  const attentionItems = [
    stuAtt.marked === 0 && totalStudents > 0 && can('student_attendance:view')
      ? {
          id: 'stu-att',
          label: "Today's student attendance not marked yet",
          to: '/attendance/students',
          tone: 'amber'
        }
      : null,
    (data?.pendingAdmissionsCount ?? 0) > 0 && can('admissions:view')
      ? {
          id: 'admissions',
          label: `${data.pendingAdmissionsCount} open admission enquiries`,
          to: '/admissions',
          tone: 'blue'
        }
      : null,
    (data?.pendingSalaryCount ?? 0) > 0 && can('accounts:view')
      ? {
          id: 'salaries',
          label: `${data.pendingSalaryCount} pending salary payouts this month`,
          to: '/accounts?tab=salaries',
          tone: 'violet'
        }
      : null,
    (data?.inventoryAlertsCount ?? 0) > 0 && can('inventory:view')
      ? {
          id: 'inventory',
          label: `${data.inventoryAlertsCount} low-stock inventory items`,
          to: '/inventory',
          tone: 'rose'
        }
      : null,
    (data?.outstandingFees ?? 0) > 0 && can('fees:view')
      ? {
          id: 'fees',
          label: `${formatCurrency(data.outstandingFees)} student fees pending`,
          to: '/fees',
          tone: 'amber'
        }
      : null
  ].filter(Boolean);

  const quickActions = [
    { label: 'Students', to: '/students', icon: GraduationCap, show: can('students:view') },
    { label: 'Mark Attendance', to: '/attendance/students', icon: CalendarCheck2, show: can('student_attendance:view') },
    { label: 'Collect Fee', to: '/fees', icon: IndianRupee, show: can('fees:view') },
    { label: 'Accounts & Cashbook', to: '/accounts', icon: Wallet, show: can('accounts:view') },
    { label: 'Admissions', to: '/admissions', icon: UserPlus, show: can('admissions:view') },
    { label: 'Reports', to: '/reports', icon: BarChart3, show: can('reports:view') }
  ].filter((a) => a.show);

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  return (
    <div className="space-y-6">
      {/* Header + Filter Controls */}
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{tenant?.name || 'School Dashboard'}</h1>
            <Badge variant={tenant?.status === 'active' ? 'success' : 'default'}>
              {tenant?.status || 'active'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {todayLabel} · <span className="font-mono">{tenant?.subdomain}.yourschoolerp.com</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAcademics && (
            <>
              <select
                aria-label="Filter by academic session"
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                value={sessionId}
                onChange={(e) => {
                  setSessionId(e.target.value);
                  setActivityPage(1);
                }}
              >
                <option value="">All Sessions</option>
                {(sessions || []).map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by class"
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionId('');
                  setActivityPage(1);
                }}
              >
                <option value="">All Classes</option>
                {(classes || []).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by section"
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs disabled:opacity-50"
                disabled={!classId}
                value={sectionId}
                onChange={(e) => {
                  setSectionId(e.target.value);
                  setActivityPage(1);
                }}
              >
                <option value="">{classId ? 'All Sections' : 'Select Class First'}</option>
                {(sections || []).map((sec) => (
                  <option key={sec._id} value={sec._id}>
                    Section {sec.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {hasFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setSessionId('');
                setClassId('');
                setSectionId('');
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" />
              Reset
            </Button>
          )}

          <Button type="button" size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Quick Actions */}
      {quickActions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-muted-foreground">Quick Actions:</span>
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted/60"
              >
                <Icon className="h-3.5 w-3.5 text-primary" />
                {action.label}
              </Link>
            );
          })}
        </div>
      )}

      {/* Attention Required Strip */}
      {attentionItems.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            Today&apos;s Action Items
          </div>
          <div className="flex flex-wrap gap-2">
            {attentionItems.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-muted/50"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Tier 1: Campus & Attendance Pulse */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Campus &amp; Attendance Overview
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Active Students"
            value={totalStudents}
            subtitle={`Boys: ${gender.male} · Girls: ${gender.female}`}
            icon={GraduationCap}
            accent="blue"
            to={can('students:view') ? '/students' : undefined}
            progress={maxStudents ? studentCapPct : undefined}
            progressLabel={maxStudents ? `Plan capacity (${totalStudents}/${maxStudents})` : undefined}
          />
          <StatCard
            title="Teachers & Staff"
            value={data?.totalEmployees ?? 0}
            subtitle={`${data?.totalTeachers ?? 0} teachers · Staff present: ${staffAtt.present}/${staffAtt.marked}`}
            icon={Users}
            accent="violet"
            to={can('employees:view') ? '/employees' : undefined}
            progress={staffAtt.marked > 0 ? staffAttPct : undefined}
            progressLabel="Staff attendance today"
          />
          <StatCard
            title="Student Attendance Today"
            value={stuAtt.marked > 0 ? `${stuAttPct}%` : 'Not Marked'}
            subtitle={
              stuAtt.marked > 0
                ? `${stuAtt.present} present out of ${stuAtt.marked} marked`
                : 'Mark daily class attendance'
            }
            icon={CalendarCheck2}
            accent={stuAtt.marked === 0 ? 'amber' : stuAttPct >= 85 ? 'emerald' : 'amber'}
            to={can('student_attendance:view') ? '/attendance/students' : undefined}
            progress={stuAtt.marked > 0 ? stuAttPct : 0}
            progressLabel="Present rate"
          />
          <StatCard
            title="Classes & Transport"
            value={`${data?.totalClasses ?? 0} Classes`}
            subtitle={`${data?.totalSections ?? 0} sections · ${data?.transportStats?.assignedStudents ?? 0} bus riders`}
            icon={BookOpen}
            accent="default"
            to={canAcademics ? '/academics' : undefined}
          />
        </div>
      </div>

      {/* Tier 2: Financial Snapshot */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Fees &amp; Financial Snapshot
          </h2>
          {can('accounts:view') && (
            <Link to="/accounts" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Open Accounts &amp; Cashbook <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Fee Collection Today"
            value={formatCurrency(data?.feeCollectionToday)}
            subtitle="Payments received today"
            icon={IndianRupee}
            accent="emerald"
            to={can('fees:view') ? '/fees' : undefined}
          />
          <StatCard
            title="This Month's Fees"
            value={formatCurrency(data?.monthlyFeeCollection)}
            subtitle="Fees collected this month"
            icon={IndianRupee}
            accent="blue"
            to={can('fees:view') ? '/fees' : undefined}
            progress={data?.feeRecoveryRate ?? 0}
            progressLabel="Overall fee recovery"
          />
          <StatCard
            title="Pending Student Fees"
            value={formatCurrency(data?.outstandingFees)}
            subtitle="Total unpaid installments"
            icon={Wallet}
            accent={(data?.outstandingFees ?? 0) > 0 ? 'amber' : 'emerald'}
            to={can('fees:view') ? '/fees' : undefined}
          />
          <StatCard
            title="Cash & Bank Balance"
            value={formatCurrency(data?.cashBankBalance)}
            subtitle={`This month: ${monthlyNet >= 0 ? '+' : '-'}${formatCurrency(Math.abs(monthlyNet))} net`}
            icon={Wallet}
            accent={monthlyNet >= 0 ? 'emerald' : 'rose'}
            to={can('accounts:view') ? '/accounts' : undefined}
          />
        </div>
      </div>

      {/* Charts Row: Money In vs Out + Attendance Trend */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Money In vs Money Out (6 Months)</CardTitle>
              <CardDescription>Total fee &amp; other income compared to expenses &amp; salaries</CardDescription>
            </div>
            {can('accounts:view') && (
              <Link to="/accounts" className="text-xs font-medium text-primary hover:underline">
                Details
              </Link>
            )}
          </CardHeader>
          <CardContent className="h-72 pt-3">
            {(data?.monthlyFinanceTrend || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Record fee payments or expenses to view the 6-month trend.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyFinanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" className="text-xs" />
                  <YAxis tickFormatter={formatCompactInr} className="text-xs" />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="totalIncome" name="Money In" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="totalExpense" name="Money Out" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Daily Student Attendance</CardTitle>
              <CardDescription>Present percentage across recent school days</CardDescription>
            </div>
            {can('student_attendance:view') && (
              <Link to="/attendance/students" className="text-xs font-medium text-primary hover:underline">
                Mark
              </Link>
            )}
          </CardHeader>
          <CardContent className="h-72 pt-3">
            {(data?.attendanceTrend || []).length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                <p>No student attendance recorded yet.</p>
                {can('student_attendance:view') && (
                  <Link to="/attendance/students" className="text-primary hover:underline">
                    Mark today&apos;s attendance →
                  </Link>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.attendanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" className="text-xs" />
                  <YAxis domain={[0, 100]} unit="%" className="text-xs" />
                  <Tooltip
                    formatter={(value, name, props) => {
                      if (name === 'Attendance %') {
                        const row = props?.payload;
                        return [`${value}% (${row?.present}/${row?.total})`, name];
                      }
                      return [value, name];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    name="Attendance %"
                    stroke="#3b82f6"
                    fill="#3b82f6"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Enrollment by Class + Operations + Paginated Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Students by Class</CardTitle>
            <CardDescription>
              {hasFilters ? 'Filtered active student count per class' : 'Live enrollment from Nursery to Class 8'}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {(data?.studentsByClass || []).length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No students match the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.studentsByClass}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="className" className="text-xs" />
                  <YAxis allowDecimals={false} className="text-xs" />
                  <Tooltip />
                  <Bar dataKey="students" name="Students" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Operations &amp; Limits</CardTitle>
            <CardDescription>School resources &amp; daily alerts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Student Seats</span>
                <span className="font-medium">
                  {totalStudents} / {maxStudents || '∞'}
                </span>
              </div>
              <ProgressBar value={studentCapPct} colorClass="bg-blue-500" />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Staff Seats</span>
                <span className="font-medium">
                  {data?.totalEmployees ?? 0} / {data?.limits?.maxStaff || '∞'}
                </span>
              </div>
              <ProgressBar
                value={data?.limits?.maxStaff ? ((data?.totalEmployees ?? 0) / data.limits.maxStaff) * 100 : 0}
                colorClass="bg-violet-500"
              />
            </div>

            <div className="divide-y rounded-lg border">
              <Link
                to={can('inventory:view') ? '/inventory' : '#'}
                className="flex items-center justify-between px-3 py-2.5 hover:bg-muted/40"
              >
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Package className="h-3.5 w-3.5" /> Low-Stock Items
                </span>
                <Badge variant={(data?.inventoryAlertsCount ?? 0) > 0 ? 'destructive' : 'success'}>
                  {data?.inventoryAlertsCount ?? 0}
                </Badge>
              </Link>

              <Link
                to={can('transport:view') ? '/transport' : '#'}
                className="flex items-center justify-between px-3 py-2.5 hover:bg-muted/40"
              >
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Bus className="h-3.5 w-3.5" /> Bus Routes &amp; Fleet
                </span>
                <span className="font-medium">
                  {data?.transportStats?.activeRoutes ?? 0} routes · {data?.transportStats?.totalVehicles ?? 0} buses
                </span>
              </Link>

              <Link
                to={can('roles_users:view') ? '/settings/roles' : '#'}
                className="flex items-center justify-between px-3 py-2.5 hover:bg-muted/40"
              >
                <span className="flex items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Portal Users
                </span>
                <span className="font-medium">
                  {data?.activeUsers ?? 0} users · {data?.totalRoles ?? 0} roles
                </span>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-4">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent School Activity</CardTitle>
                <CardDescription>Latest audit events across modules</CardDescription>
              </div>
              {can('audit_logs:view') && (
                <Link to="/settings/audit-logs" className="text-xs font-medium text-primary hover:underline">
                  View all
                </Link>
              )}
            </div>
          </CardHeader>
          <CardContent className="flex-1 space-y-2">
            {visibleActivities.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No recent activity logged yet.</p>
            ) : (
              visibleActivities.map((item) => {
                const actorName = item.actorUserId?.firstName
                  ? `${item.actorUserId.firstName} ${item.actorUserId.lastName || ''}`.trim()
                  : item.actorUserId?.email || 'System';
                return (
                  <div
                    key={item._id}
                    className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                          {humanizeSlug(item.module)}
                        </Badge>
                        <span className="font-medium text-foreground">{humanizeSlug(item.action)}</span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">{actorName}</p>
                    </div>
                    {item.createdAt && (
                      <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {new Date(item.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
          <Pagination
            page={safeActivityPage}
            totalPages={activityTotalPages}
            totalItems={activities.length}
            pageSize={ACTIVITY_PAGE_SIZE}
            onPageChange={setActivityPage}
          />
        </Card>
      </div>
    </div>
  );
}
