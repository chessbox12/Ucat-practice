# UCAT Mentor QA matrix

Independent QA pass against commit `36701d4` (working tree unchanged apart from the QA files), 19 Dec 2026.
Server: `PORT=3333 BASE_PATH=/Ucat-practice node server.js`, base `http://localhost:3333/Ucat-practice/`.
Browser: Playwright Chromium (headless), 1360x900 unless stated. External requests blocked. Browser-only accounts (Supabase config empty).

Run the suite: `UCAT_BASE=http://localhost:3333/Ucat-practice/ node --test tests/e2e/qa-*.test.cjs` (about 75 s).

Test ID prefixes: P = `qa-player`, R = `qa-results`, M = `qa-mocks`, G = `qa-pages`, Q = `qa-guest`, Y = `qa-layout-a11y` (all in `tests/e2e/`). Screenshots go to `/tmp/qa/shots/`.
"Lead" = covered by the lead's `practice/routes/scoring.test.cjs` and not run by QA, so it counts as not tested here.

Roles: **new** = signed out, **guest** = preview mode, **student** = second or later account, **admin** = first account on the device.

## Product bugs found

| ID | Severity | Summary | Repro | Expected | Observed | Suspected cause | Test |
|----|----------|---------|-------|----------|----------|-----------------|------|
| BUG-1 | Medium | The Notebook's "Select all shown" checkbox can't be checked | Sign up, finish a practice set with mistakes, open Notebook > Mistakes, click the header checkbox | All rows get selected and the bulk bar shows "3 selected" | The checkbox unticks itself at once, no rows get selected and the bulk bar stays hidden. Ticking rows one by one works. | `app.js:246` `onClick` calls `e.preventDefault()` for every element whose `data-act` has a page action. The checkbox has `data-act="n-sel-all"` (`hub.js:298`) and there's a no-op `"n-sel-all"` action (`hub.js:319`), so the toggle is cancelled and the `change` listener (`hub.js:315-316`) never fires. Fix: drop `data-act` from the checkbox (use a data attribute without an action), or don't call `preventDefault` for inputs. | R6 (fails) |
| BUG-2 | Medium | An unknown session URL throws an uncaught TypeError, and can restart a previous session's timer | (a) Signed in, fresh tab: open `#/app/practice/session/does-not-exist`. (b) Open any practice session, then open `#/app/practice/session/does-not-exist` in the same tab and wait 3 s. | "Not found" page, no errors, no session ticking | (a) "Not found" shows, plus 2x `PAGEERR Cannot set properties of null (setting 'lastTick')`. (b) No error, but the previous session's tick restarts: its `ucatLock:<id>` keeps refreshing (age 0.5 s after 5.5 s on the Not found page) and it keeps persisting, so another tab sees it as read-only. | `app.js` `render()` still calls `page.after()` when `page.render()` threw (the error is shown through `errorHtml`). `player.js:116` `after() { afterRender(); startTick(); }` then runs with `P === null` (TypeError at `player.js:320`) or with the stale `P` from the earlier session. Fix: skip `after()` when render failed, or guard `after()` with `P && P.s.id === ctx.params.id`. | P11, Y8 (fail) |
| LOW-1 | Low | Tutor feedback "Add to notebook" ignores the current bookmark | Tutor session: check an answer, click "Add to notebook" (it changes to "In your notebook"), reload | The button still shows "In your notebook" (pressed) | After the reload it shows "Add to notebook" with `aria-pressed=false`, and clicking it only adds again, so the bookmark can't be removed from here | `player.js:249` (in `feedbackHtml`) hardcodes `aria-pressed="false"` and the "Add" label | probe `/tmp/qa/probe.cjs` (no test) |
| LOW-2 | Low | A guest on `#/onboarding` sees the mocks lock message | Preview, then open `#/onboarding` | Redirect to overview, or a neutral message | "Full mocks need an account" (page title "Mocks") | `app.js` render guard: `if (guest && ["mocks","mock","onboarding"].includes(route.name)) route.name = "guestlocked"` | Q2 (passes; observation noted in the test) |

## Matrix

