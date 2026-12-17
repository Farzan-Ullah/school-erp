# Environment Configuration
## Backend, Frontend, Workers & Biometric Local Agent

All environment variables are validated at startup using **Zod**. Missing or malformed required secrets fail fast on boot. Secrets must **never** be prefixed with `VITE_` or exposed to the frontend bundle.

---

## 1. Backend (`backend/.env.example`)

| Variable | Required | Example | Purpose |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Yes | `development` | `development` / `staging` / `production` / `test` |
| `PORT` | Yes | `5000` | Express HTTP + Socket.IO port |
| `APP_NAME` | Yes | `YourSchoolERP` | Service identifier |
| `TRUSTED_BASE_DOMAINS` | Yes | `localhost,yourschoolerp.com` | Allowed base domains for Host validation |
| `ADMIN_SUBDOMAIN` | Yes | `admin` | Subdomain reserved for Super Admin |
| `API_SUBDOMAIN` | Yes | `api` | Subdomain for centralized API |
| `MONGODB_URI` | Yes | `mongodb+srv://...` | MongoDB Atlas / local connection URI |
| `REDIS_URL` | Yes | `redis://127.0.0.1:6379` | Redis for BullMQ, rate limits, tenant cache |
| `JWT_ACCESS_SECRET` | Yes | `64-char-hex-secret` | Signing key for tenant access tokens |
| `JWT_REFRESH_SECRET` | Yes | `64-char-hex-secret` | Signing key for tenant refresh tokens |
| `PLATFORM_JWT_ACCESS_SECRET` | Yes | `64-char-hex-secret` | Separate signing key for Super Admin tokens |
| `PLATFORM_JWT_REFRESH_SECRET` | Yes | `64-char-hex-secret` | Separate refresh key for Super Admin |
| `JWT_ACCESS_EXPIRES_IN` | Yes | `15m` | Short-lived access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | Yes | `7d` | Rotating refresh token TTL |
| `BCRYPT_SALT_ROUNDS` | Yes | `12` | Password hashing cost factor |
| `CORS_ALLOWED_ORIGINS` | Yes | `http://localhost:5173,https://*.yourschoolerp.com` | Wildcard subdomain origin validator |
| `STORAGE_PROVIDER` | Yes | `s3` | `s3` or `cloudinary` (or `local` in dev/test) |
| `AWS_REGION` | Cond | `ap-south-1` | S3 region |
| `AWS_S3_BUCKET` | Cond | `sms-private-documents` | Private bucket name |
| `AWS_ACCESS_KEY_ID` | Cond | `...` | S3 IAM key |
| `AWS_SECRET_ACCESS_KEY` | Cond | `...` | S3 IAM secret |
| `CLOUDINARY_CLOUD_NAME` | Cond | `...` | Cloudinary config (if `cloudinary`) |
| `CLOUDINARY_API_KEY` | Cond | `...` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cond | `...` | Cloudinary API secret |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | No | `smtp.resend.com` | Email notifications & password resets |
| `SENTRY_DSN` | No | `https://...@sentry.io/...` | Error monitoring |
| `SWAGGER_ENABLED` | No | `true` | Enable `/api/v1/docs` |

---

## 2. Frontend (`frontend/.env.example`)

| Variable | Required | Example | Purpose |
| :--- | :---: | :--- | :--- |
| `VITE_API_BASE_URL` | Yes | `http://localhost:5000/api/v1` | Backend API base URL (or `/api/v1` behind reverse proxy) |
| `VITE_WS_URL` | Yes | `http://localhost:5000` | Socket.IO server origin |
| `VITE_BASE_DOMAIN` | Yes | `localhost` | Base domain for subdomain parsing (`yourschoolerp.com` in prod) |
| `VITE_ADMIN_SUBDOMAIN` | Yes | `admin` | Super Admin subdomain identifier |
| `VITE_SENTRY_DSN` | No | `...` | Frontend error tracking |

---

## 3. Biometric Local Sync Agent (`biometric-service/local-agent/.env.example`)

| Variable | Required | Example | Purpose |
| :--- | :---: | :--- | :--- |
| `CLOUD_API_URL` | Yes | `https://sunrise.yourschoolerp.com/api/v1` | Tenant-scoped ingestion endpoint |
| `DEVICE_ID` | Yes | `65f...` | Registered biometric device ObjectId |
| `DEVICE_API_SECRET` | Yes | `dev_secret_...` | Device-scoped ingestion secret |
| `DEVICE_MANUFACTURER` | Yes | `zkteco` | Adapter key |
| `DEVICE_IP` | Yes | `192.168.1.201` | Local LAN device IP |
| `DEVICE_PORT` | Yes | `4370` | Local LAN device port |
| `SYNC_INTERVAL_MS` | Yes | `60000` | Poll interval |
| `OFFLINE_QUEUE_PATH` | Yes | `./data/pending-events.json` | Local retry store during internet outage |

---

## 4. Environment Profiles

- **Development:** Local MongoDB/Atlas dev DB, local Redis, local `.localhost` subdomain testing (`admin.localhost:5173`, `sunrise.localhost:5173`), Swagger enabled, verbose logs.
- **Staging:** Production-mirror TLS wildcard (`*.staging.yourschoolerp.com`), MongoDB Atlas staging cluster, Redis Cloud/managed, S3 staging bucket, Sentry `environment=staging`.
- **Production:** Strict HTTPS + HSTS, wildcard DNS/SSL (`*.yourschoolerp.com`), Atlas M10+ with automated daily snapshots & PITR, Redis persistence, strict rate limiting, Sentry alerts.
