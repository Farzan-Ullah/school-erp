# Changelog

All notable changes to this project will be documented in this file.

## [1.5.2] - 2026-12-23 (School Subdomain & Super Admin Subscription Tracking)

### Added
- **School Subdomain Subscription & Usage API (`backend/src/modules/tenants/school.routes.js`)**:
  - Added `GET /api/v1/school/subscription` returning the tenant's active/trial subscription, plan limits (`maxStudents`, `maxStaff`, `maxStorageBytes`), live resource usage (`students`, `staff`, `activeUsers`, `storageBytes`), `daysRemaining` / expiry warnings, unlocked modules/features, subscription history, and tenant-scoped SaaS invoices (`PlatformPayment`).
- **School Portal Subscription Page (`frontend/src/modules/settings/SchoolSubscriptionPage.jsx`)**:
  - Added `/settings/subscription` route, sidebar link (`Subscription & Plan`), and quick link from `SchoolSettingsPage.jsx` so School Admins on any school subdomain can track plan status, renewal dates, resource quota bars, unlocked features, and SaaS billing invoices.

### Changed
- **Super Admin School & Subscription Tracking (`backend/src/modules/platform/platform.service.js`, `PlatformSchoolsPage.jsx`, `PlatformSubscriptionsPage.jsx`)**:
  - Enriched `/platform/tenants` and `/platform/tenants/:id` with live `studentCount`, `staffCount`, `storageUsedBytes`, and `File` storage totals.
  - Added expiry countdowns, usage-vs-limits display, a **Track Plan** details modal with portal link on `PlatformSchoolsPage.jsx`, and filterable subscription billing with plan/cycle switching, cancellation, and SaaS payment recording on `PlatformSubscriptionsPage.jsx`.

## [1.5.1] - 2026-12-17 (Live Vercel + Render School Login Fixes)

### Added
- **Public School Resolver (`backend/src/modules/platform/public.routes.js`)**:
  - Added `GET /api/v1/public/resolve-school?q=...` to resolve active/trial schools by exact subdomain, normalized slug, or case-insensitive school name before navigating or logging in.

### Changed
- **Shared PaaS Tenant Context (`backend/src/middleware/resolveTenant.js`)**:
  - Added shared PaaS hostname recognition (`isSharedPaasHost`) so `X-Tenant-Subdomain` remains allowed across `.vercel.app`, `.netlify.app`, `.onrender.com`, `.railway.app`, and `.pages.dev`.
- **Single-Origin Login & Cold-Start Resilience (`frontend/src/services/apiClient.js`, `tenantContext.js`, `LoginPage.jsx`, `PublicRegisterPage.jsx`)**:
  - Increased API timeout from `20s` to `65s` in `apiClient.js` to accommodate Render Free cold starts.
  - Added `localStorage` persisted-session fallback and `?tenant=public` reset in `tenantContext.js`.
  - Updated `LoginPage.jsx` and `PublicRegisterPage.jsx` to resolve school codes or school names before `POST /auth/login`, reset stale `admin` / previous tenant sessions when switching workspaces, and display a cold-start notice during login.

## [1.5.0] - 2026-12-17 (Free-Tier Cloud Deployment Readiness)

### Added
- **Free Cloud Deployment Configs (`render.yaml`, `frontend/vercel.json`, `frontend/public/_redirects`, `docs/12-free-deployment-guide.md`)**:
  - Added Render Free Web Service blueprint (`render.yaml`), Vercel SPA rewrite config (`frontend/vercel.json`), Netlify/Pages SPA fallback (`frontend/public/_redirects`), and a step-by-step free deployment runbook (`docs/12-free-deployment-guide.md`).

### Changed
- **Single-Origin Free Host Multi-Tenancy (`frontend/src/utils/tenantContext.js`, `PublicRegisterPage.jsx`, `LoginPage.jsx`, `tenantContext.test.js`)**:
  - Enabled `?tenant=` + `sessionStorage` workspace routing and login workspace selection on single-URL free hosts (`*.vercel.app`, `*.netlify.app`, `*.onrender.com`, `*.pages.dev`, `localhost`).
- **Production Boot & Host Trust (`backend/src/config/env.js`, `backend/src/config/db.js`)**:
  - Auto-included `RENDER_EXTERNAL_HOSTNAME` / `RAILWAY_PUBLIC_DOMAIN` in `TRUSTED_BASE_DOMAINS` and enabled `AUTO_INDEX` by default so MongoDB Atlas M0 free tier builds all unique/compound indexes on startup.

## [1.4.9] - 2026-12-15 (Simplified Fee & Receipt Management)

