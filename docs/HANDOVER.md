# HSMLE Portal — Queued Changes, Fixes & Handover

Updated: 2026-12-04

This is the single change and verification log for the queued frontend, backend, security, responsiveness, performance, and UI fixes. Permanent reference documents such as `backup_procedure.md`, `WHATSAPP_INTEGRATION.md`, and `audit_report.md` remain separate because they describe operating procedures or source data rather than individual change work.

## 1. Image delivery

- Converted 494 raster assets under `frontend/public/images/` and `frontend/src/assets/` to WebP.
- Updated 804 local image references across catalogue data, frontend patch data, the image registry, components, layouts, and the document shell.
- Updated the favicon to WebP.
- Preserved original JPG/PNG files; deleting them requires a separate explicit cleanup decision.
- Preserved distinct JPG/PNG source variants using names such as `asset-jpg.webp` and `asset-png.webp`.
- Left remote `5.imimg.com` assets and SVG vector files unchanged.
- Removed manual local image cache-busters from frontend source and added hosting cache rules.

## 2. Frontend stability and loading

- Added shared API timeouts: 12 seconds for normal requests and 30 seconds for RFQ submission.
- Product detail now handles missing slugs, stale responses, request failures, retry actions, and local catalogue fallbacks.
- Catalogue, homepage featured products, and search results now prevent stale responses from replacing current results and show recoverable error states.
- Fixed the assistant bold-markup rendering so Markdown-style `**bold**` text is displayed correctly.
- Fixed compare-page item deletion so removing an item updates local state without triggering an unnecessary network call.
- Added image loading/decoding hints, eager priority for lead images, and lazy loading for below-the-fold images.
- Changed the hero carousel from preloading every banner to preloading only the next slide.
- Fixed custom cursor listeners and animation loop recreation on visibility changes.
- Added responsive overflow protection and a 320px minimum layout floor.

## 3. UI and responsive layout

- Reduced footer height and spacing while preserving the existing information hierarchy.
- Adjusted header spacing so desktop navigation remains on one line where possible without compromising responsive behavior.
- Fixed header horizontal overflow by moving the full navigation to the extra-large breakpoint, compacting action labels below 2xl, and hiding the quote CTA on very narrow screens while retaining access through the RFQ basket/mobile menu.
- Added warm neutral page shells so public pages do not appear as uninterrupted white canvases while retaining white cards and panels for contrast.
- Simplified the home hero first look by reducing duplicate badges/metadata, toning down the grid and overlays, grouping the message in a restrained panel, and removing the extra sales-desk and play/pause controls from the initial visual hierarchy.
- Applied the shell treatment to catalogue, product detail, compare, about, projects, contact, and staff portal surfaces.
- Formatted staff notification logs with readable channel labels, status badges, configuration warnings, responsive wrapping, provider IDs, timestamps, and retry controls.
- Updated the Compose Proposal Email action to prepare a draft, open Gmail compose, and use a mailto fallback if the popup is blocked. It never sends automatically.

## 4. Staff portal and security

- Removed prefilled staff username/password values and public default-credential hints from `/admin`.
- Moved staff bearer sessions from persistent `localStorage` to tab-scoped `sessionStorage` and cleans up legacy keys.
- Removed predictable production `SECRET_KEY` and initial admin password fallbacks. Production fails closed without `SECRET_KEY`; the seed path requires a private `ADMIN_DEFAULT_PASS` before creating a missing admin.
- Added bounded failed-login throttling: eight failures per five minutes per client and username, with `Retry-After` responses.
- Hardened malformed bearer-header handling to return a clean 401 response.
- Added security headers, admin `no-store` caching, production HSTS handling, and production filtering of localhost CORS origins.
- Production WhatsApp webhooks reject unsigned traffic when the Meta app secret is missing; local fixture behavior remains available in development.
- Replaced public persistence exception details and health-check database counts with client-safe responses while retaining server logs.
- Added request size limits for RFQs, comparisons, assistant messages, admin updates, product specs, and related fields.
- Added duplicate comparison-slug validation.
- Sanitized catalogue HTML before React insertion, allowing only the required formatting and safe links.
- Added gzip compression for larger API/text responses.
- Added Firebase headers: security headers globally, no-cache HTML, immutable Vite assets, and short-lived image caching.

## 5. Local development serving

Do not open the raw source `frontend/index.html` through Live Server at `http://localhost:5500/frontend/`. Live Server does not compile TypeScript, JSX, Tailwind, or Vite modules, so React does not mount and the page appears blank. If a compiled frontend is intentionally served on port 5500, the frontend now targets the local API directly at `http://127.0.0.1:8000/api`; the backend must still be running.

Use:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5173
```

Then open `http://127.0.0.1:5173/`. If port 5500 is available, Vite may be started there, but the Vite root URL is `/`, not `/frontend/`.

## 6. Verification state

Confirmed in this workspace:

- `git diff --check` passed.
- Python AST parsing passed for eight changed backend modules without modifying the database.
- `firebase.json` parsing passed.
- No manual local image cache-busters remain in frontend source.
- No known predictable secret fallback remains in the repository.
- The blank-page URL was reproduced in a browser; the DOM stayed at an empty `#root` while Live Server served `/src/main.tsx` without Vite compilation.
- Frontend production build now passes after the home hero refinement (`npm.cmd run build`).
- Frontend lint exits successfully with existing non-blocking warnings, including unused legacy imports and React effect guidance.

Blocked by missing local dependencies:

- `frontend`: `npm.cmd run lint` cannot run because `frontend/node_modules` is absent and `oxlint` is unavailable.
- `frontend`: `npm.cmd run build` cannot run because `frontend/node_modules` is absent and `tsc` is unavailable.
- Backend unit tests cannot run because `.venv` is absent.

## 7. Manual verification checklist

After dependencies are installed or after deployment:

1. Configure `SECRET_KEY`, `ADMIN_DEFAULT_PASS`, and `META_WHATSAPP_APP_SECRET` privately in the deployment environment.
2. Run frontend lint/build and backend unit tests.
3. Test widths 320px, 480px, 768px, 1024px, and desktop across home, catalogue, product detail/lightbox, compare, RFQ modal, staff portal, footer, header, and assistant widget.
4. Confirm staff login fields start empty and no bearer token is stored in persistent storage.
5. Confirm compare deletion produces no deletion network call.
6. Confirm image requests use WebP, hero loading is one-at-a-time/next-slide, and no console errors appear.
7. Verify deployed security and cache headers on `/index.html`, `/assets/*`, and `/images/*`.
8. Confirm notification statuses, retry actions, Gmail draft fallback, and long technical text wrapping in the staff portal.

## 8. Operational boundaries

- No Git add, commit, push, reset, merge, or rebase was performed.
- No database reset, deletion, migration, or customer/RFQ mutation was performed.
- No deployment, domain, production credential rotation, or paid notification service change was performed.
- No Content Security Policy was added automatically because the current site uses Google Fonts, Vite runtime assets, inline React styles, and external media; introduce CSP after a report-only allowlist audit.
- The login limiter is process-local; multi-instance deployments should use a shared edge/API rate limiter later.
