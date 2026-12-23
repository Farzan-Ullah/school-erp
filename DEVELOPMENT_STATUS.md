# Development Status

**Current Phase:** Phase 7 (SaaS Completion & Production) — **Completed**  
**Project Status:** All Phases (0–7) Implemented & Locally Verified  
**Last Updated:** 2026-12-14

---

## Phase Progress Tracker

| Phase | Scope | Status | Tests Passing |
| :--- | :--- | :--- | :---: |
| **Phase 0** | SRS, System Architecture, MongoDB Schemas, API Docs, Routes, RBAC, Tenant Isolation, Roadmap, Env, Test Strategy | Completed | N/A |
| **Phase 1** | SaaS Foundation (Setup, MongoDB/Tenant Isolation, Subdomain Resolution, Auth/Rotation, RBAC, Super Admin, School Onboarding) | Completed | Backend: 7/7 · Frontend: 4/4 |
| **Phase 2** | Core School ERP (Dashboard, Students, Excel Import, Guardians, Employees, Classes/Sections, ID Cards) | Completed | Backend: 9/9 · Frontend: 4/4 |
| **Phase 3** | Attendance & Biometrics (Student/Staff Attendance, Adapter Service, Local Sync Agent, Reports) | Completed | Backend: 11/11 · Frontend: 4/4 |
| **Phase 4** | Fees & Basic Accounting (Fee Structures, Installments, Partial Payments, Receipts, Refunds, Cashbook) | Completed | Backend: 12/12 · Frontend: 4/4 |
| **Phase 5** | School Operations (Inventory, Transport, Admissions, Timetable, Vendors) | Completed | Backend: 14/14 · Frontend: 4/4 |
| **Phase 6** | Academics & Parent Portal (Examinations, Report Cards, Homework, Announcements, Parent Web Portal) | Completed | Backend: 15/15 · Frontend: 4/4 |
| **Phase 7** | SaaS Completion & Production (Subscriptions/Limits, Multi-Channel Notifications, Reports, Deployment) | Completed | Backend: 17/17 · Frontend: 4/4 |
| **Post-Launch** | Seeding (Students/Teachers), Multi-Subject Marks, Attendance-Linked Payroll, Staff CRUD/Profile/ID Cards & Accounts Analytics | Completed | Backend: 21/21 · Frontend: 4/4 |

---

## Recent Deliverables Completed (Staff Attendance Payroll, CRUD/Profile/ID Cards & Analytics)
- **School Subdomain & Super Admin Subscription Plan Tracking:**
  - Backend: Added tenant-scoped `GET /api/v1/school/subscription` in `school.routes.js` (plan, renewal/expiry countdown, live student/staff/storage/user counts, unlocked modules, subscription history, and SaaS invoices) and enriched `listTenants`, `getTenantDetails`, and `getPlatformDashboardStats` in `platform.service.js` with live `studentCount`, `staffCount`, and `File` storage usage metrics.
  - Frontend: Added `SchoolSubscriptionPage.jsx` (`/settings/subscription` + sidebar link + link from `SchoolSettingsPage.jsx`) and upgraded `PlatformSchoolsPage.jsx` (expiry countdowns, usage vs limits, Track Plan details modal, and portal link) and `PlatformSubscriptionsPage.jsx` (filters, cycle/plan updates, cancellation, and SaaS invoice recording/history).
- **Live Single-Origin Login & School Resolution Fixes (Vercel + Render Free Tier):**
  - Backend: Added `GET /api/v1/public/resolve-school?q=...` in `public.routes.js` (resolves schools by subdomain slug or case-insensitive school name) and hardened `resolveTenant.js` with `SHARED_PAAS_SUFFIXES` / `isSharedPaasHost` so `X-Tenant-Subdomain` works seamlessly across shared PaaS origins without origin-mismatch errors.
  - Frontend: Increased Axios `timeout` to `65000` ms in `apiClient.js` to survive Render Free cold starts, added `localStorage.sms_auth_session` fallback + `?tenant=public` reset in `tenantContext.js`, and updated `PublicRegisterPage.jsx` and `LoginPage.jsx` to resolve school names/codes via `/public/resolve-school`, clear stale session overrides when switching between School and Super Admin modes, and show a cold-start progress indicator.
- **Free-Tier Cloud Deployment Readiness (Vercel + Render + MongoDB Atlas):**
  - Backend: Updated `env.js` (`AUTO_INDEX` default `true`, auto-trust `RENDER_EXTERNAL_HOSTNAME` / `RAILWAY_PUBLIC_DOMAIN`), `db.js` (`autoIndex` controlled by `AUTO_INDEX`), and added root `render.yaml` Blueprint for Render Free deployment.
  - Frontend: Updated `tenantContext.js` (`isSingleOriginHost`, free-host `?tenant=` + `sessionStorage` resolution for `*.vercel.app`, `*.netlify.app`, `*.onrender.com`), `PublicRegisterPage.jsx`, `LoginPage.jsx` (inline School Subdomain workspace selector on single-origin hosts), `tenantContext.test.js`, plus `frontend/vercel.json` and `frontend/public/_redirects` SPA rewrites.
  - Docs: Added `docs/12-free-deployment-guide.md` with complete $0/month deployment steps.