### Changed
- **Fees Backend (`backend/src/modules/fees/fees.routes.js`)**:
  - Added search/status filtering on paginated `GET /fees/receipts`, class/section lookup on `GET /fees/defaulters`, summary counts on `GET /fees/reports`, 1-step `assignToClass` option on `POST /fees/structures`, and `DELETE /fees/structures/:id`.
- **Fees Frontend (`frontend/src/modules/fees/FeesPage.jsx`)**:
  - Simplified UI/UX into 4 KPI cards and 4 guided tabs (`1. Collect Fee`, `2. Receipts & Refunds`, `3. Overdue Students`, `4. Fee Plans & Setup`) with searchable student selector, quick Pay Full Due / Next Installment buttons, instant receipt PDF prompt, refund confirmation modal, multi-item fee plans, and `Pagination`.

## [1.4.8] - 2026-12-15 (Automatic Attendance Sync for Accounts Payroll)

### Changed
- **Automatic Staff Attendance → Accounts Payroll Sync**:
  - Added `autoSyncAttendanceToPendingSalaries` and `syncPendingSalariesForEmployeeStructure` in `backend/src/modules/employees/salary.service.js`.
  - Automatically triggered on manual attendance saves (`POST /staff-attendance`), biometric punch ingestion & device sync (`biometric.service.js`), salary structure edits (`PATCH /employees/:id/salary-structure`), and Accounts payroll/overview reads (`GET /employees/salaries`, `GET /accounts/overview`).
  - Updated `StaffAttendancePage.jsx`, `BiometricDevicesPage.jsx`, and `AccountsPage.jsx` with automatic query cache invalidation and `Auto-Synced` indicator.

## [1.4.7] - 2026-12-15 (Updatable Timetable Period Assignments)

### Added
- **Timetable Update (`backend/src/modules/academics/timetable.routes.js`, `frontend/src/modules/academics/TimetablePage.jsx`)**:
  - Added `PATCH /api/v1/timetables/:id` with conflict detection (`TIMETABLE_CLASS_CONFLICT`, `TIMETABLE_TEACHER_CONFLICT`) excluding the edited slot and automatic `TeacherAssignment` sync for the assigned teacher.
  - Added Edit action button (`Edit3`) and pre-filled Edit Period Assignment modal on `TimetablePage.jsx`.

## [1.4.6] - 2026-12-15 (Timetable Synced to Teacher Profile)

### Fixed
- **Timetable & Teacher Profile Sync (`backend/src/modules/academics/timetable.routes.js`, `employees.routes.js`, `frontend/src/modules/employees/EmployeeProfilePage.jsx`, `frontend/src/modules/academics/TimetablePage.jsx`)**:
  - `POST /timetables` now ensures a corresponding `TeacherAssignment` record exists for the scheduled teacher, class, section, and subject.
  - `GET /employees/:id/profile` now returns `timetableSlots`, `classTeacherSections`, and merges any pre-existing timetable allocations into `assignments`.
  - Added **Weekly Teaching Timetable** and Class Teacher section badges to `EmployeeProfilePage.jsx`, and filtered sections by selected class + invalidated teacher profile caches in `TimetablePage.jsx`.

## [1.4.5] - 2026-12-15 (Academics Full CRUD Operations)

### Changed
- **Academics Backend (`backend/src/modules/academics/academics.routes.js`, `academics.validation.js`)**:
  - Added `DELETE /academic-sessions/:id` (protecting active `isCurrent` session), `PATCH /holidays/:id` (`updateHolidaySchema`), section `classTeacherId` population, and holiday session population.
- **Academics Frontend (`frontend/src/modules/academics/AcademicsPage.jsx`)**:
  - Added full Create, Edit, and Delete workflows across all 6 tabs (`Classes`, `Sections`, `Sessions`, `Subjects`, `Periods`, `Holidays`) with status toggles, Class Teacher assignment on sections, search/filters, `Pagination`, and delete confirmation dialogs.

## [1.4.4] - 2026-12-14 (Student Pagination, Full CRUD & Enhanced Profile View)

### Changed
- **Student Backend API (`backend/src/modules/students/students.routes.js`, `students.validation.js`)**:
  - Added `status` updates on `PATCH /students/:id`, `gender` filter + batched `primaryGuardian` enrichment on `GET /students`, guardian edit/unlink (`PATCH`/`DELETE /students/:id/guardians/:guardianId`), document delete (`DELETE /students/:id/documents/:docId`), and enriched `GET /students/:id` returning signed `photoUrl`, `attendanceSummary`, `feeSummary`, `transport`, and `examResults`.
