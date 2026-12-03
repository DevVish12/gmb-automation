> **Note (Dec 2026):** Ye guide dry-run lock se pehle likhi gayi thi. Isme jahan "dry-run OFF" karne ko kaha gaya hai, wo steps ab lagu nahi hote — dry-run ab locked ON hai; live publishing sirf Go Live checklist poora hone + code change se unlock hoti hai. Andar likhe quota figures bhi us samay ke hain.

# GMB tool — Settings & Help audit (2026-10-30, afternoon)

## Why this exists
This morning (2026-10-30, ~09:31 IST) Vishal asked for the tool's Settings and
Help pages to be checked and cleared/updated if outdated. The live check was
blocked by a Google sign-in prompt and no completion was reported, so that
request is still open. This audit was done from the workspace source copies
(`frontend/src/pages/Settings.jsx`, `frontend/src/pages/Help.jsx`) — NOT from
a logged-in live view. Before applying, re-check the live Help wording once;
the workspace copy does not contain today's Optimization / Reports builds,
so if live Help was changed in those builds, only the matching items apply.

## What is still correct — do not touch
- Settings "seatbelt" wording: when in doubt, leave dry-run ON.
- Help safety notes: category/profile edits can trigger re-verification and
  are never automatic; 1–2 star reviews always need human review; reports
  never invent numbers (API vs manual labels).
- Help 4-step live-setup structure and the Basic Access warning (without
  approval, automatic publishing is impossible).

## Outdated / missing — 6 edits proposed (nothing applied yet)

### 1. Add one "Connected ≠ publishable" box — the confusion from this morning
Today's exact confusion was: 3 clients show green "Google connected", yet
dry-run is ON and nothing auto-publishes. Neither Settings nor Help states
this in one place.
- Help, top of page, and Settings, under the per-client auto-publish table:
  "Green Connected = tool can READ from Google (profile, performance data
  where available). Publishing needs BOTH: (a) dry-run OFF in Settings, and
  (b) GBP Basic Access approval (quota 0 = not approved, 300/min = approved).
  While dry-run is ON, auto-publish ON for a client still publishes nothing."

### 2. Help "What works right now" table is missing the three new pages
The table has no rows for the pages that went live this morning (sidebar
screenshot, 2026-10-30 ~09:32 IST): Optimization, Creative Briefs, Pipeline.
Add one row each, in document terms only, no extra features:
- Optimization — proposals for category / services / description, states
  proposed → approved → applied (applied = operator applied it manually on
  Google) → rejected.
- Creative Briefs — brief auto-generated from a post + 12-point QA checklist;
  QA passes only at 12/12.
- Pipeline — the 18 workflow stages with real status per client.

### 3. Help Reports row is now partly wrong (hold until the SEO-stats deploy)
Current row: "Fill numbers manually, compile client-ready report."
Reality after today's pushed (not yet deployed) build: Reports also pulls
live performance into compilation, and — after that build is deployed — a
"Historical performance — live from Google" section shows the last 180 days
(views, searches, clicks, calls, directions) for a connected client, or a
clear "data not available" reason. Do NOT add the historical row until the
deploy is done; add the live-pull wording with the deploy.
Old live reviews are still NOT available (v4 API + Basic Access) — do not
promise them in Help.

### 4. Help Step 2 conflates Connect with Basic Access
Current text says the client's only job in the whole process is adding
Vishal's email as Manager. That was corrected on 2026-10-29/30:
- Owner-present Connect: owner is made a test user, Vishal connects with his
  super-admin login, owner chooses their account in the popup and Allows —
  no Manager invite needed for Connect itself.
- Manager invite + a verified, 60+ day-old profile is needed for the
  Basic Access FORM submission (agency submits, approval is for Vishal's
  Cloud project).
Rewrite Step 2 to keep those two jobs separate.

### 5. Help Step 3 says tokens are "stored only on this machine"
The tool now runs on the friend's Hostinger VPS, not Vishal's machine.
Change to: tokens are stored only on the tool's server (tokens/ folder),
never uploaded elsewhere. Also make the redirect URI exact instead of
generic: `https://gmb-demo.duckdns.org/oauth/callback`.

### 6. Help "Daily workflow" omits the new stages
Add, in order, before Content Queue approval: check Optimization proposals,
then Creative Briefs QA (12/12), then Pipeline stage. Monthly step: after
Reports → compile, check the Historical performance section (after deploy).

## Live state checked today (2026-10-30, 10:40 UTC / 16:10 IST)
- `https://gmb-demo.duckdns.org/api/status` still returns
  `{"ok":true, "dry_run":true}` — dry-run still ON, app still UP.
- This says nothing about whether the SEO-stats build (pushed 2026-10-30,
  commits fd199fb4 / 54aad762) has been deployed; that deploy is still
  Vishal's CI-approval step, unchanged from this morning's message.

## Decision needed from Vishal
Approve all 6 edits, or pick a subset, as the next patch — pushed to GitHub
only, NOT deployed, under the same rule as today's builds. Also confirm
whether the live Help wording matches this workspace copy.