- **Fee & Receipt Management Simplification:**
  - Backend: Updated `fees.routes.js` so `GET /fees/receipts` supports search (receipt number/student) and status filtering with pagination, `GET /fees/defaulters` returns `className` and `sectionName`, `GET /fees/reports` returns `overdueStudentsCount`, `validReceiptsCount`, and `totalRefunded`, and `POST /fees/structures` supports 1-step `assignToClass` plus `DELETE /fees/structures/:id` for unused plans.
  - Frontend: Redesigned `FeesPage.jsx` around 4 clear summary KPI cards and 4 intuitive steps (`1. Collect Fee`, `2. Receipts & Refunds`, `3. Overdue Students`, `4. Fee Plans & Setup`) with server/client `Pagination`, student search & class filter, instant full/installment amount fill buttons, auto-selected default account, instant PDF receipt banner, refund confirmation modal, and multi-item fee plans with optional instant class assignment.
- **Automatic Attendance → Accounts Payroll Sync:**
  - Backend: Added `autoSyncAttendanceToPendingSalaries` and `syncPendingSalariesForEmployeeStructure` in `salary.service.js`, wired into `POST /staff-attendance` (`attendance.routes.js`), biometric punch ingestion/manual sync (`biometric.service.js`), `PATCH /employees/:id/salary-structure` & `GET /employees/salaries` (`employees.routes.js`), and `GET /accounts/overview` (`accounts.routes.js`) so staff/teacher attendance automatically recalculates pending payroll & LOP deductions in Accounts with zero manual sync step.
  - Frontend: Updated `StaffAttendancePage.jsx`, `BiometricDevicesPage.jsx`, and `AccountsPage.jsx` to invalidate payroll/accounts caches automatically and display `Auto-Synced` status in Accounts Staff Salaries.
- **Timetable ↔ Teacher Profile Sync & Updatable Period Assignments:**
  - Backend: Updated `POST /timetables` and added `PATCH /timetables/:id` (`timetable.routes.js`) sharing conflict validation (`validateAndCheckSlotConflicts`) and `TeacherAssignment` auto-sync (`ensureTeacherAssignment`), and updated `GET /employees/:id/profile` (`employees.routes.js`) to return `timetableSlots`, `classTeacherSections`, and merged timetable-derived subject allocations.
  - Frontend: Updated `EmployeeProfilePage.jsx` to display a **Weekly Teaching Timetable** table alongside **Academic Assignments** (with Class Teacher section badges), and updated `TimetablePage.jsx` with Edit (`Edit3`) modals for updating existing period assignments, default active session, class-filtered sections, and teacher profile cache invalidation.
- **Academics Full CRUD (Classes, Sections, Sessions, Subjects, Periods, Holidays):**
  - Backend: Added `DELETE /academic-sessions/:id` and `PATCH /holidays/:id` (`updateHolidaySchema`) in `academics.routes.js` & `academics.validation.js`, populated `classTeacherId` on sections and `academicSessionId` on holidays, and enforced date validation across updates.
  - Frontend: Upgraded `AcademicsPage.jsx` so every tab (`Classes`, `Sections`, `Sessions`, `Subjects`, `Periods`, `Holidays`) supports full Create, Edit, and Delete with confirmation modals, search/class/session filters, class teacher assignment on sections, and `Pagination` (`10`/page).
- **Student Module Pagination, Full CRUD & Enhanced Profile View:**
  - Backend: Updated `students.validation.js` (`status` in `updateStudentSchema`, added `updateGuardianSchema`) and `students.routes.js` (`GET /students` gender filter + primary guardian summary, `GET /students/:id` enriched with signed `photoUrl`, `attendanceSummary`, `feeSummary`, `transport`, and `examResults`, plus guardian `PATCH`/`DELETE`, document `DELETE`, and audit trails).
  - Frontend: Updated `StudentsPage.jsx` with server-side `Pagination` (`10`/`20`/`50` per page), Class/Section/Status/Gender filters, primary guardian phone column, full Create/Edit modal, and Archive confirmation; redesigned `StudentProfilePage.jsx` with secure photo avatar upload/display, 4 KPI cards, and 5 tabs (`Overview & Guardians`, `Attendance`, `Fees & Payments`, `Academics & History`, `Documents`) with full student/guardian/document CRUD, Promotion, Transfer/TC, Parent Portal provisioning, and ID Card download.