- **Students List UI (`frontend/src/modules/students/StudentsPage.jsx`)**:
  - Added server-side pagination (`10`/`20`/`50` per page), status & gender filters, primary guardian display, full Create/Edit student form modal, and Archive confirmation modal.
- **Student Profile View (`frontend/src/modules/students/StudentProfilePage.jsx`)**:
  - Rebuilt into a rich 5-tab student profile (`Overview & Guardians`, `Attendance`, `Fees & Payments`, `Academics & History`, `Documents`) with authenticated photo upload/preview, Edit Profile, Promote, Transfer/TC, Archive, Guardian CRUD + Parent Portal login, and Document upload/download/delete.

## [1.4.3] - 2026-12-14 (School & Platform Dashboard UI/UX Overhaul)

### Changed
- **Backend Dashboard Overview (`backend/src/modules/tenants/school.routes.js`)**:
  - Updated `GET /dashboard/overview` to apply `sessionId`/`classId`/`sectionId` filters to class enrollment and gender aggregations and return `totalSections`, `genderBreakdown`, `attendanceTrend` (last 10 days), `pendingAdmissionsCount`, `pendingSalaryCount`, `feeRecoveryRate`, `cashBankBalance`, 6-month `monthlyFinanceTrend`, and 20 `recentActivities`.
- **School Dashboard UI (`frontend/src/modules/dashboard/SchoolDashboardPage.jsx`)**:
  - Added Class/Section filters with Reset & Refresh, permission-gated Quick Actions toolbar, Today's Action Items banner, structured Campus & Financial KPI cards with progress bars, Money In vs Money Out bar chart, Daily Attendance area chart, Resource & Seat Capacity card, and paginated Recent School Activity.
- **Super Admin Dashboard UI (`frontend/src/modules/platform/PlatformDashboardPage.jsx`)**:
  - Added quick navigation links, attention alert strip for expiring/suspended tenants, platform-wide student/teacher KPI cards, color-coded status chart, and onboarding dates on recent tenants.

## [1.4.2] - 2026-12-14 (Accounts & Cashbook UX Simplification & Pagination)

### Changed
- **Accounts & Cashbook UI/UX (`frontend/src/modules/accounts/AccountsPage.jsx`, `frontend/src/components/common/ui.jsx`)**:
  - Reorganized Accounts into 5 clear tabs (`Summary & Charts`, `Student Fees & Income`, `Staff Salaries`, `Expenses & Bills`, `Cashbook & Accounts`) with plain-English labels, 6-month Money In vs Money Out financial matrix (`Surplus`/`Deficit`), and 3 focused header actions (`Record Income`, `Add Account`, `Record Expense`).
  - Added reusable `Pagination` component in `ui.jsx` and applied server-side pagination (`10`/page) to Cashbook, Expenses, and Other Income plus client-side search, filters, and pagination to Student Fee Ledger, Class Fees, Recent Receipts, Monthly Payroll Register, and Staff Salary Setup.
- **Accounts Overview Limits (`backend/src/modules/accounts/accounts.service.js`)**:
  - Increased `studentLedgerAgg` limit from `50` to `500` and `recentFeePayments` limit from `15` to `50` so paginated tables reflect full student fee data.

## [1.4.1] - 2026-12-14 (Standard All-Features Subscription Plan)
### Changed
- **Backend (`backend/`):** Updated `src/database/seedPlatform.js`, `src/modules/tenants/onboarding.service.js`, and `src/modules/platform/platform.validation.js` to keep only the **Standard** plan (`INR 2,999/month`, `29,990/year`) with all 13 ERP modules (`students`, `academics`, `attendance`, `biometrics`, `fees`, `accounts`, `inventory`, `transport`, `admissions`, `examinations`, `homework`, `reports`, `parent_portal`) and all feature flags enabled; migrated existing subscriptions and removed `starter`, `professional`, and `enterprise`. Updated integration tests including `tests/integration/phase7Production.test.js`.
- **Frontend (`frontend/`):** Updated default `planCode: 'standard'` in `PublicRegisterPage.jsx` and `PlatformSchoolsPage.jsx`, and updated `PlatformPlansPage.jsx` to show unlocked module badges.

