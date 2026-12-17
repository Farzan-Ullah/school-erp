# RBAC Permission Matrix
## Granular Role-Based Access Control

---

## 1. Permission Format

Permissions use `<module>:<action>` notation. Supported actions:
- `view` — Read/list records
- `create` — Create new records
- `update` — Edit existing records
- `delete` — Soft-delete or deactivate records
- `export` — Export CSV/Excel/PDF reports & ID cards
- `approve` — Approve leaves, refunds, fee concessions, admissions
- `manage` — Full administrative configuration (structures, settings, roles, device keys)

---

## 2. Platform Roles (Separate Realm: `platformUsers`)

| Role | Scope | Capabilities |
| :--- | :--- | :--- |
| `super_admin` | Platform-wide | Full access to `tenants`, `plans`, `subscriptions`, `platformPayments`, `platformSettings`, `platformAuditLogs`. Cannot arbitrarily impersonate tenant financial mutations without audit logging. |
| `platform_support` | Platform-wide (restricted) | View tenants, subscriptions, usage metrics, and audit logs; no plan pricing mutation or school deletion. |

---

## 3. Default School Roles & Permission Matrix

Legend: `V` = view, `C` = create, `U` = update, `D` = delete, `E` = export, `A` = approve, `M` = manage.

| Module | School Admin | Accountant | Teacher | Receptionist | Transport Mgr | Parent |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **dashboard** | V | V (finance) | V (academic) | V (admissions) | V (transport) | — |
| **school_settings** | V, U, M | — | — | — | — | — |
| **roles_users** | V, C, U, D, M | — | — | — | — | — |
| **academics** | V, C, U, D, M | — | V | V | — | — |
| **timetable** | V, C, U, D, M | — | V (own/class) | V | — | — |
| **students** | V, C, U, D, E, M | V | V (assigned classes) | V, C, U, E | V (basic) | — *(via parent)* |
| **employees** | V, C, U, D, E, A, M | V (salary) | V (self) | V | — | — |
| **student_attendance** | V, C, U, E, M | — | V, C, U (assigned) | V | — | — |
| **staff_attendance** | V, C, U, E, M | V | V (self) | — | — | — |
| **biometrics** | V, C, U, D, M | — | — | — | — | — |
| **fees** | V, C, U, E, A, M | V, C, U, E, A, M | — | V, C (authorized collection) | — | — |
| **accounts** | V, C, U, E, A, M | V, C, U, E, M | — | — | — | — |
| **inventory** | V, C, U, D, E, M | V | — | V, C, U | — | — |
| **transport** | V, C, U, D, E, M | V (fees) | — | V | V, C, U, D, E, M | — |
| **admissions** | V, C, U, D, A, M | — | — | V, C, U | — | — |
| **examinations** | V, C, U, D, E, A, M | — | V, C, U (assigned marks) | V | — | — |
| **homework** | V, C, U, D | — | V, C, U, D (assigned) | — | — | — |
| **announcements** | V, C, U, D, M | — | V, C | V, C | — | — |
| **reports** | V, E | V, E (financial) | V, E (class) | V (admissions/student) | V, E (transport) | — |
| **audit_logs** | V, E | — | — | — | — | — |
| **parent_portal** | — | — | — | — | — | V (linked children only) |

---

## 4. Custom Roles & Multi-School Users

1. **Custom Roles:** School Admins can create custom roles per tenant (e.g., `Exam Coordinator`, `Librarian`, `Fee Counter Clerk`) by selecting any subset of permissions from the global `permissions` catalog.
2. **Multi-School Membership:** A single `User` (e.g., a parent with children in two schools, or a consultant) can hold separate `SchoolMembership` + `UserRole` records across multiple tenants. Permissions are **never shared** across tenants; `authorize()` resolves permissions strictly for `(req.user._id, req.tenant._id)`.
3. **Class/Teacher Scoping:** For `Teacher` roles without `students:manage` or `examinations:manage`, service-layer policy filters queries by `TeacherAssignment` (`classId`, `sectionId`, `subjectId`).
4. **Parent Scoping:** Parent APIs (`/api/v1/parent/*`) verify `parent_portal:view` AND an active `StudentGuardian` record for `(req.tenant.id, guardian.id, studentId)`.