- **School & Platform Dashboard UI/UX Overhaul:**
  - Backend: Enhanced `GET /dashboard/overview` in `school.routes.js` to filter enrollment & gender stats by `sessionId`/`classId`/`sectionId`, return `totalSections`, `genderBreakdown`, 10-day `attendanceTrend`, `pendingAdmissionsCount`, `pendingSalaryCount`, 6-month `monthlyFinanceTrend`, `feeRecoveryRate`, `cashBankBalance`, and 20 `recentActivities`.
  - Frontend: Redesigned `SchoolDashboardPage.jsx` with Session/Class/Section filters, permission-gated Quick Actions, Today's Action Items alert strip, 2-tier color-accented KPIs with progress indicators, Money In vs Money Out and Daily Student Attendance charts, Operations & Plan Limits summary, and paginated Recent Activity (`5`/page); upgraded `PlatformDashboardPage.jsx` with quick navigation, alert banner, student/teacher counts, color-coded school status bars, and registration dates.
- **Accounts & Cashbook UI/UX Simplification & Pagination:**
  - Frontend: Rewrote `AccountsPage.jsx` around 5 intuitive tabs (`Summary & Charts`, `Student Fees & Income`, `Staff Salaries`, `Expenses & Bills`, `Cashbook & Accounts`), reduced header actions to 3 primary buttons (`Record Income`, `Add Account`, `Record Expense`), added plain-English financial matrices (`Money In`, `Money Out`, `Cash & Bank Available`, `Student Fee Recovery`, 6-month `Surplus`/`Deficit` matrix), search/status filters, and reusable `Pagination` (`ui.jsx`) across Cashbook, Expenses, Other Income, Student Fee Ledger, Class Fees, Recent Receipts, Payroll Register, and Staff Salary Setup.
  - Backend: Raised `accounts.service.js` overview caps (`studentLedgerAgg` to `500`, `recentFeePayments` to `50`) so client-paginated student fee ledgers and receipts stay complete alongside server-side `parsePagination` on `/cashbook`, `/expenses`, and `/income`.
- **Single Standard Plan (2999/month, All Features Unlocked):**
  - Backend: Updated `seedPlatform.js` (`DEFAULT_PLANS` & cleanup migration), `onboarding.service.js`, and `platform.validation.js` so **Standard** (`INR 2,999/month`, `2,000` students, `200` staff, `25 GB` storage) is the sole default plan with all 13 ERP modules and feature flags enabled; verified in `phase7Production.test.js` and seeded into `sms_saas_dev`.
  - Frontend: Updated `PublicRegisterPage.jsx`, `PlatformSchoolsPage.jsx`, and `PlatformPlansPage.jsx` (displays unlocked module badges).
- **Attendance-Linked Salary & Payroll + Full Staff CRUD/Profile/ID Cards:**
  - Backend: Linked `salary.service.js` and `EmployeeSalaryRecord` with `StaffAttendance` (`getMonthlyStaffAttendanceMap`, LOP deductions for `absent` & `half_day`, `POST /employees/salaries/recalculate-attendance`, `GET /employees/salaries/attendance-preview`), added `employeeIdCard.service.js` (`PDFKit` + `QRCode`), plus `/employees/:id/profile`, `/employees/:id/photo`, `/employees/:id/id-card`, `/employees/id-cards/bulk-generate`, and `/employees/:id/documents/:docId/download` in `employees.routes.js`. Verified in `salaryManagement.test.js` (2/2 tests).
  - Frontend: Added `EmployeeProfilePage.jsx` (`/employees/:id` with Edit, Photo Upload, Leaves & Approval, Documents, Attendance/Hours, Salary History, ID Card), full CRUD + Bulk/Single Staff ID Cards in `EmployeesPage.jsx`, monthly attendance breakdown in `StaffAttendancePage.jsx`, and **Sync Staff Attendance** + Attendance/LOP columns in `AccountsPage.jsx`.
- **Multi-Class & Multi-Section Student Seeding:**
  - Backend: Added `seedDefaultStudents` in `schoolSeed.service.js` and `POST /api/v1/students/seed-defaults` in `students.routes.js` ensuring Sections `A` & `B` across Nursery–Class 8 with linked guardians, age-appropriate DOBs, sequential roll numbers, and quota safety.
  - Frontend: Added **Seed Classes & Sections** button and Section filter in `StudentsPage.jsx`.
