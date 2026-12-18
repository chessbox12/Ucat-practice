/* UCAT practice app.
 *
 * Self-contained and mountable so it can be dropped into another site later
 * (e.g. the MMI Mentor SPA): everything renders inside one root element,
 * every class/id is `ucat-` prefixed, and all storage keys start with `ucat`.
 *
 *   UCATApp.mount(document.getElementById("ucatApp"), { homeHref });
 *
 * Flow: sidebar (Question bank / Previous attempts) → setup wizard
 * (1 Subtest → 2 Category → 3 Time) → test screen (Navigator / Next, review
 * filters) → results (attempt details, time per question chart, retry
 * incorrect).
 *
 * Banks (window.UCAT_QR / _VR / _DM / _SJ) provide generateSets(n), and
 * optionally categories, generateSet(categoryId), matches(), count().
 */
(function (root) {
  "use strict";

  const STORE_ACTIVE = "ucatActiveTest";
  const STORE_HISTORY = "ucatHistory";     // summaries, newest first (kept for stats)
  const STORE_ATTEMPTS = "ucatAttempts";   // full attempts for results/retry, newest first
  const STORE_MISSED = "ucatMissed";       // { section: [ {set, q} ] } pool for "Retry incorrect"
  const HISTORY_MAX = 200, ATTEMPTS_MAX = 25, MISSED_MAX = 150;

  const ICONS = {
    vr: '<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5z"/><path d="M12 6v13.5"/>',
    dm: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M7.5 7.6 11 16M16.5 7.6 13 16"/>',
    qr: '<path d="M7 4v6M4 7h6M14.5 5.5l5 5M19.5 5.5l-5 5M4 17h6M14 15h6M14 19h6"/>',
    sj: '<path d="M12 4v16M7 20h10M5 8h14"/><path d="M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>',
    bank: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    hist: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>',
  };
  // Real UCAT subtests (UCAT 2025+ timings, standard time).
  const SECTIONS = [
    { id: "vr", name: "Verbal Reasoning", blurb: "Passages with True / False / Can't tell and comprehension questions.", questions: 44, minutes: 22, bank: () => root.UCAT_VR },
    { id: "dm", name: "Decision Making", blurb: "Syllogisms, logic puzzles, Venn diagrams, probability and arguments.", questions: 35, minutes: 37, bank: () => root.UCAT_DM },
    { id: "qr", name: "Quantitative Reasoning", blurb: "Tables, rates, percentages and money under time pressure.", questions: 36, minutes: 26, bank: () => root.UCAT_QR },
    { id: "sj", name: "Situational Judgement", blurb: "Rate responses to realistic clinical and student scenarios.", questions: 69, minutes: 26, bank: () => root.UCAT_SJ },
  ];
  const sectionById = (id) => SECTIONS.find((s) => s.id === id);
  const bankOf = (id) => { const s = sectionById(id); return (s && s.bank && s.bank()) || null; };
  const hasCalc = (id) => { const b = bankOf(id); return !!b && b.calculator !== false; };
  const secPerQ = (id) => { const s = sectionById(id); return (s.minutes * 60) / s.questions; };

  let opts = {}, el = null, calc = null, test = null, tick = null, view = "setup";
  let wiz = { step: 1, section: null, category: "all", timed: true, n: null, retry: false };
  let shownAttempt = null; // attempt object shown on the results view
  let chartMode = "question";

  // ------------------------------------------------------------- storage
  function load(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(key) { try { localStorage.removeItem(key); } catch (e) {} }
  const persist = () => { if (test && !test.finished) save(STORE_ACTIVE, test); };

  // ------------------------------------------------------------- utils
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = "ABCDE";
  function mmss(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }
  function minsSecs(sec) { sec = Math.round(sec); const m = Math.floor(sec / 60), s = sec % 60; return (m ? m + " min" : "") + (m && s ? " " : "") + (s || !m ? s + " s" : ""); }
  const now = () => Date.now();
  function remaining() { return test && test.deadline ? Math.max(0, (test.deadline - now()) / 1000) : null; }
  const fmtMarks = (x) => (Math.round(x * 10) / 10).toString();
  const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="ucat-icon">${ICONS[id]}</svg>`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // ------------------------------------------------------------- marking
  /* single = 1 mark; rating (SJ) = 1 exact, 0.5 one step off;
   * multi (DM, 5 Yes/No) = 2 all right, 1 one wrong, else 0. */
  const isMulti = (q) => q.kind === "multi";
  const maxMarks = (q) => (isMulti(q) ? 2 : 1);
  function marks(q, a) {
    if (a == null) return 0;
    if (isMulti(q)) { const wrong = q.answers.filter((v, k) => a[k] !== v).length; return wrong === 0 ? 2 : wrong === 1 ? 1 : 0; }
    if (q.kind === "rating") return a === q.answer ? 1 : Math.abs(a - q.answer) === 1 ? 0.5 : 0;
    return a === q.answer ? 1 : 0;
  }
  const isAnswered = (q, a) => (isMulti(q) ? Array.isArray(a) && a.every((v) => v != null) : a != null);
  const result = (q, a) => { const m = marks(q, a); return m === maxMarks(q) ? "right" : m > 0 ? "partial" : "wrong"; };
  const YN = (v) => (v == null ? "—" : v ? "Yes" : "No");
  function answerText(q, a) {
    if (isMulti(q)) return a ? a.map(YN).join(", ") : "not answered";
    return a == null ? "not answered" : L[a] + ". " + esc(q.options[a]);
  }
  const correctText = (q) => (isMulti(q) ? q.answers.map(YN).join(", ") : L[q.answer] + ". " + esc(q.options[q.answer]));

  // ------------------------------------------------------------- tests
  const itemOf = (t, i) => { const [si, qi] = t.items[i]; return { set: t.sets[si], q: t.sets[si].questions[qi], si, qi }; };
  const item = (i) => itemOf(test, i);
  function totalsOf(t) {
    let got = 0, max = 0;
    t.items.forEach((_, i) => { const { q } = itemOf(t, i); got += marks(q, t.answers[i]); max += maxMarks(q); });
    return { got, max };
  }
  const qKey = (set, q) => (set.templateId || set.title) + "|" + (q.prompt || "") + "|" + (q.statements || q.options || []).join("|") + "|" + set.stimulusHtml.length;

  function categoryLabel(sectionId, catId) {
    if (catId === "retry") return "Retry incorrect";
    const c = ((bankOf(sectionId) || {}).categories || []).find((x) => x.id === catId);
    return c ? c.label : "All question types";
  }
  function available(sectionId, catId, retry) {
    if (retry) return (load(STORE_MISSED, {})[sectionId] || []).length;
    const b = bankOf(sectionId);
    return b && b.count ? b.count(!catId || catId === "all" ? null : catId) : Infinity;
  }

  /* Build {sets, items} with up to n questions for a section + category. */
  function buildQuestions(sectionId, catId, n) {
    const b = bankOf(sectionId);
    const sets = [], items = [], seen = new Set();
    const take = (set) => {
      const qs = set.questions.filter((q) => (catId === "all" || !b.matches || b.matches(catId, set, q)) && !seen.has(qKey(set, q)));
      if (!qs.length) return;
      qs.forEach((q) => seen.add(qKey(set, q)));
      sets.push(Object.assign({}, set, { questions: qs }));
      qs.forEach((_, qi) => { if (items.length < n) items.push([sets.length - 1, qi]); });
    };
    if (catId !== "all" && !b.matches && b.generateSet) {
      for (let k = 0; items.length < n && k < n * 3; k++) take(b.generateSet(catId));
    } else {
      const per = b.questionsPerSet || 4;
      for (let round = 0; items.length < n && round < 6; round++) {
        const before = items.length;
        b.generateSets(Math.ceil((n - items.length) / per) * (catId === "all" ? 1 : 2)).forEach((s) => { if (items.length < n) take(s); });
        if (items.length === before && round > 0) break; // finite bank exhausted
      }
    }
    // Drop sets that contributed no items and renumber.
    const used = new Set(items.map((x) => x[0]));
    const remap = []; let j = 0; sets.forEach((_, i) => { remap[i] = used.has(i) ? j++ : -1; });
    return { sets: sets.filter((_, i) => used.has(i)), items: items.map(([si, qi]) => [remap[si], qi]) };
  }
  function buildFromPool(entries) {
    const sets = [], items = [], bySet = new Map();
    entries.forEach(({ set, q }) => {
      const key = set.stimulusHtml;
      if (!bySet.has(key)) { bySet.set(key, sets.length); sets.push(Object.assign({}, set, { questions: [] })); }
      const si = bySet.get(key);
      sets[si].questions.push(q);
      items.push([si, sets[si].questions.length - 1]);
    });
    return { sets, items };
  }

  function startTest(cfg, built) {
    const { sectionId, mode } = cfg;
    const { sets, items } = built;
    if (!items.length) return;
    test = {
      v: 2, id: "t" + now().toString(36), section: sectionId, mode, category: cfg.category, sets, items,
      answers: items.map(() => null), flagged: items.map(() => false), checked: items.map(() => false), seen: items.map((_, i) => i === 0),
      spent: items.map(() => 0), cur: 0, filter: "all", startedAt: now(), lastTick: now(),
      deadline: mode === "timed" ? now() + secPerQ(sectionId) * items.length * 1000 : null, finished: false,
    };
    if (calc) { calc.reset(); calc.close(); }
    persist();
    go("test");
  }
  function startFromWizard() {
    const cfg = { sectionId: wiz.section, mode: wiz.timed ? "timed" : "practice", category: wiz.retry ? "retry" : wiz.category };
    const built = wiz.retry
      ? buildFromPool((load(STORE_MISSED, {})[wiz.section] || []).slice(0, wiz.n))
      : buildQuestions(wiz.section, wiz.category, wiz.n);
    startTest(cfg, built);
  }

  function accrue() {
    if (!test || test.finished) return;
    const t = now(); test.spent[test.cur] += (t - test.lastTick) / 1000; test.lastTick = t;
  }

  function updateMissed(t) {
    const pool = load(STORE_MISSED, {});
    let list = pool[t.section] || [];
    t.items.forEach((_, i) => {
      const { set, q } = itemOf(t, i), key = qKey(set, q);
      list = list.filter((e) => qKey(e.set, e.q) !== key);
      if (result(q, t.answers[i]) !== "right") list.unshift({ set: { templateId: set.templateId, title: set.title, stimulusHtml: set.stimulusHtml }, q });
    });
    pool[t.section] = list.slice(0, MISSED_MAX);
    save(STORE_MISSED, pool);
  }

  function finish() {
    accrue();
    test.finished = true; test.endedAt = now();
    clearInterval(tick); tick = null;
    if (calc) calc.close();
    const tt = totalsOf(test);
    const hist = load(STORE_HISTORY, []);
    hist.unshift({ id: test.id, section: test.section, mode: test.mode, category: test.category, at: test.endedAt, correct: tt.got, total: tt.max, seconds: Math.round((test.endedAt - test.startedAt) / 1000) });
    save(STORE_HISTORY, hist.slice(0, HISTORY_MAX));
    let attempts = load(STORE_ATTEMPTS, []);
    attempts.unshift(test);
    attempts = attempts.slice(0, ATTEMPTS_MAX);
    while (attempts.length && !save(STORE_ATTEMPTS, attempts)) attempts.pop(); // drop oldest to stay under the storage quota
    updateMissed(test);
    drop(STORE_ACTIVE);
    shownAttempt = test;
    go("results");
  }

  // ------------------------------------------------------------- views
  function go(v) { view = v; render(); }
  function render() {
    if (!el) return;
    clearInterval(tick); tick = null;
    if (view === "test") { el.innerHTML = testView(); startTicker(); }
    else el.innerHTML = shell(view === "results" ? resultsView(shownAttempt) : view === "history" ? historyView() : setupView());
    el.querySelector("[data-autofocus]")?.focus();
    window.scrollTo(0, 0);
  }

  // App shell: a left sidebar like most question-bank sites, content on the right.
  function shell(content) {
    const nav = (id, label, ic, on) => `<button type="button" class="ucat-side-link ${on ? "is-on" : ""}" data-action="${id}" ${on ? 'aria-current="page"' : ""}>${icon(ic)}<span>${label}</span></button>`;
    return `<div class="ucat-shell">
      <aside class="ucat-side" aria-label="UCAT practice">
        <div class="ucat-brand"><span class="ucat-brand-mark" aria-hidden="true">U</span><span>${esc(opts.brand || "UCAT Mentor")}</span></div>
        <nav>
          ${nav("to-setup", "Question bank", "bank", view === "setup")}
          ${nav("history", "Previous attempts", "hist", view === "history" || view === "results")}
          ${opts.homeHref ? `<a class="ucat-side-link" href="${esc(opts.homeHref)}">${icon("home")}<span>${esc(opts.homeLabel || "Home")}</span></a>` : ""}
        </nav>
        <p class="ucat-side-note">Free and original practice questions. Not affiliated with the UCAT Consortium.</p>
      </aside>
      <main class="ucat-main">${content}</main>
    </div>`;
  }

  function sectionStats(id) {
    const hs = load(STORE_HISTORY, []).filter((h) => h.section === id);
    const got = hs.reduce((s, h) => s + h.correct, 0), max = hs.reduce((s, h) => s + h.total, 0);
    return { attempts: hs.length, pct: max ? Math.round((got / max) * 100) : null };
  }

  function stepperHtml() {
    const s = wiz.section && sectionById(wiz.section);
    const steps = [
      { n: 1, label: "Subtest", value: s ? s.name : "" },
      { n: 2, label: "Category", value: wiz.step > 2 ? categoryLabel(wiz.section, wiz.retry ? "retry" : wiz.category) : "" },
      { n: 3, label: "Time", value: "" },
    ];
    const missed = wiz.section ? available(wiz.section, null, true) : 0;
    return `<nav class="ucat-stepper" aria-label="Practice setup">
      <ol>${steps.map((st) => {
        const can = st.n === 1 || (st.n === 2 && wiz.section) || (st.n === 3 && wiz.section && wiz.step >= 3);
        return `<li class="${wiz.step === st.n ? "is-current" : ""} ${wiz.step > st.n ? "is-done" : ""}">
          <button type="button" data-action="wiz-step" data-step="${st.n}" ${can ? "" : "disabled"} ${wiz.step === st.n ? 'aria-current="step"' : ""}>
            <span class="ucat-step-n">${wiz.step > st.n ? "✓" : st.n}</span><span class="ucat-step-text"><span class="ucat-step-label">${st.label}</span>${st.value ? `<span class="ucat-step-value">${esc(st.value)}</span>` : ""}</span>
          </button></li>`;
      }).join("")}</ol>
      <label class="ucat-switch ${wiz.section ? "" : "is-off"}">
        <input type="checkbox" data-action="wiz-retry" ${wiz.retry ? "checked" : ""} ${wiz.section ? "" : "disabled"}>
        <span class="ucat-switch-track" aria-hidden="true"></span>
        <span class="ucat-switch-text">Retry incorrect<small>${wiz.section ? `${plural(missed, "question")} you got wrong or part-right` : "Pick a subtest first"}</small></span>
      </label>
    </nav>`;
  }

  function setupView() {
    const active = load(STORE_ACTIVE, null);
    let main = "";
    if (wiz.step === 1) {
      main = `<h2 class="ucat-h">Subtest</h2><p class="ucat-sub">Which subtest would you like to practise?</p>
        <div class="ucat-subtests">${SECTIONS.map((s) => {
          const live = !!(s.bank && s.bank()), st = sectionStats(s.id);
          return `<button type="button" class="ucat-subtest ${wiz.section === s.id ? "is-selected" : ""}" data-action="wiz-section" data-section="${s.id}" ${live ? "" : "disabled"}>
            <span class="ucat-subtest-top">${icon(s.id)}<strong>${esc(s.name)}</strong></span>
            <span class="ucat-subtest-blurb">${esc(s.blurb)}</span>
            ${live ? `<span class="ucat-bar" aria-hidden="true"><span style="width:${st.pct || 0}%"></span></span>
              <span class="ucat-meta">${st.attempts ? `${plural(st.attempts, "attempt")} · ${st.pct}% of marks` : `Not started · ${s.questions} q in ${s.minutes} min`}</span>` : `<span class="ucat-badge">Coming soon</span>`}
          </button>`;
        }).join("")}</div>`;
    } else if (wiz.step === 2) {
      const b = bankOf(wiz.section), sec = sectionById(wiz.section);
      const cats = [{ id: "all", label: `All ${sec.name} question types` }].concat(b.categories || []);
      main = `<h2 class="ucat-h">Category</h2>
        ${wiz.retry ? `<p class="ucat-sub">Retry incorrect is on, so questions come from the ones you've missed in ${esc(sec.name)}.</p>
          <div class="ucat-cats"><button type="button" class="ucat-cat is-selected" data-action="wiz-cat" data-cat="all"><span>Questions to retry</span><span class="ucat-meta">${available(wiz.section, null, true)} available</span></button></div>`
        : `<p class="ucat-sub">Practise everything, or focus on one question type.</p>
          <div class="ucat-cats">${cats.map((c) => `<button type="button" class="ucat-cat ${wiz.category === c.id ? "is-selected" : ""}" data-action="wiz-cat" data-cat="${esc(c.id)}"><span>${esc(c.label)}</span><span class="ucat-chev" aria-hidden="true">›</span></button>`).join("")}</div>`}`;
    } else {
      const sec = sectionById(wiz.section);
      const avail = available(wiz.section, wiz.retry ? null : wiz.category, wiz.retry);
      const max = Math.min(sec.questions, avail);
      const sizes = [];
      for (let n = 4; n < max; n += 4) sizes.push(n);
      if (max > 0) sizes.push(max);
      if (wiz.n == null || sizes.indexOf(wiz.n) === -1) wiz.n = sizes.length ? sizes[sizes.length - 1] : null;
      const per = secPerQ(wiz.section);
      main = `<h2 class="ucat-h">Time</h2>
        <p class="ucat-sub">Would you like this attempt to be timed (recommended) or untimed?</p>
        <div class="ucat-seg" role="radiogroup" aria-label="Timing">
          <button type="button" role="radio" aria-checked="${wiz.timed}" class="${wiz.timed ? "is-on" : ""}" data-action="wiz-timed" data-timed="1">Timed</button>
          <button type="button" role="radio" aria-checked="${!wiz.timed}" class="${!wiz.timed ? "is-on" : ""}" data-action="wiz-timed" data-timed="0">Untimed</button>
        </div>
        <p class="ucat-sub">${wiz.timed ? `How long would you like to practise? Time runs at real-test pace (about ${Math.round(per)} seconds a question).` : "How many questions? Untimed lets you check each answer and read the explanation as you go."}</p>
        ${sizes.length ? `<div class="ucat-sizes" role="radiogroup" aria-label="Length">${sizes.map((n) => `<button type="button" role="radio" aria-checked="${wiz.n === n}" class="ucat-size ${wiz.n === n ? "is-selected" : ""}" data-action="wiz-n" data-n="${n}">
            ${wiz.timed ? `<strong>${minsSecs(n * per)}</strong><span>${n} questions${n === sec.questions ? " · full section" : ""}</span>` : `<strong>${n} questions</strong><span>${n === sec.questions ? "Full section" : "Untimed"}</span>`}
          </button>`).join("")}</div>
          <div class="ucat-start-row"><button type="button" class="ucat-btn ucat-btn-primary ucat-btn-start" data-action="wiz-start" data-autofocus>Start practice</button></div>`
        : `<p class="ucat-empty">${wiz.retry ? "No questions to retry yet. Turn off Retry incorrect, or come back after an attempt." : "No questions available in this category yet."}</p>`}`;
    }
    return `<section class="ucat-page">
      <header class="ucat-pagehead"><h1>Question bank</h1></header>
      ${active && !active.finished && sectionById(active.section) ? `<div class="ucat-resume"><div><strong>You have an unfinished ${esc(sectionById(active.section).name)} attempt.</strong><span>Question ${active.cur + 1} of ${active.items.length}</span></div>
        <div class="ucat-row"><button class="ucat-btn ucat-btn-primary" data-action="resume">Resume</button><button class="ucat-btn" data-action="discard">Discard</button></div></div>` : ""}
      <div class="ucat-setup-grid">${stepperHtml()}<div class="ucat-card ucat-setup-main">${main}</div></div>
    </section>`;
  }

  function testView() {
    const i = test.cur, { set, q } = item(i), n = test.items.length;
    const sec = sectionById(test.section);
    const practice = test.mode === "practice", checked = practice && test.checked[i];
    const chosen = test.answers[i];
    const optsHtml = isMulti(q) ? multiHtml(q, chosen, checked) : q.options.map((o, k) => {
      let cls = "ucat-option";
      if (chosen === k) cls += " is-chosen";
      if (checked && k === q.answer) cls += " is-correct";
      if (checked && chosen === k && k !== q.answer) cls += " is-wrong";
      return `<label class="${cls}"><input type="radio" name="ucat-opt" value="${k}" ${chosen === k ? "checked" : ""} ${checked ? "disabled" : ""}><span class="ucat-opt-letter">${L[k]}</span><span class="ucat-opt-text">${esc(o)}</span></label>`;
    }).join("");
    const filterNote = test.filter !== "all" ? `<span class="ucat-chip">Reviewing ${test.filter} <button type="button" data-action="filter-off" aria-label="Stop reviewing ${test.filter}">×</button></span>` : "";
    const last = nextIndex(1) === -1;
    return `
      <section class="ucat-test" aria-label="${esc(sec.name)} question ${i + 1}">
        <div class="ucat-topbar">
          <span class="ucat-topbar-title">${esc(sec.name)}${practice ? " · Untimed" : ""}</span>
          <span class="ucat-topbar-count">Question ${i + 1} of ${n}</span>
          ${filterNote}
          <span class="ucat-topbar-tools">
            ${test.deadline ? `<span class="ucat-timer" id="ucatTimer" role="timer" aria-live="off" title="Time remaining">${mmss(remaining())}</span>` : ""}
            ${hasCalc(test.section) ? `<button class="ucat-btn ucat-btn-small" data-action="calc" title="Calculator (Alt+C)">Calculator</button>` : ""}
            <button class="ucat-btn ucat-btn-small ${test.flagged[i] ? "is-flagged" : ""}" data-action="flag" title="Flag for review (Alt+F)" aria-pressed="${test.flagged[i]}">⚑ ${test.flagged[i] ? "Flagged" : "Flag"}</button>
          </span>
        </div>
        <div class="ucat-split">
          <div class="ucat-stimulus"><h2 class="ucat-set-title">${esc(set.title)}</h2>${set.stimulusHtml}</div>
          <div class="ucat-question">
            <p class="ucat-prompt">${esc(q.prompt)}</p>
            <div class="ucat-options" ${isMulti(q) ? "" : 'role="radiogroup"'}>${optsHtml}</div>
            ${practice && !checked ? `<button class="ucat-btn ucat-btn-check" data-action="check" ${isAnswered(q, chosen) ? "" : "disabled"}>Check answer</button>` : ""}
            ${checked ? `
              <div class="ucat-feedback ${result(q, chosen) === "right" ? "is-right" : "is-wrong"}" role="status">
                <strong>${feedbackHead(q, chosen)}</strong>
                <p>${esc(q.explanation)}</p>
              </div>` : ""}
          </div>
        </div>
        <div class="ucat-bottombar">
          <button class="ucat-btn ucat-btn-bar" data-action="end-confirm">End ${practice ? "practice" : "test"}</button>
          <span class="ucat-spacer"></span>
          <button class="ucat-btn ucat-btn-bar" data-action="prev" ${nextIndex(-1) === -1 ? "disabled" : ""} title="Previous (Alt+P)">‹ Previous</button>
          <button class="ucat-btn ucat-btn-bar" data-action="navigator" title="Navigator (Alt+V)">Navigator</button>
          <button class="ucat-btn ucat-btn-primary" data-action="${last ? "navigator" : "next"}" title="Next (Alt+N)">${last ? "Review" : "Next ›"}</button>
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
    if (isMulti(q)) { const m = marks(q, a); return m === 2 ? "All correct: 2 marks." : m === 1 ? "One wrong: 1 mark." : `0 marks. Correct answers: ${correctText(q)}.`; }
    if (q.kind === "rating" && a != null && a !== q.answer) return marks(q, a) ? `Close: half a mark. The answer is ${L[q.answer]}.` : `Not quite. The answer is ${L[q.answer]}.`;
    return a === q.answer ? "Correct." : a == null ? `Not answered. The answer is ${L[q.answer]}.` : `Not quite. The answer is ${L[q.answer]}.`;
  }

  // Review filters: Next/Previous move only between matching questions.
  function matchesFilter(k) {
    if (test.filter === "incomplete") return !isAnswered(item(k).q, test.answers[k]);
    if (test.filter === "flagged") return test.flagged[k];
    return true;
  }
  function nextIndex(dir) {
    for (let k = test.cur + dir; k >= 0 && k < test.items.length; k += dir) if (matchesFilter(k)) return k;
    return -1;
  }
  function statusOf(k) {
    if (!test.seen[k] && test.answers[k] == null) return "Unseen";
    return isAnswered(item(k).q, test.answers[k]) ? "Complete" : "Incomplete";
  }

  function navigatorHtml() {
    const sec = sectionById(test.section);
    const open = test.items.filter((_, k) => statusOf(k) !== "Complete").length;
    const flagged = test.flagged.filter(Boolean).length;
    return `
      <div class="ucat-dialog ucat-nav" role="dialog" aria-modal="true" aria-labelledby="ucatNavTitle">
        <div class="ucat-nav-head"><h2 id="ucatNavTitle">Navigator · ${esc(sec.name)}</h2><span>${open} unseen or incomplete · ${flagged} flagged${test.deadline ? ` · ${mmss(remaining())} left` : ""}</span></div>
        <div class="ucat-nav-list" role="list">
          ${test.items.map((_, k) => { const st = statusOf(k); return `<button class="ucat-nav-row ${k === test.cur ? "is-current" : ""}" data-action="goto" data-i="${k}" role="listitem">
            <span class="ucat-nav-q">Question ${k + 1}</span><span class="ucat-nav-st is-${st.toLowerCase()}">${st}</span>
            <span class="ucat-nav-flag ${test.flagged[k] ? "is-on" : ""}">${test.flagged[k] ? "⚑ Flagged" : ""}</span></button>`; }).join("")}
        </div>
        <div class="ucat-nav-bar">
          <button class="ucat-btn ucat-btn-bar" data-action="close-overlay">Close</button>
          <span class="ucat-spacer"></span>
          <button class="ucat-btn ucat-btn-bar" data-action="review" data-kind="all">Review all</button>
          <button class="ucat-btn ucat-btn-bar" data-action="review" data-kind="incomplete" ${open ? "" : "disabled"}>Review incomplete</button>
          <button class="ucat-btn ucat-btn-bar" data-action="review" data-kind="flagged" ${flagged ? "" : "disabled"}>Review flagged</button>
          <button class="ucat-btn ucat-btn-danger" data-action="end-confirm">End ${test.mode === "practice" ? "practice" : "test"}</button>
        </div>
      </div>`;
  }

  function confirmHtml() {
    const unanswered = test.items.filter((_, k) => !isAnswered(item(k).q, test.answers[k])).length;
    return `
      <div class="ucat-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ucatEndTitle">
        <h2 id="ucatEndTitle">End this ${test.mode === "practice" ? "practice" : "test"}?</h2>
        <p>${unanswered ? `You have ${plural(unanswered, "unanswered question")}. There's no penalty for guessing in the real UCAT, so it's always worth answering.` : "All questions answered."}</p>
        <div class="ucat-row ucat-row-end">
          <button class="ucat-btn" data-action="close-overlay" data-autofocus>Keep going</button>
          <button class="ucat-btn ucat-btn-danger" data-action="finish">End and see results</button>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------- results
  function chartSvg(t) {
    const rows = t.items.map((_, i) => ({ i, ...itemOf(t, i), a: t.answers[i], s: t.spent[i] || 0 }));
    let bars;
    if (chartMode === "set") {
      const groups = [];
      rows.forEach((r) => {
        let g = groups[groups.length - 1];
        if (!g || g.si !== r.si) { g = { si: r.si, s: 0, m: 0, max: 0 }; groups.push(g); }
        g.s += r.s; g.m += marks(r.q, r.a); g.max += maxMarks(r.q);
      });
      bars = groups.map((g, k) => ({ label: String(k + 1), name: "Set " + (k + 1), s: g.s, res: g.m === g.max ? "right" : g.m > 0 ? "partial" : "wrong" }));
    } else bars = rows.map((r) => ({ label: String(r.i + 1), name: "Question " + (r.i + 1), s: r.s, res: result(r.q, r.a) }));
    const W = 720, H = 260, padL = 44, padB = 34, padT = 12, plotW = W - padL - 10, plotH = H - padB - padT;
    const pace = chartMode === "set" ? null : secPerQ(t.section);
    const maxS = Math.max(10, pace || 0, ...bars.map((b) => b.s)) * 1.1;
    const avg = bars.reduce((s, b) => s + b.s, 0) / bars.length;
    const bw = plotW / bars.length;
    const y = (v) => padT + plotH - (v / maxS) * plotH;
    const step = maxS > 240 ? 60 : maxS > 120 ? 30 : maxS > 60 ? 20 : 10;
    const ticks = []; for (let v = 0; v <= maxS; v += step) ticks.push(v);
    const every = Math.ceil(bars.length / 22);
    return `<svg class="ucat-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Seconds spent per ${chartMode === "set" ? "set" : "question"}">
      ${ticks.map((v) => `<line x1="${padL}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" class="ucat-grid"/><text x="${padL - 6}" y="${y(v)}" class="ucat-axis" text-anchor="end" dominant-baseline="middle">${v}</text>`).join("")}
      ${bars.map((b, k) => `<rect x="${padL + k * bw + bw * 0.15}" y="${y(b.s)}" width="${Math.max(1, bw * 0.7)}" height="${Math.max(1, padT + plotH - y(b.s))}" rx="2" class="ucat-bar-${b.res}"><title>${esc(b.name)}: ${Math.round(b.s)} s</title></rect>
        ${k % every === 0 ? `<text x="${padL + k * bw + bw / 2}" y="${H - padB + 16}" class="ucat-axis" text-anchor="middle">${esc(b.label)}</text>` : ""}`).join("")}
      <line x1="${padL}" x2="${W - 10}" y1="${y(avg)}" y2="${y(avg)}" class="ucat-avg"/>
      ${pace ? `<line x1="${padL}" x2="${W - 10}" y1="${y(pace)}" y2="${y(pace)}" class="ucat-pace"/>` : ""}
      <text x="12" y="${padT + plotH / 2}" class="ucat-axis" transform="rotate(-90 12 ${padT + plotH / 2})" text-anchor="middle">Seconds</text>
    </svg>`;
  }

  function resultsView(t) {
    const n = t.items.length, sec = sectionById(t.section);
    const rows = t.items.map((_, i) => ({ i, ...itemOf(t, i), a: t.answers[i] }));
    const { got, max } = totalsOf(t);
    const pctScore = Math.round((got / max) * 100);
    const total = Math.round((t.endedAt - t.startedAt) / 1000);
    const wrong = rows.filter((r) => result(r.q, r.a) !== "right").length;
    const right = rows.filter((r) => result(r.q, r.a) === "right").length;
    const mine = load(STORE_HISTORY, []).filter((h) => h.section === t.section);
    const idx = mine.findIndex((h) => h.id === t.id);
    return `
      <section class="ucat-page">
        <header class="ucat-pagehead"><div><button class="ucat-link" data-action="history">‹ Previous attempts</button><h1>${esc(sec.name)} attempt${idx >= 0 ? " #" + (mine.length - idx) : ""}</h1></div></header>
        <div class="ucat-results-grid">
          <aside class="ucat-card ucat-details">
            <h2 class="ucat-h">Attempt details</h2>
            <div class="ucat-ring" style="--p:${pctScore}"><span><strong>${pctScore}%</strong><small>${fmtMarks(got)} / ${max} marks</small></span></div>
            <dl>
              <dt>Date</dt><dd>${new Date(t.endedAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</dd>
              <dt>Time taken</dt><dd>${minsSecs(total)}${t.deadline ? ` of ${minsSecs(secPerQ(t.section) * n)}` : ""}</dd>
              <dt>Subtest</dt><dd>${esc(sec.name)}</dd>
              <dt>Category</dt><dd>${esc(categoryLabel(t.section, t.category || "all"))}</dd>
              <dt>Mode</dt><dd>${t.mode === "timed" ? "Timed" : "Untimed"}</dd>
              <dt>Questions</dt><dd>${right} of ${n} fully correct</dd>
              <dt>Pace</dt><dd>${Math.round(total / n)} s a question (real test ${Math.round(secPerQ(t.section))} s)</dd>
            </dl>
            <div class="ucat-stack">
              ${wrong ? `<button class="ucat-btn ucat-btn-primary" data-action="retry-attempt">Retry ${plural(wrong, "incorrect question")}</button>` : `<p class="ucat-meta">Everything right. Nothing to retry.</p>`}
              <button class="ucat-btn" data-action="to-setup">New practice</button>
            </div>
          </aside>
          <div class="ucat-card ucat-chartbox">
            <div class="ucat-chart-head"><h2 class="ucat-h">Time per ${chartMode === "set" ? "set" : "question"}</h2>
              <div class="ucat-seg ucat-seg-small" role="radiogroup" aria-label="Chart grouping">
                <button type="button" role="radio" aria-checked="${chartMode === "question"}" class="${chartMode === "question" ? "is-on" : ""}" data-action="chart" data-mode="question">Question</button>
                <button type="button" role="radio" aria-checked="${chartMode === "set"}" class="${chartMode === "set" ? "is-on" : ""}" data-action="chart" data-mode="set">Group by set</button>
              </div></div>
            ${chartSvg(t)}
            <p class="ucat-legend"><span class="ucat-key is-right"></span>Correct <span class="ucat-key is-partial"></span>Partly correct <span class="ucat-key is-wrong"></span>Incorrect <span class="ucat-key is-avg"></span>Your average${chartMode === "set" ? "" : ' <span class="ucat-key is-pace"></span>Real-test pace'}</p>
          </div>
        </div>
        <h2 class="ucat-h">Review questions</h2>
        <ol class="ucat-review">
          ${rows.map((r) => { const res = result(r.q, r.a); return `
            <li class="is-${res === "right" ? "right" : "wrong"}">
              <details>
                <summary><span class="ucat-review-mark">${res === "right" ? "✓" : res === "partial" ? "½" : "✗"}</span> Q${r.i + 1} · ${esc(r.set.title)}: ${isMulti(r.q) ? `${r.q.statements.length} statements (${marks(r.q, r.a)}/2 marks)` : esc(r.q.prompt)} <span class="ucat-meta">${Math.round(t.spent[r.i] || 0)} s</span></summary>
                <div class="ucat-review-body">
                  <div class="ucat-stimulus ucat-stimulus-small">${r.set.stimulusHtml}</div>
                  ${isMulti(r.q) ? `<ol class="ucat-ms-review">${r.q.statements.map((st, k) => `<li>${esc(st)} <span>Your answer: <strong>${YN(r.a && r.a[k])}</strong> · Correct: <strong>${YN(r.q.answers[k])}</strong></span></li>`).join("")}</ol>`
                    : `<p>Your answer: <strong>${answerText(r.q, r.a)}</strong><br>Correct answer: <strong>${correctText(r.q)}</strong></p>`}
                  <p class="ucat-explain">${esc(r.q.explanation)}</p>
                </div>
              </details>
            </li>`; }).join("")}
        </ol>
      </section>`;
  }

  function historyView() {
    const hist = load(STORE_HISTORY, []);
    const attempts = new Set(load(STORE_ATTEMPTS, []).map((a) => a.id));
    return `<section class="ucat-page">
      <header class="ucat-pagehead"><h1>Previous attempts</h1></header>
      ${hist.length ? `<div class="ucat-card ucat-scroll"><table class="ucat-table ucat-history-table"><thead><tr><th>Date</th><th>Subtest</th><th>Category</th><th>Mode</th><th>Grade</th><th>Time</th><th></th></tr></thead><tbody>
        ${hist.map((h) => `<tr><td>${new Date(h.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</td><td>${esc((sectionById(h.section) || { name: h.section }).name)}</td><td>${esc(categoryLabel(h.section, h.category || "all"))}</td><td>${h.mode === "timed" ? "Timed" : "Untimed"}</td><td>${fmtMarks(h.correct)}/${h.total} (${Math.round((h.correct / h.total) * 100)}%)</td><td>${mmss(h.seconds)}</td>
          <td>${attempts.has(h.id) ? `<button class="ucat-link" data-action="open-attempt" data-id="${esc(h.id)}">View results</button>` : ""}</td></tr>`).join("")}
      </tbody></table></div>
      <button class="ucat-btn ucat-btn-quiet" data-action="clear-history">Clear history</button>`
      : `<div class="ucat-card"><p class="ucat-empty">No attempts yet. Finished attempts appear here with their results.</p><button class="ucat-btn ucat-btn-primary" data-action="to-setup">Start practising</button></div>`}
    </section>`;
  }

  // ------------------------------------------------------------- timer
  function startTicker() {
    if (!test || test.finished) return;
    tick = setInterval(() => {
      accrue();
      if (test.deadline) {
        const r = remaining();
        const tEl = el.querySelector("#ucatTimer");
        if (tEl) { tEl.textContent = mmss(r); tEl.classList.toggle("is-low", r <= 300); }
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
    (o.querySelector("[data-autofocus]") || o.querySelector(".is-current") || o.querySelector("button"))?.focus();
  }

  // ------------------------------------------------------------- actions
  function moveTo(i) {
    if (i < 0 || i >= test.items.length) return;
    accrue(); test.cur = i; test.seen[i] = true; persist(); render();
  }
  function goNext() {
    const k = nextIndex(1);
    if (k === -1) overlay(navigatorHtml()); else moveTo(k);
  }

  function onClick(e) {
    const b = e.target.closest("[data-action]");
    if (!b || !el.contains(b) || b.disabled) return;
    switch (b.dataset.action) {
      case "wiz-step": wiz.step = Number(b.dataset.step); render(); break;
      case "wiz-section":
        if (wiz.section !== b.dataset.section) { wiz.category = "all"; wiz.n = null; }
        wiz.section = b.dataset.section; wiz.step = 2; render(); break;
      case "wiz-cat": wiz.category = b.dataset.cat; wiz.n = null; wiz.step = 3; render(); break;
      case "wiz-timed": wiz.timed = b.dataset.timed === "1"; render(); break;
      case "wiz-n": wiz.n = Number(b.dataset.n); render(); break;
      case "wiz-start": startFromWizard(); break;
      case "to-setup": wiz.step = 1; test = null; go("setup"); break;
      case "history": go("history"); break;
      case "open-attempt": { const at = load(STORE_ATTEMPTS, []).find((x) => x.id === b.dataset.id); if (at) { shownAttempt = at; go("results"); } break; }
      case "retry-attempt": {
        const t = shownAttempt;
        const entries = t.items.map((_, i) => ({ ...itemOf(t, i), a: t.answers[i] })).filter((r) => result(r.q, r.a) !== "right").map((r) => ({ set: r.set, q: r.q }));
        startTest({ sectionId: t.section, mode: t.mode, category: "retry" }, buildFromPool(entries));
        break;
      }
      case "chart": chartMode = b.dataset.mode; render(); break;
      case "resume": resume(); break;
      case "discard": drop(STORE_ACTIVE); go("setup"); break;
      case "clear-history":
        if (b.dataset.confirm) { drop(STORE_HISTORY); drop(STORE_ATTEMPTS); drop(STORE_MISSED); go("history"); }
        else { b.textContent = "Tap again to clear all history"; b.dataset.confirm = "1"; }
        break;
      case "prev": { const k = nextIndex(-1); if (k !== -1) moveTo(k); break; }
      case "next": goNext(); break;
      case "check": test.checked[test.cur] = true; persist(); render(); break;
      case "flag": test.flagged[test.cur] = !test.flagged[test.cur]; persist(); render(); break;
      case "calc": calc.toggle(); break;
      case "navigator": overlay(navigatorHtml()); break;
      case "goto": test.filter = "all"; moveTo(Number(b.dataset.i)); break;
      case "review": {
        test.filter = b.dataset.kind;
        const k = test.items.findIndex((_, j) => matchesFilter(j));
        if (k >= 0) moveTo(k); else overlay(null);
        break;
      }
      case "filter-off": test.filter = "all"; persist(); render(); break;
      case "close-overlay": overlay(null); break;
      case "end-confirm": overlay(confirmHtml()); break;
      case "finish": finish(); break;
    }
  }

  function onChange(e) {
    if (e.target.matches('[data-action="wiz-retry"]')) { wiz.retry = e.target.checked; wiz.n = null; if (wiz.step < 2) wiz.step = 2; render(); return; }
    if (!test || test.finished || view !== "test") return;
    if (test.mode === "practice" && test.checked[test.cur]) return;
    const ms = /^ucat-ms-(\d)$/.exec(e.target.name);
    const q = item(test.cur).q;
    if (ms) {
      const k = Number(ms[1]);
      const a = Array.isArray(test.answers[test.cur]) ? test.answers[test.cur] : q.statements.map(() => null);
      a[k] = e.target.value === "Y";
      test.answers[test.cur] = a;
      persist();
      el.querySelectorAll(".ucat-ms-row")[k].querySelectorAll(".ucat-ms-btn").forEach((lab) => lab.classList.toggle("is-chosen", lab.querySelector("input").checked));
    } else if (e.target.name === "ucat-opt") {
      test.answers[test.cur] = Number(e.target.value);
      persist();
      el.querySelectorAll(".ucat-option").forEach((lab, k) => lab.classList.toggle("is-chosen", k === test.answers[test.cur]));
    } else return;
    const chk = el.querySelector('[data-action="check"]');
    if (chk) chk.disabled = !isAnswered(q, test.answers[test.cur]);
  }

  function onKey(e) {
    if (view !== "test" || !test || test.finished) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase(), code = e.code;
      const is = (ch) => k === ch || code === "Key" + ch.toUpperCase();
      if (is("n")) { e.preventDefault(); goNext(); }
      else if (is("p")) { e.preventDefault(); const j = nextIndex(-1); if (j !== -1) moveTo(j); }
      else if (is("f")) { e.preventDefault(); test.flagged[test.cur] = !test.flagged[test.cur]; persist(); render(); }
      else if (is("v")) { e.preventDefault(); overlay(navigatorHtml()); }
      else if (is("c") && hasCalc(test.section)) { e.preventDefault(); calc.toggle(); }
      return;
    }
    if (e.key === "Escape") overlay(null);
  }

  function resume() {
    const saved = load(STORE_ACTIVE, null);
    if (!saved || !saved.items || !sectionById(saved.section)) { drop(STORE_ACTIVE); go("setup"); return; }
    test = saved; test.lastTick = now();
    // Older saves (v1) lack these fields.
    test.seen = test.seen || test.items.map(() => true);
    test.spent = test.spent || test.items.map(() => 0);
    test.filter = test.filter || "all";
    test.category = test.category || "all";
    if (test.deadline && remaining() <= 0) { finish(); return; }
    go("test");
  }

  // ------------------------------------------------------------- mount
  /* options: { homeHref, homeLabel, brand } */
  function mount(target, options) {
    opts = options || {};
    el = target;
    el.classList.add("ucat-root");
    calc = root.UCATCalc.create();
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    document.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", () => { accrue(); persist(); });
    go("setup");
  }

  root.UCATApp = { mount, sections: SECTIONS };
})(window);
