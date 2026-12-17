# Software Requirements Specification (SRS)
## Multi-Tenant SaaS School Management System (SMS / School ERP)

**Version:** 1.0  
**Date:** 2026-12-14  
**Target Segment:** Nursery, Primary, and Middle Schools (Nursery to Class 8)  
**Technology Constraint:** JavaScript ES6+ only (no TypeScript)

---

## 1. Purpose & Scope

### 1.1 Product Vision
Build a commercially deployable, production-ready, multi-tenant SaaS School Management System (School ERP) enabling hundreds to thousands of independent schools (Nursery through Class 8) to manage academics, students, staff, biometric/manual attendance, fees, basic accounting, inventory, transport, admissions, timetables, examinations, communication, and a responsive Parent Web Portal from a single centralized platform.

### 1.2 Core Product Decisions
- **Deployment Model:** Multi-tenant SaaS with shared MongoDB Atlas database and strict logical tenant isolation (`tenantId`).
- **Access Pattern:** Individual school subdomains (`<school>.yourschoolerp.com`), platform admin portal (`admin.yourschoolerp.com`), and centralized API (`api.yourschoolerp.com`).
- **School Levels:** Nursery, LKG/KG, Class 1 to Class 8 (configurable per school).
- **Biometric Support:** Multi-brand adapter architecture (`ZKTeco`, `Realtime`, `eSSL`, `Generic Push`) plus an optional outbound-only Local Sync Agent for LAN-locked devices.
- **Accounting Scope:** Simplified school accounting (income, expenses, cash/bank accounts, payment vouchers, daily cashbook) rather than full double-entry accounting in v1.
- **Parent Experience:** Responsive web portal (mobile, tablet, desktop) — no separate native mobile app in v1.
- **Language:** JavaScript ES6+ only across frontend, backend, biometric service, and tests.

---

## 2. Stakeholders & User Personas

### 2.1 Platform Persona
| Role | Scope | Primary Responsibilities |
| :--- | :--- | :--- |
| **Super Admin** | Platform-wide | Onboard/activate/suspend schools, configure subscription plans, monitor MRR/usage/storage, manage global settings, audit platform logs. |

### 2.2 School Personas
| Role | Scope | Primary Responsibilities |
| :--- | :--- | :--- |
| **School Admin** | Assigned school | Full school configuration, academic structure, user/role management, approvals, reports, and oversight. |
| **Accountant** | Assigned school | Fee structures, fee collection, receipts, refunds, expenses, income entries, cashbook, financial reports. |
| **Teacher** | Assigned classes/subjects | Student view, daily student attendance, homework publishing, exam mark entry, performance remarks. |
| **Receptionist / Office Staff** | Assigned school | Admission enquiries, student registration, profile updates, ID card generation, authorized fee collection. |
| **Transport Manager** | Assigned school | Vehicles, drivers, routes, stops, student transport allocations, document expiry monitoring. |
| **Parent / Guardian** | Linked children only | View child profiles, attendance, pending/paid fees, receipts, exam results/report cards, homework, announcements, transport details. |
| **Custom Roles** | Assigned school | Granular permission sets (`view`, `create`, `update`, `delete`, `export`, `approve`, `manage`) created by School Admin. |

---

## 3. Functional Requirements

### 3.1 Multi-Tenant SaaS & Platform Administration
- **FR-01:** Schools register or are onboarded by Super Admin and receive a unique validated subdomain.
- **FR-02:** Every school-owned record enforces `tenantId` scoping; cross-tenant access is strictly prevented at middleware, service, repository, job, and file storage layers.
- **FR-03:** Configurable SaaS subscription plans (`Starter`, `Standard`, `Professional`, `Enterprise`) with monthly/annual pricing, student/staff limits, storage quotas, trial duration, module flags, and feature restrictions.
- **FR-04:** Subscription lifecycle management: trials, upgrades, downgrades, renewals, grace periods, expiry, suspension, SaaS invoices, and platform payment history (strictly isolated from school fee collection).

### 3.2 School Dashboard & Analytics
- **FR-05:** Live KPI metrics sourced exclusively from backend aggregation APIs: total students, staff, classes, today's student/staff attendance, daily/monthly fee collection, outstanding fees, monthly expenses, income vs. expenses, low-stock inventory alerts, transport stats, and recent audit activities.
- **FR-06:** Interactive Recharts visualizations filterable by academic session, class, section, and date range.

### 3.3 Student & Guardian Management
- **FR-07:** Full student registration with admission number (unique per tenant), personal details, blood group, photo, address, previous school, medical/emergency notes, academic session, class, section, and roll number.
- **FR-08:** Separate `Guardian` and `StudentGuardian` models supporting multiple guardians per child and one parent account linked to multiple children.
- **FR-09:** Student lifecycle operations: search/filter, document uploads (private signed URLs), status changes, promotions, class transfers, and historical academic preservation.
- **FR-10:** Bulk Excel/CSV import: downloadable template, column mapping, Zod/business validation, duplicate detection, preview, row-wise error export, background BullMQ processing for large files, and transaction-safe writes.
- **FR-11:** Student ID Card generation: individual and bulk PDF generation with configurable templates, school branding, student photo, QR/barcode, and emergency/guardian info.

