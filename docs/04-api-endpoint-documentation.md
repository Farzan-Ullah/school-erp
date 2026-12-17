# API Endpoint Documentation
## Base Path: `/api/v1`

---

## 1. Response Envelope & HTTP Conventions

### Success Envelope
```json
{
  "success": true,
  "message": "Students retrieved successfully",
  "data": { },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 145,
    "totalPages": 8
  }
}
```

### Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input parameters",
    "details": [{ "field": "admissionNumber", "message": "Required" }]
  }
}
```

**Common Status Codes:** `200 OK`, `201 Created`, `202 Accepted` (async jobs), `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `429 Too Many Requests`, `500 Internal Server Error`.

**Standard Query Parameters on List Endpoints:** `page`, `limit`, `sortBy`, `sortOrder` (`asc`/`desc`), `search`, plus domain filters.

**Swagger/OpenAPI UI:** Served at `/api/v1/docs` (disabled or auth-protected in production as configured).

---

## 2. Platform Endpoints (Host: `admin.*` or Public SaaS Registration)

### `/platform/auth`
- `POST /platform/auth/login` — Super Admin login
- `POST /platform/auth/refresh` — Rotate platform refresh token
- `POST /platform/auth/logout` — Revoke refresh token family
- `GET /platform/auth/me` — Current platform user profile

### `/platform/dashboard`
- `GET /platform/dashboard/stats` — Total/active/suspended schools, total students/teachers, active/expiring subscriptions, MRR, revenue trend, storage usage

### `/platform/tenants`
- `GET /platform/tenants` — List schools (filter by status, plan, search)
- `POST /platform/tenants` — Register/create school + unique subdomain + initial School Admin + trial/plan subscription
- `GET /platform/tenants/:id` — School details, usage metrics, subscription snapshot
- `PATCH /platform/tenants/:id` — Update school profile, custom limits
- `POST /platform/tenants/:id/activate` — Activate school
- `POST /platform/tenants/:id/suspend` — Suspend school (blocks tenant logins & APIs)

### `/platform/plans`
- `GET /platform/plans` — List subscription plans
- `POST /platform/plans` — Create configurable plan (Starter/Standard/Professional/Enterprise)
- `PATCH /platform/plans/:id` — Update pricing, limits, modules, feature flags

### `/platform/subscriptions`
- `GET /platform/subscriptions` — List all school subscriptions
- `POST /platform/subscriptions/:tenantId/change-plan` — Upgrade/downgrade plan
- `POST /platform/subscriptions/:tenantId/renew` — Renew or extend grace period
- `POST /platform/subscriptions/:tenantId/cancel` — Cancel subscription

### `/platform/payments` & `/platform/audit-logs`
- `GET /platform/payments` — SaaS billing payments & invoices
- `POST /platform/payments` — Record platform SaaS payment/invoice
- `GET /platform/audit-logs` — Platform-wide audit trail

*(Public onboarding endpoint on apex domain: `POST /api/v1/public/schools/register` & `GET /api/v1/public/plans`)*

---

## 3. Tenant Authentication & School Endpoints (`<school>.*`)

### `/auth`
- `POST /auth/login` — Authenticate user + verify `SchoolMembership` for resolved subdomain
- `POST /auth/refresh` — Rotate refresh token (reuse triggers full family revocation)
- `POST /auth/logout` — Revoke session
- `POST /auth/forgot-password` — Issue time-limited reset token
- `POST /auth/reset-password` — Verify token & update password
- `GET /auth/me` — Authenticated user + school context + active roles
- `GET /auth/permissions` — Effective permission codes for active user in tenant
- `POST /auth/change-password` — Authenticated password update

### `/school`
- `GET /school/profile` — School profile & active session
- `PATCH /school/profile` — Update school details
- `GET /school/settings` — Operational preferences (attendance, notifications, ID/report card templates)
- `PATCH /school/settings` — Update settings
- `GET /school/branding` — Public-safe branding (`name`, `logoUrl`, `colors`) for login screen
- `PATCH /school/branding` — Update branding & upload logo

### `/roles` & `/users` (School RBAC Management)
- `GET /roles` / `POST /roles` / `PATCH /roles/:id` / `DELETE /roles/:id`
- `GET /permissions` — List available permissions catalog
- `GET /users` / `POST /users` / `PATCH /users/:id/roles` / `PATCH /users/:id/status`

---

## 4. Academics

- `GET /academic-sessions`, `POST /academic-sessions`, `PATCH /academic-sessions/:id`, `POST /academic-sessions/:id/set-current`
- `GET /classes`, `POST /classes`, `PATCH /classes/:id`, `DELETE /classes/:id`
- `GET /sections`, `POST /sections`, `PATCH /sections/:id`, `DELETE /sections/:id`
- `GET /subjects`, `POST /subjects`, `PATCH /subjects/:id`, `DELETE /subjects/:id`
- `GET /periods`, `POST /periods`, `PATCH /periods/:id`, `DELETE /periods/:id`
- `GET /timetables` (by class/section or teacher), `POST /timetables`, `PATCH /timetables/:id`, `DELETE /timetables/:id` (with conflict checks)

---

## 5. Students & Guardians

- `GET /students`, `POST /students`, `GET /students/:id`, `PATCH /students/:id`, `DELETE /students/:id` (soft delete)
- `GET /students/import-template` — Download Excel template (`.xlsx`)
- `POST /students/bulk-import` — Validate/preview or enqueue BullMQ bulk import
- `GET /students/import-jobs` & `GET /students/import-jobs/:jobId` — Status, summary & error report download
- `GET /students/:id/guardians`, `POST /students/:id/guardians`, `DELETE /students/:id/guardians/:guardianId`
- `GET /students/:id/documents`, `POST /students/:id/documents`, `GET /students/:id/documents/:docId/download`
- `POST /students/:id/promote` — Promote student (or `POST /students/bulk-promote`)
- `POST /students/:id/transfer` — Internal section transfer or TC issuance
- `GET /students/:id/id-card` — Generate/download single student ID card PDF
- `POST /students/id-cards/bulk-generate` — Queue bulk ID card PDF generation

