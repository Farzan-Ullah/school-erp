# Production Deployment, Wildcard DNS & Backup/Restore Runbook

---

## 1. Infrastructure Architecture

- **Frontend SPA (`frontend/`):** Deployed to **Vercel** (or Nginx container) with wildcard custom domain `*.yourschoolerp.com` and `yourschoolerp.com`.
- **Backend Modular Monolith (`backend/`):** Deployed to **Render / Railway / VPS (Docker)** behind TLS termination, exposed at `api.yourschoolerp.com` (or reverse-proxied under `/api/v1` per subdomain).
- **Database:** **MongoDB Atlas** (M10+ Replica Set required for multi-document financial ACID transactions, continuous backup + Point-in-Time Recovery enabled).
- **Cache & Queues:** Managed **Redis** (TLS enabled) for BullMQ background workers, rate limiting, and tenant lookup caching.
- **Object Storage:** **AWS S3** (private bucket, block all public access) or **Cloudinary** (`authenticated` / private delivery) accessed strictly through time-limited signed URLs.
- **Biometric Sync:** School LANs running `biometric-service/local-agent` initiate outbound HTTPS connections to `https://<school>.yourschoolerp.com/api/v1/biometric/events/ingest`.

---

## 2. Wildcard DNS & SSL Configuration

1. Configure DNS records:
   - `A / ALIAS` `yourschoolerp.com` -> Vercel / Edge Proxy
   - `CNAME` `*.yourschoolerp.com` -> Vercel / Edge Proxy
   - `CNAME` `api.yourschoolerp.com` -> Backend Load Balancer / Render / Railway
2. Enable **Wildcard TLS Certificate** (`*.yourschoolerp.com` + `yourschoolerp.com`) via Let's Encrypt DNS-01 / Vercel / Cloudflare.
3. Set backend env:
   - `TRUSTED_BASE_DOMAINS=yourschoolerp.com`
   - `CORS_ALLOWED_ORIGINS=https://yourschoolerp.com,https://*.yourschoolerp.com`
   - `NODE_ENV=production`
   - `SWAGGER_ENABLED=false` (or restrict behind VPN/admin auth).

---

## 3. Initial Production Bootstrap

```bash
cd backend
npm ci --omit=dev
npm run seed   # Seeds global permissions catalog, 4 subscription plans, and initial Super Admin
npm start
```

---

## 4. Database Backup & Restore Procedures

### 4.1 Automated MongoDB Atlas Backups
- Enable **Cloud Backups** with daily snapshots (retention 30 days) and **Continuous Point-in-Time Recovery (PITR)**.

### 4.2 Manual Backup (`mongodump`)
```bash
mongodump --uri="$MONGODB_URI" --gzip --archive="sms-backup-$(date +%Y%m%d-%H%M%S).gz"
```

### 4.3 Restore Verification (`mongorestore`)
```bash
mongorestore --uri="$MONGODB_URI_STAGING" --gzip --archive="sms-backup-YYYYMMDD-HHMMSS.gz" --drop
```
- Always test restores into a staging cluster quarterly and verify tenant counts (`tenants`, `students`, `feePayments`, `cashbookEntries`) before signing off.

---

## 5. Monitoring & Incident Checklist
- Configure `SENTRY_DSN` on backend and `VITE_SENTRY_DSN` on frontend.
- Monitor `/health` uptime every 30 seconds.
- Rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PLATFORM_JWT_ACCESS_SECRET`, and `PLATFORM_JWT_REFRESH_SECRET` securely if compromise is ever suspected (invalidating active refresh families immediately).
