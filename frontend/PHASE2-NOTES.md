# Phase 2 — Vite + React + TypeScript scaffold (frontend)

Built in place in `frontend/`. No backend change, no deploy, dry-run stays ON.

## Stack decisions

- **Vite 5.4.8 + React 18.3.1 kept** (no major upgrades). TypeScript 5.9
  added as a devDependency; `npm run typecheck` (`tsc --noEmit`) is the
  type gate, `npm run build` (`vite build`) is still the deploy gate.
- **Tailwind v4 via `@tailwindcss/vite`.** Utilities only — preflight is
  deliberately NOT imported (see `src/tailwind.css` header). The existing
  `styles.css` design system is the visual baseline for all 19 pages and
  must stay pixel-identical until Phase 3; preflight's global resets would
  change it. New shell/components use Tailwind utilities for layout only
  and reuse the existing `.btn` / `.badge` / `.modal` classes.
- **Vite config is now TypeScript** (`vite.config.ts`); `tsconfig.json` +
  `tsconfig.node.json` added. `.gitignore` gained `!frontend/tsconfig.json`
  / `!frontend/tsconfig.node.json` because the root file ignores `*.json`.

## Design tokens — single source of truth

`src/theme/tokens.ts`: sidebar `#0f172a`, primary indigo `#4f46e5`,
page bg `#f1f5f9`, card white, radius `10px`. The same values are mirrored
in `styles.css` `:root` and `src/tailwind.css` `@theme` (both point back
to `tokens.ts`). `styles.css` was updated to match: `--bg #f1f5f9`
(was `#f4f5f7`), `--radius 10px` (was `12px`). Zero inline styles in
anything new.

## What was added

- `src/api/client.ts` — typed API client (same-origin `/api/*`,
  `?mode=live|demo` handling identical to old `api.js`). Typed responses
  for status, auth/me, clients, tracker, settings; generic
  `get/post/patch/del` for the rest. **The shell uses this client; the
  old `.jsx` pages keep using `api.js` until Phase 3** (least-risky path —
  one caller moved at a time).
- `src/context/ClientContext.tsx` — one provider for the client list +
  selected client, fetched ONCE on mount. Selected slug persists in
  localStorage `gmb_client` (same key the old pages' `useClient` reads).
  Interim: changing the client in the topbar reloads the page so old
  pages re-read the key; Phase 3 removes the reload when pages consume
  this context directly.
- `src/components/Layout.tsx` — new shell. Grouped, collapsible sidebar:
  Dashboard + Clients top-level, then Optimize / Publish / Analyze /
  System groups (+ Admin for super admins). 7 rows visible with all
  groups collapsed; the active page's group opens automatically. Every
  item has a DISTINCT icon (see below). Topbar: ONE client switcher,
  "View: Live / Demo" toggle with a tooltip ("Only changes which clients
  are shown…"), user chip + role + Logout, and an honest
  "Dry-run ON — publishing disabled" pill linking to `/go-live`.
  Existing pages render inside it via `<Outlet />` — no page migrated.
- `src/components/icons.tsx` — 18 distinct icons. The 13 old icons copied
  verbatim; 5 new: optimization (wrench), creatives (pen-tool), pipeline
  (layers), go-live (rocket), admin (shield). Old `components/icons.jsx`
  stays for the `.jsx` pages until Phase 3 deletes it. Note: imports use
  the explicit `./icons.tsx` extension — Vite resolves `./icons` to the
  old `.jsx` first.
- `src/components/shared.tsx` — the ONE badge system, ONE empty state,
  ONE modal, plus `ConfirmDialog` + `useConfirmDialog()` (promise-based,
  `await ask({ title, message, danger })`). **Built now; the 13
  `window.confirm` call sites in the pages are replaced in Phase 3.**
  Old `components/ui.jsx` stays for the `.jsx` pages until Phase 3.
- `src/App.tsx` + `src/main.tsx` replace `App.jsx` / `main.jsx`;
  `index.html` now loads `/src/main.tsx`. `vite.config.js` deleted.

## What was NOT done (Phase 3)

- No page migration: pages still use `api.js`, `ui.jsx`, `icons.jsx`,
  `useClient` + per-page `/clients` fetches.
- No `window.confirm` call-site replacement (component ready, see above).
- No visual redesign of any page; only the shell chrome changed.
- `frontend/dist` is still gitignored and rebuilt on deploy, unchanged.

## Verification

- `npm run typecheck` — clean.
- `npm run build` — green, 62 modules (was 56).
- Smoke: `vite preview` + curl serves the login page (200, bundle 200).
  `/api/status` 500s in preview only because no Flask backend runs there
  and preview has no `/api` proxy — expected, not an app bug.
- Headless shell (Playwright + cached Chromium): with stubbed `/api/*`
  responses, the authenticated shell renders at 390px and 1440px — grouped
  sidebar, client switcher, dry-run pill, View toggle, Dashboard inside,
  mobile drawer opens with all 5 groups. Zero horizontal overflow at both
  widths, no page errors.
- The 390px overflow found in the first check (page 426px wide) was
  PRE-EXISTING: the Phase 1 build measured exactly the same 426px. Fixed
  with one CSS rule (`.grid > * { min-width: 0 }` in `styles.css`) so the
  Dashboard table scrolls inside its `.table-wrap` as designed.
