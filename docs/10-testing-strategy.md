# Testing Strategy
## Quality Assurance, Security & Verification Plan

---

## 1. Testing Stack & Standards

- **Runner:** `Vitest` (backend & frontend)
- **HTTP Integration:** `Supertest`
- **Database Isolation in Tests:** `mongodb-memory-server` (replica-set mode so MongoDB multi-document transactions are genuinely exercised!) or dedicated isolated test DB.
- **Mocking Policy:** Only external third-party transports (SMTP/SMS/WhatsApp HTTP APIs, S3/Cloudinary SDK, hardware TCP sockets) are mocked; database constraints, indexes, Zod validation, JWT rotation, RBAC, and transactions run against real implementations.

---

## 2. Test Layers

### 2.1 Unit Tests (`backend/tests/unit/`, `frontend/src/**/*.test.jsx`)
- Zod validation schemas (students, fees, attendance, tenants).
- `TenantRepository` and `tenantScopePlugin` enforcement (assert error thrown if `tenantId` omitted).
- Fee installment allocation & outstanding balance math, late fee/concession edge cases.
- Biometric event hash generation, duplicate suppression, working hours calculation.
- Timetable conflict detection logic.
- Frontend React components, form validation, permission gate hooks.

### 2.2 Integration & API Tests (`backend/tests/integration/`)
1. **Authentication & Session Security:**
   - Valid login, invalid credentials, brute-force `loginAttempts` rate limit.
   - Expired access token rejection (`401`).
   - Refresh token rotation: old refresh token fails after rotation; **reuse of rotated token revokes entire token family**.
   - Logout & password reset flows.
2. **Multi-Tenant Isolation (Mandatory Gate):**
   - Seed School A (`sunrise`) and School B (`greenvalley`).
   - Verify School A JWT cannot read/modify/delete School B students, employees, fees, receipts, accounts, inventory, transport, exams, reports, files, or background `importJobs` — even when swapping `ObjectId`s or forging headers.
   - Verify Super Admin tokens cannot access tenant endpoints as school staff and vice versa.
   - Verify Parent in School A cannot query another parent's child in School A or any child in School B.
3. **RBAC & Plan Gating:**
   - Verify every role (`School Admin`, `Accountant`, `Teacher`, `Receptionist`, `Transport Manager`, `Parent`, custom role) against allowed and forbidden routes/actions (`403`).
   - Verify suspended school returns `403` and plan student/staff limits block over-quota creation.
4. **Financial Integrity:**
   - Full payment, partial payment across multiple installments, overpayment guard.
   - Payment idempotency: duplicate submission with same `idempotencyKey` returns original receipt without double-crediting.
   - Refund/reversal creates immutable reversal + cashbook debit + restores outstanding balance.
   - Cashbook running balance reconciliation matches `sum(credits) - sum(debits)`.
5. **Biometric & Attendance:**
   - Uniqueness check preventing duplicate `(tenantId, studentId, date)` attendance.
   - Adapter contract tests (`zkteco`, `realtime`, `essl`, `genericPush`) using simulated payloads.
   - Duplicate punch `eventHash` rejection, unmapped employee code handling, offline retry queue flush.
6. **Excel Import & PDF Generation:**
   - Valid XLSX/CSV import, duplicate admission number rejection, row-wise error report generation.
   - Individual & bulk Student ID card PDF generation, Fee Receipt PDF, Report Card PDF.

---

## 3. Phase Exit Gate Checklist

Before marking any phase complete:
1. `npm test` passes in `backend/` with zero skipped assertions.
2. `npm test` passes in `frontend/`.
3. Cross-tenant isolation test suite passes 100%.
4. Swagger/OpenAPI spec validates cleanly.
5. `DEVELOPMENT_STATUS.md` and `CHANGELOG.md` are updated.
