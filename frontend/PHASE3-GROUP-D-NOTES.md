# Phase 3, Group D — Media / Competitors / Reports / Tracker / Pipeline migrated

Base: `d460cad` (OpenGMB theme as global tokens). Push auto-deploys now
(gate removed in `67c7c1a`) — typecheck + build + real-backend browser
smoke were all green before pushing, as that is the only guard left.

## What changed

### 1. Typed client extended (`src/api/client.ts`)
- New types: `Competitor`, `CompetitorsResponse`,
  `DataForSeoCompetitorsResponse`, `ReportItem`, `ReportsResponse`,
  `PerformanceStats`, `PerformanceResponse`, `CompileReportResponse`,
  `ClientDetailResponse`, `PipelineStage`, `PipelineResponse`. `Activity`
  gained its real fields (area, keyword, topic, copy, creative, QA,
  published, proof, owner, due date, notes).
- New methods, all against endpoints that already exist in `app.py`
  (verified by reading the routes — nothing invented): media `addMedia` /
  `publishMedia`; competitors `getCompetitors` / `addCompetitor` /
  `deleteCompetitor` / `fetchCompetitorsDataForSeo`; reports `getReports` /
  `getReportPerformance` / `compileReport`; tracker `getTracker` (now
  takes an optional status filter too) / `addTrackerActivity` /
  `transitionActivity`; pipeline `getPipeline`. `getClient` is now typed
  (`ClientDetailResponse`) — the `as Client` casts in Audit/Reviews are
  gone.

### 2. Photos & Videos (`Media.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. Queue
  form, upload gate, approval flow kept exactly. The one
  `window.confirm` (upload) is now `useConfirmDialog()`.
- NEW visual-category filter: the 12 categories from `gmb/workflow.py`
  `VISUAL_CATEGORIES` (exterior, interior, service, product, work,
  equipment, facilities, team, completed, before-after, short-video,
  service-visual) filter the existing list by `visual_category` — the
  same values the queue form already offered, shown with human labels.
  The queue heading shows "N of M items" while a filter is active.
  Items with no category only appear under "All categories".

### 3. Competitors (`Competitors.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. List,
  comparison fields, manual add, DataForSEO lookup, delete kept. The one
  `window.confirm` (delete) is now `useConfirmDialog()`.
- NOTE: there is no edit for competitors — the backend has no PATCH
  endpoint for them (GET / POST / DELETE / dataforseo only), and the old
  page had no edit either. Nothing was invented to fill the gap.

### 4. Reports (`Reports.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. Compile
  flow (period, manual perf/activity numbers, SEO notes, next-period
  plan, optional live pull for connected clients), past-reports table,
  and the 180-day live-performance section kept.
- Hinglish fixed to plain English: sub "Purana (old) SEO data, report
  compile kiye bina" → "Historical SEO data, shown without compiling a
  report"; loading text "Google se live stats la rahe hain…" →
  "Loading live stats from Google…"; the error prefix "Live stats
  available nahi hain:" → "Live stats are not available:". (The error
  *reason* itself still comes from the backend verbatim.)
- No `window.confirm` calls existed on this page.

### 5. Activity Tracker (`Tracker.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. The
  7-stage flow (Pending → In Progress → Ready for QA → Approved →
  Scheduled → Published → Verified) and all 14 table columns
  (Activity/Client/Area/Keyword/Topic/Copy/Creative/QA/Published/Proof/
  Owner/Due/Status/Move to) kept; the backend still blocks skips.
- The client filter defaults to the selected client, so Approvals
  `?client=` deep links land on that client's work; "All clients" is
  still in the filter. (Old page defaulted to all clients; the filter
  itself is unchanged.)
- No `window.confirm` calls existed on this page.

### 6. Pipeline (`Pipeline.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. All 18
  stages (17 PDF stages + next-cycle marker) and the done/in-progress/
  not-started stats kept, straight from the backend's
  `pipeline_status`.
- No `window.confirm` calls existed on this page.

