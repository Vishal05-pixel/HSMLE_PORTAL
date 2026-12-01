# HSMLE India Corporation — AI Coding Instructions & Operational Guardrails

> **Target Repository**: `d:\Projects\PORTAL`  
> **Corporate Identity**: HSMLE India Corporation (Ghaziabad, UP, India)  
> **Application Scope**: Enterprise Equipment Catalogue, RFQ Quotation Engine, AI Metrology Assistant, & Staff Admin Portal

---

## 1. Project Architecture & Repository Map

### 1.1 Technical Stack
- **Frontend**:
  - React 19 (`react` 19.3.1, `react-dom` 19.3.1)
  - TypeScript (v5.x/6.x with strict typechecking via `tsconfig.app.json`)
  - Vite (`vite` 8.3.x with `@vitejs/plugin-react` and proxy `/api` -> `http://127.0.0.1:8000`)
  - Tailwind CSS v4 (`@tailwindcss/vite` and `tailwindcss` 4.3.x)
  - Routing: React Router v7 (`react-router-dom` 7.18.x)
  - Icons: Lucide React (`lucide-react` 1.61.x)
  - Linter: Oxlint (`oxlint` 1.88.x)
- **Backend**:
  - Python FastAPI (`fastapi` 0.161.x, `starlette` 1.9.x)
  - Web Server: Uvicorn (`uvicorn` 0.54.x)
  - Database ORM: SQLAlchemy 2.0 (`SQLAlchemy` 2.1.x)
  - Data Validation: Pydantic v2 (`pydantic` 2.14.x)
  - Authentication: PBKDF2-HMAC-SHA256 password hashing & HMAC-SHA256 signed session tokens
  - Communications: SendGrid Web API, SMTP fallback, Meta WhatsApp Cloud API stubs, SMS gateway stubs
- **Database**:
  - SQLite database located at `backend_portal.db` (zero-configuration development and local deployment; configurable for PostgreSQL via `DATABASE_URL`).
  - Active tables: `products`, `categories`, `category_groups`, `customers`, `rfq_submissions`, `rfq_items`, `notification_records`, `admin_users`.
  - **Live Data Alert**: `backend_portal.db` holds live production/staging records (125 active machinery records, active customer leads, RFQ records, and notification logs).

### 1.2 Directory Layout
```
d:\Projects\PORTAL\
├── AGENTS.md               # This project-wide instruction file
├── README.md               # Verified setup, startup, test & build documentation
├── .env.example            # Environment variable template with placeholders
├── .gitignore              # Ignores .env, .venv, node_modules, dist, etc.
├── requirements.txt        # Backend Python dependencies
├── backend_portal.db       # Active SQLite database (PROTECTED: DO NOT DELETE)
├── backend\
│   ├── auth.py             # Password hashing and HMAC session token management
│   ├── config.py           # Application settings, CompanyConfig & credentials
│   ├── database.py         # SQLAlchemy engine & session factory
│   ├── main.py             # FastAPI application entrypoint & middleware
│   ├── models.py           # SQLAlchemy ORM models (Customer, RFQ, Product, etc.)
│   ├── schemas.py          # Pydantic v2 schemas for requests & responses
│   ├── seed.py             # Database seeder (syncs catalogue.json & admin user)
│   ├── test_notifications.py # Backend test suite for notifications & RFQ
│   ├── routers\
│   │   ├── admin.py        # Staff portal endpoints, auth, lead stats, CSV export
│   │   ├── assistant.py    # Grounded AI Metrology Assistant endpoints
│   │   ├── company.py      # Company profile, addresses, verified ratings
│   │   ├── documents.py    # Technical brochures & PDF downloads
│   │   ├── enquiries.py    # Public RFQ submission & deduplication
│   │   └── products.py     # Catalogue browsing, filtering, search, comparisons
│   └── services\
│       ├── document_service.py     # PDF generation & brochure handler
│       └── notification_service.py # Multi-channel dispatch (Email, WhatsApp, SMS)
├── data\
│   ├── catalogue.json      # Verified 125-product catalogue source
│   └── extraction_report.json # Source data audit and extraction metadata
├── docs\
│   └── audit_report.md     # Audit of company data discrepancies & findings
├── frontend\
│   ├── package.json        # Frontend scripts and dependency versions
│   ├── vite.config.ts      # Vite bundler configuration & backend API proxy
│   ├── tsconfig.json       # TypeScript base configuration
│   ├── .oxlintrc.json      # Oxlint configuration
│   ├── src\
│   │   ├── App.tsx         # Main router and global modal providers
│   │   ├── index.css       # Tailwind CSS v4 Industrial Monochrome Design System
│   │   ├── components\     # Reusable layout and common components
│   │   ├── context\        # React Context providers (AuthContext, RfqContext)
│   │   ├── pages\          # Pages (Home, Catalogue, ProductDetail, Compare, Admin, etc.)
│   │   ├── services\       # Frontend API client (`api.ts`)
│   │   └── types\          # TypeScript type definitions
└── scripts\                # Ingestion and source caching scripts
```