### 3.4 Teacher & Staff Management
- **FR-12:** Unified `Employee` model for teaching and non-teaching staff with code, profile picture, qualifications, experience, designation, department, salary details, employment status, and private documents.
- **FR-13:** `TeacherAssignment` linking teachers to academic sessions, classes, sections, and subjects; leave management and attendance history.

### 3.5 Attendance & Biometric Integration
- **FR-14:** Daily class/section student attendance (`Present`, `Absent`, `Late`, `Leave`), bulk marking, corrections with audit trail, monthly percentages, absence alerts, and uniqueness constraint per `(tenantId, studentId, date, academicSessionId)`.
- **FR-15:** Staff attendance supporting both manual entry/correction and automated biometric sync.
- **FR-16:** Biometric device registry (brand, model, serial number, IP/port, sync status, error logs) decoupled behind `BaseAdapter` (`ZKTeco`, `Realtime`, `eSSL`, `GenericPush`).
- **FR-17:** Immutable `BiometricEvent` ingestion with `eventHash` deduplication, employee mapping, working-hours calculation, and zero raw biometric template storage.
- **FR-18:** Lightweight Local Sync Agent operating inside school LAN, initiating outbound HTTPS requests to cloud APIs with local SQLite/file buffering and retry for offline resilience.

### 3.6 Academics & Timetable
- **FR-19:** Configurable academic sessions, classes (Nursery–Class 8), sections, subjects, periods, class teachers, and roll-number generation.
- **FR-20:** Timetable scheduling per class/section and teacher with break periods and automatic teacher/classroom conflict detection.

### 3.7 Fees & Basic Accounting
- **FR-21:** Fee categories (Admission, Tuition, Annual, Exam, Transport, Activity, Custom), class-wise fee structures, student fee assignments, installments (monthly, quarterly, annual, custom), discounts/concessions/scholarships, and late penalties.
- **FR-22:** Partial payments, multiple payment methods (Cash, UPI, Bank Transfer, Cheque, future Gateway), payment idempotency keys, payment allocations, printable PDF receipts, and refunds/reversals.
- **FR-23:** Financial immutability: completed financial records are never silently mutated or deleted; reversals and audit logs preserve full lineage; MongoDB transactions protect multi-document mutations.
- **FR-24:** Basic accounting: cash & bank accounts, income entries (auto-linked to fee payments), expense categories, vendor management, expense vouchers/receipts, daily cashbook, and income vs. expense summaries.

### 3.8 Operations (Inventory, Transport, Admissions)
- **FR-25:** Inventory: categories, SKUs, suppliers, purchases, stock-in/out/adjustments via immutable `InventoryTransaction` records, minimum stock thresholds, and low-stock alerts.
- **FR-26:** Transport: vehicles (capacity, insurance/permit/fitness expiry alerts), drivers, routes, pickup/drop stops with timings, student allocations, and transport fees.
- **FR-27:** Admissions: online and walk-in enquiries, follow-up tracking, document verification, confirmation, and one-click conversion into `Student` + `Guardian` records.

### 3.9 Examinations, Homework, Communication & Parent Portal
- **FR-28:** Configurable grading systems, exam types, subject mark entry, attendance summaries, teacher remarks, and printable PDF report cards.
- **FR-29:** Homework assignments per class/subject with attachments and due dates; school/class announcements and holiday notifications.
- **FR-30:** Multi-channel queued notifications (In-App, Email, SMS, WhatsApp Business API) via tenant-configurable provider adapters and BullMQ retries.
- **FR-31:** Responsive Parent Web Portal strictly scoped to verified `StudentGuardian` links for viewing profiles, attendance, fees/receipts, results, homework, announcements, and transport.

---

## 4. Non-Functional Requirements

- **Security:** JWT + Refresh Token Rotation, bcrypt password hashing, RBAC + tenant verification on every request, Helmet, strict CORS, rate limiting, Zod validation, private object storage with signed URLs, OWASP protections, and zero secrets in frontend code.
- **Reliability & Data Integrity:** MongoDB transactions for financial and bulk conversion flows, idempotent payment & biometric ingestion, centralized error handling, Sentry monitoring, and automated backup/restore procedures.
- **Performance & Scalability:** Compound tenant-first MongoDB indexes, pagination on all list endpoints, Redis caching/queues (BullMQ) for heavy tasks (bulk Excel imports, bulk PDF ID cards/report cards, notification dispatch).
- **Usability & UI:** Minimal modern SaaS UI (Linear-inspired), light/dark theme support, responsive mobile/tablet/desktop layouts, skeleton loaders, empty/error states, confirmation dialogs, and toast feedback.
- **Maintainability:** Modular monolith backend (`model`, `routes`, `controller`, `service`, `repository`, `validation`, `tests`), Swagger/OpenAPI documentation, ESLint/ES6+ discipline, and automated Vitest + Supertest suites.