### 7. Nav (`Layout.tsx`)
- NEW "Workflow" group: Activity Tracker → Pipeline. Analyze is now
  analysis-only: Profile Audit → Keywords → Profile Optimizations →
  Competitors → Reports. Sidebar: 3 top-level + 4 group headers
  (+ Admin) = 8 rows collapsed, under the 12-item cap. Icons unchanged
  (all distinct).

### 8. Small shared changes
- `frontend/src/styles.css`: three spacing classes (`.card h3.spaced`,
  `.grid.below`, `.checkbox-row.spaced`) + `.move-select` so the
  migrated pages carry zero inline styles. No token or colour touched.
- `App.tsx`: the five imports moved to the migrated-pages group. Old
  `.jsx` files deleted only after typecheck + build passed.

## Safety locks untouched
- `dry_run` forced `True` (verified `true` in every status response
  during testing; media upload refused with the backend's "DRY-RUN ON
  hai — upload nahi hua."). No approval gate changed, no backend change
  at all. No DB migration. No secrets anywhere. No manual deploy.

## Verification
- `npm run typecheck` — clean. `npm run build` — green (63 modules).
- End-to-end browser smoke (real Flask backend on :5003 + real demo
  seed in a scratch copy under `/tmp/gmb-groupd-test`, Playwright
  headless shell, no API stubs — script `/tmp/pw-check/groupd-smoke.js`):
  **46/46 checks passed**, zero page/console errors. Covered:
  register-through-UI, demo seed (audit 61, 4 media, 3 competitors,
  7 activities), dry-run still ON, Workflow nav group + Analyze nav
  order + 8 collapsed rows, media seeded queue + add with category +
  filter narrowing (1 of 5) + upload ConfirmDialog + dry-run refusal +
  item still `planned` in the DB afterwards, competitors add + delete
  (cancel then confirm), reports compile + past-reports table + both
  Hinglish strings gone + live-performance section rendering, tracker
  log + stage move (Pending → In Progress) + blocked skip
  ("'In Progress' se 'Published' jump allowed nahi"), pipeline 18
  stages + stats (9/18 done on the seed), Approvals `?client=` deep
  links into /media and /tracker, and zero horizontal overflow at
  1440px and 390px on all five pages (390px "bad" entries in the
  overflow probe are the closed mobile drawer sitting off-canvas left —
  negative positions; `scrollWidth` is exactly 390. The 1440px tracker
  "bad" entries are the 14-column table scrolling inside its
  `.table-wrap`, as designed; `scrollWidth` is exactly 1440).
- Reports live-performance 'ok' state (real Google numbers) could NOT
  be verified — no real GBP credentials exist. What was verified: the
  section renders for a connected client, via its error path. To make
  the demo client "connected" the scratch copy got a token file with
  all-fake values (`tokens/sharma-dental-clinic.json`, scratch only,
  never committed); `is_connected` then passes (unexpired fake token)
  and the real `/performance` endpoint fails at Google with a 401,
  which the card shows as "Live stats are not available: Google se live
  data nahi mila…". The real numbers still need a real connected
  client.
- Four first-run failures were test-script artefacts, not app bugs:
  row ordering (last Upload/Delete button belonged to a different row —
  fixed with row-scoped locators), the skip message wording ("jump
  allowed nahi" — the backend's own text), CSS-uppercased stat labels
  in `innerText`, and one stale-DB re-run (seed refuses when the demo
  client already exists — re-ran on a fresh DB). The app code was not
  changed for any of them; the script was fixed and re-run clean on a
  fresh DB. One check expectation was wrong, not the app: after a
  failed action every migrated page shows only the error alert (the old
  `.jsx` pages did the same `if (err) return …`) — the "stays queued"
  check now verifies via the API instead of page text.
- Pipeline stage *detail* strings are still backend Hinglish ("Koi
  proposal abhi nahi hai.") — backend text, out of this group's scope
  (only the two Reports strings were in scope).
