import { createBrowserRouter, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  LayoutDashboard,
  Building2,
  Layers,
  CreditCard,
  FileText,
  Settings,
  Shield,
  BookOpen,
  GraduationCap,
  Users,
  CalendarCheck2,
  UserCheck,
  Cpu,
  IndianRupee,
  Wallet,
  Package,
  Bus,
  UserPlus,
  CalendarDays,
  Award,
  BookMarked,
  BarChart3
} from 'lucide-react';
import { resolveFrontendContext } from '../utils/tenantContext.js';
import { AppShell } from '../components/layouts/AppShell.jsx';
import { PublicRegisterPage } from '../modules/auth/PublicRegisterPage.jsx';
import { LoginPage } from '../modules/auth/LoginPage.jsx';
import { ForgotPasswordPage, ResetPasswordPage } from '../modules/auth/PasswordPages.jsx';
import { PlatformDashboardPage } from '../modules/platform/PlatformDashboardPage.jsx';
import { PlatformSchoolsPage } from '../modules/platform/PlatformSchoolsPage.jsx';
import { PlatformPlansPage } from '../modules/platform/PlatformPlansPage.jsx';
import { PlatformSubscriptionsPage, PlatformAuditLogsPage } from '../modules/platform/PlatformSubscriptionsPage.jsx';
import { SchoolDashboardPage } from '../modules/dashboard/SchoolDashboardPage.jsx';
import { AcademicsPage } from '../modules/academics/AcademicsPage.jsx';
import { EmployeesPage } from '../modules/employees/EmployeesPage.jsx';
import { EmployeeProfilePage } from '../modules/employees/EmployeeProfilePage.jsx';
import { StudentsPage } from '../modules/students/StudentsPage.jsx';
import { StudentProfilePage } from '../modules/students/StudentProfilePage.jsx';
import { StudentImportPage } from '../modules/students/StudentImportPage.jsx';
import { IdCardsPage } from '../modules/students/IdCardsPage.jsx';
import { StudentAttendancePage } from '../modules/attendance/StudentAttendancePage.jsx';
import { StaffAttendancePage } from '../modules/attendance/StaffAttendancePage.jsx';
import { BiometricDevicesPage } from '../modules/biometric/BiometricDevicesPage.jsx';
import { FeesPage } from '../modules/fees/FeesPage.jsx';
import { AccountsPage } from '../modules/accounts/AccountsPage.jsx';
import { InventoryPage } from '../modules/inventory/InventoryPage.jsx';
import { TransportPage } from '../modules/transport/TransportPage.jsx';
import { AdmissionsPage } from '../modules/admissions/AdmissionsPage.jsx';
import { TimetablePage } from '../modules/academics/TimetablePage.jsx';
import { ExaminationsPage } from '../modules/examinations/ExaminationsPage.jsx';
import { HomeworkAndNoticesPage } from '../modules/homework/HomeworkAndNoticesPage.jsx';
import { ParentPortalPage } from '../modules/parent/ParentPortalPage.jsx';
import { ReportsPage } from '../modules/reports/ReportsPage.jsx';
import { SchoolSettingsPage } from '../modules/settings/SchoolSettingsPage.jsx';
import { SchoolSubscriptionPage } from '../modules/settings/SchoolSubscriptionPage.jsx';
import { RolesAndUsersPage } from '../modules/settings/RolesAndUsersPage.jsx';
import { AuditLogsPage } from '../modules/settings/AuditLogsPage.jsx';

function AuthGuard({ requiredRealm, children }) {
  const { accessToken, realm, tenant } = useSelector((s) => s.auth);
  const ctx = resolveFrontendContext();
  const loginTarget = ctx.subdomain ? `/login?tenant=${encodeURIComponent(ctx.subdomain)}` : '/login';
  if (!accessToken || realm !== requiredRealm) {
    return <Navigate to={loginTarget} replace />;
  }
  if (
    requiredRealm === 'tenant' &&
    tenant?.subdomain &&
    (ctx.realm !== 'tenant' || ctx.subdomain !== tenant.subdomain)
  ) {
    return <Navigate to={loginTarget} replace />;
  }
  if (requiredRealm === 'platform' && ctx.realm !== 'platform') {
    return <Navigate to={loginTarget} replace />;
  }
  return children;
}

