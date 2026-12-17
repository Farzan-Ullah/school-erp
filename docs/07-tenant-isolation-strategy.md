# Tenant Isolation Strategy
## Multi-Tenant Security & Data Isolation Architecture

---

## 1. Core Principle

**Zero-Trust Multi-Tenancy:** Every school operates as an isolated virtual ERP inside a shared database. Frontend subdomain routing and UI hiding are convenience layers only—security is strictly enforced at the API, service, repository, database, storage, queue, and real-time layers.

---

## 2. Threat Model & Mitigations

| Attack Vector | Mitigation |
| :--- | :--- |
| **Client spoofs `tenantId` in request body/query/header** | Server **ignores** any client-supplied `tenantId`. `tenantId` is resolved solely from the validated `Host` / subdomain (or signed JWT claim cross-checked against `Host`) after verifying `SchoolMembership`. |
| **IDOR via manipulated MongoDB `ObjectId`** | All queries run through `TenantRepository`, which injects `{ tenantId: ctx.tenantId }` into `findOne`, `find`, `updateOne`, `deleteOne`, and `aggregate` `$match` stages. Returning `null` yields `404 Not Found` (never leaking existence across tenants). |
| **User switches subdomains while holding valid JWT** | `resolveTenant` + `authenticate` verify `jwt.tenantId === resolvedTenant._id` (or for multi-school users, require an explicit verified `SchoolMembership` check and scoped token exchange). |
| **Super Admin vs. School User privilege confusion** | Separate collections (`platformUsers` vs. `users`), separate JWT `aud`/`realm` claims (`platform` vs. `tenant`), and separate route prefixes (`/api/v1/platform/*` vs. `/api/v1/*`). |
| **Cross-tenant data leak in background jobs / exports** | BullMQ payloads embed `tenantId`; workers instantiate `TenantRepository(job.data.tenantId)` and reject jobs missing valid tenant context. Generated PDFs/Excels are stored under `tenants/<tenantId>/...`. |
| **Cross-tenant file downloads via predictable URLs** | All files are private in S3/Cloudinary (`tenants/<tenantId>/...`). Download endpoints verify `file.tenantId.equals(req.tenantId)` and user RBAC before generating a short-lived pre-signed URL. |
| **Cross-tenant Socket.IO broadcasts** | Socket.IO handshake runs `resolveTenant` and `authenticate`; sockets only join rooms prefixed with `tenant:<tenantId>:...`. |
| **Parent views another student's data** | Parent routes additionally verify an active `StudentGuardian` record matching `(tenantId, guardianUserId, studentId)`. |

---

## 3. Tenant Resolution Pipeline

```
Incoming HTTP Request
  │
  ├─► 1. Extract & normalize Host header (strip port, lowercase)
  ├─► 2. Validate against TRUSTED_BASE_DOMAINS (e.g., yourschoolerp.com, localhost)
  │       └─ Reject untrusted Host headers (400/403)
  │
  ├─► 3. Branch by Host:
  │       ├─ admin.<baseDomain>  ──► Platform Context (realm = 'platform')
  │       ├─ <sub >.<baseDomain> ──► Lookup Tenant by subdomain (cached in Redis + fallback DB)
  │       └─ <baseDomain>        ──► Public SaaS routes only (/health, /public/plans, /public/register-school)
  │
  ├─► 4. Validate Tenant Status:
  │       ├─ Not found  ──► 404 Tenant Not Found
  │       ├─ Suspended  ──► 403 School Suspended (allow read-only billing/support message if applicable)
  │       └─ Active/Trial ► Attach req.tenant = { id, subdomain, name, planId, features, settings }
  │
  ├─► 5. Authenticate JWT (if protected route):
  │       ├─ Verify signature + expiry + tokenVersion
  │       ├─ Ensure token.realm matches route realm ('tenant' vs 'platform')
  │       ├─ Verify active SchoolMembership(userId, req.tenant.id)
  │       └─ Attach req.user & req.permissions
  │
  └─► 6. Execute Controller -> Service -> TenantRepository(req.tenant.id)
```

*Note on `api.yourschoolerp.com`:* When SPA frontend calls `api.yourschoolerp.com` from `<school>.yourschoolerp.com`, the browser `Origin` (or signed tenant subdomain resolution via `X-Tenant-Subdomain` validated against allowed origins and JWT `tenantId`) is strictly verified so an attacker cannot pair `sunrise` JWT with `greenvalley` header. Whenever possible, calling `https://<school>.yourschoolerp.com/api/v1` via reverse proxy eliminates header mismatch vectors altogether; when `api.yourschoolerp.com` is used, `Origin` subdomain + `X-Tenant-Subdomain` + `JWT.tenantId` must all match.

---

## 4. Database Enforcement Rules

### 4.1 Mongoose `tenantScopePlugin`
Every tenant-owned schema applies `tenantScopePlugin`:
- Automatically adds `tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true }` if not explicitly declared.
- Prevents `save()` without `tenantId`.
- Pre-hooks on `find`, `findOne`, `countDocuments`, `updateOne`, `updateMany`, `findOneAndUpdate`, `deleteOne` throw an internal error if `tenantId` is missing from the query filter or `query.getOptions().bypassTenantScope` is not explicitly authorized (system/migration use only).
- Pre-hook on `aggregate` verifies the first pipeline stage is `$match` containing `tenantId`.

### 4.2 Tenant-Aware Repository (`TenantRepository`)
```javascript
// Conceptual contract
class TenantRepository {
  constructor(Model, tenantId) {
    if (!tenantId) throw new Error('TenantRepository requires tenantId');
    this.Model = Model;
    this.tenantId = tenantId;
  }
  find(filter = {}, options = {}) {
    return this.Model.find({ ...filter, tenantId: this.tenantId }, null, options);
  }
  findById(id, options = {}) {
    return this.Model.findOne({ _id: id, tenantId: this.tenantId }, null, options);
  }
  create(data, session = null) {
    const payload = Array.isArray(data)
      ? data.map((d) => ({ ...d, tenantId: this.tenantId }))
      : { ...data, tenantId: this.tenantId };
    return this.Model.create(payload, session ? { session } : undefined);
  }
}
```
Notice `findById` uses `findOne({ _id: id, tenantId: this.tenantId })` — never `Model.findById(id)`.

---

## 5. Subdomain Governance & Custom Domains

- **Reserved Subdomains:** `www`, `api`, `admin`, `app`, `auth`, `mail`, `smtp`, `ftp`, `cdn`, `static`, `assets`, `billing`, `support`, `docs`, `status`, `blog`, `staging`, `dev`, `test`.
- **Subdomain Format:** `^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$` (3–32 chars, lowercase alphanumeric + hyphens).
- **Future Custom Domains:** `Tenant` schema reserves `customDomain: { type: String, unique: true, sparse: true }` and `customDomainVerified: Boolean` for TLS SNI / CNAME routing in later releases.

---

## 6. Automated Verification Gate

Every release must pass the **Cross-Tenant Isolation Test Suite** (`tests/integration/tenantIsolation.test.js`):
- Seeds Tenant A (`sunrise`) and Tenant B (`greenvalley`).
- Attempts CRUD, ID manipulation, bulk export, file download, report generation, parent portal lookup, and BullMQ job execution across tenant boundaries.
- Asserts `403` or `404` on all cross-tenant attempts and `0` leaked records.
