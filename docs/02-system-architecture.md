# System Architecture Document
## Multi-Tenant SaaS School Management System (SMS)

---

## 1. Architectural Style

The platform uses a **Modular Monolith** backend paired with a **Single-Page Application (SPA)** frontend, supported by **Redis/BullMQ** asynchronous workers, **MongoDB Atlas**, **S3/Cloudinary** private object storage, and a separately deployable **Biometric Local Sync Agent / Service**.

This balances rapid commercial delivery, strong transactional consistency, and clear module boundaries that allow future microservice extraction (e.g., `biometric-service`, `report-worker`) without rewriting business logic.

---

## 2. High-Level System Topology

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        SA["Super Admin SPA (admin.yourschoolerp.com)"]
        SCH["School ERP & Parent Portal SPA (*.yourschoolerp.com)"]
        LAN["School LAN Biometric Sync Agent"]
    end

    subgraph Edge["Edge / Proxy Layer"]
        DNS["Wildcard DNS + TLS (*.yourschoolerp.com)"]
        RL["Rate Limiter + Helmet + CORS"]
    end

    subgraph App["Backend Modular Monolith (Node.js + Express.js)"]
        TR["Tenant Resolution & Auth Middleware"]
        API["REST API (/api/v1)"]
        WS["Socket.IO Server (Tenant-Scoped Rooms)"]
        SVC["Domain Services & Tenant-Aware Repositories"]
    end

    subgraph Async["Background Workers (BullMQ)"]
        IMP["Excel Import Worker"]
        PDF["PDF Generator Worker (ID Cards / Report Cards / Receipts)"]
        NOTIF["Notification Worker (Email / SMS / WhatsApp / In-App)"]
        BIOQ["Biometric Sync & Attendance Calc Worker"]
    end

    subgraph Data["Data & External Services"]
        MDB[("MongoDB Atlas (Shared DB, tenantId Isolated)")]
        RED[("Redis (Queues, Rate Limits, Cache)")]
        OBJ[("AWS S3 / Cloudinary (Private Buckets, Tenant Prefixes)")]
        EXT["Email / SMS / WhatsApp Providers"]
    end

    SA --> DNS
    SCH --> DNS
    LAN -->|Outbound HTTPS| API
    DNS --> RL --> TR --> API
    SCH <-->|JWT Auth| WS
    API --> SVC
    SVC --> MDB
    SVC --> OBJ
    SVC --> RED
    RED --> IMP & PDF & NOTIF & BIOQ
    IMP & PDF & NOTIF & BIOQ --> MDB
    PDF --> OBJ
    NOTIF --> EXT