---

## 6. Employees & Teachers

- `GET /employees`, `POST /employees`, `GET /employees/:id`, `PATCH /employees/:id`, `DELETE /employees/:id`
- `GET /teachers` — Filtered list of teaching staff
- `GET /teachers/assignments`, `POST /teachers/assignments`, `DELETE /teachers/assignments/:id`
- `GET /employees/:id/leaves`, `POST /employees/:id/leaves`, `PATCH /employees/:id/leaves/:leaveId/review`
- `GET /employees/:id/documents`, `POST /employees/:id/documents`

---

## 7. Attendance & Biometrics

- `GET /student-attendance`, `POST /student-attendance` (bulk class/section marking), `PATCH /student-attendance/:id` (correction)
- `GET /staff-attendance`, `POST /staff-attendance` (manual marking/correction)
- `GET /biometric/devices`, `POST /biometric/devices`, `PATCH /biometric/devices/:id`, `POST /biometric/devices/:id/test-connection`, `POST /biometric/devices/:id/sync`
- `GET /biometric/events`, `POST /biometric/events/ingest` (authenticated device/local-agent endpoint)
- `GET /biometric/sync-jobs`

---

## 8. Fees & Basic Accounting

- `GET /fees/categories`, `POST /fees/categories`, `PATCH /fees/categories/:id`
- `GET /fees/structures`, `POST /fees/structures`, `PATCH /fees/structures/:id`
- `GET /fees/assignments`, `POST /fees/assignments` (single/class bulk assignment), `PATCH /fees/assignments/:id/concession`
- `GET /fees/dues` — Student/class pending dues
- `GET /fees/defaulters` — Overdue students with filters
- `GET /fees/payments`, `POST /fees/payments` (requires `idempotencyKey`, transactional)
- `GET /fees/refunds`, `POST /fees/refunds` (creates reversal + cashbook debit)
- `GET /fees/receipts`, `GET /fees/receipts/:id`, `GET /fees/receipts/:id/pdf`
- `GET /fees/reports` — Collection summaries
- `GET /accounts`, `POST /accounts`, `PATCH /accounts/:id`
- `GET /income`, `POST /income`
- `GET /expenses`, `POST /expenses`, `POST /expenses/:id/reverse`
- `GET /cashbook` — Daily/range ledger with running balance

---

## 9. Inventory, Transport, Admissions, Exams, Homework

### Inventory
- `GET /inventory/categories`, `POST /inventory/categories`
- `GET /inventory/items`, `POST /inventory/items`, `PATCH /inventory/items/:id`
- `GET /inventory/purchases`, `POST /inventory/purchases`
- `GET /inventory/transactions`, `POST /inventory/transactions` (stock-in/out/adjustment)
- `GET /inventory/stock-summary`, `GET /inventory/low-stock`

### Transport
- `GET /transport/vehicles`, `POST /transport/vehicles`, `PATCH /transport/vehicles/:id`
- `GET /transport/drivers`, `POST /transport/drivers`, `PATCH /transport/drivers/:id`
- `GET /transport/routes`, `POST /transport/routes`, `PATCH /transport/routes/:id`
- `GET /transport/stops`, `POST /transport/stops`, `PATCH /transport/stops/:id`
- `GET /transport/assignments`, `POST /transport/assignments`, `DELETE /transport/assignments/:id`

### Admissions, Exams, Homework, Announcements
- `GET /admissions/enquiries`, `POST /admissions/enquiries`, `PATCH /admissions/enquiries/:id`, `POST /admissions/enquiries/:id/follow-ups`, `POST /admissions/enquiries/:id/convert`
- `GET /examinations`, `POST /examinations`, `PATCH /examinations/:id`
- `GET /examinations/:id/results`, `POST /examinations/:id/results` (bulk mark entry)
- `GET /examinations/:id/report-cards` (PDF generation)
- `GET /homework`, `POST /homework`, `PATCH /homework/:id`, `DELETE /homework/:id`
- `GET /announcements`, `POST /announcements`, `PATCH /announcements/:id`, `DELETE /announcements/:id`

---

## 10. Parent Portal (`/parent/*`)

All routes enforce `guardian` linkage verification (`StudentGuardian` check on `:studentId`):
- `GET /parent/children`
- `GET /parent/children/:studentId/profile`
- `GET /parent/children/:studentId/attendance`
- `GET /parent/children/:studentId/fees`
- `GET /parent/children/:studentId/payments`
- `GET /parent/children/:studentId/results`
- `GET /parent/children/:studentId/homework`
- `GET /parent/children/:studentId/transport`
- `GET /parent/announcements`

---

## 11. Dashboards, Reports & Audit Logs

- `GET /dashboard/overview` — Live aggregated KPIs (filterable by session, class, section, date range)
- `GET /dashboard/attendance` — Attendance trends & class breakdown
- `GET /dashboard/fees` — Collection vs. pending trends
- `GET /dashboard/expenses` — Income vs. expense chart data
- `GET /reports/students`, `/reports/attendance`, `/reports/fees`, `/reports/expenses`, `/reports/inventory`, `/reports/transport` (supports `format=json|xlsx|pdf`)
- `GET /audit-logs` — Searchable tenant audit log viewer
