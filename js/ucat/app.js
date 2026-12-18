/* UCAT practice app.
 *
 * Self-contained and mountable so it can be dropped into another site later
 * (e.g. the MMI Mentor SPA): everything renders inside one root element,
 * every class/id is `ucat-` prefixed, and all storage keys start with `ucat`.
 *
 *   UCATApp.mount(document.getElementById("ucatApp"));
 *
 * Depends on: js/ucat/qr-bank.js (window.UCAT_QR), js/ucat/calculator.js.
 */
(function (root) {
  "use strict";

  const STORE_ACTIVE = "ucatActiveTest";
  const STORE_HISTORY = "ucatHistory";
  const HISTORY_MAX = 100;

  // Real UCAT subtests (UCAT 2025+ timings, standard time). `bank` is the
  // question source once a section is built; null = coming soon.
  const SECTIONS = [
    { id: "vr", name: "Verbal Reasoning", blurb: "Read short passages and judge what follows from them.", questions: 44, minutes: 22, bank: () => root.UCAT_VR },
    { id: "dm", name: "Decision Making", blurb: "Logic puzzles, syllogisms, data and probability.", questions: 35, minutes: 37, bank: () => root.UCAT_DM },
    { id: "qr", name: "Quantitative Reasoning", blurb: "Tables, rates, percentages and money: maths under time pressure.", questions: 36, minutes: 26, bank: () => root.UCAT_QR },
    { id: "sj", name: "Situational Judgement", blurb: "Rate responses to realistic clinical and study scenarios.", questions: 69, minutes: 26, bank: () => root.UCAT_SJ },
  ];
  const sectionById = (id) => SECTIONS.find((s) => s.id === id);
  const hasCalc = (id) => { const b = sectionById(id).bank(); return !!b && b.calculator !== false; };

  let opts = {}, el = null, calc = null, test = null, tick = null, view = "home", lastSetup = null;

  // ------------------------------------------------------------- storage
  function load(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* quota / private mode */ } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) {} }
  const persist = () => { if (test && !test.finished) save(STORE_ACTIVE, test); };

  // ------------------------------------------------------------- utils
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = "ABCDE";
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }
  function now() { return Date.now(); }
  function remaining() { return test && test.deadline ? Math.max(0, (test.deadline - now()) / 1000) : null; }

  // ------------------------------------------------------------- build a test
  function startTest(sectionId, mode, numQuestions) {
    const sec = sectionById(sectionId), bank = sec.bank();
    const per = bank.questionsPerSet || 4;
    const sets = bank.generateSets(Math.ceil(numQuestions / per));
    const items = [];
    sets.forEach((s, si) => s.questions.forEach((_, qi) => { if (items.length < numQuestions) items.push([si, qi]); }));
    test = {
      v: 1, id: "t" + now().toString(36), section: sectionId, mode, sets, items,
      answers: items.map(() => null), flagged: items.map(() => false), checked: items.map(() => false),
      spent: items.map(() => 0), cur: 0, startedAt: now(), lastTick: now(),
      deadline: mode === "timed" ? now() + bank.timedSeconds * 1000 * (numQuestions / bank.timedQuestions) : null,
      finished: false,
    };
    lastSetup = { sectionId, mode, numQuestions };
    if (calc) calc.reset();
    persist();
    if (calc && !hasCalc(sectionId)) calc.close();
    go("test");
  }
  function item(i) { const [si, qi] = test.items[i]; return { set: test.sets[si], q: test.sets[si].questions[qi], si, qi }; }

  /* Marks: single-answer = 1. Multi-statement (5 Yes/No) = 2 if all right,
   * 1 if exactly one is wrong (or unanswered), else 0 — UCAT DM style. */
  const isMulti = (q) => q.kind === "multi";
  const maxMarks = (q) => (isMulti(q) ? 2 : 1);
  function marks(q, a) {
    if (a == null) return 0;
    if (q.kind === "rating") return a === q.answer ? 1 : Math.abs(a - q.answer) === 1 ? 0.5 : 0; // SJ partial credit
    if (!isMulti(q)) return a === q.answer ? 1 : 0;
    const wrong = q.answers.filter((v, k) => a[k] !== v).length;
    return wrong === 0 ? 2 : wrong === 1 ? 1 : 0;
  }
  const isAnswered = (q, a) => (isMulti(q) ? Array.isArray(a) && a.every((v) => v != null) : a != null);
  function totals() {
    let got = 0, max = 0;
    test.items.forEach((_, i) => { const { q } = item(i); got += marks(q, test.answers[i]); max += maxMarks(q); });
    return { got, max };
  }
  const fmtMarks = (x) => (Math.round(x * 10) / 10).toString();
  const YN = (v) => (v == null ? "—" : v ? "Yes" : "No");
  function answerText(q, a) {
    if (isMulti(q)) return a ? a.map(YN).join(", ") : "not answered";
    return a == null ? "not answered" : L[a] + ". " + esc(q.options[a]);
  }
  function correctText(q) {
    return isMulti(q) ? q.answers.map(YN).join(", ") : L[q.answer] + ". " + esc(q.options[q.answer]);
  }

  function accrue() {
    if (!test || test.finished) return;
    const t = now(); test.spent[test.cur] += (t - test.lastTick) / 1000; test.lastTick = t;
  }

  function finish() {
    accrue();
    test.finished = true; test.endedAt = now();
    clearInterval(tick); tick = null;
    if (calc) calc.close();
    const t = totals();
    const hist = load(STORE_HISTORY, []);
    hist.unshift({ id: test.id, section: test.section, mode: test.mode, at: test.endedAt, correct: t.got, total: t.max, seconds: Math.round((test.endedAt - test.startedAt) / 1000) });
    save(STORE_HISTORY, hist.slice(0, HISTORY_MAX));
    drop(STORE_ACTIVE);
    go("results");
  }

  // ------------------------------------------------------------- views
  function go(v) { view = v; render(); }

  function render() {
    if (!el) return;
    clearInterval(tick); tick = null;
    if (view === "home") el.innerHTML = homeView();
    else if (view === "setup") el.innerHTML = setupView();
    else if (view === "test") { el.innerHTML = testView(); startTicker(); }
    else if (view === "results") el.innerHTML = resultsView();
    el.querySelector("[data-autofocus]")?.focus();
    window.scrollTo(0, 0);
  }

  function homeView() {
    const hist = load(STORE_HISTORY, []);
    const active = load(STORE_ACTIVE, null);
    const bestFor = (id) => {
      const hs = hist.filter((h) => h.section === id);
      return hs.length ? Math.max.apply(null, hs.map((h) => Math.round((h.correct / h.total) * 100))) : null;
    };
    return `
      <section class="ucat-home">
        ${opts.homeHref ? `<a class="ucat-link" href="${esc(opts.homeHref)}">← ${esc(opts.homeLabel || "Home")}</a>` : ""}
        <header class="ucat-hero">
          <h1>Free UCAT practice</h1>
          <p>Original questions, timed like the real test, with worked explanations for every answer. No sign-up, no paywall.</p>
        </header>
        ${active && !active.finished ? `
          <div class="ucat-resume">
            <div><strong>You have an unfinished ${esc(sectionById(active.section).name)} ${active.mode === "timed" ? "timed test" : "practice set"}.</strong>
            <span>Question ${active.cur + 1} of ${active.items.length}</span></div>
            <div class="ucat-row"><button class="ucat-btn ucat-btn-primary" data-action="resume">Resume</button><button class="ucat-btn" data-action="discard">Discard</button></div>
          </div>` : ""}
        <div class="ucat-sections">
          ${SECTIONS.map((s) => `
            <article class="ucat-section-card ${s.bank ? "" : "is-soon"}">
              <div class="ucat-section-top"><h2>${esc(s.name)}</h2>${s.bank ? "" : '<span class="ucat-badge">Coming soon</span>'}</div>
              <p>${esc(s.blurb)}</p>
              <p class="ucat-meta">Real test: ${s.questions} questions in ${s.minutes} minutes</p>
              ${s.bank ? `<button class="ucat-btn ucat-btn-primary" data-action="setup" data-section="${s.id}">Practise ${esc(s.name)}</button>` : ""}
              ${s.bank && bestFor(s.id) != null ? `<p class="ucat-meta">Best score so far: ${bestFor(s.id)}%</p>` : ""}
            </article>`).join("")}
        </div>
        ${hist.length ? `
          <section class="ucat-history">
            <h2>Recent attempts</h2>
            <table class="ucat-table ucat-history-table"><thead><tr><th>Date</th><th>Section</th><th>Mode</th><th>Score</th><th>Time</th></tr></thead><tbody>
              ${hist.slice(0, 10).map((h) => `<tr><td>${new Date(h.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</td><td>${esc(sectionById(h.section).name)}</td><td>${h.mode === "timed" ? "Timed" : "Practice"}</td><td>${fmtMarks(h.correct)}/${h.total} (${Math.round((h.correct / h.total) * 100)}%)</td><td>${mmss(h.seconds)}</td></tr>`).join("")}
            </tbody></table>
            <button class="ucat-btn ucat-btn-quiet" data-action="clear-history">Clear history</button>
          </section>` : ""}
        <p class="ucat-disclaimer">Not affiliated with or endorsed by the UCAT Consortium or Pearson VUE. All questions are written for this site.</p>
      </section>`;
  }

  function setupView() {
    const s = sectionById(lastSetup ? lastSetup.sectionId : "qr");
    return `
      <section class="ucat-setup">
        <button class="ucat-link" data-action="home">← All sections</button>
        <h1>${esc(s.name)}</h1>
        <p>${esc(s.bank().setupBlurb || "")}${hasCalc(s.id) ? ' Use the on-screen calculator (button or <kbd>Alt</kbd>+<kbd>C</kbd>).' : " There is no calculator in this section."}</p>
        <div class="ucat-modes">
          <article class="ucat-mode">
            <h2>Practice</h2>
            <p>Untimed. Check each answer as you go and read the explanation.</p>
            <div class="ucat-row">
              ${[4, 8, 16].map((n) => `<button class="ucat-btn" data-action="start" data-mode="practice" data-n="${n}">${n} questions</button>`).join("")}
            </div>
          </article>
          <article class="ucat-mode ucat-mode-timed">
            <h2>Timed test</h2>
            <p>Full section: ${s.questions} questions in ${s.minutes} minutes, with flagging and a review screen. Answers and explanations at the end.</p>
            <div class="ucat-row">
              <button class="ucat-btn ucat-btn-primary" data-action="start" data-mode="timed" data-n="${s.questions}" data-autofocus>Start timed test</button>
              <button class="ucat-btn" data-action="start" data-mode="timed" data-n="12">Mini: 12 questions</button>
            </div>
          </article>
        </div>
      </section>`;
  }

  function testView() {
    const i = test.cur, { set, q } = item(i), n = test.items.length;
    const sec = sectionById(test.section);
    const practice = test.mode === "practice", checked = practice && test.checked[i];
    const chosen = test.answers[i];
    const opts = isMulti(q) ? multiHtml(q, chosen, checked) : q.options.map((o, k) => {
      let cls = "ucat-option";
      if (chosen === k) cls += " is-chosen";
      if (checked && k === q.answer) cls += " is-correct";
      if (checked && chosen === k && k !== q.answer) cls += " is-wrong";
      return `<label class="${cls}"><input type="radio" name="ucat-opt" value="${k}" ${chosen === k ? "checked" : ""} ${checked ? "disabled" : ""}><span class="ucat-opt-letter">${L[k]}</span><span class="ucat-opt-text">${esc(o)}</span></label>`;
    }).join("");
    return `
      <section class="ucat-test" aria-label="${esc(sec.name)} question ${i + 1}">
        <div class="ucat-topbar">
          <span class="ucat-topbar-title">${esc(sec.name)}${practice ? " · Practice" : ""}</span>
          <span class="ucat-topbar-count">Question ${i + 1} of ${n}</span>
          ${test.deadline ? `<span class="ucat-timer" id="ucatTimer" role="timer" aria-live="off">${mmss(remaining())}</span>` : ""}
          <span class="ucat-topbar-tools">
            ${hasCalc(test.section) ? `<button class="ucat-btn ucat-btn-small" data-action="calc" title="Calculator (Alt+C)">Calculator</button>` : ""}
            ${practice ? "" : `<button class="ucat-btn ucat-btn-small ${test.flagged[i] ? "is-flagged" : ""}" data-action="flag" title="Flag for review (Alt+F)" aria-pressed="${test.flagged[i]}">${test.flagged[i] ? "Flagged" : "Flag"}</button>`}
          </span>
        </div>
        <div class="ucat-split">
          <div class="ucat-stimulus"><h2 class="ucat-set-title">${esc(set.title)}</h2>${set.stimulusHtml}</div>
          <div class="ucat-question">
            <p class="ucat-prompt">${esc(q.prompt)}</p>
            <div class="ucat-options" ${isMulti(q) ? "" : 'role="radiogroup"'}>${opts}</div>
            ${checked ? `
              <div class="ucat-feedback ${marks(q, chosen) === maxMarks(q) ? "is-right" : "is-wrong"}" role="status">
                <strong>${feedbackHead(q, chosen)}</strong>
                <p>${esc(q.explanation)}</p>
              </div>` : ""}
          </div>
        </div>
        <div class="ucat-bottombar">
          ${practice ? `<button class="ucat-btn ucat-btn-quiet" data-action="end-confirm">End practice</button>` : `<button class="ucat-btn" data-action="navigator">Review screen</button>`}
          <span class="ucat-spacer"></span>
          <button class="ucat-btn" data-action="prev" ${i === 0 ? "disabled" : ""} title="Previous (Alt+P)">Previous</button>
          ${practice && !checked
            ? `<button class="ucat-btn ucat-btn-primary" data-action="check" ${isAnswered(q, chosen) ? "" : "disabled"}>Check answer</button>`
            : i < n - 1
              ? `<button class="ucat-btn ucat-btn-primary" data-action="next" title="Next (Alt+N)">Next</button>`
              : `<button class="ucat-btn ucat-btn-primary" data-action="${practice ? "finish" : "navigator"}">${practice ? "See results" : "Review and end"}</button>`}
        </div>
        <div class="ucat-overlay hidden" id="ucatOverlay"></div>
      </section>`;
  }

  function multiHtml(q, chosen, checked) {
    return `<div class="ucat-ms">` + q.statements.map((st, k) => {
      const v = chosen ? chosen[k] : null;
      const state = checked ? (v === q.answers[k] ? " is-correct" : " is-wrong") : "";
      const btn = (val, label) => `<label class="ucat-ms-btn${v === val ? " is-chosen" : ""}${checked && q.answers[k] === val ? " is-key" : ""}"><input type="radio" name="ucat-ms-${k}" value="${val ? "Y" : "N"}" ${v === val ? "checked" : ""} ${checked ? "disabled" : ""}>${label}</label>`;
      return `<div class="ucat-ms-row${state}" role="radiogroup" aria-label="Statement ${k + 1}"><span class="ucat-ms-text">${esc(st)}</span><span class="ucat-ms-btns">${btn(true, "Yes")}${btn(false, "No")}</span></div>`;
    }).join("") + `</div>`;
  }
  function feedbackHead(q, a) {
    if (isMulti(q)) {
      const m = marks(q, a);
      return m === 2 ? "All correct: 2 marks." : m === 1 ? "One wrong: 1 mark." : `0 marks. Correct answers: ${correctText(q)}.`;
    }
    if (q.kind === "rating" && a != null && a !== q.answer) return marks(q, a) ? `Close: half a mark. The answer is ${L[q.answer]}.` : `Not quite. The answer is ${L[q.answer]}.`;
    return a === q.answer ? "Correct." : a == null ? `Not answered. The answer is ${L[q.answer]}.` : `Not quite. The answer is ${L[q.answer]}.`;
  }

  function navigatorHtml() {
    const n = test.items.length;
    const unanswered = test.items.filter((_, k) => !isAnswered(item(k).q, test.answers[k])).length;
    const flagged = test.flagged.filter(Boolean).length;
    return `
      <div class="ucat-dialog" role="dialog" aria-modal="true" aria-labelledby="ucatNavTitle">
        <h2 id="ucatNavTitle">Review your answers</h2>
        <p>${n - unanswered} answered · ${unanswered} not answered · ${flagged} flagged${test.deadline ? ` · ${mmss(remaining())} left` : ""}</p>
        <div class="ucat-nav-grid">
          ${test.items.map((_, k) => `<button class="ucat-nav-cell ${isAnswered(item(k).q, test.answers[k]) ? "is-answered" : ""} ${test.flagged[k] ? "is-flagged" : ""} ${k === test.cur ? "is-current" : ""}" data-action="goto" data-i="${k}" aria-label="Question ${k + 1}${isAnswered(item(k).q, test.answers[k]) ? "" : ", not answered"}${test.flagged[k] ? ", flagged" : ""}">${k + 1}</button>`).join("")}
        </div>
        <div class="ucat-legend"><span class="ucat-nav-cell is-answered"></span> Answered <span class="ucat-nav-cell"></span> Not answered <span class="ucat-nav-cell is-flagged"></span> Flagged</div>
        <div class="ucat-row ucat-row-end">
          ${unanswered ? `<button class="ucat-btn" data-action="goto-first" data-kind="unanswered">Go to first unanswered</button>` : ""}
          ${flagged ? `<button class="ucat-btn" data-action="goto-first" data-kind="flagged">Go to first flagged</button>` : ""}
          <button class="ucat-btn" data-action="close-overlay">Back to question</button>
          <button class="ucat-btn ucat-btn-danger" data-action="end-confirm">End test</button>
        </div>
      </div>`;
  }

  function confirmHtml() {
    const unanswered = test.items.filter((_, k) => !isAnswered(item(k).q, test.answers[k])).length;
    return `
      <div class="ucat-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ucatEndTitle">
        <h2 id="ucatEndTitle">End ${test.mode === "timed" ? "the test" : "this practice"}?</h2>
        <p>${unanswered ? `You have ${unanswered} unanswered question${unanswered === 1 ? "" : "s"}. In the real UCAT there is no penalty for guessing, so it's always worth answering.` : "All questions answered."}</p>
        <div class="ucat-row ucat-row-end">
          <button class="ucat-btn" data-action="close-overlay" data-autofocus>Keep going</button>
          <button class="ucat-btn ucat-btn-danger" data-action="finish">End and see results</button>
        </div>
      </div>`;
  }

  function resultsView() {
    const n = test.items.length;
    const rows = test.items.map((_, i) => ({ i, ...item(i), a: test.answers[i] }));
    const { got, max } = totals();
    const pctScore = Math.round((got / max) * 100);
    const multi = rows.some((r) => isMulti(r.q) || r.q.kind === "rating");
    const total = Math.round((test.endedAt - test.startedAt) / 1000);
    const topics = {};
    rows.forEach((r) => { const t = (topics[r.set.title] = topics[r.set.title] || { c: 0, n: 0, s: 0 }); t.n++; t.s += test.spent[r.i]; t.c += marks(r.q, r.a); t.m = (t.m || 0) + maxMarks(r.q); });
    const sec = sectionById(test.section);
    const target = (sec.minutes * 60) / sec.questions;
    return `
      <section class="ucat-results">
        <button class="ucat-link" data-action="home">← All sections</button>
        <h1>${esc(sec.name)} results</h1>
        <div class="ucat-score-row">
          <div class="ucat-score"><span class="ucat-score-big">${fmtMarks(got)}/${max}</span><span>${pctScore}% ${multi ? "of marks" : "correct"}</span></div>
          <div class="ucat-score"><span class="ucat-score-big">${mmss(total)}</span><span>total time</span></div>
          <div class="ucat-score"><span class="ucat-score-big">${Math.round(total / n)}s</span><span>per question (real test pace: ${Math.round(target)}s)</span></div>
        </div>
        <h2>By set</h2>
        <table class="ucat-table"><thead><tr><th>Set</th><th>${multi ? "Marks" : "Correct"}</th><th>Time per question</th></tr></thead><tbody>
          ${Object.keys(topics).map((t) => `<tr><td>${esc(t)}</td><td>${fmtMarks(topics[t].c)}/${topics[t].m}</td><td>${Math.round(topics[t].s / topics[t].n)}s</td></tr>`).join("")}
        </tbody></table>
        <div class="ucat-row">
          <button class="ucat-btn ucat-btn-primary" data-action="again">Try a new ${test.mode === "timed" ? "test" : "set"}</button>
          <button class="ucat-btn" data-action="home">Back to sections</button>
        </div>
        <h2>Review every question</h2>
        <ol class="ucat-review">
          ${rows.map((r) => `
            <li class="${marks(r.q, r.a) === maxMarks(r.q) ? "is-right" : "is-wrong"}">
              <details>
                <summary><span class="ucat-review-mark">${marks(r.q, r.a) === maxMarks(r.q) ? "✓" : marks(r.q, r.a) > 0 ? "½" : "✗"}</span> Q${r.i + 1} · ${esc(r.set.title)}: ${isMulti(r.q) ? `${r.q.statements.length} statements (${marks(r.q, r.a)}/2 marks)` : esc(r.q.prompt)}</summary>
                <div class="ucat-review-body">
                  <div class="ucat-stimulus ucat-stimulus-small">${r.set.stimulusHtml}</div>
                  ${isMulti(r.q) ? `<ol class="ucat-ms-review">${r.q.statements.map((st, k) => `<li>${esc(st)} <span>Your answer: <strong>${YN(r.a && r.a[k])}</strong> · Correct: <strong>${YN(r.q.answers[k])}</strong></span></li>`).join("")}</ol><p>Marks: <strong>${marks(r.q, r.a)}/2</strong></p>` : `<p>Your answer: <strong>${answerText(r.q, r.a)}</strong><br>Correct answer: <strong>${correctText(r.q)}</strong></p>`}
                  <p class="ucat-explain">${esc(r.q.explanation)}</p>
                </div>
              </details>
            </li>`).join("")}
        </ol>
      </section>`;
  }

  // ------------------------------------------------------------- timer
  function startTicker() {
    if (!test || test.finished) return;
    tick = setInterval(() => {
      accrue();
      if (test.deadline) {
        const r = remaining();
        const t = el.querySelector("#ucatTimer");
        if (t) { t.textContent = mmss(r); t.classList.toggle("is-low", r <= 300); }
        if (r <= 0) { finish(); return; }
      }
      persist();
    }, 1000);
  }

  // ------------------------------------------------------------- overlay
  function overlay(html) {
    const o = el.querySelector("#ucatOverlay");
    if (!o) return;
    if (!html) { o.classList.add("hidden"); o.innerHTML = ""; return; }
    o.innerHTML = html; o.classList.remove("hidden");
    (o.querySelector("[data-autofocus]") || o.querySelector("button"))?.focus();
  }

  // ------------------------------------------------------------- actions
  function moveTo(i) {
    if (i < 0 || i >= test.items.length) return;
    accrue(); test.cur = i; persist(); render();
    el.querySelector(".ucat-question")?.focus?.();
  }

  function onClick(e) {
    const b = e.target.closest("[data-action]");
    if (!b || !el.contains(b) || b.disabled) return;
    const a = b.dataset.action;
    switch (a) {
      case "home": test = null; go("home"); break;
      case "setup": lastSetup = { sectionId: b.dataset.section }; go("setup"); break;
      case "start": startTest(lastSetup.sectionId, b.dataset.mode, Number(b.dataset.n)); break;
      case "again": startTest(lastSetup.sectionId, lastSetup.mode, lastSetup.numQuestions); break;
      case "resume": resume(); break;
      case "discard": drop(STORE_ACTIVE); go("home"); break;
      case "clear-history": if (b.dataset.confirm) { drop(STORE_HISTORY); go("home"); } else { b.textContent = "Tap again to clear"; b.dataset.confirm = "1"; } break;
      case "prev": moveTo(test.cur - 1); break;
      case "next": moveTo(test.cur + 1); break;
      case "check": test.checked[test.cur] = true; persist(); render(); break;
      case "flag": test.flagged[test.cur] = !test.flagged[test.cur]; persist(); render(); break;
      case "calc": calc.toggle(); break;
      case "navigator": overlay(navigatorHtml()); break;
      case "goto": moveTo(Number(b.dataset.i)); break;
      case "goto-first": {
        const k = b.dataset.kind === "flagged" ? test.flagged.indexOf(true) : test.items.findIndex((_, j) => !isAnswered(item(j).q, test.answers[j]));
        if (k >= 0) moveTo(k);
        break;
      }
      case "close-overlay": overlay(null); break;
      case "end-confirm": overlay(confirmHtml()); break;
      case "finish": finish(); break;
    }
  }

  function onChange(e) {
    if (!test || test.finished) return;
    if (test.mode === "practice" && test.checked[test.cur]) return;
    const ms = /^ucat-ms-(\d)$/.exec(e.target.name);
    if (ms) {
      const q = item(test.cur).q, k = Number(ms[1]);
      const a = Array.isArray(test.answers[test.cur]) ? test.answers[test.cur] : q.statements.map(() => null);
      a[k] = e.target.value === "Y";
      test.answers[test.cur] = a;
      persist();
      const row = el.querySelectorAll(".ucat-ms-row")[k];
      row.querySelectorAll(".ucat-ms-btn").forEach((lab) => lab.classList.toggle("is-chosen", lab.querySelector("input").checked));
      const chk = el.querySelector('[data-action="check"]');
      if (chk) chk.disabled = !isAnswered(q, a);
      return;
    }
    if (e.target.name !== "ucat-opt") return;
    test.answers[test.cur] = Number(e.target.value);
    persist();
    // Update classes in place (no re-render) so focus stays on the radio.
    el.querySelectorAll(".ucat-option").forEach((lab, k) => lab.classList.toggle("is-chosen", k === test.answers[test.cur]));
    const chk = el.querySelector('[data-action="check"]');
    if (chk) chk.disabled = false;
  }

  function onKey(e) {
    if (view !== "test" || !test || test.finished) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase(), code = e.code;
      const is = (ch) => k === ch || code === "Key" + ch.toUpperCase();
      if (is("n")) { e.preventDefault(); if (test.mode === "practice" && !test.checked[test.cur]) return; moveTo(test.cur + 1); }
      else if (is("p")) { e.preventDefault(); moveTo(test.cur - 1); }
      else if (is("f") && test.mode === "timed") { e.preventDefault(); test.flagged[test.cur] = !test.flagged[test.cur]; persist(); render(); }
      else if (is("c") && hasCalc(test.section)) { e.preventDefault(); calc.toggle(); }
      return;
    }
    if (e.key === "Escape") overlay(null);
  }

  function resume() {
    const saved = load(STORE_ACTIVE, null);
    if (!saved || saved.v !== 1) { drop(STORE_ACTIVE); go("home"); return; }
    test = saved; test.lastTick = now();
    lastSetup = { sectionId: test.section, mode: test.mode, numQuestions: test.items.length };
    if (test.deadline && remaining() <= 0) { finish(); return; }
    go("test");
  }

  // ------------------------------------------------------------- mount
  /* options: { homeHref, homeLabel } adds a link back to the host site. */
  function mount(target, options) {
    opts = options || {};
    el = target;
    el.classList.add("ucat-root");
    calc = root.UCATCalc.create();
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", () => { accrue(); persist(); });
    go("home");
  }

  root.UCATApp = { mount, sections: SECTIONS };
})(window);