---

## 2. Core Coding Rules

1. **Inspect Before Editing**: Always inspect relevant source files, existing schemas, and dependencies before modifying any file.
2. **Smallest Viable Change**: Make the smallest, most focused change that solves the requested task. Do not make cosmetic or drive-by refactorings across unrelated files.
3. **Reuse Existing Constructs**: Reuse existing components, services, utility functions, API routes, and database models rather than writing duplicate logic.
4. **Preserve Industrial Monochrome Design & Branding**:
   - The portal uses a bespoke **Black-and-White Industrial Aesthetic** (Palette: `#FFFFFF`, `#F5F5F5`, `#171717`, `#525252`, `#E5E5E5`, with typography using Google Font `Inter`).
   - Do NOT introduce arbitrary color themes, bright accent colors, or redesign components unless explicitly asked by the user.
   - Maintain the verified HSMLE India Corporation branding across all pages.
5. **No Mock Data Replacement**: Never replace working backend integrations, API calls, or database queries with hardcoded dummy arrays or mock responses.
6. **Preserve Contracts & Schemas**: Never silently alter API endpoint signatures, response schemas, database column types, or environment variables. All breaking changes require explicit user consultation.
7. **Zero Hallucination of Corporate & Product Data**:
   - Never invent or guess equipment models, test load specifications, ASTM/ISO standard claims, company history, certifications, or GST details.
   - Verified reference values:
     - Corporate Name: **HSMLE India Corporation**
     - Established: **2019**
     - Certification: **ISO 9001:2015 Certified**
     - GSTIN: `09AANFH3126K1Z4`
     - Head Office: UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, UP 201002
     - Factory Works: Plot-63, Village Bayana, Near Wave City, Ghaziabad, UP 201002
     - Direct Helpline: `+91-7942841070` | Landline: `0120-4017357`
     - Official Email: `info@hsmleindia.com` | Sales: `sales@hsmleindia.com`
     - Verified Ratings: IndiaMART Trust Profile (4.3/5.0, 7 reviews); TradeIndia (4.0/5.0). *No fake customer quotes or fabricated reviews.*

---

## 3. Data & Security Protection Guardrails

1. **Protect Customer & Business Data**:
   - `backend_portal.db` contains actual business quotations, registered customers, and notification delivery statuses.
   - **NEVER** delete, drop, wipe, or overwrite the database file or tables.
   - **NEVER** run `DELETE FROM` or `DROP TABLE` queries without explicit, documented user approval.
2. **Safe Database Migrations & Seeding**:
   - `backend/seed.py` uses SQLAlchemy `create_all(bind=engine)` and idempotent upserts for categories and products. Running it does not drop customer data, but any script modifying the database must be verified for data preservation.
   - Never run destructive migrations or altering scripts without explaining the impact to the user first.
3. **Zero Secret Exposure**:
   - Never expose API keys, SendGrid tokens, Meta Cloud API tokens, SMS gateway keys, or JWT secret keys in frontend code, client-visible bundles, console logs, or version control.
   - Secrets must remain in backend environment variables loaded via `backend/config.py`.
   - Ensure `.env` and `.env.local` remain in `.gitignore`.
4. **Protect Staff Portal Access**:
   - The Staff Portal (`/admin` and `/api/admin/*`) is protected by PBKDF2 password authentication and HMAC session tokens.
   - Never bypass or disable authentication headers (`Authorization: Bearer <token>`), token verification, or role checks to "make a feature work quickly".