## [1.4.0] - 2026-12-14 (Attendance-Linked Payroll + Employee CRUD, Profile & Staff ID Cards)
### Added & Changed
- **Backend (`backend/`):**
  - Linked `src/modules/employees/salary.service.js` and `employeeSalaryRecord.model.js` with `StaffAttendance`: automatic LOP deduction calculation for `absent` (1.0 day) and `half_day` (0.5 day), `POST /api/v1/employees/salaries/recalculate-attendance`, and `GET /api/v1/employees/salaries/attendance-preview`.
  - Added `src/modules/employees/employeeIdCard.service.js` (PDFKit + QRCode) and routes `/employees/:id/profile`, `/employees/:id/photo`, `/employees/:id/id-card`, `/employees/id-cards/bulk-generate`, and `/employees/:id/documents/:docId/download`.
  - Extended `tests/integration/salaryManagement.test.js` with attendance-linked LOP deduction recalculation, full employee CRUD, profile, leaves/approval, single/bulk ID card PDFs, and tenant isolation tests.
- **Frontend (`frontend/`):**
  - Added `src/modules/employees/EmployeeProfilePage.jsx` (`/employees/:id`) and registered its route in `src/app/router.jsx`.
  - Added Edit, Archive/Delete, View Profile, Staff Type filter, Single ID Card, and Bulk Staff ID Cards to `src/modules/employees/EmployeesPage.jsx`.
  - Added monthly staff attendance summary & payroll shortcut to `StaffAttendancePage.jsx`, and **Sync Staff Attendance** + Attendance/LOP columns in `AccountsPage.jsx`.
  - Fixed sticky sidebar layout in `src/components/layouts/AppShell.jsx`.

## [1.3.1] - 2026-12-14 (Multi-Class & Multi-Section Student Seeding)
### Added
- **Backend (`backend/`):**
  - Added `seedDefaultStudents` in `src/services/schoolSeed.service.js` and `POST /api/v1/students/seed-defaults` in `src/modules/students/students.routes.js` (also wired into `seedAllSchoolDefaults`) to populate Sections `A` & `B` across all classes (`Nursery`–`Class 8`) with guardians, sequential roll numbers, and plan quota enforcement.
  - Extended `tests/integration/schoolSeed.test.js` with multi-class/section student seeding, idempotency, and RBAC assertions.
- **Frontend (`frontend/`):**
  - Added **Seed Classes & Sections** action and Section filter dropdown in `src/modules/students/StudentsPage.jsx`.

## [1.3.0] - 2026-12-14 (Accounts Financial Analytics, Student Fees & Moved Employee Salaries)
### Added & Changed
- **Backend (`backend/`):**
  - Added `getAccountsFinancialOverview` and `GET /api/v1/accounts/overview` in `src/modules/accounts/accounts.service.js` and `accounts.routes.js` for monthly Income vs Expense & Payroll trends, expense-by-category chart data, employee salary structures & department breakdown, and class-wise + student-wise fee ledgers & recent payments.
  - Extended `tests/integration/salaryManagement.test.js` with `GET /accounts/overview` aggregation and cross-tenant isolation checks.
- **Frontend (`frontend/`):**
  - Redesigned `src/modules/accounts/AccountsPage.jsx` with Recharts visualizations (`Monthly Cashflow`, `Expenses by Category`, `Student Fees by Class`, `Payroll by Department`), moved full employee salary structure & monthly payroll management under the **Employee Salaries** tab, and added a **Student Fees** tab with class summaries, searchable student fee ledger, and recent fee payments.
  - Streamlined `src/modules/employees/EmployeesPage.jsx` with a **Salaries in Accounts** link (`/accounts?tab=salaries`).

## [1.2.1] - 2026-12-14 (Multi-Subject Examination Marks Fix)
### Fixed
- **Backend (`backend/`):** Updated `POST /examinations/:id/results` in `src/modules/examinations/examinations.routes.js` to merge incoming `subjectMarks` by `subjectId` (preserving previously entered subjects) and recalculate totals, percentages, and grades across all subjects; added `resolveGrade` rounding guard and regression coverage in `tests/integration/phase6AcademicsAndParent.test.js`.
- **Frontend (`frontend/`):** Replaced single-subject marks dropdown in `src/modules/examinations/ExaminationsPage.jsx` with a full multi-subject marks entry table per student that loads existing saved marks and saves all entered subjects at once.

## [1.2.0] - 2026-12-14 (Employee Salary & Payroll Management)
### Added
- **Backend (`backend/`):**
  - Added `EmployeeSalaryRecord` model (`src/modules/employees/employeeSalaryRecord.model.js`) with unique active `(tenantId, employeeId, salaryMonth)` index.
  - Added `src/modules/employees/salary.service.js` and `/employees/salaries*` + `/employees/:id/salary-structure` routes supporting salary structure editing, idempotent monthly payroll generation, single record creation, cashbook/expense-linked salary payouts, and pending cancellations.
  - Added `tests/integration/salaryManagement.test.js` covering payroll generation, cashbook payout debits, duplicate/status guards, RBAC, and tenant isolation.
