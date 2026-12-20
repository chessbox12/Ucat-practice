# CLAUDE.md

Guidance for Claude Code working in this repo.

## What this is

A free UCAT practice site, kept as a **separate project** from the MMI Mentor site (`chessbox12/mmi-tutoring`) but built so it can be **merged into it later**. Same stack: no build step, vanilla JS/CSS, optional Express server (Node 22).

## Commands

```bash
npm install && npm start     # local server on :3000 (server.js)
npm run check                # fuzz-tests all question generators (must pass before pushing)
PORT=3111 node server.js &   # then browser tests (Playwright, preinstalled in Claude envs):
node tests/e2e/routes.cjs [dark]; node tests/e2e/practice.cjs; node tests/e2e/mock.cjs   # + review, keys, perm, visual, leaderboard
```

## Layout

| Path | Role |
|------|------|
| `index.html`, `css/site.css` | Standalone landing page (not needed after a merge) |
| `practice.html` | Host page: one `<div id="ucatApp">` + scripts, calls `UCATApp.mount(el, { homeHref })` |
| `js/ucat/studio/core.js` | UCAT Studio data layer: exam config (official ANZ 2026 timings + access arrangements), catalogue built from the banks with seeded RNG, marking, local auth (`A.auth`), async `A.db` (sessions, notes, bookmarks, tasks, reports). Shaped like a server API so Supabase can replace it |
| `js/ucat/studio/ui.js` | Icons, dialogs (focus trap), confirm, toasts, tooltips, form helpers |
| `js/ucat/studio/app.js` | Hash router (`#/app/...`), guards, shell (collapsible sidebar, drawer, theme menu), auth pages, onboarding, settings, help, `mount()` |
| `js/ucat/studio/practice.js` | Practice builder, results page (time chart, table), question review workspace |
| `js/ucat/studio/player.js` | Readiness, question player, mock phase engine (instructions → questions → breaks from stored deadlines), navigator, multi-tab lock |
| `js/ucat/studio/hub.js` | Mock exams, overview dashboard, review notebook, progress charts |
| `js/ucat/studio/learn.js` | 25 original lessons in 5 modules (UCAT basics, VR, DM, QR, SJ; each lesson = 3 short points, worked example, quick check), study planner (week/list, drag + undo) |
| `js/ucat/studio/leaderboard.js` | Live leaderboard (`#/app/leaderboard`): Questions / This week / Accuracy (first try, 50+ q) / Streak. Publishes the student's totals after each submit (wraps `A.db.submitSession`). Backend = Supabase (anonymous auth + RLS + Realtime, `supabase/leaderboard.sql`) when `js/ucat/config.js` has keys, else this device's accounts (`ucatBoard`). Name/hide in prefs `lbName`/`lbHidden` |
| `js/ucat/config.js`, `js/ucat/vendor/supabase.js` | Public Supabase URL + publishable key (empty = off); vendored supabase-js UMD, loaded lazily |
| `js/ucat/studio/admin.js` | Content admin (admins only): editor, versions, preview, publish with approval, archive, JSON import, reports |
| `js/ucat/qr-bank.js`, `vr-bank.js`, `dm-bank.js` | Sample question generators / hand-written banks (`window.UCAT_QR/VR/DM`) |
| `js/ucat/calculator.js` | Basic draggable calculator (`window.UCATCalc`) |
| `css/studio.css` | All app styles, scoped to `.ucat-root`. Theme matches the MMI Mentor site (Inter, #FAFAF7 / #0A2540 navy, pill buttons, MMI dark palette, page slide-in + hover lift). Dark via `.ucat-dark` (Light/Dark/System pref) |
| `scripts/check-*.mjs` | Bank validators (`npm run check`) |
| `tests/e2e/*.cjs` | Playwright acceptance scripts against localhost:3111 |
| `server.js`, `render.yaml` | Minimal Express + Render static config |

## Rules

- **Questions must be original.** Never copy or paraphrase questions from the official UCAT practice tests or commercial banks (Medify, MedEntry, etc.). Write new scenarios.
- QR questions are **generated, not typed**: each template is a hand-written scenario with randomised numbers, and answers/distractors are computed. Distractors should be values from realistic mistakes (forgot the allowance, wrong base for %, etc.). Run `npm run check` after editing.
- Each question: `{ prompt, options: [strings], answer: index, explanation }`. Sets = 1 stimulus + 4 questions (like the real QR and VR).
- A bank exposes `generateSets(n)`, `questionsPerSet`, `timedQuestions`, `timedSeconds`, `calculator` (bool), `setupBlurb`. Optional for the setup wizard's Category step: `categories: [{id,label}]` plus either `generateSet(categoryId)` (generated banks) or `matches(catId, set, q)` + `count(catId)` (finite hand-written banks, so lengths are capped). Add a section by writing a bank and pointing its `SECTIONS` entry in `app.js` at it.
- Multi-statement questions (DM): `{ kind: "multi", prompt, statements: [5], answers: [bool x5], explanation }`, answered Yes/No per statement, scored 2 marks all right / 1 mark one wrong / 0 otherwise. Answers for these are stored as arrays; use the `marks()` / `isAnswered()` helpers in `app.js`, never compare `answer` directly. History stores marks in `correct`/`total`.
- DM generators self-verify: syllogisms by enumerating every arrangement of 3 sets (every named group assumed non-empty), ordering puzzles by brute force over all 120 orders (clues added until exactly one order fits). Keep it that way for any new generated type.
- VR passages are hand-written, 150–380 words, 4 questions each (True/False/Can't tell or 4-option). Keep the answer key balanced (check-vr prints the tally) and mark invented places/organisations "(fictional)" in the title. Can't tell = the passage genuinely doesn't settle it; avoid statements that hinge on hedges like "around".
- Merge-readiness: keep every class/id `ucat-`prefixed, every storage key `ucat`-prefixed (`ucatAccounts`, `ucatAuth`, `ucatData:<uid>`, `ucatSess:<uid>:<sid>`, `ucatContent`, `ucatReports`, `ucatLock:<sid>`, `ucatSplit`, sessionStorage `ucatTab`), and keep the app mountable into any element. Don't depend on page-level globals beyond `UCAT_*` / `UCATApp` / `UCATCalc`.
- Real test timings (UCAT 2025+, standard): VR 44q/22min, DM 35q/37min, QR 36q/26min, SJ 69q/26min. Abstract Reasoning no longer exists. Re-check ucat.ac.uk / ucat.edu.au each year.
- Bump `?v=N` on changed CSS/JS in the HTML pages.

## Merging into mmi-tutoring later (plan)

1. Copy `js/ucat/`, `css/ucat.css`, `scripts/check-*.mjs` across.
2. In mmi-tutoring `index.html`: add `<div id="ucatPage" class="hidden"><div id="ucatApp"></div></div>`, load the `js/ucat/*` scripts + CSS (with `?v=` strings), add `ucatPage` to `PAGE_IDS`/`PAGE_TO_SHOW_FN`, a `showUcat()` that mounts once, and a sidebar/tab entry. Bump `sw.js` CACHE_VERSION.
3. Optionally sync `ucatHistory` to Supabase for signed-in users.

## Current status

> Keep this current at the end of every session (snapshot, not changelog).

**Dec 18 2026, UCAT Studio (PR #4, merged and live on GitHub Pages):** Rebuilt from leos's "UCAT Studio" spec as a full app: sign up / log in, 3-step onboarding, overview, practice builder (types, pool, difficulty, 10/20/30/custom in whole groups, tutor/untimed/timed), player (resizable split, navigator, calculator, flag, official Alt shortcuts, tutor check, expiry), results + review workspace (notes autosave, mistake category, bookmark, report), mock exams with section phases and official timings, notebook, progress charts (with table alternatives), lessons, planner, settings, content admin. **Local-first** (leos's choice): accounts and data live in the browser behind an async `A.db`; swap to Supabase once leos creates a project (then server-side marking/timing, email reset, sync). First account on a device becomes admin. No scaled scores or percentiles. SJ has no questions yet (PR #3 SJ is on hold). Theme matches MMI Mentor per leos (Dec 18). leos also asked for fewer words: keep copy short (labels, icons, details in ⓘ tooltips). Old `js/ucat/app.js` + `css/ucat.css` removed. **Dec 19 minimal pass (PR #5, merged and live):** leos wants it simplistic and minimal: practice = section tiles + length + mode + Start (rest in "More options"), overview = one hero CTA + 3 KPIs + section tiles, icon-only player toolbar (CSS `data-tip` tooltips), results = big % + Review mistakes/Retry, Settings/Help/Admin live in the profile menu, nav renamed Mocks/Notebook/Planner, filters collapsed. Practice setup (Dec 19, leos: follow the usual qbank layout, own design) = 4 numbered steps: Subtest, Categories (checkbox cards with counts), Mode cards, length slider (VR: 1–11 sets of 4; DM/QR: per question, 1–35 / 1–36, stems split to fit; time shown as "X min Y s" at official per-question pace) + sticky Start bar; categories start unticked = all included (ticking narrows); planner task cards stack title over meta, day "+" sits top-right; Overview Today rows = checkbox+title, minutes, Start; tests set sets with `fill` on `[data-fk=len]`. Landing page redesigned to match the MMI landing (hero + exam-screen mock). Login is still local, not Supabase. Tested: `npm run check` + the e2e scripts (desktop, phone, dark, mocks with fake clock, refresh resume, permissions).

**Dec 20 landing v2 (PR, leos approved "push"):** `index.html` + `css/site.css` + `js/ucat-landing.js` (+ `js/ucat-landing-config.js`). Hero: "Start practising" -> `#/signup`, "I already have an account" -> `#/login`; interactive exam-screen QR sample (blue bars, timer, Check Answer, working calculator via `js/ucat/calculator.js`, flag, prev/next; nothing saved). Student stories wall reads `data/student-stories.json` (empty = hidden; see `data/README.md`; never invent quotes). "Sat the UCAT recently?" share box + contact form only show when `contactEndpoint` is set in `js/ucat-landing-config.js` (none yet). Dev preview: `?dev=1&fixtures=20` loads labelled fixtures from `tests/fixtures/`. Test: `node tests/e2e/landing.cjs`. gh-pages build must also copy `img/` and `data/`.

**Dec 20 live leaderboard (PR, branch claude/project-thread-hhgo8f):** leaderboard page + Supabase schema. Online only once leos creates a Supabase project and follows `supabase/README.md`; until then it shows accounts on the same device. Test: `node tests/e2e/leaderboard.cjs` (local + stubbed Supabase).

**Not done / next:** Supabase backend; leos to add question sets; Render service + domain still pending.