| Area | Role | Start state | Action | Expected | Observed | Test ID | Browser | Status | Evidence |
|------|------|-------------|--------|----------|----------|---------|---------|--------|----------|
| Splash | new | `index.html` | "Preview without signing up" | `practice.html#/preview` opens the guest overview with no form | As expected | Q1 | Chromium | pass | Q1 |
| Splash | new | `index.html` | DM card, then Create account, then onboarding | `next=/app/practice?section=dm` kept; lands on DM setup; no session created | As expected | Q6 | Chromium | pass | Q6 |
| Splash | new | `index.html` | Log in / Get started | Opens `#/login` | Not clicked (lead) | – | – | not tested | Lead routes |
| Splash | student | Signed in, open root | Load `index.html` | Redirected to the app overview | Not run (lead) | – | – | not tested | Lead routes |
| Splash | new | 320–1440 px | Page width | No horizontal overflow | None | Y2 | Chromium | pass | Y2 |
| Auth `/login` | new | Login screen | Wrong password | "don't match" alert | As expected | G9 | Chromium | pass | G9 |
| Auth `/login` | new | Login screen | Show/Hide password (`toggle-pw`) | Input type and `aria-pressed` toggle | As expected | G9 | Chromium | pass | G9 |
| Auth `/login` | new | Login screen | Sign in | Goes to `next` or Overview | As expected (Overview) | G4, G9 | Chromium | pass | G4 |
| Auth `/signup` | new | Signup screen | Create account (valid) | Goes to onboarding; first account is admin | As expected | G6 | Chromium | pass | G6 |
| Auth `/signup` | new | Signup screen | Field validation errors | Inline errors and focus | Not run | – | – | not tested | – |
| Auth (all) | new | Any auth screen | Branding | "UCAT Mentor" shown, no "Back to home" | As expected on signup; title has "UCAT Mentor" | Q1, Q5 | Chromium | pass | Q5 |
| Auth `/forgot` | new | Forgot screen | Send reset link | Local mode: "no email reset yet" note | Rendered only (no submit) | Y8 | Chromium | not tested | – |
| Auth `/reset` | new | No recovery token | Open | "Link expired or invalid" | Rendered without errors | Y8 | Chromium | pass | Y8 |
| Auth `next` | new | Login with `next` | External, invalid or player paths | Rejected | Not run (lead) | – | – | not tested | Lead routes |
| Onboarding | new user | Step 1–3 | Continue, I haven't booked, Finish (dashboard) | Saves prefs, goes to Overview | As expected | all signups | Chromium | pass | qa-lib `signup` |
| Onboarding | new user | Step 3 | "Take the introductory diagnostic" | Goes to `/app/mocks/diagnostic` | As expected | G9 | Chromium | pass | G9 |
| Onboarding | new user | Step 2/3 | Back (`ob-back`) | Previous step, values kept | Not run | – | – | not tested | – |
| Onboarding | new user | Step 1 | Past exam date | Error message | Not run | – | – | not tested | – |
| Shell | student | Desktop | Sidebar | Always expanded; no collapse, drawer or hamburger | As expected | Y3 | Chromium | pass | Y3 |
| Shell | student | 390 px | Sidebar | Horizontal labelled strip that scrolls; active item in view | As expected | Y3 | Chromium | pass | `/tmp/qa/shots/sidebar-390.png` |
| Shell | student | Any page | Skip link (`skip`) | Focus moves to `#ucatMain` | As expected | Y5 | Chromium | pass | Y5 |
| Shell | student | Any page | Profile menu: open, ArrowDown, Escape | Opens; Escape closes; focus back on the trigger; `aria-expanded=false` | As expected | Y6 | Chromium | pass | Y6 |
| Shell | student/admin | Profile menu | Settings / Help / Content admin links | Navigate; admin link only for admins | As expected | G5, G6 | Chromium | pass | G6 |
| Shell | student | Profile menu | Sign out with a live session | Confirm lists "1 session is still in progress"; then login | As expected | G9 | Chromium | pass | G9 |
| Shell | student | Topbar | Theme menu, then Light/Dark (`set-theme`) | Theme switches at once | As expected | G4 | Chromium | pass | G4 |
| Shell | student | Offline event | Offline banner | Banner shows | Not run | – | – | not tested | – |
| Shell | student | Another tab signs out | `storage` event | Guards re-run | Not run | – | – | not tested | – |
| Overview | student | Fresh | Hero "Take the diagnostic", 3 KPIs, section tiles | Shown; KPI "of marks" | As expected | G8 | Chromium | pass | G8 |
| Overview | student | Fresh | Set exam date (`o-date`) | Dialog saves; "N days to go" | As expected | G8 | Chromium | pass | G8 |
| Overview | student | Exam date set | Clear date | Confirm, then cleared | Not run | – | – | not tested | – |
| Overview | student | Live session | Resume shows "1 of 4 answered" | Shown | As expected | P10 | Chromium | pass | P10 |
| Overview | student | Live session | Discard (`o-discard`) | Confirm; session abandoned; hero has no Resume | As expected | G8 | Chromium | pass | G8 |
| Overview | student | Finished session | Recent rows (marks %) | Row listed | Row listed (marks % value checked by lead) | G8 | Chromium | pass | G8 |
| Overview | student | Task due today | Tick the task checkbox | Task marked done | Not run | – | – | not tested | – |
| Practice builder | student | `/app/practice` | Subtest tiles, categories, Select all / Clear, chips, slider, Reset filters, drafts | Per contract | Not run by QA (lead) | – | – | not tested | Lead practice |
| Practice builder | student | DM | Clear, then tick one category, then Start enabled | Start disabled while empty; enabled after | As expected | P7 | Chromium | pass | P7 |
| Practice builder | student | Builder | Slider via range input (`len`) and Start (`b-start`) | Readiness screen with the chosen count | As expected | qa-lib `buildPractice` | Chromium | pass | P1–P10 |
| Practice builder | student | Builder | `b-step`, `b-drop-recent`, `b-suggested`, `b-reset`, time limit inputs | Per contract | Not run | – | – | not tested | – |
| Readiness | student | Session ready | Begin (`p-begin`) | Player starts | As expected | all P | Chromium | pass | P1 |
| Readiness | student | Session ready | Back to configuration (`p-back`) | Session abandoned; builder for that subtest with draft kept | As expected (mode kept) | probe | Chromium | pass | `/tmp/qa/probe.cjs` |
| Player | student | Untimed VR | Answer, then change answer | One option on; persisted | As expected | P1 | Chromium | pass | P1 |
| Player | student | Untimed VR | Flag on/off (`p-flag`) | `aria-pressed` toggles; persisted | As expected | P1 | Chromium | pass | P1 |
| Player | student | 1 answered, 1 flagged | Navigator All / Unanswered / Flagged | 4 / 3 / 1 cells; counts line; goto closes and moves | As expected | P2 | Chromium | pass | P2 |
| Player | student | Q2 answered and flagged | Reload | Resumes at Q2 with answer and flag; no read-only banner | As expected | P3 | Chromium | pass | P3 |
| Player | student | QR | Calculator 2+5=7, C, keyboard 12*3 Enter, close, Alt+C toggle | 7, 0, 36, toggles | As expected | P4 | Chromium | pass | P4 |
| Player | student | VR | Alt+N, Alt+F, Alt+P, letter "b", Alt+V, "?" | Move, flag, back, select B, navigator, shortcuts dialog | As expected | P5 | Chromium | pass | P5 |
| Player | student | 1 answered, 1 flagged | Finish (`p-finish`) dialog | "1 answered, 3 unanswered, 1 flagged"; Review unanswered jumps; Submit goes to results | As expected | P6 | Chromium | pass | P6 |
| Player | student | Last question | Review (`p-review`) | Opens finish dialog (practice) | As expected | R1–R5 setup | Chromium | pass | R1 |
| Player | student | Tutor DM multi | Check answer with 0, then 4, then 5 statements | Disabled until all 5 answered; feedback; inputs locked | As expected | P7 | Chromium | pass | P7 |
| Player | student | Tutor | Add to notebook (`p-bookmark`) | Bookmark saved | Saved, but the button ignores existing state after reload | probe | Chromium | fail | LOW-1 |
| Player | student | Timed VR (page.clock) | Let time run out | "Time is up", submitted, results "time ran out" | As expected | P8 | Chromium | pass | P8 |
| Player | student | Session open in tab 1 | Open in tab 2, then "Continue in this tab" | Tab 2 read-only, then editable; tab 1 becomes read-only | As expected | P9 | Chromium | pass | P9 |
| Player | student | Untimed | Exit: Escape keeps place; Save and leave | Overview with Resume | As expected | P10 | Chromium | pass | P10 |
| Player | student | Unknown session id | Open URL | Not found, no errors | TypeError; stale tick restarts | P11 | Chromium | fail | BUG-2 |
| Player | student | Discarded session | Open URL | "This session was discarded" | As expected | probe | Chromium | pass | `/tmp/qa/probe.cjs` |
| Player | student | Short DM question 1360x900 | Page scrollbars | None | None | Y4 | Chromium | pass | `/tmp/qa/shots/player-1360.png` |
| Player | student | Any | Resize split (drag or arrow keys) | 25–75%, saved in `ucatSplit` | Not run | – | – | not tested | – |
| Player | student | Storage failure | Retry save (`p-retry-save`) | Retry persists | Not run (needs quota fault) | – | – | not tested | – |
| Results | student | 1 correct, 1 wrong, 2 blank | Headline | "25%", "1 of 4 marks", "1 fully correct · 1 incorrect · 2 skipped" | As expected | R1 | Chromium | pass | R1 |
| Results | student | Results | Review mistakes, then Next / Alt+P | Q1, Q3, Q4 in order, "k of 3 in mistakes"; Next disabled at end | As expected | R1 | Chromium | pass | R1 |
| Results | student | Results | Filters Mistakes / Bookmarked / All, Clear, bookmark row (`r-bookmark`), sort by time (`r-sort`), chart By passage (`r-chart`) | Row counts 3 / 0 / 1 / 4 | As expected | R4 | Chromium | pass | R4 |
| Results | student | Results | Retry missed (`r-retry`) | Tutor retry of 3; original result unchanged; original still 25% | As expected | R3 | Chromium | pass | R3 |
| Results | student | Results | Practise similar (`r-similar`), pager (`r-page`) | Builder with types / page 2 | Not run | – | – | not tested | – |
| Results | student | Active session | Open results URL | "This session isn't finished" + Resume | As expected | probe | Chromium | pass | `/tmp/qa/probe.cjs` |
| Results | student | Abandoned session | Open results URL | "Abandoned session" | As expected | probe | Chromium | pass | `/tmp/qa/probe.cjs` |
| Review | student | Mistake | Bookmark (`rv-bookmark`), note autosave, mistake category | Saved; toast; shows in Notebook | As expected | R2 | Chromium | pass | R2 |
| Review | student | Review | Report a problem (`rv-report`) | Saved; visible in admin Reports | As expected | G7 | Chromium | pass | G7 |
| Review | student | Unsubmitted session | Open review URL | Not found message | As expected | probe | Chromium | pass | `/tmp/qa/probe.cjs` |
| Review | student | Review | Practise similar (`rv-similar`), note save failure Retry (`rv-retry`) | – | Not run | – | – | not tested | – |
| Notebook | student | Bookmark + note | Tabs Bookmarked / Notes / Mistakes / Reviewed with counts; Open review | Rows and counts correct; review opens with note | As expected | R2, R5 | Chromium | pass | R2 |
| Notebook | student | Mistakes | Section filter, empty filter state, Clear filters, Status filter, Mark reviewed | As expected | As expected | R5 | Chromium | pass | R5 |
| Notebook | student | Mistakes | Row checkboxes, then Practise selected (`n-practise`) | Tutor session with only the 2 picked | As expected | R7 | Chromium | pass | R7 |
| Notebook | student | Mistakes | "Select all shown" header checkbox (`n-sel-all`) | All rows selected | Checkbox won't tick | R6 | Chromium | fail | BUG-1, `/tmp/qa/shots/r6-select-all.png` |
| Notebook | student | Selection | Bulk Mark reviewed, Clear selection, Remove bookmark | – | Not run | – | – | not tested | – |
| Notebook | student | Fresh | Empty states per tab | Titles shown | Not run | – | – | not tested | – |
| Mocks | student | List | Full / Section tabs, section filter, status badges | Badges update (Completed, In progress) | As expected (badges) | M1, M3 | Chromium | pass | M3 |
| Mocks | student | Diagnostic (clock) | Begin, Alt+N on instructions, Review screen, End subtest, DM instructions auto-start, DM expiry dialog, reload during QR instructions, End and submit mock | Phases in order; "Time expired on the previous subtest"; results from=mocks with 3-row breakdown; nav on Mocks | As expected | M1 | Chromium | pass | M1 |
| Mocks | student | Full mock A (clock) | Let every phase expire | VR 44/DM 35/QR 36 at 1320/2220/1560 s; SJ left out; self-submits; results | As expected | M2 | Chromium | pass | M2 |
| Mocks | student | Full mock B | Start after leaving A | Different selection; both "In progress" | As expected | M3 | Chromium | pass | M3 |
| Mocks | student | Supervised-rest timing | End VR | Rest break screen; "End break now" goes to DM instructions | As expected | M4 | Chromium | pass | M4 |
| Mocks | student | Completed mock | Retake (`m-retake`), Details | Confirm, then retake labelled | Not run | – | – | not tested | – |
| Mocks | student | Section mock SJ | Card | "Coming soon" | Not run | – | – | not tested | – |
| Progress | student | No sessions | Open | "No progress yet" empty state | As expected | G1 | Chromium | pass | G1 |
| Progress | student | VR + DM sessions | Charts, Show as table, type table with marks, legend toggle (`pg-series`), section filter, custom range error | As expected | As expected | G1 | Chromium | pass | G1 |
| Progress | student | Data | Activity / Attempts filters, mock history | – | Not run | – | – | not tested | – |
| Learn | student | `/app/learn` | Section tab, Continue, quick check (blank, then answered), Mark complete, Next lesson, module count | As expected | As expected | G2 | Chromium | pass | G2 |
| Learn | student | Unknown lesson | Open `/app/learn/does-not-exist` | Not found | As expected | G2 | Chromium | pass | G2 |
| Learn | student | Lesson | "Practise this skill", module page, Mark incomplete | – | Not run | – | – | not tested | – |
| Planner | student | Week view | Add (validation), edit, cancel with changes (Discard?), complete, drag to another day + Undo, List view, delete | As expected | As expected | G3 | Chromium | pass | G3 |
| Planner | student | Week view | Prev/next week, Today, per-day add | – | Not run | – | – | not tested | – |
| Settings | student | Appearance | Save disabled until changed; Dark saved; persists after reload and sign-in | As expected | As expected | G4 | Chromium | pass | G4 |
| Settings | student | Profile | Empty name error; rename updates sidebar | As expected | As expected | G4 | Chromium | pass | G4 |
| Settings | student | Exam | Timing arrangement change applies to new mocks | Break appears for new mock | As expected | M4 | Chromium | pass | M4 |
| Settings | student | Accessibility | Large text | `ucat-text-large` applied | As expected | G4 | Chromium | pass | G4 |
| Settings | student | Study / reduced motion | Save | – | Not run | – | – | not tested | – |
| Settings | student | Profile (cloud) | Copy progress from this browser (`import-local`) | – | Cloud only | – | – | blocked | Supabase off |
| Help | student | `/app/help` | Exam table 44/35/36, shortcuts, marks, no Abstract Reasoning | As expected | As expected | G5 | Chromium | pass | G5 |
| Admin | admin | First account | Content admin: search, Preview + Escape, Archive (confirm) + Restore, editor Preview validation, Bulk import Validate, Reports | As expected | As expected | G6 | Chromium | pass | G6 |
| Admin | admin | Reports | Change status | Toast "Report marked resolved" | As expected | G7 | Chromium | pass | G7 |
| Admin | student | Second account | Open `/app/admin`; profile menu | "Only available to admin accounts"; no menu link | As expected | G6 | Chromium | pass | G6 |
| Admin | admin | Editor | Save draft / ready for review / publish with approval / versions; JSON import; pager (`a-page`) | – | Not run | – | – | not tested | – |
| Guest | guest | Preview | Banner text + Create account / Sign in / Exit preview; storage in sessionStorage only; sample bank VR 16 / DM 12 / QR 40 | As expected | As expected | Q1 | Chromium | pass | Q1 |
| Guest | guest | Preview | Mocks, mock detail, Full mock A | Locked | As expected | Q2 | Chromium | pass | Q2 |
| Guest | guest | Preview | Settings shows only Appearance + Accessibility; admin forbidden | As expected | As expected | Q2 | Chromium | pass | Q2 |
| Guest | guest | Preview | `#/onboarding` | Not shown the onboarding form | No form, but mocks-lock copy shown | Q2 | Chromium | pass | LOW-2 |
| Guest | guest | Preview | Practise, submit, reload; new tab | Data kept after reload; new tab goes to login | As expected | Q3 | Chromium | pass | Q3 |
| Guest | guest | Unfinished set | Exit preview: Cancel, then confirm | Warns "1 unfinished set"; cancel keeps data; confirm clears guest keys and goes to login | As expected | Q4 | Chromium | pass | Q4 |
| Guest | guest | Preview | Banner Create account | Signup (no Back to home); guest ended; onboarding | As expected | Q5 | Chromium | pass | Q5 |
| Layout | student | 17 routes x 5 widths (320/390/768/1024/1440), light | Horizontal overflow | None | None | Y1 (light) | Chromium | pass | Y1 |
| Layout | student | Same, dark | Horizontal overflow | None | None | Y1 (dark) | Chromium | pass | Y1 |
| Layout | new | Splash + login/signup/forgot at 5 widths | Horizontal overflow | None | None | Y2 | Chromium | pass | Y2 |
| A11y | student | Practice page | Tab order: skip link, nav, profile, theme, subtest tiles; visible focus on nav | As expected | As expected | Y5 | Chromium | pass | Y5 |
| A11y | student | Exam date dialog, profile menu, navigator | Escape closes; focus back on trigger; focus trapped in dialog | As expected | As expected | Y6 | Chromium | pass | Y6 |
| A11y | student | 18 routes | Buttons, links and controls have accessible names | All named | All named | Y7 | Chromium | pass | Y7 |
| Errors | new/guest/student | Every route, plus unknown ids | No uncaught page errors | None except BUG-2 | BUG-2 TypeError on `/app/practice/session/nope` | Y8 | Chromium | fail | BUG-2 |
| Cross-browser | all | – | Same suite in Firefox / WebKit | – | Browsers not installed and can't be downloaded | – | Firefox, WebKit | blocked | Known gaps |
| Scoring contracts | student | – | Marks % in results, Overview, Recent, Progress; "Fully correct" label | – | Partly checked (R1 headline, G8 "of marks"); rest is lead's | R1, G8 | Chromium | pass | R1 |
| Palette | student | – | Sky-blue light palette | – | Visual only (screenshots look sky-blue); not asserted | – | Chromium | not tested | `/tmp/qa/shots/r6-select-all.png` |

