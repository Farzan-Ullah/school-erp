# Free-Tier Live Deployment Guide ($0/Month Stack)

Deploy **YourSchoolERP** live to the internet with **$0 monthly server cost** using:

| Layer | Provider (Free Tier) | Purpose |
| :--- | :--- | :--- |
| **Database** | **MongoDB Atlas (M0 Free)** | 512 MB Replica Set (supports ACID financial transactions) |
| **Backend API** | **Render.com (Free Web Service)** | Node.js + Express API + Socket.IO + `/health` |
| **Frontend UI** | **Vercel (Free Hobby)** *(or Netlify Free)* | React + Vite SPA (`frontend/vercel.json` & `_redirects` included) |
| **Keep-Alive (Optional)** | **cron-job.org / UptimeRobot (Free)** | Pings `/health` every 10–14 min to reduce Render Free cold starts |

> **No Redis or Paid Domain Required:** BullMQ/Redis is optional on boot, and `frontend/src/utils/tenantContext.js` + `backend/src/middleware/resolveTenant.js` automatically support single-URL free hosts (`*.vercel.app`, `*.netlify.app`, `*.onrender.com`) via `?tenant=<school>` and workspace selection until you connect a custom wildcard domain.

---

## Step 1: Push Project to GitHub

If you haven't initialized Git yet:

```bash
cd f:\sms
git init
git add .
git commit -m "Prepare YourSchoolERP for free cloud deployment"
git branch -M main
git remote add origin https://github.com/<your-username>/yourschoolerp.git
git push -u origin main
```

Make sure `backend/.env`, `frontend/.env`, `node_modules/`, and `backend/storage/` are NOT committed if you have local secrets (keep `.env.example` files committed).

---

## Step 2: Create Free MongoDB Atlas Database (M0)

1. Sign in at [cloud.mongodb.com](https://cloud.mongodb.com/) and create a **Free M0 Cluster**.
2. Create a **Database User** (username + strong password; avoid `@`, `:`, `/` in password or URL-encode them).
3. Under **Network Access**, click **Add IP Address** -> **Allow Access from Anywhere (`0.0.0.0/0`)** (required because Render Free uses dynamic outbound IPs).
4. Click **Connect -> Drivers -> Node.js** and copy your connection string, e.g.:
   ```text
   mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/sms_saas_prod?retryWrites=true&w=majority
   ```

---

## Step 3: Deploy Backend on Render.com (Free)

You can deploy via the included root **`render.yaml`** Blueprint or create the Web Service manually:

1. Go to [dashboard.render.com](https://dashboard.render.com/) -> **New +** -> **Web Service** (or **Blueprint** to auto-read `render.yaml`).
2. Connect your GitHub repository.
3. Configure service settings (**leave Root Directory blank / `.`** so `backend/` can import `biometric-service/`):
   - **Environment:** `Node`
   - **Plan:** `Free`
   - **Build Command:** `cd backend && npm ci --omit=dev`
   - **Start Command:** `cd backend && npm start`
   - **Health Check Path:** `/health`
4. Add Environment Variables:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `AUTO_INDEX=true` *(builds MongoDB unique & compound indexes on initial boot)*
   - `MONGODB_URI=<your MongoDB Atlas M0 URI>`
   - `JWT_ACCESS_SECRET=<random 64-char hex string>`
   - `JWT_REFRESH_SECRET=<random 64-char hex string>`
   - `PLATFORM_JWT_ACCESS_SECRET=<random 64-char hex string>`
   - `PLATFORM_JWT_REFRESH_SECRET=<random 64-char hex string>`
   - `SEED_SUPER_ADMIN_EMAIL=superadmin@yourschoolerp.com`
   - `SEED_SUPER_ADMIN_PASSWORD=<strong password min 8 chars>`
   - `TRUSTED_BASE_DOMAINS=yourschoolerp.com` *(note: Render's `RENDER_EXTERNAL_HOSTNAME` is automatically added by `backend/src/config/env.js`; add your Vercel domain once Step 4 gives it to you)*
   - `CORS_ALLOWED_ORIGINS=https://*.vercel.app` *(update to your exact Vercel URL after Step 4)*
5. Deploy! Once live, verify:
   `https://<your-render-service>.onrender.com/health` returns `{"success":true,"status":"ok",...}`.
   On first startup, `server.js` automatically runs `seedPlatformData()` to create global permissions, the Standard `INR 2,999/mo` plan, and your Super Admin account!

---

## Step 4: Deploy Frontend on Vercel (Free)

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Configure Project Settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variables (replace `<your-render-service>` with your Step 3 Render hostname):
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`
   - `VITE_WS_URL=https://<your-render-service>.onrender.com`
   - `VITE_BASE_DOMAIN=<your-vercel-project>.vercel.app` *(optional — `*.vercel.app` is auto-detected)*
   - `VITE_ADMIN_SUBDOMAIN=admin`
4. Click **Deploy**.
5. Copy your live Vercel URL (`https://<your-vercel-project>.vercel.app`) and go back to Render -> **Environment** to lock down:
   - `CORS_ALLOWED_ORIGINS=https://<your-vercel-project>.vercel.app`
   - `TRUSTED_BASE_DOMAINS=<your-vercel-project>.vercel.app,<your-render-service>.onrender.com`

*(Alternative: For **Netlify Free**, set Base directory `frontend`, Build command `npm run build`, Publish directory `frontend/dist`; `frontend/public/_redirects` is already configured.)*

---

## Step 5: Going Live & Accessing Portals

On your free Vercel URL (`https://<your-vercel-project>.vercel.app`):

- **Register New School:** Open `/` -> fill out **Register Your School** -> click **Open School Login Portal**.
- **Super Admin Console:** Click **Super Admin Console** in the top-right (or open `/login?tenant=admin`) and sign in with `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD`.
- **Existing School Login:** Enter your school subdomain in the top **School code** bar (or open `/login?tenant=sunrise`).
- **Seed Demo School Data:** Sign in as School Admin -> go to **School Settings** or **Academics / Students / Employees** to seed classes, teachers, and students!

---

## Important Free-Tier Limitations to Know

1. **Render Free Cold Start:** Render spins down free services after ~15 minutes of inactivity (first request after sleep takes ~30–50 seconds). You can configure a free HTTP monitor on [cron-job.org](https://cron-job.org/) or UptimeRobot to GET `https://<your-render-service>.onrender.com/health` every 14 minutes during school hours.
2. **Render Free Ephemeral Storage:** Render's free disk (`backend/storage/`) resets whenever the service restarts or redeploys. Database records in MongoDB Atlas persist permanently, while uploaded photos/PDF attachments need free **Cloudinary** (25 GB free) or **Cloudflare R2** (10 GB free) if you need permanent file persistence in production.
3. **Upgrading to Custom Wildcard Subdomains (`*.yourschoolerp.com`) Later:** Point `yourschoolerp.com` and `*.yourschoolerp.com` to Vercel, `api.yourschoolerp.com` to Render, update `VITE_BASE_DOMAIN=yourschoolerp.com` + `TRUSTED_BASE_DOMAINS=yourschoolerp.com` + `CORS_ALLOWED_ORIGINS=https://yourschoolerp.com,https://*.yourschoolerp.com`, and wildcard subdomains work automatically with zero code edits.
