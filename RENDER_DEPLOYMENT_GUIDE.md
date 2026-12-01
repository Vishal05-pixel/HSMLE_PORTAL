# HSMLE India Corporation — Render Backend & Persistent SQLite Deployment Guide

> **Architecture**: React/Vite Frontend on Firebase Hosting (`https://hsmle--india-website.web.app`) → Python FastAPI Backend on Render Web Service (Docker) → Persistent SQLite (`backend_portal.db`) on Render Persistent Disk (`/var/data/backend_portal.db`).
>
> **Status**: Local preparation complete. Follow this guide step-by-step only after approving deployment.

---

## 1. Required Render Account Setup & Paid Plan Notice

Create or sign in to a Render account at `https://render.com` and connect your Git repository (GitHub / GitLab / Bitbucket).

### Render Paid Plan Requirements (Important)

| Render Feature | Plan Requirement | Why Required for HSMLE Portal |
| :--- | :--- | :--- |
| **Web Service (`starter` or higher)** | **Paid plan** (Starter ~$7/mo) | Render **Free** tier does **not** support Persistent Disks, does **not** allow Render Shell/SSH access, and spins down after 15 minutes of inactivity. |
| **Persistent Disk (`/var/data`, 1 GB)** | **Paid add-on** (~$0.25/GB/mo) | Required so `/var/data/backend_portal.db` (catalogue, customers, RFQs, admin updates) and `/var/data/backups` survive container restarts and redeployments. |
| **Render Shell / SSH Access** | **Paid Web Service** | Used once during Day-1 bootstrap to upload and verify `backend_portal.db` on `/var/data`. |
| **Static Site / Firebase Hosting** | Free (Firebase Spark) | Frontend stays on Firebase Hosting (`https://hsmle--india-website.web.app`). |

> **Never run SQLite on Render's Free tier or inside the temporary container filesystem (`/app`)**: container filesystems are wiped on every restart or deploy, which would permanently lose customer RFQ leads and admin changes.

---

## 2. Web Service Configuration

You can deploy either via **Blueprint** (auto-reads `render.yaml`) or manually via **New → Web Service**:

- **Service Name**: `hsmle-portal-api`
- **Environment / Runtime**: `Docker`
- **Region**: `Singapore` *(closest Render region to India)*
- **Branch**: Your production branch (e.g., `main`)
- **Instance Type**: `Starter` *(minimum required for Persistent Disk)*
- **Health Check Path**: `/api/health`
- **Verified Start Command** *(embedded as `CMD` in `Dockerfile`)*:
  ```bash
  uvicorn backend.main:app --host 0.0.0.0 --port $PORT
  ```
  - Verified module path: `WORKDIR /app` contains `backend/main.py` exporting FastAPI `app`, so `backend.main:app` resolves cleanly.
  - Listens on `0.0.0.0` and binds Render's dynamic `$PORT` environment variable.

---

## 3. Docker Deployment Settings

Deployment files at the repository root:
- `Dockerfile` (base: `python:3.12-slim`, `WORKDIR /app`, `PYTHONPATH=/app`)
- `.dockerignore` (deny-by-default allowlist)
- `render.yaml` (Render Blueprint definition)

### Included in the Docker Image
- `requirements.txt` (all FastAPI, SQLAlchemy, Pydantic, and Uvicorn runtime packages)
- `backend/` (all FastAPI routers, services, schemas, auth, and `backend/data/approved_brochures_registry.json`)
- `scripts/backup_db.py` (used by `/api/admin/backup-db` and `/api/admin/backups`)
- `scripts/init_render_db.py` (safe idempotent persistent database initializer)
- `reports/brochure_matching_audit_v2.json` (used by `backend/services/notification_service.py`)
- `frontend/public/brochures/` (all 152 verified canonical PDF brochures, ~83.1 MB, served by `/api/documents/brochure/{identifier}`)