## Keyboard shortcuts inventory

| Keys | Where | Test |
|------|-------|------|
| Alt+N / Alt+P | Player (next/previous); review workspace (next/previous) | P5, R1 (Alt+P in review) |
| Alt+N | Mock instruction screen (start subtest) | M1 |
| Alt+F | Player flag | P5 |
| Alt+V | Player navigator | P5 |
| Alt+C | Calculator (DM, QR) | P4 |
| A–E | Select option | P5 |
| ? | Shortcuts dialog | P5 |
| Esc | Close dialog/menu | Y6, P5, P10 |
| ArrowUp/Down | Menus | Y6 (Down) |
| ArrowLeft/Right | Split divider | not tested |
| Calculator keys (digits, + - * /, Enter, Backspace, Esc) | Calculator | P4 (digits, *, Enter) |

## Known gaps

- **Firefox and WebKit:** blocked. Only Chromium is installed in this environment and the other browsers can't be downloaded.
- **Real Supabase (online accounts, sync, import-local, recovery `/reset` flow):** not tested, because `js/ucat/config.js` is empty so the app runs browser-only accounts.
- **Real email (signup confirmation, password reset):** not tested. Local mode sends no email.
- **Lead-owned areas:** the practice builder contracts, routing/`next` validation and detailed scoring copy were not re-tested here (see `tests/e2e/{practice,routes,scoring}.test.cjs`).
- Touch/pointer drag of the split divider, offline banner, quota-failure "Save failed / Retry", and multi-page results/admin pagers were not exercised.
- Mobile layout was checked for overflow only, not for usability with real touch input.

