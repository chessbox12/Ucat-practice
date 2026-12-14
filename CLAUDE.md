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
| `js/ucat/calculator.js` | Basic draggable calculator (`window.UCATCalc`) |
| `css/ucat.css` | All app styles, scoped to `.ucat-root` / `ucat-` classes; dark mode via `prefers-color-scheme` or `body.dark-theme` |
| `scripts/check-qr.mjs` | Generator fuzz test |
| `server.js` | Minimal Express (`/`, `/practice`, `/api/health`) mirroring mmi-tutoring |
| `render.yaml` | Render static site with `/practice` rewrite |

## Rules

- **Questions must be original.** Never copy or paraphrase questions from the official UCAT practice tests or commercial banks (Medify, MedEntry, etc.). Write new scenarios.
- QR questions are **generated, not typed**: each template is a hand-written scenario with randomised numbers, and answers/distractors are computed. Distractors should be values from realistic mistakes (forgot the allowance, wrong base for %, etc.). Run `npm run check` after editing.
- Each question: `{ prompt, options: [5 strings], answer: 0-4, explanation }`. Sets = 1 stimulus + 4 questions (like real QR).
- Merge-readiness: keep every class/id `ucat-`prefixed, every localStorage key `ucat`-prefixed (`ucatActiveTest`, `ucatHistory`), and keep the app mountable into any element. Don't depend on page-level globals beyond `UCAT_*` / `UCATApp` / `UCATCalc`.
- Real test timings (UCAT 2025+, standard): VR 44q/22min, DM 35q/37min, QR 36q/26min, SJ 69q/26min. Abstract Reasoning no longer exists. Re-check ucat.ac.uk / ucat.edu.au each year.
- Bump `?v=N` on changed CSS/JS in the HTML pages.

## Merging into mmi-tutoring later (plan)

1. Copy `js/ucat/`, `css/ucat.css`, `scripts/check-qr.mjs` across.
2. In mmi-tutoring `index.html`: add `<div id="ucatPage" class="hidden"><div id="ucatApp"></div></div>`, load the three scripts + CSS (with `?v=` strings), add `ucatPage` to `PAGE_IDS`/`PAGE_TO_SHOW_FN`, a `showUcat()` that mounts once, and a sidebar/tab entry. Bump `sw.js` CACHE_VERSION.
3. Optionally sync `ucatHistory` to Supabase for signed-in users.

## Current status

> Keep this current at the end of every session (snapshot, not changelog).

**Dec 2026, v0.1:** Quantitative Reasoning is live in the app: 10 original scenario templates (phone plans, currency, train timetable, paediatric dosing, quarterly sales, study survey, room refit, savings, car running costs, exam marks), 4 questions each. Modes: Practice (4/8/16 q, untimed, check + explanation per question) and Timed (36 q / 26 min, or mini 12 q with proportional time) with flagging, review screen, Alt+N/P/F/C shortcuts, resume after refresh, results with per-set breakdown and full review, local history. VR, DM and SJ show as "Coming soon". No auth (fully free, localStorage only). Brand name "UCAT Mentor" is a working name, not confirmed by the owner.

**Not done / next:** (1) owner to create the Render Blueprint service and pick a domain; (2) Verbal Reasoning next (hand-written original passages), then Decision Making, then SJ; (3) more QR templates (charts/graphs as SVG stimuli).
