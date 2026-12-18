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
| `js/ucat/app.js` | The whole practice app (home, setup, test, review screen, results, history). Mountable, renders only inside its root |
| `js/ucat/qr-bank.js` | Quantitative Reasoning question generators (`window.UCAT_QR`) |
| `js/ucat/vr-bank.js` | Verbal Reasoning passages + questions, hand-written (`window.UCAT_VR`) |
| `js/ucat/calculator.js` | Basic draggable calculator (`window.UCATCalc`) |
| `css/ucat.css` | All app styles, scoped to `.ucat-root` / `ucat-` classes; dark mode via `prefers-color-scheme` or `body.dark-theme` |
| `scripts/check-qr.mjs`, `scripts/check-vr.mjs` | Bank validators (`npm run check` runs both) |
| `server.js` | Minimal Express (`/`, `/practice`, `/api/health`) mirroring mmi-tutoring |
| `render.yaml` | Render static site with `/practice` rewrite |

## Rules

- **Questions must be original.** Never copy or paraphrase questions from the official UCAT practice tests or commercial banks (Medify, MedEntry, etc.). Write new scenarios.
- QR questions are **generated, not typed**: each template is a hand-written scenario with randomised numbers, and answers/distractors are computed. Distractors should be values from realistic mistakes (forgot the allowance, wrong base for %, etc.). Run `npm run check` after editing.
- Each question: `{ prompt, options: [strings], answer: index, explanation }`. Sets = 1 stimulus + 4 questions (like the real QR and VR).
- A bank exposes `generateSets(n)`, `questionsPerSet`, `timedQuestions`, `timedSeconds`, `calculator` (bool), `setupBlurb`. Add a section by writing a bank and pointing its `SECTIONS` entry in `app.js` at it.
- VR passages are hand-written, 150–380 words, 4 questions each (True/False/Can't tell or 4-option). Keep the answer key balanced (check-vr prints the tally) and mark invented places/organisations "(fictional)" in the title. Can't tell = the passage genuinely doesn't settle it; avoid statements that hinge on hedges like "around".
- Merge-readiness: keep every class/id `ucat-`prefixed, every localStorage key `ucat`-prefixed (`ucatActiveTest`, `ucatHistory`), and keep the app mountable into any element. Don't depend on page-level globals beyond `UCAT_*` / `UCATApp` / `UCATCalc`.
- Real test timings (UCAT 2025+, standard): VR 44q/22min, DM 35q/37min, QR 36q/26min, SJ 69q/26min. Abstract Reasoning no longer exists. Re-check ucat.ac.uk / ucat.edu.au each year.
- Bump `?v=N` on changed CSS/JS in the HTML pages.

## Merging into mmi-tutoring later (plan)

1. Copy `js/ucat/`, `css/ucat.css`, `scripts/check-*.mjs` across.
2. In mmi-tutoring `index.html`: add `<div id="ucatPage" class="hidden"><div id="ucatApp"></div></div>`, load the `js/ucat/*` scripts + CSS (with `?v=` strings), add `ucatPage` to `PAGE_IDS`/`PAGE_TO_SHOW_FN`, a `showUcat()` that mounts once, and a sidebar/tab entry. Bump `sw.js` CACHE_VERSION.
3. Optionally sync `ucatHistory` to Supabase for signed-in users.

## Current status

> Keep this current at the end of every session (snapshot, not changelog).

**Dec 2026, v0.2:** Two sections live. **Quantitative Reasoning**: 10 original scenario templates (phone plans, currency, train timetable, paediatric dosing, quarterly sales, study survey, room refit, savings, car running costs, exam marks), 4 generated questions each, calculator. **Verbal Reasoning** (added Dec 18): 16 original passages (64 questions, answer key 16 T / 16 F / 16 Can't tell / 16 four-option), no calculator, passages not seen recently are served first (`ucatVrSeen`). Both have Practice (4/8/16 q, untimed, explanation per question) and Timed (full section or mini 12 q with proportional time) with flagging, review screen, Alt+N/P/F shortcuts (Alt+C in QR), resume after refresh, results with per-set breakdown and full review, local history. DM and SJ show "Coming soon". No auth (fully free, localStorage only). Brand "UCAT Mentor" is a working name, not confirmed by the owner.

**Not done / next:** (1) owner to create the Render Blueprint service and pick a domain (still pending Dec 18); (2) Decision Making next, then SJ; (3) more VR passages (16 covers ~1.5 full tests before repeats) and QR chart stimuli.