5. **Secure Input Validation & Content Handling**:
   - Validate and sanitize all user submissions (customer names, emails, phones, technical requirements) on the backend using Pydantic schemas.
   - Sanitize customer-supplied text before rendering in HTML emails or notifications to prevent HTML injection / XSS.
6. **No Unauthorized Infrastructure Changes**:
   - Never trigger deployment, domain changes, cloud provisioning, or production server reconfigurations without explicit approval.

---

## 4. Verified Commands for Testing, Building, & Running

Always use verified commands tailored for this Windows environment:

### 4.1 Backend
- **Python Environment**: Use the repository's virtual environment at `.venv` (`.\.venv\Scripts\python.exe`).
- **Run Backend Server**:
  ```powershell
  .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
  ```
- **Run Backend Unit Tests**:
  ```powershell
  .\.venv\Scripts\python.exe -m unittest backend.test_notifications
  ```
- **Safe Database Sync / Seed**:
  ```powershell
  .\.venv\Scripts\python.exe backend/seed.py
  ```

### 4.2 Frontend
- **CLI Tool on Windows**: Use `npm.cmd` when executing npm scripts in PowerShell to avoid execution policy restrictions on `npm.ps1`.
- **Install Dependencies**:
  ```powershell
  cd frontend
  npm.cmd install
  ```
- **Start Dev Server**:
  ```powershell
  cd frontend
  npm.cmd run dev -- --host 127.0.0.1 --port 5173
  ```
- **Lint Code (Oxlint)**:
  ```powershell
  cd frontend
  npm.cmd run lint
  ```
- **Typecheck & Production Build**:
  ```powershell
  cd frontend
  npm.cmd run build
  ```
  *(Executes `tsc -b && vite build`)*
- **Preview Production Build**:
  ```powershell
  cd frontend
  npm.cmd run preview
  ```

---

## 5. Workflow for Every Task

When implementing changes in this repository, follow this standardized sequence:

1. **Understand & Scope**: Clarify the specific objective, identify the affected layers (frontend, backend, database), and check constraints.
2. **Inspect Existing Code**: View the relevant components, routes, models, and schemas before writing code.
3. **Plan & Propose**:
   - For **significant changes** (new features, architectural changes, database additions, external service integrations): Present a concise plan detailing affected files, API contract impacts, and risks. Wait for user consent.
   - For **small, clearly scoped changes**: Proceed with the minimal focused edit, adhering strictly to non-destructive rules.
4. **Implement Minimally & Accurately**:
   - Modify only necessary files.
   - Maintain type safety (TypeScript & Pydantic).
   - Preserve unrelated comments, docstrings, and formatting.
5. **Verify with Real Project Commands**:
   - Execute the appropriate unit tests (`python -m unittest backend.test_notifications`).
   - Run frontend linter (`npm.cmd run lint`) and production build (`npm.cmd run build`).
6. **Report with Evidence**:
   - Detail what changed and why.
   - State the exact command outcomes (exit codes, warnings, or errors).
   - **Never claim that a test, build, email dispatch, or migration succeeded unless it was actually executed and verified.**
   - Point out any manual steps required by the user (e.g. adding real API credentials in `.env`).

---

## 6. Actions Requiring Explicit Prior Approval

The AI assistant must **STOP and obtain explicit approval** before performing any of the following:

| Action Category | Specific Restricted Actions |
| :--- | :--- |
| **Data Deletion / Mutation** | Wiping SQLite database, dropping tables, executing `DELETE` without filters, bulk-updating customer leads or RFQs. |
| **Database Migrations** | Altering column definitions, removing columns, re-initializing schema from scratch. |
| **Architectural / Feature Removal** | Removing existing routes, stripping Staff Admin tabs, replacing working notification channels with mock stubs. |
| **Credential / Production Changes** | Modifying production credentials, altering production URLs, deploying to remote hosts. |
| **Paid Services & External APIs** | Enabling paid SendGrid tiers, purchasing Twilio numbers, initiating paid SMS or WhatsApp gateway broadcasts. |
| **Irreversible Operations** | File deletions, git resets, or directory pruning. |
