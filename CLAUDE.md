# CLAUDE.md

Guidance for Claude Code working in this repo.

## What this is

A free UCAT practice site, kept as a **separate project** from the MMI Mentor site (`chessbox12/mmi-tutoring`) but built so it can be **merged into it later**. Same stack: no build step, vanilla JS/CSS, optional Express server (Node 22).

## Commands

```bash
npm install && npm start     # local server on :3000 (server.js)
npm run check                # fuzz-tests all question generators (must pass before pushing)
npm run test:unit            # marking/tally unit tests + cloud.js against a fake Supabase client
npm run test:db              # Supabase migrations + RLS tests on a throwaway local Postgres (stubbed auth)
PORT=3111 BASE_PATH=/Ucat-practice node server.js &   # same case-sensitive prefix as GitHub Pages
npm run test:e2e             # all Playwright tests (node:test) against http://localhost:3111/Ucat-practice/
```
CI (`.github/workflows/ci.yml`) runs all of the above on every PR. Only Chromium is available in Claude envs (no Firefox/WebKit).

## Layout

| Path | Role |
|------|------|
| `index.html`, `css/site.css` | Public splash only (Log in, Get started, Preview without signing up, section cards → login with `next`). Signed-in visitors are redirected to the app. Not needed after a merge |
| `practice.html` | Host page: one `<div id="ucatApp">` + scripts, calls `UCATApp.mount(el)`. All paths are **relative** so the site works under `/Ucat-practice/` |
| `js/ucat/config.js` | Public runtime config: Supabase URL + publishable key (empty = browser-only accounts) |
| `js/ucat/studio/cloud.js` | Supabase adapter with the same `auth`/`db` API as core.js (`UCATCloud.create`). See `docs/supabase.md` |
| `supabase/` | Migrations (RLS on every table, atomic `submit_session`), rollback, policy tests |
| `js/ucat/studio/core.js` | Data layer: `A.auth`/`A.db` are facades over `A.backend` (local or cloud) plus preview guests (`A.guest`, sessionStorage only, small `preview` sample bank). `M.tally` is the one scoring summary (marks % headline, fully/partly correct). Also: exam config (official ANZ 2026 timings + access arrangements), catalogue built from the banks with seeded RNG, marking, local auth (`A.auth`), async `A.db` (sessions, notes, bookmarks, tasks, reports). Shaped like a server API so Supabase can replace it |
| `js/ucat/studio/ui.js` | Icons, dialogs (focus trap), confirm, toasts, tooltips, form helpers |
| `js/ucat/studio/app.js` | Hash router (`#/app/...`), guards (`A.safeNext` validates post-login `next`), shell (always-expanded sidebar; horizontal nav strip under 900px; guest banner), auth pages (+ `/reset`, `/preview`), onboarding, settings, help, `mount()` (inits cloud first) |
| `js/ucat/studio/practice.js` | Practice builder (per-profile, per-subtest drafts in `ucatDraft:<uid>`; explicit empty selection stays empty; `A.eligibleQuestions` + `A.lengthOptions` + exact `A.selectGroups` drive counts, preview and session), results, review |
| `js/ucat/studio/player.js` | Readiness, question player, mock phase engine (instructions → questions → breaks from stored deadlines), navigator, multi-tab lock |
| `js/ucat/studio/hub.js` | Mock exams, overview dashboard, review notebook, progress charts |
| `js/ucat/studio/learn.js` | 12 original lessons, study planner (week/list, drag + undo) |
| `js/ucat/studio/admin.js` | Content admin (admins only): editor, versions, preview, publish with approval, archive, JSON import, reports |
| `js/ucat/qr-bank.js`, `vr-bank.js`, `dm-bank.js` | Sample question generators / hand-written banks (`window.UCAT_QR/VR/DM`) |
| `js/ucat/calculator.js` | Basic draggable calculator (`window.UCATCalc`) |
| `css/studio.css` | All app styles, scoped to `.ucat-root`. Light theme = sky-blue tokens (#F2F8FF canvas, #EAF4FF nav, #DCEEFF selected, #1665CF primary, #12304F text); dark via `.ucat-dark` (Light/Dark/System pref) |
| `scripts/check-*.mjs` | Bank validators (`npm run check`) |
| `tests/unit/*.test.cjs`, `tests/e2e/*.test.cjs` | node:test suites (Playwright for e2e). `qa-*` = independent QA suite; `docs/qa-matrix.md` = route/action coverage matrix |
| `server.js`, `render.yaml` | Minimal Express + Render static config |

## Rules

- **Questions must be original.** Never copy or paraphrase questions from the official UCAT practice tests or commercial banks (Medify, MedEntry, etc.). Write new scenarios.
- QR questions are **generated, not typed**: each template is a hand-written scenario with randomised numbers, and answers/distractors are computed. Distractors should be values from realistic mistakes (forgot the allowance, wrong base for %, etc.). Run `npm run check` after editing.
- Each question: `{ prompt, options: [strings], answer: index, explanation }`. Sets = 1 stimulus + 4 questions (like the real QR and VR).
- A bank exposes `generateSets(n)`, `questionsPerSet`, `timedQuestions`, `timedSeconds`, `calculator` (bool), `setupBlurb`. Optional for the setup wizard's Category step: `categories: [{id,label}]` plus either `generateSet(categoryId)` (generated banks) or `matches(catId, set, q)` + `count(catId)` (finite hand-written banks, so lengths are capped). Add a section by writing a bank and pointing its `SECTIONS` entry in `app.js` at it.
- Multi-statement questions (DM): `{ kind: "multi", prompt, statements: [5], answers: [bool x5], explanation }`, answered Yes/No per statement, scored 2 marks all right / 1 mark one wrong / 0 otherwise. Answers for these are stored as arrays; use the `marks()` / `isAnswered()` helpers in `app.js`, never compare `answer` directly. History stores marks in `correct`/`total`.
- DM generators self-verify: syllogisms by enumerating every arrangement of 3 sets (every named group assumed non-empty), ordering puzzles by brute force over all 120 orders (clues added until exactly one order fits). Keep it that way for any new generated type.
- VR passages are hand-written, 150–380 words, 4 questions each (True/False/Can't tell or 4-option). Keep the answer key balanced (check-vr prints the tally) and mark invented places/organisations "(fictional)" in the title. Can't tell = the passage genuinely doesn't settle it; avoid statements that hinge on hedges like "around".
- Merge-readiness: keep every class/id `ucat-`prefixed, every storage key `ucat`-prefixed (`ucatAccounts`, `ucatAuth`, `ucatData:<uid>`, `ucatSess:<uid>:<sid>`, `ucatDraft:<uid>`, `ucatContent`, `ucatReports`, `ucatLock:<sid>`, `ucatSplit`, `ucatSupabaseAuth`; sessionStorage `ucatTab`, `ucatGuest` and every `…:guest…` key), and keep the app mountable into any element. Don't depend on page-level globals beyond `UCAT_*` / `UCATApp` / `UCATCalc`.
- Real test timings (UCAT 2025+, standard): VR 44q/22min, DM 35q/37min, QR 36q/26min, SJ 69q/26min. Abstract Reasoning no longer exists. Re-check ucat.ac.uk / ucat.edu.au each year.
- Bump `?v=N` on changed CSS/JS in the HTML pages.

## Merging into mmi-tutoring later (plan)

1. Copy `js/ucat/`, `css/studio.css`, `scripts/check-*.mjs` (and `supabase/` if accounts are on) across.
2. In mmi-tutoring `index.html`: add `<div id="ucatPage" class="hidden"><div id="ucatApp"></div></div>`, load the `js/ucat/*` scripts + CSS (with `?v=` strings), add `ucatPage` to `PAGE_IDS`/`PAGE_TO_SHOW_FN`, a `showUcat()` that mounts once, and a sidebar/tab entry. Bump `sw.js` CACHE_VERSION.
3. Optionally sync `ucatHistory` to Supabase for signed-in users.

## Current status

> Keep this current at the end of every session (snapshot, not changelog).

**Dec 19 2026 repair (PR #7, open, not deployed):** leos's repair brief (`uploads/…UCAT_Mentor_Claude_Code.md`). Brand is **UCAT Mentor** everywhere (storage keys unchanged). Fixed: empty category selection snapping back to all (cause: `A.href` dropped `types=""` and the builder fell back to defaults); per-subtest drafts; slider steps through achievable whole-passage lengths; chips "N available" + separate "X% fully correct"; partial credit headline "50% · 1 of 2 marks" with fully/partly counts, same tally on Overview/Recent/Progress; splash/login/preview routing with `next` kept through every auth link; guest preview (sessionStorage, sample bank VR16/DM12/QR40, mocks locked); always-expanded sidebar (strip on phones), no collapse pref; sky-blue light palette; player page scrollbars (tooltip overflow); double render on hash links (wiped typed input); stale player tick after an unknown session id. Supabase is **built but off** (empty `js/ucat/config.js`): migrations + RLS verified only on local Postgres with stubbed auth, never against a live project; marking is still client-side. Earlier: UCAT Studio app (PR #4) and minimal UI pass (PR #5, #6) are live on gh-pages, which is a manual snapshot (now that paths are relative, gh-pages can be a straight copy of main). SJ has no questions (PR #3 on hold). Keep copy short (leos).

**Not done / next:** leos to create a Supabase project, fill `js/ucat/config.js`, run the migration, then test a real confirm/reset round trip and two-user isolation (docs/supabase.md); server-side marking (answer keys are in the client bundle); Firefox/WebKit runs; leos to add question sets; Render service + domain still pending.