- **Frontend (`frontend/`):**
  - Added the **Salary & Payroll** tab, **Edit Salary** structure modal, **Add Salary Record** modal, and **Pay Salary** workflow in `src/modules/employees/EmployeesPage.jsx`.

## [1.1.0] - 2026-12-14 (Comprehensive Default Master-Data & Teacher Seeding)
### Added
- **Backend (`backend/`):**
  - Added `src/services/schoolSeed.service.js` with idempotent per-module seeders (including `seedDefaultTeachers` topping up teaching staff to 20 within plan limits) and `seedAllSchoolDefaults`.
  - Added `/seed-defaults` POST routes on `/school`, `/academic-sessions`, `/classes`, `/subjects`, `/periods`, `/holidays`, `/roles`, `/teachers`, `/fees/categories`, `/accounts`, `/expense-categories`, `/inventory/categories`, and `/grading-systems`.
  - Fixed `Employee` `(tenantId, biometricCode)` index to use `partialFilterExpression` (`$type: 'string', $gt: ''`).
  - Added integration, idempotency, RBAC, and cross-tenant isolation tests in `tests/integration/schoolSeed.test.js`.
- **Frontend (`frontend/`):**
  - Added "Seed All School Defaults" card in `SchoolSettingsPage.jsx`, "Restore Default Roles" action in `RolesAndUsersPage.jsx`, and "Seed Teachers (Up to 20)" in `EmployeesPage.jsx`.
  - Added context-aware seed buttons and Holidays tab in `AcademicsPage.jsx`, plus module seed actions in `FeesPage.jsx`, `AccountsPage.jsx`, `InventoryPage.jsx`, and `ExaminationsPage.jsx` (with Grading Scales card).

## [1.0.0] - 2026-12-14 (Phase 7 — SaaS Completion & Production)
### Added
- **Backend (`backend/`):**
  - Added `requireModule` middleware enforcing subscription plan module gating, expiry, and grace-period checks.
  - Added multi-channel Notification service (`notifications`, `notificationLogs`, email/SMS/WhatsApp provider adapters, tenant preference enforcement, and Socket.IO delivery).
  - Added unified Reporting & Analytics (`/reports/students`, `/reports/attendance`, `/reports/fees`, `/reports/expenses`, `/reports/inventory`, `/reports/transport` in JSON, XLSX, and branded PDF formats, plus `/dashboard/attendance`, `/dashboard/fees`, `/dashboard/expenses`).
  - Added `tests/integration/phase7Production.test.js`.
- **Frontend (`frontend/`):**
  - Added `ReportsPage`, in-app Notification Bell in `AppShell`, and notification channel preferences in `SchoolSettingsPage`.
- **Deployment & Runbook:**
  - Added `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, and `docs/11-deployment-and-backup-runbook.md`.

## [0.7.0] - 2026-12-14 (Phase 6 — Academics & Parent Web Portal)
### Added
- Examinations, Grading Systems, PDFKit Report Cards, Homework, Announcements, and responsive Parent Web Portal with strict child-link enforcement.

## [0.6.0] - 2026-12-14 (Phase 5 — School Operations)
### Added
- Inventory, Transport, Admissions enquiry-to-student conversion, and conflict-free Timetables.

## [0.5.0] - 2026-12-14 (Phase 4 — Fees & Basic Accounting)
### Added
- Fee structures, installments, idempotent partial payments, PDFKit receipts, refunds, accounts, expenses/reversals, and daily cashbook reconciliation.

## [0.4.0] - 2026-12-14 (Phase 3 — Attendance & Biometrics)
### Added
- Multi-brand biometric adapter service (`biometric-service/`), outbound LAN `local-agent/`, Student & Staff Attendance, and device ingestion APIs.

## [0.3.0] - 2026-12-14 (Phase 2 — Core School ERP)
### Added
- Academics (Nursery–Class 8), Employees & Teacher Assignments, Students & Guardians, ExcelJS bulk import, PDFKit + QRCode ID cards, and private file storage.

## [0.2.0] - 2026-12-14 (Phase 1 — SaaS Foundation)
### Added
- Multi-tenant subdomain architecture, JWT + refresh token rotation, RBAC, Super Admin Console, school self-registration, and tenant isolation integration tests.

## [0.1.0] - 2026-12-14 (Phase 0 — Architecture & Specs)
### Added
- Completed 10 pre-coding specification documents under `docs/` and initialized tracking files.
