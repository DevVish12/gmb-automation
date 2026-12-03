# Phase 3, Group A — Login / Dashboard / Clients migrated + Approvals inbox

Base: `ceed4e8` (Phase 2 scaffold). No deploy performed here; the push
triggers the GitHub Actions workflow, which waits for the user's
production approval in the UI.

## What changed

### 1. Registration is now invite-only-capable (server-side, not a fake toggle)
- `app.py`: new `registration_open()` helper — the FIRST account on a
  fresh server is always allowed (bootstrap, becomes super admin); after
  that the flag lives in the kv store as `allow_registration`
  (default `True`, so existing installs keep working until an admin
  closes it).
- `POST /api/auth/register` rejects with 403
  ("Registration is closed — ask a super admin for an invite") when the
  flag is off and operators already exist.
- `GET /api/status` now returns `registration_open` for logged-out AND
  logged-in callers (public liveness field only — no client data leaks).
- `POST /api/settings/registration` (super admin only) flips the flag.
- `frontend/src/pages/Login.tsx`: reads the flag from `/api/status`;
  hides the "Create one" link and shows a closed-registration notice
  when off. The server is the enforcer — the page only reads.
- `frontend/src/pages/Admin.jsx` (still `.jsx`): new "Registration"
  card with the open/closed checkbox, wired to the endpoint.
- Verified with the Flask test client against a scratch copy AND live
  in the browser: fresh → open; first user → super admin; close →
  status false (logged in and out) + register 403 with the clear
  message; operator toggle → 403; reopen → register works again.

### 2. Dashboard (`Dashboard.tsx`)
- Clients come from `ClientContext` (no more per-page `/clients` fetch).
  Status + recent activity still via the typed client. Stats,
  getting-started checklist and recent activity kept as-is.
- NEW "Needs attention" card: per-client pending counts the API already
  returns (`pending` posts/replies/media/qa), sorted worst-first, each
  linking to `/approvals?client=<slug>`.

### 3. Clients (`Clients.tsx`)
- Typed client + context (`refresh()` after add/delete so the shell's
  client switcher stays in sync) + `icons.tsx` + shared components.
  Table + Connect Google popup flow unchanged.
- All 3 `window.confirm` sites replaced with `useConfirmDialog()`:
  delete keeps its TWO-step warning, auto-publish keeps its one-step
  warning. Verified in the browser: Delete opens a real dialog.

### 4. Approvals inbox (`Approvals.tsx`, NEW, route `/approvals`)
- Top-level nav entry (after Clients) with a new distinct `approvals`
  icon (inbox + check). Sidebar: 3 top-level + 4 group headers (+ Admin)
  = 8 rows collapsed, under the 12-item cap.
- Aggregates client-side from EXISTING endpoints only: queue (draft +
  `requires_approval`), reviews (pending replies), media (`planned`),
  tracker (`Ready for QA` activities), creatives (`qa_status` pending).
  No new backend endpoint, no invented data. Each item shows kind,
  client, detail and a "Review →" link to the page that approves it
  (`/queue`, `/reviews`, `/media`, `/tracker`, `/creatives`) with
  `?client=<slug>`. Client + type filters (cards are clickable filters).
  One failing client does not kill the page (allSettled + honest note).

### 5. Pending-reply count fix (`gmb/tracker.py`)
- Found while verifying: `pending_approvals()` counted replies ONLY
  with `reply_status='draft'`, so unanswered reviews (status `'none'`,
  `has_reply=0`) were invisible — Dashboard said "5 waiting" while the
  inbox showed 9. Now counts `reply_status IN ('draft','none') AND
  has_reply=0` (reviews already replied to on Google stay excluded).
  Display counts only — the scheduler just logs the total, no approval
  gate reads this count. After the fix, `/api/status` pending_total,
  Dashboard "Needs attention" and the Approvals inbox all agree (9 on
  the demo seed: 4 replies + 4 media + 1 QA).
- Approvals applies the same rule client-side (`'none'` + `has_reply`
  skipped).

## Safety locks untouched
- `dry_run` forced `True` (never touched, verified `true` in every
  status response during testing). No approval gate changed. No DB
  migration (kv store only). No secrets anywhere. No live deploy.

## Verification
- `npm run typecheck` — clean. `npm run build` — green (62 modules).
- Backend registration gate: Flask test-client script (scratch copy):
  all 10 steps pass (see §1).
- End-to-end browser smoke (real Flask backend on :5003 + real demo
  seed, Playwright headless shell, no API stubs): register-through-UI,
  demo seed, Dashboard / Clients / Approvals / Admin @1440px and
  `/` / `/clients` / `/approvals` @390px — zero horizontal overflow
  (scrollWidth == viewport), zero page errors. The two "FAIL"s in the
  first run were test-script artefacts (one check read the Admin page
  text after navigating away from Approvals; the console 403 was the
  deliberately-triggered blocked-register fetch). Re-check confirmed:
  Approvals lists 9 real waiting items, Dashboard "Needs attention"
  matches, no page errors.
- Old `.jsx` pages untouched and still served by the same shell
  (Login/Dashboard/Clients `.jsx` deleted only after their `.tsx`
  replacements passed typecheck + build).
