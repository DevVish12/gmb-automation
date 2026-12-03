# Phase 3, Group C — Reviews / Profile Audit / Keywords / Profile Optimizations migrated

Base: `225bec2` (Phase 3 Group B). Push auto-deploys now (gate removed in
`67c7c1a`) — typecheck + build + real-backend browser smoke were all green
before pushing, as that is the only guard left.

## What changed

### 1. Typed client extended (`src/api/client.ts`)
- New types: `AuditFinding`, `AuditResult`, `AuditResponse`,
  `AuditRunResponse`, `AuditPushResponse`, `Keyword`, `KeywordsResponse`,
  `DataForSeoResponse`, `Optimization`, `OptimizationsResponse`.
- New methods, all against endpoints that already exist in `app.py`
  (verified by reading the routes — nothing invented): reviews
  `checkReviews` / `saveReviewReply` / `sendReviewReply`; audit
  `getAudit` / `runAudit` / `pushAudit`; keywords `getKeywords` /
  `addKeyword` / `updateKeyword` / `deleteKeyword` / `fetchDataForSeo`;
  optimizations `getOptimizations` / `addOptimization` /
  `updateOptimization` / `deleteOptimization`.

### 2. Reviews (`Reviews.tsx`, was `.jsx`) — rebuilt as an inbox
- OpenGMB-style: review list on the left, selected review + reply
  composer in the detail pane on the right (wraps to a stack on mobile).
  Kept exactly: 1–2★ "Needs human review" flag, draft replies (PATCH),
  approval flow via the backend, send behaviour, "Check for new reviews",
  last-checked line, connection note. The one `window.confirm` (send) is
  now `useConfirmDialog()`.
- Note: the backend returns pending reviews only (`reply_status IN
  ('none','draft')`), so already-replied reviews (e.g. the demo seed's
  Priya Deshmukh, status 'sent') correctly do not appear — same as the
  old page. The seed's 4 pending reviews render (Amit Joshi 2★ first,
  sorted stars ASC by the backend).

### 3. Profile Audit (`Audit.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. Score /
  grade / findings format kept verbatim (Current Status → Issues Found →
  Recommended Action → Priority, grouped High / Medium / Low), as are
  the Run (manual form + API-fetch) and "push findings to tracker"
  actions. No `window.confirm` calls existed on this page.
- NEW health-score ring (OpenGMB-style): SVG progress ring coloured by
  the existing score bands, plus a "Health checks" card listing the 10
  check areas `gmb/audit.py` can report on (Profile Completeness,
  Business Description, Categories, Services, Contact Info, Photos &
  Videos, Posts, Reviews, NAP Consistency, Local Relevance). A check
  passes when the audit found nothing in that area. Display only,
  derived from the existing audit result — no new backend needed.

### 4. Keywords (`Keywords.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. Keyword
  type + `mapped_to` + DataForSEO lookup behaviour kept. The one
  `window.confirm` (delete) is now `useConfirmDialog()` (cancel keeps
  the keyword, confirm deletes — both verified in the browser).

### 5. Profile Optimizations (`Optimizations.tsx`, was `.jsx`)
- Typed client + context + shared components + `usePageClient`. Renamed
  in nav (and page title) from "Optimization" to "Profile
  Optimizations"; icon stays the wrench (`optimization` — verified
  distinct, no other nav item uses it). Proposals flow kept:
  proposed → approved → applied → rejected for category / service /
  description. The one `window.confirm` (delete) is now
  `useConfirmDialog()`.

### 6. Nav (`Layout.tsx`)
- The old "Optimize" group is folded into "Analyze": Audit, Keywords,
  Profile Optimizations, Competitors, Reports, Activity Tracker,
  Pipeline. Sidebar: 3 top-level + 3 group headers (+ Admin) = 7 rows
  collapsed, under the 12-item cap. Competitors entry untouched (Group D
  migrates it). Reviews stays in Publish.

### 7. `App.tsx`
- Audit / Keywords / Optimizations / Reviews imports moved to the
  migrated-pages group. Old `.jsx` files deleted only after typecheck +
  build passed.

## Safety locks untouched
- `dry_run` forced `True` (verified `true` in every status response
  during testing; send/publish refusals show the backend's "DRY-RUN ON"
  message). No approval gate changed, no backend change at all. No DB
  migration. No secrets anywhere. No manual deploy.

## Verification
- `npm run typecheck` — clean. `npm run build` — green (63 modules,
  was 62).
- End-to-end browser smoke (real Flask backend on :5003 + real demo
  seed in a scratch copy under `/tmp/gmb-groupc-test`, Playwright
  headless shell, no API stubs — script `/tmp/pw-check/groupc-smoke.js`):
  **43/43 checks passed**, zero page/console errors. Covered:
  register-through-UI, demo seed (audit score 61), dry-run still ON,
  Analyze nav order, reviews inbox + 2★ flag + draft save + send
  ConfirmDialog + dry-run refusal + check-for-new, audit seeded ring
  (61/100) + health checks + push to tracker + manual re-run, keywords
  add + edit + delete (cancel then confirm), optimizations propose →
  approve → applied + delete (ConfirmDialog), Approvals `?client=`
  deep link into `/reviews` (demo client selected), and zero
  horizontal overflow at 1440px and 390px on all four pages (390px
  "bad" entries in the overflow probe are the closed mobile drawer
  sitting off-canvas left — negative positions; `scrollWidth` is
  exactly 390).
- Two first-run failures were test-script artefacts, not app bugs: the
  seed marks one review 'sent' so it is correctly absent from the
  pending list, and `.first.selectOption` needed `.first()` in this
  Playwright version. The app code was not changed for either; the
  script was fixed and re-run clean on a fresh DB.