- **Accounts, Payroll & Financial Analytics:**
  - Backend: `GET /accounts/overview` in `accounts.service.js`/`accounts.routes.js` aggregating cash/bank balances, 6-month Income vs Expense & Payroll trends, expense categories, staff salary structures & monthly payroll, and class/student fee ledgers.
  - Frontend: Redesigned `AccountsPage.jsx` with **Overview & Charts** (Recharts bar/donut charts + top dues & salary overview), **Employee Salaries** tab (monthly payroll register + salary structures moved from `EmployeesPage`), and **Student Fees** tab (class-wise summary, searchable student fee ledger, recent receipts), plus a quick **Salaries in Accounts** link in `EmployeesPage.jsx`.
- **Examinations Multi-Subject Marks Fix:**
  - Backend: Updated `POST /examinations/:id/results` in `examinations.routes.js` to merge `subjectMarks` by `subjectId` and recompute totals/grades across all entered subjects (verified in `phase6AcademicsAndParent.test.js`).
  - Frontend: Replaced single-subject entry in `ExaminationsPage.jsx` with a full multi-subject marks table pre-filling saved subject marks, absent flags, and overall totals per student.
- **Employee Salary & Payroll Management:**
  - Backend: `EmployeeSalaryRecord` (`employeeSalaryRecord.model.js`), `salary.service.js`, and salary APIs (`GET /employees/salaries`, `POST /employees/salaries/generate`, `POST /employees/salaries`, `POST /employees/salaries/:salaryId/pay`, `POST /employees/salaries/:salaryId/cancel`, `GET /employees/:id/salaries`, `PATCH /employees/:id/salary-structure`) with atomic Cashbook/Expense voucher recording on payout and `tests/integration/salaryManagement.test.js`.
  - Frontend: **Salary & Payroll** tab, **Edit Salary** structure modal, **Add Salary Record** modal, and **Pay Salary** modal in `EmployeesPage.jsx`.
- **Backend (`backend/`):**
  - `src/services/schoolSeed.service.js`: idempotent tenant seeders (`seedDefaultSessions`, `seedDefaultClasses`, `seedDefaultSubjects`, `seedDefaultPeriods`, `seedDefaultHolidays`, `seedDefaultRoles`, `seedDefaultFeeCategories`, `seedDefaultAccounts`, `seedDefaultExpenseCategories`, `seedDefaultInventoryCategories`, `seedDefaultGradingSystems`, `seedDefaultTeachers` up to 20 teaching staff, `seedAllSchoolDefaults`).
  - `src/modules/employees/employee.model.js`: switched `{ tenantId, biometricCode }` index to a partial unique filter (`$type: 'string', $gt: ''`) so multiple staff without biometric codes save cleanly.
  - `/seed-defaults` endpoints across `/school`, `/academic-sessions`, `/classes`, `/subjects`, `/periods`, `/holidays`, `/roles`, `/teachers`, `/fees/categories`, `/accounts`, `/expense-categories`, `/inventory/categories`, and `/grading-systems`.
  - Integration, idempotency, RBAC, and cross-tenant isolation tests in `tests/integration/schoolSeed.test.js` (2/2 tests passing; 10/10 files, 19/19 tests total).
- **Frontend (`frontend/`):**
  - **Settings:** "Seed All School Defaults" card in `SchoolSettingsPage.jsx` + "Restore Default Roles" in `RolesAndUsersPage.jsx`.
  - **Module Seeding UI:** "Seed Teachers (Up to 20)" in `EmployeesPage.jsx`, tab-aware seeding and Holidays tab in `AcademicsPage.jsx`, "Seed Categories" in `FeesPage.jsx` and `InventoryPage.jsx`, "Seed Accounts" & "Seed Categories" in `AccountsPage.jsx`, and "Seed Grading Scale" + Grading Scales list in `ExaminationsPage.jsx`.

---

## Phase 7 Deliverables Completed
- **Backend (`backend/`):**
  - Subscription module & feature gating (`requireModule.js`) enforcing plan module access (`Starter` vs `Standard` vs `Professional` vs `Enterprise`), subscription status, expiry, and grace period windows.
  - Multi-channel Notification system (`Notification`, `NotificationLog`, `notification.service.js`, `notification.routes.js`, provider adapters in `integrations/notifications/providers.js`) respecting school channel preferences + Socket.IO real-time emits.
  - Unified Branded Reports (`reports.service.js`, `reports.routes.js`) supporting JSON, ExcelJS (`.xlsx`), and branded PDFKit (`.pdf`) exports across `students`, `attendance`, `fees`, `expenses`, `inventory`, and `transport` plus dashboard analytics endpoints.
  - Phase 7 integration & security tests in `tests/integration/phase7Production.test.js`.
- **Frontend (`frontend/`):**
  - `ReportsPage` (JSON preview + Excel/PDF exports), in-app Notification Bell in `AppShell`, and Notification Channel Preferences in `SchoolSettingsPage`.
- **Deployment & Operations:**
  - `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, and `docs/11-deployment-and-backup-runbook.md`.