## Summary

QA suite run (Chromium, against `36701d4`), run twice in full with the same result both times: **46 tests: 43 pass, 3 fail** (R6 = BUG-1, P11 and Y8 = BUG-2).

Matrix rows: **118 rows: 85 pass, 4 fail, 2 blocked, 27 not tested.** The fail rows are BUG-1, BUG-2 (x2) and LOW-1; LOW-2 is recorded on a passing row.

## Retest after fixes (lead, 19 Dec 2026)

All four product bugs above were fixed and retested in a clean browser context:

| ID | Fix | Retest |
|----|-----|--------|
| BUG-1 | `app.js` `onClick` no longer calls `preventDefault()` on checkboxes/radios with a page action | R6 passes |
| BUG-2 | `app.js` skips `page.after()` when `render()` threw; `player.js` resets `P` and stops the tick on an unknown id, guards `after()` by session id, and saves started before leaving no longer touch the reset state | P11, Y8 pass |
| LOW-1 | Tutor "Add to notebook" reads current bookmarks and toggles both ways | manual probe |
| LOW-2 | Guests opening `#/onboarding` are redirected to Overview | Q2 passes |

Found by the lead while writing route tests: **BUG-3 (Medium)** a hash link fired both `popstate` and `hashchange`, so each screen rendered twice; anything typed between the two renders (e.g. the Name on Create account) was wiped about 1 time in 3. Fixed in `app.js` (render once per URL change); `routes.test.cjs` and an 8-run loop pass.

