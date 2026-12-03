# Phase 3, Group E (FINAL) — Settings / Help / Admin migrated, no-reload client switch, last .jsx deleted

Base: `015dbca` (Group D). Push auto-deploys now (gate removed in
`67c7c1a`) — typecheck + build + real-backend browser smoke were all
green before pushing, as that is the only guard left.

## What changed

### 1. Typed client extended (`src/api/client.ts`)
- New types: `SettingsClient`, `SettingsResponse`, `DemoSeedResponse`,
  `AdminUsersResponse`, `LoginHistoryItem`, `AdminLoginsResponse`,
  `ToggleUserResponse` — all verified against the routes in `app.py`
  (GET /settings, POST /demo/seed summary keys in `gmb/seed.py`,
  POST /clients/:slug/autopublish, GET /admin/users via `public_op`,
  POST /admin/users/:id/toggle, GET /admin/logins). Nothing invented.
- New methods: `getSettings` (now typed, was `ApiResponse`),
  `setAutoPublish`, `seedDemo`, `getAdminUsers`, `toggleAdminUser`,
  `getAdminLogins`. Header comment updated (old `api.js` gone).

### 2. Settings (`Settings.tsx`, was `.jsx`)
- Typed client + shared components. Both `window.confirm` calls are
  now `useConfirmDialog()`: auto-publish ON (plain confirm) and demo
  reset (danger confirm). Turning auto-publish OFF still asks nothing.
- Dry-run lock kept EXACTLY as Phase 1 built it: "Dry-run mode —
  LOCKED ON" + explanation + Go Live link; no working toggle added.
  Integrations, demo data, and per-client auto-publish sections kept.

### 3. Help & Setup (`Help.tsx`, was `.jsx`)
- Static content page, now TypeScript + shared components. No API
  calls; no `window.confirm` calls existed. All content kept,
  including the 6 Phase 1 edits (Connected ≠ publishable box;
  Optimization / Creative Briefs / Pipeline rows; Reports row with
  180-day live performance; Step 2 split; Step 3 tokens wording with
  redirect URI https://gmb-demo.duckdns.org/oauth/callback; Daily
  workflow with Optimization → Creative Briefs QA (12/12) → Pipeline).
- ONE stale line fixed, not removed: the Reports row and the Daily
  workflow used to say the 180-day "Historical performance" section
  "arrives with the next deploy — it is not live yet". Group D shipped
  that section, so both lines now say it shows live totals for
  connected clients.

### 4. Admin (`Admin.tsx`, was `.jsx`)
- Typed client + shared components. No `window.confirm` calls existed.
- Gating unchanged: sidebar shows the page to super admins only, and
  every endpoint is super-admin-only server-side (403 otherwise). A
  non-admin landing here sees the server's error, exactly as before.
  Registration toggle kept (server-side enforced; `null` while
  loading), user list, enable/disable, login history kept.

### 5. No-reload client switch (`context/ClientContext.tsx`, `hooks/usePageClient.ts`)
- `selectClient` no longer calls `window.location.reload()`: it
  persists the slug and sets state; every page consumes the context
  via `usePageClient` and refetches on the selected slug, so switching
  re-renders pages in place. (All migrated pages' loads are keyed on
  the slug; Dashboard fetches once because it shows all clients.)
- Comments in `ClientContext`, `usePageClient`, `Layout`,
  `shared.tsx`, `icons.tsx` updated — none of them still claim the
  reload or the old `.jsx` files exist.

### 6. Deleted files — zero `.jsx` left under `frontend/src`
- `src/api.js`, `src/components/ui.jsx`, `src/components/icons.jsx`,
  `src/pages/Settings.jsx`, `src/pages/Help.jsx`, `src/pages/Admin.jsx`
  — deleted only after grep proved nothing imports them (only comments
  mention the old names) and typecheck + build passed.
- `App.tsx`: imports regrouped under a "Group E — migration
  complete" comment.

### 7. Shared CSS (`src/styles.css`)
- Group E classes so the three pages carry zero inline styles:
  `.lock-line`, `.note-text` (+ `.below` / `.above`), `.btn-row`,
  `.plain-list` (+ `.roomy`). No token or colour touched.