function PermissionGuard({ permission, children }) {
  const permissions = useSelector((s) => s.auth.permissions || []);
  if (permission && !permissions.includes(permission)) {
    return <Navigate to="/unauthorized" replace />;
  }
  return children;
}

function PlatformShell() {
  const navItems = [
    { to: '/platform/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/platform/schools', label: 'Schools', icon: Building2 },
    { to: '/platform/plans', label: 'Plans', icon: Layers },
    { to: '/platform/subscriptions', label: 'Subscriptions', icon: CreditCard },
    { to: '/platform/audit-logs', label: 'Audit Logs', icon: FileText }
  ];
  return <AppShell title="YourSchoolERP" subtitle="Super Admin Console" navItems={navItems} />;
}

function TenantShell() {
  const tenant = useSelector((s) => s.auth.tenant);
  const permissions = useSelector((s) => s.auth.permissions || []);
  const can = (perm) => permissions.includes(perm);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: can('dashboard:view') },
    { to: '/academics', label: 'Academics', icon: BookOpen, show: can('academics:view') },
    { to: '/academics/timetable', label: 'Timetable', icon: CalendarDays, show: can('timetable:view') },
    { to: '/admissions', label: 'Admissions', icon: UserPlus, show: can('admissions:view') },
    { to: '/students', label: 'Students', icon: GraduationCap, show: can('students:view') },
    { to: '/employees', label: 'Teachers & Staff', icon: Users, show: can('employees:view') },
    { to: '/attendance/students', label: 'Student Attendance', icon: CalendarCheck2, show: can('student_attendance:view') },
    { to: '/attendance/staff', label: 'Staff Attendance', icon: UserCheck, show: can('staff_attendance:view') },
    { to: '/biometric/devices', label: 'Biometrics', icon: Cpu, show: can('biometrics:view') },
    { to: '/fees', label: 'Fees & Receipts', icon: IndianRupee, show: can('fees:view') },
    { to: '/accounts', label: 'Accounts & Cashbook', icon: Wallet, show: can('accounts:view') },
    { to: '/inventory', label: 'Inventory', icon: Package, show: can('inventory:view') },
    { to: '/transport', label: 'Transport', icon: Bus, show: can('transport:view') },
    { to: '/examinations', label: 'Examinations', icon: Award, show: can('examinations:view') },
    { to: '/homework', label: 'Homework & Notices', icon: BookMarked, show: can('homework:view') || can('announcements:view') },
    { to: '/reports', label: 'Reports & Exports', icon: BarChart3, show: can('reports:view') },
    { to: '/settings/school', label: 'School Settings', icon: Settings, show: can('school_settings:view') },
    { to: '/settings/subscription', label: 'Subscription & Plan', icon: CreditCard, show: can('school_settings:view') },
    { to: '/settings/roles', label: 'Roles & Users', icon: Shield, show: can('roles_users:view') },
    { to: '/settings/audit-logs', label: 'Audit Logs', icon: FileText, show: can('audit_logs:view') }
  ].filter((item) => item.show);

  return (
    <AppShell
      title={tenant?.name || 'School ERP'}
      subtitle={`${tenant?.subdomain || 'school'}.yourschoolerp.com`}
      logoUrl={tenant?.logoUrl}
      navItems={navItems}
    />
  );
}

