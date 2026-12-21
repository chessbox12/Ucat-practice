# Week 1 handover: make the practice journey reliable

Sanitised: synthetic accounts only (`*@example.test`), no real data, no secrets. This folder is outside the public build (`scripts/build-pages.sh` copies an allowlist and refuses `ucat-ops/`, `tests/`, fixtures).

## State

- Repo `chessbox12/ucat-practice`. Starting revision **c424a59** (main, PR #13), working tree clean, no dirty files.
- Work is on local branch `claude/project-thread-htox8d`, commits `709692e`, `fadb389`, `3f36317` and the handover commit. **Not pushed, not merged, not deployed** (the brief says to keep remote branches unchanged). A git bundle and patch are saved in project files under `ucat/week-01/` so the work survives the cloud container.
- Not touched: PR #14 (leaderboard, another thread), PR #7 (older repair PR, still open, overlaps this work; see "Unfinished"), PR #3 (SJ, on hold).
- UCAT Mentor kit (`ucat-ops/playbooks`, ucat-qa/repair/verifier) is not installed. An independent reviewer was run on the integrated diff instead.

## Baseline (before any change)

- `npm run check` passed. All 8 existing e2e scripts exited 0, but they mostly log rather than assert (only `landing.cjs` asserts).
- First broken step for a fresh student: on Practice setup, ticking "Percentages" and "Percentages and averages", leaving and coming back silently resets to every category, and the session then draws Costs, Conversions, etc. Clearing all categories also meant "practise everything".
- New regression tests, run against c424a59: categories 21 fail / 76 pass, entry 17 fail / 31 pass, journey 19 fail then a crash (stale time-up dialog navigated away from the next session). Logs: `ucat/week-01/evidence/*-before.log`.

## What changed (files)

| File | Change |
|---|---|
| `js/ucat/studio/practice.js` | Category state: `types` = `""`/`all` (every category, first visit), `none` (deliberately empty), or id list. Select all / Clear all, "x of n" count, Start disabled with "Pick at least one category to start." Per-section settings saved per account (`prefs.lastPractice`) on every change, so switching section, refresh and leaving keep them; link categories remembered. Badges have screen-reader text separating availability from accuracy. VR length counts whole passages (`A.selectGroups(..., byGroups)`), live slider labels use real counts. Results: headline = marks %, separate "Fully correct" tile with partly / wrong counts, `data-res` hooks. |
| `js/ucat/studio/app.js` | Brand UCAT Studio -> UCAT Mentor (titles, sidebar, auth). `?next=` kept through sign-in, sign-up, cancel and onboarding (`A.safeNext` only allows `/app/...`). |
| `js/ucat/studio/player.js` | Failed saves keep `ucatPending:<id>`; reload restores them (same user, active session, editing tab only). Time-up auto-close no longer navigates if you left. Brand text. |
| `js/ucat/studio/hub.js` | Overview Recent and session history show marks %; KPI renamed "fully correct". |
| `css/studio.css` | Category action row; result counts line; scrolled tables no longer widen phone pages (admin was 498 px too wide at 390). |
| `practice.html`, `index.html` | Relative asset paths (works at `/Ucat-practice/`), UCAT Mentor title, `?v=` bumps. |
| `server.js` | Serves at `/` and `/Ucat-practice/`; `SITE_DIR=dist` serves the public build. |
| `scripts/build-pages.sh` (new) | Local allowlisted build to `dist/` with private-file and absolute-path guards. Does not deploy. |
| `tests/e2e/assert.cjs, categories.cjs, entry.cjs, journey.cjs, sweep.cjs` (new) | Assertion suites, exit 1 on failure. `lib.cjs` takes `UCAT_BASE` and a browser name; `landing.cjs` takes `UCAT_HOME`. |

## Commands that ran (all green at the end)

```bash
npm install && npm run check                                   # OK
PORT=3111 node server.js &                                     # repo, / and /Ucat-practice/
node tests/e2e/categories.cjs                                  # 97 passed
UCAT_HOME=http://localhost:3111/Ucat-practice/ node tests/e2e/entry.cjs     # 50 passed
node tests/e2e/journey.cjs                                     # 42 passed
UCAT_BASE=http://localhost:3111/Ucat-practice/practice.html node tests/e2e/sweep.cjs   # 300 passed
UCAT_HOME=http://localhost:3111/Ucat-practice/ node tests/e2e/landing.cjs   # 131 passed
for t in routes practice mock review keys perm visual; do node tests/e2e/$t.cjs; done; node tests/e2e/routes.cjs dark   # exit 0, no page errors
./scripts/build-pages.sh && SITE_DIR=dist PORT=3113 node server.js &        # public build: sweep 300, entry 50, journey 42, categories 97
```

Smoke run (about 2 min): `npm run check && node tests/e2e/categories.cjs && node tests/e2e/journey.cjs`
Full regression (about 12 min): the whole block above.

## Failed or skipped checks

- **Firefox and WebKit: skipped.** Only Chromium is installed in the sandbox and the rules forbid `playwright install`. Every suite takes a browser name (`node tests/e2e/journey.cjs firefox`), so run them on a machine with those browsers.
- **Live site comparison: skipped.** github.io is blocked from the sandbox. Compared the `gh-pages` branch tree instead (5f97bf1): it already uses relative paths and excludes `tests/`.
- `landing.cjs` against `dist/` fails on purpose: its story fixtures live in `tests/fixtures`, which the public build excludes. Run it against the repo server.
- **Guest preview: not testable on main.** It exists only in open PR #7. "No real scores from guest attempts" is untested until a guest mode lands.
- Placeholders (not failures): SJ has no questions ("Soon"); password reset says no email is sent (local accounts); contact form is hidden until an endpoint is set (tested with a stub in `landing.cjs`).

## Remaining critical failures

None found for lost answers or wrong marks after the fixes. Known minor: in a mock, an answer that failed to save *and* whose section deadline passed before reload is restored, then the phase advances (it is kept, not lost). `server.js` 404 page serves `index.html`, so a nested bad URL shows unstyled (local server only; GitHub Pages has its own 404).

## Decision for Leo

The earlier rule "no categories ticked = all included" is replaced: first visit ticks every category, and "Clear all" really means none (Start disabled). This is what the Week 1 brief asks for. Say if you want the old behaviour back.

## Evidence

Project files `ucat/week-01/evidence/`: category screen before/after at 1440 and 390, sweep screenshots (phone/desktop, light/dark), before/after logs. Seeds: sessions use `Date.now()` as the shuffle seed; the tests assert counts and membership, not specific ids, so they are seed-independent. The QR catalogue is deterministic (`qr|<template>|1..3`).

## Week 2 map (question bank)

- **Loader:** `js/ucat/studio/core.js` `buildCatalogue()` (line ~153). QR: each template in `UCAT_QR.templates` is generated 3 times with seeded RNG (`U.rng(U.hash("qr|id|seed"))`) -> stimulus `qr-<tpl>-<seed>` + 4 questions. VR: hand-written passages from `UCAT_VR`, options shuffled per passage. DM: `UCAT_DM.generateSet(type)` seeded, 1 question per stimulus. Then `applyAuthored()` overlays admin content from `localStorage.ucatContent` (`{stimuli, questions, status}`).
- **Item format in the catalogue:** `{ id, section, type, stimulusId, pos, difficulty: intro|inter|chall, status, format: single|multi|rating, prompt, options[], answer (index) | statements[5] + answers[bool x5], explanation }`. Sessions snapshot each item as `{ qid, v, stimulusId, section, type, q, stim }`.
- **Scoring:** `A.marking` in core.js: `M.max` (multi = 2, else 1), `M.isComplete`, `M.mark` (multi: 0 wrong = 2, 1 wrong = 1, else 0; rating: off by one = 0.5). `doSubmit()` totals marks, max, correct (full marks), partial, incorrect, unanswered.
- **Categories:** `A.types[section]` (QR = template ids, VR = `tf`/`mc`, DM = 6 types).
- **Synthetic fixtures:** `createFixture()` in `tests/e2e/journey.cjs` builds sessions from explicit ids through `A.db.createSession`; 3-question VR passages via `ucatContent.status[<id>] = "archived"` (see the verifier probe idea) or by ticking only `tf`.
- **Ready for Week 2:** the loader, item format, marking and tests above. **Not ready:** Supabase (no project yet), SJ content (PR #3 on hold), the leaderboard (PR #14, other thread).

## Unfinished / next

- Last completed step: handover written, all suites green on repo and on `dist/`. First unfinished step: run the suites in Firefox and WebKit.
- PR #7 overlaps (branding, guest preview, scoring). Decide whether to close it or cherry-pick guest preview onto this branch.
- Nothing pushed. To publish this branch for review later: `git push -u origin claude/project-thread-htox8d` (needs Leo's go-ahead).
- **Next exact command:** `cd ucat-practice && PORT=3111 node server.js & node tests/e2e/journey.cjs firefox`
