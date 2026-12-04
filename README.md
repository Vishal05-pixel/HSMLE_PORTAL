# HSMLE India Corporation — Official Business Website & Portal

Official enterprise business website, equipment catalogue, multi-product quotation engine, AI metrology assistant, and staff administration portal built specifically for **HSMLE India Corporation** (Ghaziabad, Uttar Pradesh, India).

---

## 1. Verified Company Identity & Credentials

| Parameter | Verified Record | Source / Verification Status |
| :--- | :--- | :--- |
| **Corporate Name** | HSMLE India Corporation | Official corporate identity |
| **Year Established** | 2019 | Published company history |
| **Quality Certification** | ISO 9001:2015 Certified | Published company certification |
| **GST Identification** | `09AANFH3126K1Z4` | Uttar Pradesh GST registration record |
| **Registered Head Office** | UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, UP 201002 | Published corporate headquarters |
| **Manufacturing Works** | Plot-63, Village Bayana, Near Wave City, Ghaziabad, UP 201002 | Published corporate factory address |
| **Customer Sales Helpline**| `+91-7942841070` | Active verified sales enquiry line |
| **Registered Landline** | `0120-4017357` | Head office direct line |
| **Official Email** | `info@hsmleindia.com` | Official corporate communication channel |
| **Sales Desk Email** | `sales@hsmleindia.com` | RFQ receiving inbox |
| **GPS Coordinates** | `28.673204, 77.474589` | Chiranjeev Vihar, Ghaziabad |

### Verified Directory Ratings
- **IndiaMART Trust Profile:** **4.3 / 5.0** (based on 7 verified customer ratings and verified business profile).
- **TradeIndia B2B Directory:** **4.0 / 5.0** (external directory rating; review count unverified).
- *Strict policy: No fabricated reviews or fictitious star ratings are published on this portal.*

---

## 2. Technical Stack & Architecture

- **Frontend**:
  - React 19 (`react` 19.3.1, `react-dom` 19.3.1)
  - TypeScript with strict type-safety
  - Vite 8.3 with `@vitejs/plugin-react` and automated API proxying (`/api` -> `http://127.0.0.1:8000`)
  - Tailwind CSS v4 Industrial Editorial Design System (Industrial Black `#171717`, HSMLE Signature Gold `#E1C755`, Architectural Warm Off-White `#F5F4F0`, Technical Borders `#E5E5E5`)
  - React Router v7 (`react-router-dom` 7.18.4)
  - Lucide React Icons (`lucide-react` 1.61.0)
  - Oxlint (`oxlint` 1.88.0)
- **Backend**:
  - Python FastAPI (`fastapi` 0.161.1) on Uvicorn (`uvicorn` 0.54.0)
  - SQLAlchemy 2.0 ORM (`SQLAlchemy` 2.1.6)
  - Pydantic v2 data models (`pydantic` 2.14.1)
  - PBKDF2-HMAC-SHA256 password hashing & HMAC signed session tokens
  - Communications Engine: Twilio SendGrid Transactional API, standard SMTP fallback, Meta WhatsApp Cloud API stubs, SMS gateway stubs
- **Database**:
  - SQLite database at `backend_portal.db`
  - Fully compatible with PostgreSQL via the `DATABASE_URL` setting

