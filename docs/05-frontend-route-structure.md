# Frontend Route Structure
## React Router DOM Architecture (ES6+ SPA)

The frontend resolves its active **Experience Context** from `window.location.hostname` (plus dev fallback via `VITE_DEV_TENANT_MODE` or local `.localhost` subdomains like `sunrise.localhost:5173`, `admin.localhost:5173`):
1. **Public / Apex (`yourschoolerp.com`)**: SaaS landing & school registration.
2. **Experience A — SaaS Super Admin (`admin.yourschoolerp.com`)**: Platform console.
3. **Experience B — School ERP (`<school>.yourschoolerp.com`)**: Staff/Admin ERP.
4. **Experience C — Parent Portal (`<school>.yourschoolerp.com/parent/*`)**: Responsive parent portal when logged-in user holds `parent` role (or selects parent portal view).

---

## 1. Public & Auth Routes

| Path | Page / Component | Access |
| :--- | :--- | :--- |
| `/` *(apex only)* | SaaS Landing & School Onboarding Wizard | Public |
| `/login` | Branded School Login (or Super Admin Login on `admin.*`) | Public (Guest) |
| `/forgot-password` | Request Password Reset | Public (Guest) |
| `/reset-password` | Set New Password via Token | Public (Guest) |
| `/unauthorized` | 403 Permission Denied Page | Authenticated |
| `*` | 404 Not Found Page | All |

---

## 2. Experience A: SaaS Super Admin (`admin.*`)

Guarded by `<PlatformAuthGuard>`:

| Path | Page / View |
| :--- | :--- |
| `/platform/dashboard` | Platform KPIs, MRR charts, storage & usage overview |
| `/platform/schools` | Registered schools table, search/filter, onboard modal |
| `/platform/schools/:id` | School detail, limits, subscription, suspend/activate, activity |
| `/platform/plans` | Configurable plans (`Starter`, `Standard`, `Professional`, `Enterprise`) |
| `/platform/subscriptions` | Subscriptions lifecycle (renew, upgrade/downgrade, grace periods) |
| `/platform/revenue` | SaaS payments, invoices, revenue trends |
| `/platform/audit-logs` | Platform-wide audit log explorer |
| `/platform/settings` | Global platform configuration |

---

## 3. Experience B: School ERP (`<school>.*`)

Guarded by `<TenantAuthGuard>` + `<PermissionGuard permission="...">` wrapped in `<ErpLayout>` (Linear-style sidebar, tenant branding, session switcher, light/dark toggle, notification bell):

| Module | Route Path | Purpose |
| :--- | :--- | :--- |
| **Dashboard** | `/dashboard` | Live KPIs, attendance/fee/expense Recharts, filters, recent activity |
| **Students** | `/students` | Student directory, search, advanced filters, export |
| | `/students/new` | Student & guardian admission form |
| | `/students/import` | Excel/CSV bulk import wizard + job history |
| | `/students/id-cards` | Individual & bulk ID card template/PDF generator |
| | `/students/:id` | Student profile tabs (Overview, Guardians, Docs, Fees, Attendance, History) |
| | `/students/:id/edit` | Edit student profile |
| **Employees** | `/employees` | Teaching & non-teaching staff directory |
| | `/employees/new` | Employee registration |
| | `/employees/:id` | Employee profile, docs, attendance, leaves |
| | `/teachers/assignments` | Class/section/subject teacher assignments |
| **Academics** | `/academics/sessions` | Academic sessions management |
| | `/academics/classes` | Nursery–Class 8 & sections setup |
| | `/academics/subjects` | Subjects & class-subject mapping |
| | `/academics/periods` | Bell schedule / periods |
| | `/academics/timetable` | Class, section & teacher timetable grid + conflict checker |
| **Attendance** | `/attendance/students` | Daily class/section bulk marking & monthly view |
| | `/attendance/staff` | Manual staff attendance & working hours |
| | `/biometric/devices` | Biometric device registry, adapter config, connection test |
| | `/biometric/logs` | Immutable punch events, unmapped codes, sync jobs |
| **Fees & Accounts** | `/fees/structures` | Categories & class-wise fee structures |
| | `/fees/collect` | Fee counter (student lookup, installment allocation, partial pay, receipt) |
| | `/fees/dues` | Pending fees & defaulter follow-up |
| | `/fees/payments` | Payment history, receipts, refunds |
| | `/accounts` | Cash & bank accounts |
| | `/accounts/income` | Income entries |
| | `/accounts/expenses` | Expense vouchers, categories & vendors |
| | `/accounts/cashbook` | Daily cashbook ledger & income vs. expense view |
| **Inventory** | `/inventory/items` | Item catalog, SKU, low-stock alerts |
| | `/inventory/purchases` | Purchase entries & suppliers |
| | `/inventory/transactions` | Stock in/out/adjustment log |
| **Transport** | `/transport/vehicles` | Fleet & insurance/permit/fitness expiry alerts |
| | `/transport/drivers` | Driver registry & licenses |
| | `/transport/routes` | Routes, stops & pickup/drop timings |
| | `/transport/assignments` | Student transport allocation & transport fees |
| **Admissions** | `/admissions/enquiries` | Admission enquiry pipeline, follow-ups & student conversion |
| **Examinations** | `/examinations` | Exam setup & grading systems |
| | `/examinations/:id/marks` | Subject-wise mark entry |
| | `/examinations/:id/report-cards` | Printable PDF report card generator |
| **Communication** | `/homework` | Class/subject homework assignments |
| | `/announcements` | School notices, holidays & events |
| **Reports** | `/reports` | Unified report launcher (Students, Attendance, Fees, Expenses, Inventory, Transport) with PDF/Excel export |
| **Settings** | `/settings/school` | School profile, branding/logo, notification preferences |
| | `/settings/roles` | Roles & granular permission matrix editor |
| | `/settings/users` | School user accounts & role assignments |
| | `/settings/audit-logs` | School audit trail |

---

## 4. Experience C: Parent Web Portal (`<school>.*/parent/*`)

Guarded by `<TenantAuthGuard>` + `<ParentGuard>` inside responsive `<ParentLayout>` (mobile bottom nav + desktop sidebar, child selector dropdown):

| Path | Page / View |
| :--- | :--- |
| `/parent/dashboard` | Summary for selected child (attendance %, next fee due, latest homework/notices) |
| `/parent/children` | Linked children switcher & profile cards |
| `/parent/attendance` | Daily & monthly attendance calendar + percentages |
| `/parent/fees` | Pending installments, payment history & PDF receipt downloads |
| `/parent/results` | Exam marks & printable report card download |
| `/parent/homework` | Subject-wise homework & attachments |
| `/parent/announcements` | School notices & holiday calendar |
| `/parent/transport` | Assigned bus/van, route, stop & pickup/drop timings |