```

---

## 3. Subdomain & Routing Architecture

| Hostname | Purpose | Auth Realm |
| :--- | :--- | :--- |
| `yourschoolerp.com` | Marketing / SaaS landing & School Registration | Public |
| `admin.yourschoolerp.com` | Super Admin SaaS Console | `platformUsers` |
| `<subdomain>.yourschoolerp.com` | School ERP & Parent Portal for that tenant | `users` + `schoolMemberships` |
| `api.yourschoolerp.com` | Centralized REST API (`/api/v1`) & Socket.IO | Platform or Tenant JWT |

---

## 4. Backend Modular Structure

Located in `backend/src/`:

- **`config/`**: Environment loader (validated via Zod), MongoDB connection, Redis connection, S3/Cloudinary client, Swagger/OpenAPI spec config, logger (Pino/Winston).
- **`database/`**: Mongoose plugins (e.g., `tenantScopePlugin`, `softDeletePlugin`, `auditPlugin`), transaction helper (`withTransaction`), seeders, index synchronizer.
- **`middleware/`**:
  - `resolveTenant.js`: Hostname parsing, subdomain lookup, tenant status enforcement (`active` vs `suspended`), request context attachment.
  - `authenticate.js`: JWT access token verification, token blacklist/version checks, platform vs. school user separation.
  - `authorize.js`: Membership verification + granular RBAC permission checks + subscription feature/module gate checks.
  - `validate.js`: Zod schema validation for `body`, `query`, `params`.
  - `errorHandler.js`: Standardized error mapping, Mongoose duplicate/validation error normalization, Sentry reporting.
- **`repositories/`**: `BaseRepository` and `TenantRepository` enforcing `tenantId` filter injection on every read, update, aggregate, and delete operation.
- **`modules/`**: Self-contained vertical modules (`tenants`, `auth`, `users`, `roles`, `students`, `guardians`, `employees`, `academics`, `attendance`, `biometric`, `fees`, `accounts`, `inventory`, `transport`, `admissions`, `examinations`, `homework`, `notifications`, `subscriptions`, `reports`). Each module contains `*.model.js`, `*.routes.js`, `*.controller.js`, `*.service.js`, `*.repository.js`, `*.validation.js`.
- **`jobs/`**: BullMQ queue producers and worker processors (`importQueue`, `pdfQueue`, `notificationQueue`, `biometricQueue`).
- **`integrations/`**:
  - Storage providers (`s3Storage.js`, `cloudinaryStorage.js`).
  - Notification providers (`emailAdapter.js`, `smsAdapter.js`, `whatsappAdapter.js`).
- **`biometric-service/`** (separately deployable or modular package):
  - `adapters/` (`baseAdapter.js`, `zktecoAdapter.js`, `realtimeAdapter.js`, `esslAdapter.js`, `genericPushAdapter.js`).
  - `deviceManager.js`, `eventProcessor.js`, `syncScheduler.js`, `employeeMapper.js`, `eventValidator.js`.
  - `local-agent/`: Lightweight Node.js agent for school LAN installations with offline SQLite/JSON queue and outbound TLS sync.

---

## 5. Frontend Architecture

Located in `frontend/src/`:

- **State Management Split:**
  - **Redux Toolkit (`app/store.js`)**: Auth session, active user/tenant metadata, resolved permissions, UI theme (light/dark), sidebar state.
  - **TanStack Query**: All server state (paginated tables, dashboard analytics, student/fee details, background job polling, optimistic updates, cache invalidation keyed by `[tenantSubdomain, resource, params]`).
- **Networking (`services/apiClient.js`)**:
  - Axios instance configured with `withCredentials: true` (if cookie refresh) or secure refresh rotation interceptor with single-flight promise lock so concurrent 401 responses share one refresh call.
- **Validation & Forms**: React Hook Form + `@hookform/resolvers/zod` sharing validation rules aligned with backend Zod contracts.
- **UI System**: Tailwind CSS + shadcn/ui primitives + Lucide icons + Recharts for analytics.
- **Portal Separation**:
  - Experience A: Super Admin UI (`/platform/*` when on `admin.*`).
  - Experience B: School ERP UI (`/*` for school staff roles).
  - Experience C: Parent Portal UI (`/parent/*` responsive layout for Parent/Guardian role).

---

## 6. Key Cross-Cutting Workflows

### 6.1 Financial Transaction Flow (Idempotent + Atomic)
1. Client generates UUID `idempotencyKey` per payment submission.
2. Backend starts MongoDB transaction (`session.withTransaction`).
3. Checks existing `FeePayment` for `(tenantId, idempotencyKey)`; returns existing receipt if already processed.
4. Verifies `StudentFeeAssignment` and `FeeInstallment` balances inside transaction.
5. Creates immutable `FeePayment`, `PaymentAllocation`(s), `FeeReceipt`, `IncomeEntry`, and `CashbookEntry` (updating `Account` balance).
6. Logs `AuditLog` and commits transaction; queues receipt notification asynchronously via BullMQ.

### 6.2 Background Job Tenant Propagation
Every BullMQ job payload includes `{ tenantId, triggeredByUserId, correlationId }`. Workers validate tenant existence and active status before touching MongoDB or S3, and use `TenantRepository(tenantId)` exclusively.

### 6.3 File Security Flow
1. Uploads validate MIME type, extension, and max byte size via Multer memory/stream filter.
2. Files are uploaded to private S3/Cloudinary paths prefixed by `tenants/<tenantId>/<module>/<entityId>/<uuid>.<ext>`.
3. Metadata is saved in `files` collection with `tenantId` and `visibility: 'private'`.
4. Downloads verify `tenantId` + RBAC permission (or parent child link), then issue a short-lived signed URL (e.g., 5 minutes) without ever exposing bucket credentials.
