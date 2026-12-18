# CLAUDE.md

Guidance for Claude Code working in this repo.

## What this is

A free UCAT practice site, kept as a **separate project** from the MMI Mentor site (`chessbox12/mmi-tutoring`) but built so it can be **merged into it later**. Same stack: no build step, vanilla JS/CSS, optional Express server (Node 22).

## Commands

```bash
npm install && npm start     # local server on :3000 (server.js)
npm run check                # fuzz-tests all question generators (must pass before pushing)
```

## Layout

| Path | Role |
|------|------|
| `index.html`, `css/site.css` | Standalone landing page (not needed after a merge) |
| `practice.html` | Host page: one `<div id="ucatApp">` + scripts, calls `UCATApp.mount(el, { homeHref })` |
| `js/ucat/app.js` | The whole practice app: sidebar shell (Question bank / Previous attempts), 3-step setup wizard, test screen + Navigator, results (time-per-question chart, retry incorrect), history. Mountable, renders only inside its root |
| `js/ucat/qr-bank.js` | Quantitative Reasoning question generators (`window.UCAT_QR`) |
| `js/ucat/vr-bank.js` | Verbal Reasoning passages + questions, hand-written (`window.UCAT_VR`) |
| `js/ucat/dm-bank.js` | Decision Making generators + hand-written strong-argument items (`window.UCAT_DM`) |
| `js/ucat/calculator.js` | Basic draggable calculator (`window.UCATCalc`) |
| `css/ucat.css` | All app styles, scoped to `.ucat-root` / `ucat-` classes; dark mode via `prefers-color-scheme` or `body.dark-theme` |
| `scripts/check-qr.mjs`, `check-vr.mjs`, `check-dm.mjs` | Bank validators (`npm run check` runs all three) |
| `server.js` | Minimal Express (`/`, `/practice`, `/api/health`) mirroring mmi-tutoring |
| `render.yaml` | Render static site with `/practice` rewrite |

## Rules

- **Questions must be original.** Never copy or paraphrase questions from the official UCAT practice tests or commercial banks (Medify, MedEntry, etc.). Write new scenarios.
- QR questions are **generated, not typed**: each template is a hand-written scenario with randomised numbers, and answers/distractors are computed. Distractors should be values from realistic mistakes (forgot the allowance, wrong base for %, etc.). Run `npm run check` after editing.
- Each question: `{ prompt, options: [strings], answer: index, explanation }`. Sets = 1 stimulus + 4 questions (like the real QR and VR).
- A bank exposes `generateSets(n)`, `questionsPerSet`, `timedQuestions`, `timedSeconds`, `calculator` (bool), `setupBlurb`. Optional for the setup wizard's Category step: `categories: [{id,label}]` plus either `generateSet(categoryId)` (generated banks) or `matches(catId, set, q)` + `count(catId)` (finite hand-written banks, so lengths are capped). Add a section by writing a bank and pointing its `SECTIONS` entry in `app.js` at it.
- Multi-statement questions (DM): `{ kind: "multi", prompt, statements: [5], answers: [bool x5], explanation }`, answered Yes/No per statement, scored 2 marks all right / 1 mark one wrong / 0 otherwise. Answers for these are stored as arrays; use the `marks()` / `isAnswered()` helpers in `app.js`, never compare `answer` directly. History stores marks in `correct`/`total`.
- DM generators self-verify: syllogisms by enumerating every arrangement of 3 sets (every named group assumed non-empty), ordering puzzles by brute force over all 120 orders (clues added until exactly one order fits). Keep it that way for any new generated type.
- VR passages are hand-written, 150–380 words, 4 questions each (True/False/Can't tell or 4-option). Keep the answer key balanced (check-vr prints the tally) and mark invented places/organisations "(fictional)" in the title. Can't tell = the passage genuinely doesn't settle it; avoid statements that hinge on hedges like "around".
- Merge-readiness: keep every class/id `ucat-`prefixed, every localStorage key `ucat`-prefixed (`ucatActiveTest`, `ucatHistory`, `ucatAttempts`, `ucatMissed`, `ucatVrSeen`), and keep the app mountable into any element. Don't depend on page-level globals beyond `UCAT_*` / `UCATApp` / `UCATCalc`.
- Real test timings (UCAT 2025+, standard): VR 44q/22min, DM 35q/37min, QR 36q/26min, SJ 69q/26min. Abstract Reasoning no longer exists. Re-check ucat.ac.uk / ucat.edu.au each year.
- Bump `?v=N` on changed CSS/JS in the HTML pages.

## Merging into mmi-tutoring later (plan)

1. Copy `js/ucat/`, `css/ucat.css`, `scripts/check-*.mjs` across.
2. In mmi-tutoring `index.html`: add `<div id="ucatPage" class="hidden"><div id="ucatApp"></div></div>`, load the `js/ucat/*` scripts + CSS (with `?v=` strings), add `ucatPage` to `PAGE_IDS`/`PAGE_TO_SHOW_FN`, a `showUcat()` that mounts once, and a sidebar/tab entry. Bump `sw.js` CACHE_VERSION.
3. Optionally sync `ucatHistory` to Supabase for signed-in users.

## Current status

> Keep this current at the end of every session (snapshot, not changelog).

**Dec 2026, v0.4 (PR `claude/qbank-flow`):** Practice UI restructured like a typical question bank (own visual style, no copied content): left sidebar (Question bank / Previous attempts / home); setup wizard with a left stepper (1 Subtest with progress bars → 2 Category: all types or one bank category → 3 Time: Timed/Untimed, lengths in 4-question blocks up to the full section at real-test pace) and a "Retry incorrect" toggle that draws from `ucatMissed` (wrong/part-right questions per section, max 150); test screen with Previous / Navigator / Next and End; Navigator lists every question as Complete / Incomplete / Unseen + flagged, with Review all / incomplete / flagged filters (Next steps through matches only); results page with attempt details + score ring, SVG time-per-question chart (correct/partial/incorrect colours, dashed average, dotted real-test pace, Question / Group-by-set toggle), Retry incorrect button and full review; last 25 full attempts kept in `ucatAttempts` and reopenable from Previous attempts. app.js already scores `kind:"rating"` (SJ, PR #3 on hold).

**Content (v0.3):** Three sections live. **Quantitative Reasoning**: 10 original scenario templates, 4 generated questions each, calculator. **Verbal Reasoning** (Dec 18, PR #1): 16 original passages (64 questions, balanced key), no calculator, unseen passages first (`ucatVrSeen`). **Decision Making** (Dec 18): 6 types, mixed in real-test proportions for a 35 q / 37 min test: syllogisms (5-statement Yes/No, generated + verified), interpreting a data table (5-statement Yes/No, generated), Venn diagrams (SVG, generated), probability (exact fractions, generated), ordering logic puzzles (generated, unique solution), strong arguments (10 hand-written). Calculator available. All sections: Practice (4/8/16 q, untimed, explanation per question) and Timed (full section or mini 12 q with proportional time) with flagging, review screen, Alt+N/P/F (Alt+C where there's a calculator), resume after refresh, results with per-set marks and full review, local history. SJ shows "Coming soon". No auth (fully free, localStorage only). Brand "UCAT Mentor" is a working name.

**Not done / next:** (1) owner to create the Render Blueprint service and pick a domain (still pending Dec 18); (2) Situational Judgement next (hand-written scenarios, appropriateness/importance ratings with partial marks); (3) more VR passages and strong-argument items, QR chart stimuli.
