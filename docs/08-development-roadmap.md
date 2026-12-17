# Development Roadmap
## Multi-Tenant SaaS School Management System (SMS)

---

## Execution Rules
- Work strictly **one phase at a time**.
- Complete backend models, validation, repositories, services, APIs, and tests before frontend integration within each phase.
- Update `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`, and Swagger docs at the end of every phase.
- Never proceed to the next phase while tests or tenant-isolation checks fail.

---

## Phase 0: Architecture & Planning (Current)
- [x] Software Requirements Specification (`docs/01-software-requirements-specification.md`)
- [x] System Architecture Document (`docs/02-system-architecture.md`)
- [x] Complete MongoDB Schema Design (`docs/03-mongodb-schema-design.md`)
- [x] API Endpoint Documentation (`docs/04-api-endpoint-documentation.md`)
- [x] Frontend Route Structure (`docs/05-frontend-route-structure.md`)
- [x] RBAC Permission Matrix (`docs/06-rbac-permission-matrix.md`)
- [x] Tenant Isolation Strategy (`docs/07-tenant-isolation-strategy.md`)
- [x] Development Roadmap (`docs/08-development-roadmap.md`)
- [x] Environment Configuration (`docs/09-environment-configuration.md`)
- [x] Testing Strategy (`docs/10-testing-strategy.md`)
- [x] Tracking files (`README.md`, `DEVELOPMENT_STATUS.md`, `CHANGELOG.md`)

---

## Phase 1: SaaS Foundation (Weeks 1–2)
**Goal:** Multiple schools can register, log in on isolated subdomains, and be managed by a Platform Super Admin.
- **Backend:**
  - Initialize Express ES6+ project, ESLint, Vitest + Supertest, Helmet, CORS, Rate Limit, Pino logger, Swagger/OpenAPI.
  - MongoDB connection + `tenantScopePlugin` + `TenantRepository` + transaction utility.
  - `resolveTenant`, `authenticate`, `authorize`, `validate`, `errorHandler` middleware.
  - Platform models & APIs: `tenants`, `subscriptionPlans`, `subscriptions`, `platformUsers`, `platformPayments`, `platformSettings`, `platformAuditLogs`.
  - Auth & RBAC models & APIs: `users`, `roles`, `permissions`, `userRoles`, `refreshTokens` (with rotation & reuse detection), `passwordResetTokens`, `schoolMemberships`, `loginAttempts`.
  - School settings/branding endpoints (`/school/profile`, `/school/settings`, `/school/branding`).
  - Phase 1 test suite: auth lifecycle, refresh rotation, RBAC enforcement, cross-tenant isolation.
- **Frontend:**
  - Vite + React + ES6+ + Tailwind + shadcn/ui + Redux Toolkit + TanStack Query + React Router.
  - Subdomain/realm detection, theme provider (light/dark), toast/error/skeleton primitives.
  - Auth flows (login, forgot/reset password, change password).
  - Super Admin Console (dashboard stats, school onboarding/suspend/activate, plan CRUD, subscription view, audit logs).
  - School Admin shell & school profile/branding settings.

---

## Phase 2: Core School ERP (Weeks 3–5)
**Goal:** Functional academic setup, student lifecycle, Excel bulk import, guardians, employees, and ID card PDF generation.
- **Backend:**
  - Academics: `academicSessions`, `classes` (Nursery–Class 8), `sections`, `subjects`, `classSubjects`, `periods`, `holidays`.
  - Students & Guardians: `students`, `guardians`, `studentGuardians`, `studentDocuments`, `studentPromotions`, `studentTransfers`.
  - Employees: `employees`, `teacherAssignments`, `employeeDocuments`, `employeeLeaves`.
  - Storage service (S3/Cloudinary private uploads + signed URLs) & `files` / `generatedDocuments` models.
  - Bulk Excel/CSV import pipeline (`importJobs` + ExcelJS + BullMQ worker + error report download).
  - ID Card PDF generator (individual & bulk PDFKit/Puppeteer + QR/barcode).
  - School Dashboard `/dashboard/overview` live aggregation API.
- **Frontend:**
  - School Dashboard with Recharts KPIs & filters.
  - Student directory, multi-step admission form, profile view, guardian linking, promotion/transfer flows, Excel import wizard, ID card generator.
  - Employee/Teacher directory, subject/class assignment, leave requests.
  - Academic configuration pages.

---