### Lead regression suites (rows marked "Lead" above)

| Suite | Covers | Result |
|-------|--------|--------|
| `tests/e2e/practice.test.cjs` (12) | Eligibility fixture (union/dedupe, the 8-step pair table), group selection (0, 1, exact, over capacity, determinism), P0 last-category deselect both orders, **every distinct category pair** in VR (1), DM (15) and QR (45), Clear vs Select all, per-subtest drafts across switches/reload/Practice link, Space and label toggles, achievable lengths + output/summary/aria agree + Start reuses the previewed ids with no timer, empty pool + Reset filters, chips after an attempt, per-profile drafts, legacy saved config | 12/12 pass |
| `tests/e2e/routes.test.cjs` (9) | Splash links and anchors, VR/DM/QR `next` through Forgot/Back/Create/Sign in/onboarding with no session created and Back not returning to auth, preview from a section, `next` validation, branding + Show inside field + centred title group, signed-in root/login redirect, logo, active parent on nested route, no collapse, sign-out + Back, two profiles | 9/9 pass |
| `tests/e2e/scoring.test.cjs` (2) | DM tutor 4/5 → "50%", "1 of 2 marks", "0 fully correct · 1 partly correct"; combined fixture (5 presented, 3/6 marks, 2/5 fully correct) on Overview, Recent and Progress | 2/2 pass |
| `tests/unit/core.test.cjs` (5) | Marking, tally fixture, totals not averaged, stable ids, guest storage routing | 5/5 pass |

The 23 lead browser tests were also run against the starting revision `1d843b3`: 22 fail there (some because the markup changed, not only because of the bugs), 1 passes.

### Final full run (integrated build, Chromium, `/Ucat-practice/` base)

`npm run check` pass · `npm run test:unit` 15/15 (5 core + 10 cloud adapter) · `npm run test:db` 87/87 + rollback · `npm run test:e2e` **69/69 pass, 0 fail, 0 skipped**. Blocked: Firefox, WebKit, real Supabase, real email. Rows still marked "not tested" above remain untested.
