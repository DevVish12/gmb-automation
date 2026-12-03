# Phase 3, Group B — Calendar / Creative Briefs / Content Queue migrated

Base: `f9793b9` (Phase 3 Group A). No deploy performed here; the push
triggers the GitHub Actions workflow, which waits for the user's
production approval in the UI (or auto-deploys, if he removed the gate).

## What changed

### 1. Typed client extended (`src/api/client.ts`)
- New types: `CalendarSlot`, `CalendarResponse`,
  `CalendarGenerateResponse`, `CalendarQueueResponse`; `QueuePost` gained
  the edit-modal fields (`cta_url`, `topic_type`, `cta_type`, `intent`,
  `problem`, `offer_details`, `creative_id`); `Creative` gained the
  brief fields (`supporting_text`, `cta`, `brand_notes`,
  `visual_concept`, `offer_info`).
- New methods, all against endpoints that already exist in `app.py`
  (verified by reading the routes — nothing invented):
  calendar `getCalendar` / `generateCalendar` / `queueCalendar`;
  queue `updateQueuePost` / `approvePost` / `schedulePost` /
  `publishPost` / `deleteQueuePost`; creatives `addCreative` /
  `creativeFromPost` / `updateCreative` / `deleteCreative`.

### 2. Content Calendar (`Calendar.tsx`, was `.jsx`)
- Typed client + `ClientContext` + shared components. Month view,
  Week 1–4 mix, description/creative/approval/publishing statuses —
  all kept as-is. Week keys now sort numerically.
- No `window.confirm` calls on this page (there were none).

### 3. Creative Briefs (`Creatives.tsx`, was `.jsx`)
- Typed client + context + shared components. The 12-point QA checklist
  is kept with pass only at 12/12 (`qaItems` comes from the backend,
  verified 12 items in `gmb/workflow.py` `QA_ITEMS`). All brief fields
  (keyword, topic, headline, supporting text, CTA, name/logo notes,
  brand identity, visual concept, offer info) and the from-post flow
  are kept.
- The one `window.confirm` (delete) is now `useConfirmDialog()`.

### 4. Content Queue (`Queue.tsx`, was `.jsx`)
- Typed client + context + shared components. Approval / schedule /
  publish flows and all edit fields kept. Both `window.confirm` calls
  (publish, delete) are now `useConfirmDialog()`.
- Publish still goes through the backend's guards: the typed client
  throws the backend's message on `ok: false`, so a dry-run publish
  shows the "DRY-RUN ON hai…" refusal as a page error and the post
  stays scheduled (verified in the browser).

### 5. Nav order (`Layout.tsx`)
- Publish group was Calendar → Content Queue → Creative Briefs; now
  Calendar → Creative Briefs → Content Queue — the real flow
  (calendar → brief/QA → approve/schedule/publish). Sidebar still
  3 top-level + 4 group headers (+ Admin) = 8 rows collapsed, under
  the 12-item cap. No icon changes.

### 6. `?client=` deep links (`src/hooks/usePageClient.ts`, NEW)
- The Approvals inbox links to `/queue?client=<slug>` etc., but the
  old pages ignored the param (and the shell's client switcher is the
  only selector). The three migrated pages now honour it: if the param
  names a visible client different from the selected one, the param is
  stripped from the URL first and then the context's `selectClient`
  runs (persists + reloads — after the reload the param is gone, so
  the topbar switcher keeps working and there is no reload loop).
  An unknown slug is ignored. Verified in the browser: an Approvals
  "Review →" link opens `/queue` with the demo client selected.

### 7. `App.tsx`
- Calendar / Creatives / Queue imports moved to the migrated-pages
  group. Old `.jsx` files deleted only after typecheck + build passed.

## Safety locks untouched
- `dry_run` forced `True` (verified `true` in every status response
  during testing). No approval gate changed, no backend change at all.
  No DB migration. No secrets anywhere. No live deploy.

## Verification
- `npm run typecheck` — clean. `npm run build` — green (62 modules).
- End-to-end browser smoke (real Flask backend on :5003 + real demo
  seed in a scratch copy under `/tmp/gmb-groupb-test`, Playwright
  headless shell, no API stubs — script `/tmp/pw-check/groupb-smoke.js`):
  **37/37 checks passed**, zero page/console errors. Covered:
  register-through-UI, demo seed, dry-run still ON, Publish nav order,
  calendar seeded slots + generate + queue-all (10 drafts), queue
  approve + schedule + publish-refused-by-dry-run + delete (cancel
  then confirm), creatives from-post brief + 12/12 QA pass + edit +
  delete, Approvals `?client=` deep link, and zero horizontal
  overflow at 1440px and 390px on all three pages (390px "bad"
  entries in the overflow probe are the closed mobile drawer sitting
  off-canvas left — negative positions; `scrollWidth` is exactly 390).
- Two first-run failures were test-script artefacts, not app bugs:
  table headers are uppercased by CSS so `innerText` reads
  "PUBLISHING", and ambiguous `text=` selectors matched headings
  instead of modal buttons. The app code was not changed for either;
  the script was fixed and re-run clean on a fresh DB.