## Phase 3: Attendance & Biometrics (Weeks 6–7)
**Goal:** Daily student/staff attendance + adapter-based multi-brand biometric sync & local sync agent prototype.
- **Backend:**
  - `studentAttendance` (unique per session/student/date) + bulk marking + monthly percentages + absence event emission.
  - `staffAttendance` (manual + biometric calculated working hours).
  - `biometricDevices`, `biometricEvents` (idempotent `eventHash`), `attendanceSyncJobs`.
  - `biometric-service/`: `baseAdapter`, `zktecoAdapter`, `realtimeAdapter`, `esslAdapter`, `genericPushAdapter`, `deviceManager`, `eventProcessor`, `syncScheduler`, `employeeMapper`, `eventValidator`.
  - `local-agent/` CLI prototype with offline buffer & outbound HTTPS sync.
- **Frontend:**
  - Class/section daily attendance register, attendance corrections, monthly matrix.
  - Staff attendance overview & biometric device management UI, sync logs, manual fallback.

---

## Phase 4: Fees & Basic Accounting (Weeks 8–9)
**Goal:** Transaction-safe fee collection, partial payments, receipts, refunds, expenses, and cashbook.
- **Backend:**
  - Fee models: `feeCategories`, `feeStructures`, `studentFeeAssignments`, `feeInstallments`, `feePayments` (idempotent), `paymentAllocations`, `feeReceipts` (PDF), `feeRefunds`.
  - Accounting models: `accounts`, `incomeEntries`, `expenseCategories`, `expenses`, `vendors`, `cashbookEntries`.
  - MongoDB transaction orchestration linking fee payments/refunds and expenses to cashbook entries.
  - Financial & defaulter reports (PDF & Excel).
- **Frontend:**
  - Fee structure builder, student fee ledger, collection counter UI (partial payments, concessions, receipts), refunds, defaulter list.
  - Accounts, income, expense vouchers, vendor registry, daily cashbook, income vs. expense charts.

---

## Phase 5: School Operations (Weeks 10–11)
**Goal:** Inventory, transport, admissions pipeline, and conflict-free timetables.
- **Backend:**
  - Inventory: `inventoryCategories`, `inventoryItems`, `inventorySuppliers`, `inventoryPurchases`, `inventoryTransactions`, low-stock alerts.
  - Transport: `vehicles` (expiry tracking), `drivers`, `transportRoutes`, `transportStops`, `studentTransportAssignments`, `transportFeeStructures`.
  - Admissions: `admissionEnquiries`, follow-ups, verification, conversion to student/guardian.
  - Timetable: `timetables` with teacher & class/section conflict validation.
- **Frontend:**
  - Inventory stock, purchases, issues, low-stock alerts.
  - Transport fleet, routes/stops builder, student route allocation.
  - Admissions Kanban/table & one-click enrollment conversion.
  - Interactive class/teacher timetable grid.

---

## Phase 6: Academics & Parent Web Portal (Weeks 12–13)
**Goal:** Examinations, printable report cards, homework, announcements, and responsive Parent Portal.
- **Backend:**
  - Exams: `gradingSystems`, `examinations`, `examinationResults`, printable PDF report cards.
  - Communication: `homework`, `announcements`.
  - Parent Portal APIs (`/parent/*`) strictly guarded by verified `StudentGuardian` links.
- **Frontend:**
  - Grading setup, exam schedule, mark entry sheet, report card generator.
  - Homework & school announcements composer.
  - Responsive Parent Web Portal (child switcher, attendance calendar, fee dues & receipt downloads, report cards, homework, transport, announcements).

---

## Phase 7: SaaS Completion & Production Readiness (Weeks 14–16)
**Goal:** Plan enforcement, multi-channel notifications, full reporting exports, security hardening, and deployment.
- **Backend:**
  - Subscription limit & module gating middleware (student cap, staff cap, storage cap, module toggles, grace periods, auto-suspension).
  - Multi-channel `notificationService` (`In-App`, `Email`, `SMS`, `WhatsApp`) via BullMQ + delivery logs + school preferences.
  - Complete PDF/Excel reporting endpoints (`/reports/*`) + Socket.IO real-time notifications.
  - Comprehensive security audit, tenant isolation regression suite, load/index optimization.
- **Deployment & Ops:**
  - Dockerfiles / deployment manifests (Vercel frontend, VPS/Render/Railway backend & workers, MongoDB Atlas, Redis, S3/Cloudinary).
  - Backup/restore scripts, Sentry monitoring, production checklist.