### Explicitly Excluded from the Docker Image (`.dockerignore`)
- `.env`, `.env.*` (zero secrets baked into the image)
- `backend_portal.db`, `*.db`, `*.sqlite3`, `backups/` (zero live customer data baked into the image)
- `.venv/`, `frontend/node_modules/`, `frontend/dist/`, `frontend/public/images/`, zip archives, logs, and unit test files

---

## 4. Persistent Disk Setup

In the Render Dashboard (or automatically via `render.yaml`):

- **Disk Name**: `hsmle-sqlite-data`
- **Mount Path**: `/var/data`
- **Size**: `1 GB` *(current database is ~1.3 MB; 1 GB provides ample room for years of RFQs and hot backups, and can be expanded later without data loss)*
- **Live Database File**: `/var/data/backend_portal.db`
- **Admin Hot-Backup Directory**: `/var/data/backups`

### Production SQLite Tuning (Configured in `backend/database.py`)
- `SQLITE_JOURNAL_MODE=WAL`: Enables Write-Ahead Logging with `PRAGMA synchronous = NORMAL` for safe concurrent reads/writes on the persistent disk.
- `SQLITE_BUSY_TIMEOUT_MS=30000`: 30-second lock wait timeout (`PRAGMA busy_timeout = 30000`) to prevent transient `database is locked` errors.
- `PRAGMA foreign_keys = ON`: Enforces relational integrity between customers, RFQ submissions, and RFQ items.
- `REQUIRE_EXISTING_DB=true`: Startup safety guard — if `/var/data/backend_portal.db` is missing or 0 bytes, FastAPI refuses to create a new empty database and fails safely with an actionable error (and `/api/health` returns HTTP `503`).

---

## 5. Production Environment Variables

Configure these in **Render Dashboard → `hsmle-portal-api` → Environment** (never commit real secret values to Git):

| Variable | Recommended Production Value | Secret? | Purpose |
| :--- | :--- | :---: | :--- |
| `ENVIRONMENT` | `production` | No | Enables production defaults and disables Uvicorn `--reload`. |
| `HOST` | `0.0.0.0` | No | Binds all container interfaces for Render routing. |
| `DATABASE_URL` | `sqlite:////var/data/backend_portal.db` | No | Points SQLAlchemy to the persistent disk (4 slashes for absolute POSIX path). |
| `BACKUP_DIR` | `/var/data/backups` | No | Stores admin hot backups on the persistent disk. |
| `REQUIRE_EXISTING_DB` | `true` | No | Prevents auto-creating an empty DB if the persistent disk is uninitialized. |
| `SQLITE_JOURNAL_MODE` | `WAL` | No | Enables WAL mode + `synchronous=NORMAL` on persistent disk. |
| `SQLITE_BUSY_TIMEOUT_MS` | `30000` | No | SQLite lock timeout in milliseconds. |
| `CORS_ORIGINS` | `https://hsmle--india-website.web.app,https://hsmle--india-website.firebaseapp.com,http://localhost:5173,http://127.0.0.1:5173` | No | Strict allowlist of frontend origins (never uses wildcard `*` with credentials). |
| `SECRET_KEY` | *(64-char random hex string)* | **Yes** | HMAC-SHA256 signing key for Staff Admin session tokens. |
| `ADMIN_DEFAULT_USER` | *(your admin username)* | **Yes** | Staff Admin portal username reference. |
| `ADMIN_DEFAULT_PASS` | *(strong production password)* | **Yes** | Staff Admin portal password reference. |
| `EMAIL_PROVIDER` | `google_apps_script` *(or `brevo` / `sendgrid` / `smtp`)* | No | Active RFQ email delivery provider. |
| `GOOGLE_APPS_SCRIPT_URL` | *(your deployed `/exec` URL)* | **Yes** | Google Apps Script Web App endpoint (if `EMAIL_PROVIDER=google_apps_script`). |
| `GOOGLE_APPS_SCRIPT_SECRET` | *(your 64-char hex secret)* | **Yes** | Shared auth secret for Google Apps Script. |
| `EMAIL_FROM` | `info@hsmleindia.com` | No | Outgoing email sender address. |
| `EMAIL_FROM_NAME` | `HSMLE INDIA` | No | Outgoing email display name. |
| `RFQ_NOTIFICATION_EMAIL` | `sales@hsmleindia.com` | No | Internal sales team notification recipient. |
| `WHATSAPP_NUMBER` | `917065367774` | No | Verified Click-to-Chat WhatsApp number (digits only). |
| `WHATSAPP_ENABLED` | `false` *(or `true` when Meta API configured)* | No | Toggles automated Meta WhatsApp Cloud API dispatch. |
| `META_WHATSAPP_*` | *(from Meta Developer Portal, if enabled)* | **Yes** | Meta WhatsApp Cloud API token, phone number ID, and webhook secrets. |
| `SMS_ENABLED` / `SMS_MOCK_MODE` | `false` / `true` *(until live MSG91 DLT ready)* | No | Controls SMS gateway dispatch. |
| `MSG91_AUTH_KEY` / `MSG91_FLOW_TEMPLATE_ID` | *(from MSG91, if enabled)* | **Yes** | Live SMS credentials. |