## Final migration sweep
- `window.confirm(` calls in `frontend/src`: **0** (was 2, both in
  Settings.jsx, now ConfirmDialog).
- Hardcoded old-palette colours (`#0f172a`, `#4f46e5`, `#f1f5f9`):
  **only in comments** in `src/theme/tokens.ts` and `src/styles.css`
  (historical "replaced X" notes) — no live values anywhere.
- Inline `style={{` in the three NEW pages: **0**.
- Pre-existing inline styles in already-migrated pages: **76
  occurrences across 11 .tsx pages** (Approvals, Audit, Calendar,
  Creatives, Dashboard, Keywords, Login, Media, Optimizations, Queue,
  Reviews) — left over from Groups A–D, NOT introduced here and out
  of this group's scope. If a future cleanup wants zero, those are
  the files.
- `.jsx` files under `frontend/src`: **0**.

## Safety locks untouched
- `dry_run` forced `True` (verified `true` in every status response
  during testing; no publish path touched). No approval gate changed,
  no backend change at all. No DB migration. No secrets anywhere.
  No manual deploy.

## Verification
- `npm run typecheck` — clean. `npm run build` — green (61 modules).
- End-to-end browser smoke (real Flask backend on :5003 + real demo
  seed in a scratch copy under `/tmp/gmb-groupe-test`, Playwright
  headless shell, no API stubs — script `/tmp/pw-check/groupe-smoke.js`
  + `/tmp/pw-check/groupe-admin390.js`): **51/51 checks passed** in
  the main script + Admin @390 passed in the supplement, zero
  pageerrors. Covered: register-through-UI, demo seed (audit 61,
  4 media, 3 competitors, 7 activities), dry-run still ON, Settings
  lock text + Go Live link + integrations + live-mode list (demo
  hidden by backend design — `api_settings_get` hardcodes
  `mode="live"`, pre-existing) + auto-publish ON via ConfirmDialog
  (cancel keeps it off, confirm turns it on, persisted in API, OFF
  again needs no confirm) + reset ConfirmDialog (cancel keeps demo
  seeded — re-seed refused 400), Help content incl. redirect URI,
  12/12 QA, 180-day section and the stale "not live yet" gone,
  Admin operators + Super admin badge + registration close/reopen
  (`registration_open: false` in API) + self-disable blocked by the
  server ("Apna khud ka account disable nahi kar sakte") + non-admin
  gating (403 error + no Admin nav item), no-reload switch on /media
  (JS marker survives, navigation type stays `navigate`, switcher
  value changes, media rows 0 → 4 and back to 0), zero horizontal
  overflow at 1440px and 390px on all three pages (390px "bad"
  entries on Admin are the closed mobile drawer sitting off-canvas
  left — negative positions; `scrollWidth` is exactly 390).
- The 5 console errors in the run are all failed-resource logs from
  intentionally exercised error paths, not page bugs: re-seed refused
  400, self-disable blocked 400, non-admin /admin/users + /admin/logins
  403 ×2, post-logout /auth/me 401.
- Three first-run failures were test-script artefacts, not app bugs:
  the auto-publish row (Settings lists live-mode clients only, so the
  toggle target is the real second client, not the demo client),
  Playwright `check()`/`uncheck()` on controlled checkboxes whose
  state only flips after the async ConfirmDialog/API resolves
  (switched to plain clicks + text assertions), and the no-reload
  check assuming option order + initial selection (option order is
  not guaranteed and the selection persists from localStorage — the
  check now picks the other client by value). The app code was not
  changed for any of them; the script was fixed and re-run clean on a
  fresh DB.

## Migration complete
Phase 2 + Phase 3 Groups A–E are done: every page under
`frontend/src/pages` is TypeScript, the old `api.js` / `ui.jsx` /
`icons.jsx` are deleted, the client switch no longer reloads, and
all `window.confirm` calls are ConfirmDialog. Remaining known
pre-existing items (not this group's scope): 76 inline `style={{`
in Groups A–D pages; Pipeline stage detail strings still backend
Hinglish; Reports live-performance 'ok' state still unverified
(no real GBP credentials exist).