### Architecture & Design Documentation
- **Frontend Design System**: [`reports/hsmle_frontend_visual_redesign_report.md`](file:///d:/Projects/PORTAL/reports/hsmle_frontend_visual_redesign_report.md)
- **WhatsApp Cloud API Integration**: [`docs/WHATSAPP_INTEGRATION.md`](file:///d:/Projects/PORTAL/docs/WHATSAPP_INTEGRATION.md)
- **Corporate Audit & Reconciliation**: [`docs/audit_report.md`](file:///d:/Projects/PORTAL/docs/audit_report.md)

---

## 3. Required Software & Versions

Verify that your system meets these prerequisites:
- **Operating System**: Windows 10/11, macOS, or Linux.
- **Python**: **Python 3.10+** (tested and verified on **Python 3.14.7**).
- **Node.js**: **Node.js 18+** (tested and verified on **Node.js v24.20.0**).
- **npm**: **npm 10+** (tested and verified on **npm 11.19.0**).
  > **Windows Note**: In PowerShell, invoke `npm.cmd` instead of `npm` if script execution policies restrict `.ps1` files.

---

## 4. Environment Configuration (`.env`)

Configuration settings are managed through environment variables. An annotated template is provided in [`.env.example`](file:///d:/Projects/PORTAL/.env.example).

### Creating Your Local `.env` File
```powershell
# Copy template into active environment configuration
Copy-Item .env.example .env
```

### Configurable Parameters
| Variable | Description | Default / Example Placeholder |
| :--- | :--- | :--- |
| `PROJECT_NAME` | Display title for the portal API | `"HSMLE India Corporation Business Portal"` |
| `SECRET_KEY` | HMAC signing secret key for session tokens | *Secure random string* |
| `DATABASE_URL` | SQLAlchemy connection string | `"sqlite:///./backend_portal.db"` |
| `ADMIN_DEFAULT_USER` | Initial administrative username | `"admin"` |
| `ADMIN_DEFAULT_PASS` | Initial admin password used only when creating a missing local admin | *Set privately in `.env`; never commit a real value* |
| `EMAIL_PROVIDER` | Active email provider (`sendgrid` or `smtp`) | `"sendgrid"` |
| `SENDGRID_API_KEY` | Twilio SendGrid API key | `"SG.your_actual_key_here"` |
| `EMAIL_FROM` | Verified sender email address | `"info@hsmleindia.com"` |
| `EMAIL_FROM_NAME` | Sender display name | `"HSMLE INDIA"` |
| `RFQ_NOTIFICATION_EMAIL`| Sales desk email receiving RFQ alerts | `"sales@hsmleindia.com"` |
| `SMTP_ENABLED` | Toggle standard SMTP fallback | `false` |
| `SMTP_HOST` / `PORT` | SMTP server address and port | `"smtp-relay.brevo.com"` / `587` |
| `SMTP_USERNAME` / `PASS`| SMTP service credentials | Application password |
| `WHATSAPP_ENABLED` | Toggle automated Meta WhatsApp notifications | `true` / `false` |
| `WHATSAPP_PROVIDER` | Provider choice (`meta`, `meta_cloud`) | `"meta"` |
| `WHATSAPP_NUMBER` | Click-to-Chat number (digits with country code) | `"917942841070"` |
| `META_WHATSAPP_ACCESS_TOKEN` | Permanent Meta System User Token | *Secure Token* (See [docs/WHATSAPP_INTEGRATION.md](file:///d:/Projects/PORTAL/docs/WHATSAPP_INTEGRATION.md)) |
| `META_WHATSAPP_PHONE_NUMBER_ID`| Meta Graph API Phone Number ID | `"your-meta-phone-number-id"` |
| `META_WHATSAPP_BUSINESS_ACCOUNT_ID`| WhatsApp Business Account (WABA) ID | `"your-meta-business-account-id"` |
| `META_WHATSAPP_TEMPLATE_NAME` | Approved Utility template name | `"hsmle_rfq_confirmation"` |
| `META_WHATSAPP_WEBHOOK_VERIFY_TOKEN`| Meta Webhook challenge verification token | Shared verification string |
| `META_WHATSAPP_APP_SECRET`| Meta App Secret for HMAC-SHA256 signature check | App Secret hash |
| `SMS_ENABLED` | Toggle SMS text notifications | `false` |
| `SMS_PROVIDER` | Provider choice (`msg91`, `mock`) | `"msg91"` |

> [!CAUTION]
> Never commit `.env` or production secrets to source control. The `.gitignore` file is configured to exclude all `.env` files.

### Security and performance safeguards
- Production startup refuses to run without an injected `SECRET_KEY`; local development uses an ephemeral signing key instead of a predictable fallback.
- The initial staff administrator is created only when `ADMIN_DEFAULT_PASS` is configured privately. Staff bearer sessions are tab-scoped in the browser and the admin login has a bounded failed-attempt window.
- API responses include browser security headers, admin responses are marked `no-store`, and text responses are gzip-compressed.
- Product HTML is sanitized before insertion into the frontend. Product, RFQ, comparison, assistant, and admin update inputs have explicit size limits.
- Firebase hosting applies no-cache delivery to `index.html`, immutable caching to Vite assets, and time-limited caching to public images.

---

## 5. Backend Environment Setup & Startup

### Step 1: Virtual Environment Setup
Open a terminal in the project root:
```powershell
# Navigate to project root
cd d:\Projects\PORTAL

# Activate existing virtual environment (or create with: python -m venv .venv)
.\.venv\Scripts\Activate.ps1

# Verify Python version and installation
.\.venv\Scripts\python.exe --version
```

### Step 2: Install Python Dependencies
```powershell
pip install -r requirements.txt
```

### Step 3: Database Initialization & Safe Handling
> [!IMPORTANT]
> **Data Protection Rule**: `backend_portal.db` contains active catalogue records (125 machines), verified customer inquiries, and RFQ records. **Do not delete, drop, or overwrite this database file.**

To safely create any missing tables and ensure catalogue products and categories are synchronized with `data/catalogue.json`:
```powershell
# Idempotently syncs categories, products, and default admin user without altering RFQs
.\.venv\Scripts\python.exe backend/seed.py
```

### Step 4: Start FastAPI Backend Server
```powershell
# Launch FastAPI on localhost port 8000 with auto-reload
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```
- API Documentation (Swagger UI): `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

---

## 6. Frontend Installation & Startup

### Step 1: Install Dependencies
Open a second terminal window:
```powershell
cd d:\Projects\PORTAL\frontend

# Install dependencies (use npm.cmd on Windows PowerShell)
npm.cmd install
```

### Step 2: Start Development Server
```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5173
```
- Web Application: `http://127.0.0.1:5173/`
- Staff Portal: `http://127.0.0.1:5173/admin`

*(All requests to `/api/*` are automatically proxied by Vite to the backend on port 8000.)*

> [!IMPORTANT]
> Do not open `frontend/index.html` through Live Server at `http://localhost:5500/frontend/`. This project uses TypeScript, JSX, Tailwind, and Vite transforms; Live Server serves the source file without compiling it, so React never mounts and the page appears blank. Use the Vite URL above, or run Vite on another available port (for example `npm.cmd run dev -- --host 127.0.0.1 --port 5500`) and open that server's root URL.

---

## 7. Running Tests, Linters, & Production Builds

### 7.1 Backend Unit Tests
Run the test suites verifying WhatsApp Cloud API integration, email dispatch, and error isolation:
```powershell
# Meta WhatsApp Cloud API and webhook test suite
.\.venv\Scripts\python.exe -m unittest backend.test_meta_whatsapp

# Full multi-channel notification and RFQ test suite
.\.venv\Scripts\python.exe -m unittest backend.test_notifications
```

### 7.2 Frontend Code Linting
Run Oxlint across all TypeScript and React files:
```powershell
cd d:\Projects\PORTAL\frontend
npm.cmd run lint
```

### 7.3 Frontend Production Build
Run TypeScript type-checking and the Vite production bundler:
```powershell
cd d:\Projects\PORTAL\frontend
npm.cmd run build
```
*(Artifacts are emitted to `frontend/dist/`)*

### 7.4 Previewing Production Build
```powershell
cd d:\Projects\PORTAL\frontend
npm.cmd run preview
```

---

## 8. Staff Portal (`/admin`)

The Staff Admin Portal provides authorized sales and engineering personnel with real-time operations management:
- **Default URL**: `http://127.0.0.1:5173/admin`
- **Initial Username**: `admin`
- **Initial Password**: Configure a private value through `ADMIN_DEFAULT_PASS` in `.env`; no default password is shipped.
- **Capabilities**:
  - Live KPI metrics (Total leads, active pipeline, conversion count).
  - Lead progression pipeline (`New` -> `Under Review` -> `Contacted` -> `Quotation Sent` -> `Negotiation` -> `Converted` -> `Closed`).
  - Sales representative assignment and internal notes.
  - Featured product catalogue toggles and price approval management.
  - 1-Click CSV export of all customer RFQ submissions.

---

## 9. Troubleshooting Common Startup Issues

### 1. `npm : File ... npm.ps1 cannot be loaded because running scripts is disabled`
- **Cause**: Windows PowerShell default execution policy restricts `.ps1` execution.
- **Solution**: Use `npm.cmd` instead of `npm`, e.g. `npm.cmd run dev`. Alternatively, allow script execution in the current PowerShell process:
  ```powershell
  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
  ```

### 2. `ModuleNotFoundError: No module named 'sqlalchemy'` (or `fastapi`)
- **Cause**: Command was run against global system Python instead of the project virtual environment.
- **Solution**: Always invoke python via the virtual environment path:
  ```powershell
  .\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
  ```

### 3. `sqlite3.OperationalError: database is locked`
- **Cause**: Another process holds an open write transaction on `backend_portal.db`.
- **Solution**: Terminate duplicate or hung uvicorn processes. On Windows:
  ```powershell
  Get-Process python | Stop-Process
  ```
  Then restart the backend cleanly.

### 4. Port Conflict: `[Errno 10048] address already in use` (Port 8000 or 5173)
- **Cause**: A previous server instance is still occupying the port.
- **Solution**: Find and terminate the process:
  ```powershell
  netstat -ano | findstr :8000
  Stop-Process -Id <PID> -Force
  ```

### 5. SendGrid Notifications Fail with HTTP 401
- **Cause**: Invalid or expired `SENDGRID_API_KEY` in `.env`.
- **Solution**: Ensure your API key has "Mail Send" permissions in the SendGrid console and that `EMAIL_FROM` matches a verified Sender Identity on your SendGrid account.