---

## 6. Safe Database Initialization Procedure (`scripts/init_render_db.py`)

`scripts/init_render_db.py` provides a repeatable, non-destructive initialization workflow:

1. **Idempotent Protection**: If `/var/data/backend_portal.db` already exists and is non-empty, the script logs the existing database stats, verifies `PRAGMA integrity_check == 'ok'`, and **exits `0` without touching or overwriting the file**.
2. **Atomic Copy**: Only when `/var/data/backend_portal.db` does **not** exist, and a verified `--source` file is explicitly provided, it:
   - Verifies source `PRAGMA integrity_check == 'ok'`, all 8 required tables, and `products > 0` & `categories > 0`.
   - Performs an atomic `sqlite3.Connection.backup()` to `/var/data/backend_portal.db.init_tmp`.
   - Re-verifies integrity and exact table row counts on the temp file.
   - Atomically places it with `os.replace()` into `/var/data/backend_portal.db`.
3. **Never Creates an Empty DB**: If `/var/data/backend_portal.db` is missing and no valid `--source` is supplied, the script exits with code `1` and creates nothing.
4. **Never Runs Automatically on Every Restart**: Database initialization is an explicit one-time operator action, never a recurring overwrite on container startup.

---

## 7. How to Deploy the Existing SQLite Database (One-Time Day-1 Bootstrap)

Because `REQUIRE_EXISTING_DB=true` prevents FastAPI from starting against a missing database, perform this **one-time** bootstrap right after creating the Render Web Service with the `/var/data` Persistent Disk attached:

### Step 7.1 — Create a Fresh Local Snapshot & Record Its SHA-256 Digest
On your local Windows machine (`D:\Projects\PORTAL`), generate a verified snapshot (or hash the verified `backend_portal.db` directly) and record its exact SHA-256 hash:
```powershell
cd D:\Projects\PORTAL
.\.venv\Scripts\python.exe scripts/backup_db.py --backup
Get-FileHash D:\Projects\PORTAL\backend_portal.db -Algorithm SHA256
```
Example output (copy the 64-character `Hash` value for Step 7.3):
```text
Algorithm : SHA256
Hash      : 5E21FA22B8A1448986C23B711092393C6C8AC523B696D14EACEB9D1109D60CA3
```

### Step 7.2 — Temporarily Start Container in Bootstrap Standby (Day 1 Only)
Because Render Shell/SSH requires a running container, for the **first deploy only** (before `/var/data/backend_portal.db` exists):
1. In **Render Dashboard → `hsmle-portal-api` → Settings → Docker Command**, temporarily set:
   ```bash
   sleep infinity
   ```
2. Deploy the service so the `/var/data` Persistent Disk mounts cleanly without starting Uvicorn yet (zero risk of creating an empty DB).

### Step 7.3 — Securely Transfer `backend_portal.db` to `/tmp/backend_portal.db` & Verify SHA-256