function RootRedirect() {
  const { realm } = resolveFrontendContext();
  const permissions = useSelector((s) => s.auth.permissions || []);
  if (realm === 'public') return <PublicRegisterPage />;
  if (realm === 'platform') return <Navigate to="/platform/dashboard" replace />;
  if (permissions.includes('parent_portal:view') && !permissions.includes('dashboard:view')) {
    return <Navigate to="/parent/dashboard" replace />;
  }
  return <Navigate to="/dashboard" replace />;
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    path: '/unauthorized',
    element: (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-bold">403 — Unauthorized</h1>
          <p className="mt-1 text-sm text-muted-foreground">You do not have permission to view this page.</p>
        </div>
      </div>
    )
  },
  {
    path: '/platform',
    element: (
      <AuthGuard requiredRealm="platform">
        <PlatformShell />
      </AuthGuard>
    ),
    children: [
      { path: 'dashboard', element: <PlatformDashboardPage /> },
      { path: 'schools', element: <PlatformSchoolsPage /> },
      { path: 'plans', element: <PlatformPlansPage /> },
      { path: 'subscriptions', element: <PlatformSubscriptionsPage /> },
      { path: 'audit-logs', element: <PlatformAuditLogsPage /> }
    ]
  },
  {
    path: '/',
    element: (
      <AuthGuard requiredRealm="tenant">
        <TenantShell />
      </AuthGuard>
    ),
    children: [
      { path: 'dashboard', element: <SchoolDashboardPage /> },
      {
        path: 'academics',
        element: (
          <PermissionGuard permission="academics:view">
            <AcademicsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'employees',
        element: (
          <PermissionGuard permission="employees:view">
            <EmployeesPage />
          </PermissionGuard>
        )
      },
      {
        path: 'employees/:id',
        element: (
          <PermissionGuard permission="employees:view">
            <EmployeeProfilePage />
          </PermissionGuard>
        )
      },
      {
        path: 'students',
        element: (
          <PermissionGuard permission="students:view">
            <StudentsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'students/import',
        element: (
          <PermissionGuard permission="students:create">
            <StudentImportPage />
          </PermissionGuard>
        )
      },
      {
        path: 'students/id-cards',
        element: (
          <PermissionGuard permission="students:export">
            <IdCardsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'students/:id',
        element: (
          <PermissionGuard permission="students:view">
            <StudentProfilePage />
          </PermissionGuard>
        )
      },
      {
        path: 'attendance/students',
        element: (
          <PermissionGuard permission="student_attendance:view">
            <StudentAttendancePage />
          </PermissionGuard>
        )
      },
      {
        path: 'attendance/staff',
        element: (
          <PermissionGuard permission="staff_attendance:view">
            <StaffAttendancePage />
          </PermissionGuard>
        )
      },
      {
        path: 'biometric/devices',
        element: (
          <PermissionGuard permission="biometrics:view">
            <BiometricDevicesPage />
          </PermissionGuard>
        )
      },
      {
        path: 'fees',
        element: (
          <PermissionGuard permission="fees:view">
            <FeesPage />
          </PermissionGuard>
        )
      },
      {
        path: 'accounts',
        element: (
          <PermissionGuard permission="accounts:view">
            <AccountsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'inventory',
        element: (
          <PermissionGuard permission="inventory:view">
            <InventoryPage />
          </PermissionGuard>
        )
      },
      {
        path: 'transport',
        element: (
          <PermissionGuard permission="transport:view">
            <TransportPage />
          </PermissionGuard>
        )
      },
      {
        path: 'admissions',
        element: (
          <PermissionGuard permission="admissions:view">
            <AdmissionsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'academics/timetable',
        element: (
          <PermissionGuard permission="timetable:view">
            <TimetablePage />
          </PermissionGuard>
        )
      },
      {
        path: 'examinations',
        element: (
          <PermissionGuard permission="examinations:view">
            <ExaminationsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'homework',
        element: (
          <PermissionGuard permission="homework:view">
            <HomeworkAndNoticesPage />
          </PermissionGuard>
        )
      },
      {
        path: 'reports',
        element: (
          <PermissionGuard permission="reports:view">
            <ReportsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'settings/school',
        element: (
          <PermissionGuard permission="school_settings:view">
            <SchoolSettingsPage />
          </PermissionGuard>
        )
      },
      {
        path: 'settings/subscription',
        element: (
          <PermissionGuard permission="school_settings:view">
            <SchoolSubscriptionPage />
          </PermissionGuard>
        )
      },
      {
        path: 'settings/roles',
        element: (
          <PermissionGuard permission="roles_users:view">
            <RolesAndUsersPage />
          </PermissionGuard>
        )
      },
      {
        path: 'settings/audit-logs',
        element: (
          <PermissionGuard permission="audit_logs:view">
            <AuditLogsPage />
          </PermissionGuard>
        )
      }
    ]
  },
  {
    path: '/parent/dashboard',
    element: (
      <AuthGuard requiredRealm="tenant">
        <PermissionGuard permission="parent_portal:view">
          <ParentPortalPage />
        </PermissionGuard>
      </AuthGuard>
    )
  },
  {
    path: '*',
    element: (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-bold">404 — Page Not Found</h1>
          <p className="mt-1 text-sm text-muted-foreground">The requested route does not exist.</p>
        </div>
      </div>
    )
  }
]);