> **Security guarantees**: The database is **never** exposed over HTTP, **never** committed to Git, and **never** baked into the Docker image. Both methods below use end-to-end encrypted transport directly into `/tmp/backend_portal.db`, verify the SHA-256 hash before touching `/var/data`, and delete `/tmp/backend_portal.db` immediately afterwards.

#### Method A (Recommended — Encrypted SCP over Render SSH using Windows OpenSSH)
1. **Add your SSH public key to Render once**:
   - If you don't already have an SSH key on Windows:
     ```powershell
     ssh-keygen -t ed25519 -C "hsmle-render-deploy"
     Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub
     ```
   - Paste the public key into **Render Dashboard → Account Settings → SSH Keys**.
2. **Copy your service's SSH target** from **Render Dashboard → `hsmle-portal-api` → Connect → SSH** (format: `srv-XXXXXXXXXXXX@ssh.singapore.render.com`).
3. **Upload `backend_portal.db` to `/tmp/backend_portal.db`** (our `Dockerfile` installs `openssh-client` and configures `/root/.ssh` `0700` without running `sshd`, matching Render's Docker SSH requirements):
   ```powershell
   scp -O D:\Projects\PORTAL\backend_portal.db srv-XXXXXXXXXXXX@ssh.singapore.render.com:/tmp/backend_portal.db
   ```
   *(If `scp -O` is unavailable or blocked by a local firewall, pipe directly over `ssh` — works with zero remote SCP binary:)*
   ```powershell
   cmd /c "type D:\Projects\PORTAL\backend_portal.db | ssh srv-XXXXXXXXXXXX@ssh.singapore.render.com \"cat > /tmp/backend_portal.db\""
   ```

#### Method B (Alternative — Zero SSH Key Setup via `magic-wormhole` in Render Dashboard Shell)
1. Open **Render Dashboard → `hsmle-portal-api` → Shell** and install `magic-wormhole` ephemerally (only lives in container memory until next deploy):
   ```bash
   pip install --no-cache-dir magic-wormhole
   ```
2. On your local Windows machine, send the database using a one-time PAKE-encrypted wormhole code:
   ```powershell
   .\.venv\Scripts\python.exe -m pip install magic-wormhole
   .\.venv\Scripts\wormhole.exe send D:\Projects\PORTAL\backend_portal.db
   ```
3. In the **Render Shell**, receive it into `/tmp`:
   ```bash
   cd /tmp && wormhole receive <ONE-TIME-CODE-FROM-WINDOWS>
   ```

#### Initialize `/var/data/backend_portal.db` with Mandatory SHA-256, Integrity & Table-Count Verification
In **Render Dashboard → Shell** (or your Render SSH session), run (replacing `<LOCAL_SHA256>` with the hash from Step 7.1):
```bash
# 1. Verify SHA-256 of transferred file directly
sha256sum /tmp/backend_portal.db

# 2. Safely initialize /var/data/backend_portal.db (aborts on SHA-256 mismatch; NEVER overwrites if target exists)
python scripts/init_render_db.py \
  --source /tmp/backend_portal.db \
  --target /var/data/backend_portal.db \
  --expected-sha256 <LOCAL_SHA256>

# 3. Remove temporary staging file from ephemeral /tmp immediately
rm -f /tmp/backend_portal.db

# 4. Final read-only verification of persistent disk database (integrity + all 8 tables + counts)
python scripts/init_render_db.py --target /var/data/backend_portal.db --verify-only

# 5. Confirm persistent disk permissions & size
ls -lh /var/data/backend_portal.db
```
Expected verification output: `Integrity: ok | Active products: 224 | Categories: 21 | Groups: 6 | Customers: 14 | RFQs: 48`.

> **Render Persistent Disk Operational Note**: Attaching a Persistent Disk disables zero-downtime rolling deploys on Render — each future backend redeploy stops the old container for a few seconds before mounting `/var/data` on the new container (preventing concurrent SQLite corruption) and supports single-instance vertical scaling only.

### Step 7.4 — Restore Production Start Command & Redeploy
1. In **Render Dashboard → `hsmle-portal-api` → Settings → Docker Command**, clear the temporary `sleep infinity` override (so the Dockerfile `CMD` runs: `uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}`).
2. Confirm `REQUIRE_EXISTING_DB=true` and `DATABASE_URL=sqlite:////var/data/backend_portal.db`.
3. Click **Manual Deploy → Deploy latest commit**.
4. Confirm startup logs show:
   `Database verified on startup: 224 active products across 21 categories.`
5. Verify Render health check passes:
   ```powershell
   curl.exe -i https://YOUR-RENDER-SERVICE.onrender.com/api/health
   ```
   Expected HTTP `200 OK` JSON with `"status": "healthy"`, `"products_count": 224`, `"categories_count": 21`.

---

## 8. Configure the Production Frontend API URL

Once Render assigns your live backend URL (e.g., `https://hsmle-portal-api.onrender.com`), create a local gitignored production env file `frontend/.env.production.local`:

```env
VITE_API_BASE_URL=https://YOUR-RENDER-SERVICE.onrender.com/api
```

> - Replace `YOUR-RENDER-SERVICE.onrender.com` with your actual Render Web Service domain (keep the `/api` suffix, no trailing slash).
> - `frontend/.env.production.local` is ignored by `*.local` in `frontend/.gitignore` and will not be committed to Git.
> - Local development (`npm.cmd run dev`) continues using the Vite proxy (`/api` → `http://127.0.0.1:8000`) whenever `VITE_API_BASE_URL` is unset.

---

## 9. Rebuild and Redeploy Frontend to Firebase Hosting

After setting `VITE_API_BASE_URL` in `frontend/.env.production.local`:

```powershell
# 1. Lint and build production frontend bundle (embeds VITE_API_BASE_URL)
cd D:\Projects\PORTAL\frontend
npm.cmd run lint
npm.cmd run build

# 2. Deploy static bundle to Firebase Hosting (do NOT modify firebase.json SPA rewrites)
cd D:\Projects\PORTAL
firebase deploy --only hosting
```

---

## 10. Post-Deployment Verification Checklist

Run these checks after both Render and Firebase deployments complete:

1. **Backend Health & Catalogue Counts**:
   ```powershell
   curl.exe -s https://YOUR-RENDER-SERVICE.onrender.com/api/health
   curl.exe -s https://YOUR-RENDER-SERVICE.onrender.com/api/products/groups | Select-Object -First 1
   curl.exe -s "https://YOUR-RENDER-SERVICE.onrender.com/api/products?page=1&limit=12" | Select-Object -First 1
   ```
2. **CORS Headers Check**:
   ```powershell
   curl.exe -i -H "Origin: https://hsmle--india-website.web.app" https://YOUR-RENDER-SERVICE.onrender.com/api/products/groups
   ```
   Confirm response includes `access-control-allow-origin: https://hsmle--india-website.web.app`.
3. **Live Website UI Check** (`https://hsmle--india-website.web.app`):
   - Open browser DevTools Console: confirm **zero** `Unexpected token '<'` JSON errors.
   - Header **Equipment Catalogue** mega-menu displays all 6 groups & 21 divisions.
   - `/products` displays all 224 products with images, search, pagination, and category filters.
   - Open a product detail page (e.g., Abrasive Cutting Machine `HCM-50`) and test **Download Brochure** / **View Brochure** — confirm HTTP `200 application/pdf` from the Render backend.
   - Test **Compare** page and **Metrology Assistant** chat widget.
   - Submit a test **Request a Quote (RFQ)** enquiry, confirm reference number is returned, then trigger a **Restart** in Render Dashboard and verify the test enquiry still appears in `/admin` (proving persistent SQLite writes survive restarts).
   - In `/admin`, verify login, stats, CSV export, and **Backup DB** (saves snapshot to `/var/data/backups`).
