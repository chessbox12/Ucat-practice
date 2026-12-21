/* UCAT Studio: readiness screen, question player and mock-exam engine.
 *
 * One player runs practice sessions (tutor / untimed / timed) and mocks.
 * Mocks have per-section phases (instructions -> questions -> optional rest
 * break) driven by stored deadlines, so a refresh or a closed tab never
 * gains time: on load, missed phases are replayed from the deadlines.
 */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon, M = A.marking, R = A.practiceRules;
  const L = "ABCDE";
  /* Per-tab id that survives a refresh (sessionStorage), so reloading never locks you out of your own session. */
  const TAB = (() => { try { let t = sessionStorage.getItem("ucatTab"); if (!t) { t = U.uid("tab"); sessionStorage.setItem("ucatTab", t); } return t; } catch (e) { return U.uid("tab"); } })();
  const LOCK_TTL = 6000;

  let P = null; // live player state: { s, tick, readOnly, save, stimScroll, lastPersist, warned }

  // ================================================================ mock phase engine
  function mockSection(s) { return s.sections[s.mock.sectionIndex]; }
  function finishSection(s, at) {
    const m = s.mock, k = m.sectionIndex;
    m.done[k] = { usedSec: Math.round(Math.max(0, at - m.phaseStartedAt) / 1000), endedAt: at };
    if (k === s.sections.length - 1) { m.phase = "done"; m.phaseDeadline = null; return; }
    const breakSec = s.breakSec || 0;
    if (breakSec > 0) { m.phase = "break"; m.phaseStartedAt = at; m.phaseDeadline = at + Math.round(breakSec / (s.sections.length - 1)) * 1000; return; }
    startInstructions(s, at, k + 1);
  }
  function startInstructions(s, at, k) {
    const m = s.mock; m.sectionIndex = k; m.phase = "instructions"; m.phaseStartedAt = at; m.phaseDeadline = at + s.sections[k].instructionSec * 1000;
  }
  function startQuestions(s, at) {
    const m = s.mock, sec = mockSection(s);
    m.phase = "questions"; m.phaseStartedAt = at; m.phaseDeadline = at + sec.seconds * 1000;
    s.cur = sec.start; s.responses[sec.start].seen = true;
  }
  /* Replays any phases whose deadlines have passed. Returns true if anything changed. */
  function catchUp(s, now) {
    if (s.kind !== "mock" || s.status !== "active") return false;
    let changed = false;
    for (let guard = 0; guard < 20 && s.mock.phase !== "done" && now >= s.mock.phaseDeadline; guard++) {
      const m = s.mock, at = m.phaseDeadline;
      if (m.phase === "instructions") startQuestions(s, at);
      else if (m.phase === "questions") { const k0 = m.sectionIndex; finishSection(s, at); m.expired = (m.expired || []).concat(k0); }
      else if (m.phase === "break") startInstructions(s, at, m.sectionIndex + 1);
      changed = true;
    }
    return changed;
  }
  function range(s) {
    if (s.kind === "mock") { const sec = mockSection(s); return [sec.start, sec.end]; }
    return [0, s.items.length];
  }
  function locked(s, i) {
    if (P && P.readOnly) return true;
    if (s.kind === "mock") { const [a, b] = range(s); return s.mock.phase !== "questions" || i < a || i >= b; }
    if (s.deadline && Date.now() >= s.deadline) return true;
    return s.mode === "tutor" && s.responses[i].checked;
  }

  // ================================================================ lock (one editing tab)
  const lockKey = (id) => "ucatLock:" + id;
  function lockOwner(id) { const l = A.ls.get(lockKey(id), null); return l && Date.now() - l.t < LOCK_TTL ? l.tab : null; }
  function takeLock(id) { try { A.ls.set(lockKey(id), { tab: TAB, t: Date.now() }); } catch (e) {} }
  function onStorage(e) {
    if (!P || !e.key) return;
    if (e.key === lockKey(P.s.id) && e.newValue) {
      const l = JSON.parse(e.newValue);
      if (l.tab !== TAB && !P.readOnly) { P.readOnly = true; renderPlayer(); }
    }
  }
  root.addEventListener("storage", onStorage);
  // Release our lock when the tab goes away, so another tab can take over at once.
  root.addEventListener("pagehide", () => { if (P && P.s && !P.readOnly) { const l = A.ls.get(lockKey(P.s.id), null); if (l && l.tab === TAB) A.ls.del(lockKey(P.s.id)); } });

  // ================================================================ persistence
  function setSaveState(st) {
    P.save = st;
    const el = A.root().querySelector("#ucatSave");
    if (!el) return;
    el.className = "ucat-save is-" + st;
    el.innerHTML = st === "saving" ? "Saving…" : st === "saved" ? ic("check") + " Saved" : st === "failed" ? `${ic("warn")} Save failed <button type="button" class="ucat-linkbtn" data-act="p-retry-save">Retry</button>` : "";
  }
  async function persist(quiet) {
    if (!P || P.readOnly || P.s.status !== "active") return;
    if (!quiet) setSaveState("saving");
    try { await A.db.saveSession(P.s); P.lastPersist = Date.now(); const hadFail = P.save === "failed" || A.ls.get("ucatPending:" + P.s.id, null); if (hadFail) A.ls.del("ucatPending:" + P.s.id); if (!quiet || P.save === "failed") setSaveState("saved"); }
    catch (ex) {
      if (ex.code === "locked") { reload(); return; }
      try { A.ls.set("ucatPending:" + P.s.id, Object.assign({}, P.s, { pendingAt: Date.now() })); } catch (e) {}
      setSaveState("failed");
    }
  }
  async function reload() { const s = await A.db.getSession(P.s.id); P.s = s; if (s.status === "submitted") A.go("/app/results/" + s.id, null, { replace: true }); else renderPlayer(); }

  /* A save that failed (offline backend, full storage) leaves a pending copy. On the next
     load, answers newer than the stored session are restored and saved again. */
  async function recoverPending(s) {
    const key = "ucatPending:" + s.id, pend = A.ls.get(key, null);
    if (!pend) return s;
    if (s.status !== "active" || pend.userId !== s.userId || !(pend.pendingAt > (s.lastActivity || 0))) { A.ls.del(key); return s; }
    s.responses = pend.responses; s.cur = pend.cur; if (pend.mock) s.mock = pend.mock;
    try { await A.db.saveSession(s); A.ls.del(key); setTimeout(() => UI.toast("Recovered answers that hadn't saved."), 0); } catch (e) {}
    return s;
  }

  // ================================================================ page
  A.pages.player = {
    title: (ctx) => (ctx.state.s ? ctx.state.s.title : "Session"),
    bare: true, noAutoFocus: true,
    async render(ctx) {
      let s = await A.db.getSession(ctx.params.id);
      if (s.status === "submitted") { setTimeout(() => A.go("/app/results/" + s.id, s.kind === "mock" ? { from: "mocks" } : null, { replace: true }), 0); return ""; }
      { const owner = lockOwner(s.id); if (!(owner && owner !== TAB)) s = await recoverPending(s); }
      if (s.kind === "mock" && catchUp(s, Date.now())) {
        if (s.mock.phase === "done") s = await A.db.submitSession(s.id, s);
        else await A.db.saveSession(s);
        if (s.status === "submitted") { setTimeout(() => A.go("/app/results/" + s.id, { from: "mocks" }, { replace: true }), 0); return ""; }
      }
      ctx.state.s = s;
      if (!P || P.s.id !== s.id) { if (A.calc) { A.calc.reset(); A.calc.close(); } P = { s, stimScroll: {}, save: "", warned: {} }; }
      else P.s = s;
      if (s.status === "abandoned") return shellBare(`<div class="ucat-page">${UI.empty("This session was discarded", "Discarded sessions can't be resumed or marked.", `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/overview")}">Back to overview</a>`)}</div>`);
      if (s.status === "active") { const owner = lockOwner(s.id); P.readOnly = !!owner && owner !== TAB; if (!P.readOnly) takeLock(s.id); }
      return playerHtml();
    },
    after() { afterRender(); startTick(); },
    leave() { stopTick(); if (P && !P.readOnly && P.s.status === "active") { accrue(); persist(true); } if (A.calc) A.calc.close(); },
    actions: {
      "p-begin": (b) => begin(b),
      "p-back": () => backToConfig(),
      "p-next": () => go(1),
      "p-prev": () => go(-1),
      "p-flag": () => toggleFlag(),
      "p-nav": () => navigator(),
      "p-calc": () => A.calc && A.calc.toggle(),
      "p-check": () => checkAnswer(),
      "p-bookmark": (b) => bookmark(b),
      "p-exit": () => exitDialog(),
      "p-finish": () => finishDialog(),
      "p-review": () => (P.s.kind === "mock" ? navigator() : finishDialog()),
      "p-keys": () => shortcutsDialog(),
      "p-retry-save": () => persist(),
      "p-takeover": () => takeOver(),
      "p-start-section": () => { const s = P.s; if (s.mock.phase !== "instructions" || P.readOnly) return; startQuestions(s, Date.now()); persist(true); renderPlayer(); },
      "p-end-break": () => { const s = P.s; if (s.mock.phase !== "break" || P.readOnly) return; startInstructions(s, Date.now(), s.mock.sectionIndex + 1); persist(true); renderPlayer(); },
    },
    key: onKey,
  };
  function shellBare(inner) { return `<div class="ucat-bare">${inner}</div>`; }

  // ================================================================ rendering
  function renderPlayer() {
    const el = A.root();
    const stim = el.querySelector(".ucat-p-stim-body");
    if (stim && stim.dataset.stim) P.stimScroll[stim.dataset.stim] = stim.scrollTop;
    A.view().innerHTML = playerHtml();
    // Gentle slide-in only when the question (or phase) changes, never on answer clicks.
    const key = P.s.cur + "|" + (P.s.mock ? P.s.mock.phase + P.s.mock.sectionIndex : "") + "|" + P.s.status;
    if (P.lastKey !== key) {
      const q = el.querySelector(".ucat-p-q"); if (q) q.classList.add("ucat-enter");
      const st = el.querySelector(".ucat-p-stim"); if (st && P.lastStim !== st.querySelector("[data-stim]").dataset.stim) st.classList.add("ucat-enter");
      P.lastStim = st ? st.querySelector("[data-stim]").dataset.stim : null;
    }
    P.lastKey = key;
    afterRender();
  }
  function afterRender() {
    const el = A.root();
    const stim = el.querySelector(".ucat-p-stim-body");
    if (stim && P.stimScroll[stim.dataset.stim] != null) stim.scrollTop = P.stimScroll[stim.dataset.stim];
    bindSplit(el);
    const f = el.querySelector("[data-pfocus]"); if (f) f.focus({ preventScroll: true });
    const opts = el.querySelector(".ucat-p-answers");
    if (opts) opts.addEventListener("change", onAnswer);
    if (A.calc) { if (!calcAllowed()) A.calc.close(); }
  }
  function calcAllowed() {
    const s = P && P.s; if (!s || s.status !== "active") return false;
    if (s.kind === "mock" && s.mock.phase !== "questions") return false;
    const sec = A.section(s.items[s.cur].section);
    return !!sec.calculator;
  }

  function playerHtml() {
    const s = P.s;
    if (s.status === "ready") return readinessHtml(s);
    if (s.kind === "mock" && s.mock.phase === "instructions") return instructionsHtml(s);
    if (s.kind === "mock" && s.mock.phase === "break") return breakHtml(s);
    const [a, b] = range(s);
    const i = s.cur, it = s.items[i], q = it.q, resp = s.responses[i];
    const n = b - a, pos = i - a + 1;
    const sec = A.section(it.section);
    const tutor = s.mode === "tutor", checked = tutor && resp.checked;
    const lockedNow = locked(s, i);
    const timer = timerInfo(s);
    const lastInRange = i === b - 1;
    const mockLabel = s.kind === "mock" ? ` <span class="ucat-muted">· Subtest ${s.mock.sectionIndex + 1} of ${s.sections.length}</span>` : "";
    return `<div class="ucat-player" data-mode="${s.mode}">
      <header class="ucat-p-head">
        <div class="ucat-p-title"><strong title="${esc(sec.name)}">${esc(sec.short || sec.name)}</strong>${mockLabel}<span class="ucat-p-count"><span class="ucat-sr">Question </span>${pos}<span aria-hidden="true">/</span><span class="ucat-sr"> of </span>${n}</span></div>
        <div class="ucat-p-tools">
          <span id="ucatSave" class="ucat-save is-${P.save}" role="status" aria-live="polite"></span>
          ${timer ? `<span class="ucat-p-timer ${timer.low ? "is-low" : ""}" id="ucatTimer" title="${timer.title}">${ic("clock")}<span class="ucat-sr">${timer.title}: </span><span id="ucatTimerVal">${timer.text}</span></span>` : ""}
          ${sec.calculator ? `<button type="button" class="ucat-iconbtn" data-act="p-calc" aria-label="Calculator" data-tip="Calculator (Alt+C)">${ic("calc")}</button>` : ""}
          <button type="button" class="ucat-iconbtn ${resp.flagged ? "is-flagged" : ""}" data-act="p-flag" aria-pressed="${resp.flagged}" aria-label="Flag for review" data-tip="Flag (Alt+F)" ${P.readOnly ? "disabled" : ""}>${ic("flag")}</button>
          <button type="button" class="ucat-iconbtn ucat-hide-sm" data-act="p-keys" aria-label="Keyboard shortcuts" data-tip="Shortcuts (?)">${ic("keyboard")}</button>
          <button type="button" class="ucat-iconbtn" data-act="p-exit" aria-label="Exit" data-tip="Save and exit">${ic("close")}</button>
        </div>
      </header>
      <div class="ucat-sr" aria-live="assertive" id="ucatAnnounce"></div>
      ${P.readOnly ? `<div class="ucat-banner is-warn" role="alert">${ic("warn")} This session is open in another tab, so it's read-only here. <button type="button" class="ucat-btn ucat-btn-sm" data-act="p-takeover">Continue in this tab</button></div>` : ""}
      ${P.save === "failed" ? "" : ""}
      <div class="ucat-p-split" style="--ucat-split:${A.ls.get("ucatSplit", 52)}%">
        <section class="ucat-p-stim" aria-label="Passage or data"><h2 class="ucat-stim-title">${esc(it.stim ? it.stim.title : "")}</h2><div class="ucat-p-stim-body ucat-stim-body" data-stim="${esc(it.stimulusId)}" tabindex="0">${it.stim ? it.stim.html : ""}</div></section>
        <div class="ucat-p-divider" role="separator" aria-orientation="vertical" aria-label="Resize panels" aria-valuemin="25" aria-valuemax="75" aria-valuenow="${A.ls.get("ucatSplit", 52)}" tabindex="0"></div>
        <section class="ucat-p-q" aria-labelledby="ucatPrompt">
          <h2 class="ucat-prompt" id="ucatPrompt" tabindex="-1" data-pfocus>${esc(q.prompt)}</h2>
          <div class="ucat-p-answers">${answerHtml(q, resp.answer, lockedNow, checked)}</div>
          ${tutor && !checked && !P.readOnly ? `<button type="button" class="ucat-btn ucat-btn-primary ucat-p-check" data-act="p-check" ${M.isComplete(q, resp.answer) ? "" : 'disabled aria-describedby="ucatCheckWhy"'}>Check answer</button>${M.isComplete(q, resp.answer) ? "" : `<p class="ucat-help" id="ucatCheckWhy">${q.format === "multi" ? "Answer all five statements to check." : "Choose an answer to check it."}</p>`}` : ""}
          ${checked ? feedbackHtml(q, resp.answer, it.qid) : ""}
        </section>
      </div>
      <footer class="ucat-p-foot">
        <button type="button" class="ucat-btn ucat-btn-ghost" data-act="p-finish">${s.kind === "mock" ? "End subtest" : "Finish"}</button>
        <span class="ucat-spacer"></span>
        <button type="button" class="ucat-btn" data-act="p-prev" ${i <= a ? "disabled" : ""} title="Previous (Alt+P)" aria-label="Previous">‹<span class="ucat-hide-sm"> Back</span></button>
        <button type="button" class="ucat-btn" data-act="p-nav" title="Navigator (Alt+V)" aria-label="Navigator">${ic("grid")}</button>
        <button type="button" class="ucat-btn ucat-btn-primary" data-act="${lastInRange ? "p-review" : "p-next"}" title="Next (Alt+N)">${lastInRange ? "Review" : "Next ›"}</button>
      </footer>
    </div>`;
  }

  function answerHtml(q, a, lockedNow, checked) {
    const dis = lockedNow ? "disabled" : "";
    if (q.format === "multi") {
      return `<table class="ucat-ms"><caption class="ucat-sr">Answer Yes or No for each statement</caption><thead><tr><th scope="col">Statement</th><th scope="col">Yes</th><th scope="col">No</th></tr></thead><tbody>
        ${q.statements.map((st, k) => { const v = a ? a[k] : null; const state = checked ? (v === q.answers[k] ? "is-good" : "is-bad") : "";
          return `<tr class="${state}"><th scope="row" id="ms-${k}">${esc(st)}</th>
          <td><label class="ucat-yn ${v === true ? "is-on" : ""}"><input type="radio" name="ms-${k}" value="Y" ${v === true ? "checked" : ""} ${dis} aria-labelledby="ms-${k} ms-y-${k}"><span id="ms-y-${k}">Yes</span></label></td>
          <td><label class="ucat-yn ${v === false ? "is-on" : ""}"><input type="radio" name="ms-${k}" value="N" ${v === false ? "checked" : ""} ${dis} aria-labelledby="ms-${k} ms-n-${k}"><span id="ms-n-${k}">No</span></label></td></tr>`; }).join("")}</tbody></table>`;
    }
    return `<fieldset class="ucat-opts"><legend class="ucat-sr">Answer options</legend>${q.options.map((o, k) => {
      let cls = "ucat-opt"; if (a === k) cls += " is-on";
      if (checked && k === q.answer) cls += " is-key"; if (checked && a === k && k !== q.answer) cls += " is-wrong";
      return `<label class="${cls}"><input type="radio" name="opt" value="${k}" ${a === k ? "checked" : ""} ${dis}><span class="ucat-opt-letter" aria-hidden="true">${L[k]}</span><span class="ucat-opt-text"><span class="ucat-sr">${L[k]}. </span>${esc(o)}</span></label>`;
    }).join("")}</fieldset>`;
  }

  function feedbackHtml(q, a, qid) {
    const m = M.mark(q, a);
    const yn = (v) => (v ? "Yes" : "No");
    const mine = q.format === "multi" ? a.map(yn).join(", ") : `${L[a]}. ${esc(q.options[a])}`;
    const key = q.format === "multi" ? q.answers.map(yn).join(", ") : `${L[q.answer]}. ${esc(q.options[q.answer])}`;
    return `<div class="ucat-feedback is-${m.outcome}" role="status" tabindex="-1" id="ucatFeedback">
      <p class="ucat-feedback-head">${UI.outcome(m.outcome)}${m.outcome === "partial" ? ` <span>${U.fmtMarks(m.marks)} of ${m.max} marks</span>` : ""}</p>
      <dl class="ucat-dl"><dt>Your answer</dt><dd>${mine}</dd><dt>Correct answer</dt><dd>${key}</dd></dl>
      <h3>Explanation</h3><p>${esc(q.explanation)}</p>
      ${q.method ? `<h3>Efficient method</h3><p>${esc(q.method)}</p>` : ""}${q.trap ? `<h3>Common trap</h3><p>${esc(q.trap)}</p>` : ""}
      <button type="button" class="ucat-btn ucat-btn-sm" data-act="p-bookmark" data-qid="${esc(qid)}" aria-pressed="false">${ic("bookmark")} Add to notebook</button>
    </div>`;
  }

  function timerInfo(s) {
    const now = Date.now();
    if (s.kind === "mock" && s.mock.phaseDeadline) { const left = (s.mock.phaseDeadline - now) / 1000; return { text: U.mmss(left), low: left <= A.examConfig.lowTimeSec, title: "Time remaining", left }; }
    if (s.deadline) { const left = (s.deadline - now) / 1000; const lowAt = Math.min(A.examConfig.lowTimeSec, (s.durationSec || 0) * 0.2); return { text: U.mmss(left), low: left <= lowAt, title: "Time remaining", left, lowAt }; }
    if (s.startedAt) return { text: U.mmss((now - s.startedAt) / 1000), low: false, title: "Time elapsed" };
    return null;
  }

  function readinessHtml(s) {
    const mode = R.modes[s.mode] || R.modes.timed;
    const secs = s.sections ? s.sections.map((x) => A.section(x.section).name) : [A.section(s.section).name];
    const mock = s.kind === "mock";
    return shellBare(`<div class="ucat-ready"><div class="ucat-card">
      <p class="ucat-eyebrow">${mock ? "Mock exam" : s.retryOf ? "Retry session" : "Practice session"}</p>
      <h1 data-pfocus tabindex="-1">${esc(s.title)}</h1>
      <dl class="ucat-dl">
        <dt>${secs.length > 1 ? "Subtests" : "Section"}</dt><dd>${esc(secs.join(", "))}</dd>
        <dt>Questions</dt><dd>${s.items.length}${s.config && s.config.adjusted ? ` <span class="ucat-muted">(passages kept whole)</span>` : ""}</dd>
        <dt>Mode</dt><dd>${mock ? "Exam conditions" : esc(mode.name)}</dd>
        <dt>Timing</dt><dd>${mock ? s.sections.map((x) => `${esc(A.section(x.section).short)} ${U.dur(x.seconds)}`).join(" · ") + (s.breakSec ? ` · ${U.dur(s.breakSec)} of rest breaks` : "") : s.mode === "timed" ? U.dur(s.durationSec) + " countdown" : "No countdown"}</dd>
      </dl>
      <ul class="ucat-ready-list">${mock ? `<li>${ic("clock")} The clock keeps running if you leave</li><li>${ic("flag")} No going back once a subtest ends</li>`
        : s.mode === "tutor" ? `<li>${ic("check")} Check each answer as you go</li>`
        : s.mode === "untimed" ? `<li>${ic("check")} Marked when you finish</li>`
        : `<li>${ic("clock")} The clock keeps running if you leave</li>`}
        <li>${ic("keyboard")} Press <kbd>?</kbd> for shortcuts</li></ul>
      <div class="ucat-form-actions"><button type="button" class="ucat-btn" data-act="p-back">${mock ? "Back to mocks" : "Back to configuration"}</button><button type="button" class="ucat-btn ucat-btn-primary" data-act="p-begin">Begin</button></div>
    </div></div>`);
  }

  function instructionsHtml(s) {
    const sec = mockSection(s), info = A.section(sec.section), t = timerInfo(s);
    const k = s.mock.sectionIndex, n = sec.end - sec.start;
    const expired = (s.mock.expired || []).includes(k - 1);
    return shellBare(`<div class="ucat-player ucat-instr">
      <header class="ucat-p-head"><div class="ucat-p-title"><strong>${esc(info.name)}</strong> <span class="ucat-muted">· Instructions · Subtest ${k + 1} of ${s.sections.length}</span></div>
        <div class="ucat-p-tools"><span class="ucat-p-timer ${t.low ? "is-low" : ""}"><span class="ucat-sr">Instruction time remaining: </span><span id="ucatTimerVal">${t.text}</span></span><button type="button" class="ucat-btn ucat-btn-sm" data-act="p-exit">Exit</button></div></header>
      <div class="ucat-instr-body"><div class="ucat-card">
        ${expired ? `<p class="ucat-note is-warn">${ic("clock")} Time expired on the previous subtest. Your answers there were saved.</p>` : ""}
        <h1 data-pfocus tabindex="-1">${esc(info.name)}</h1>
        <p>${plural(n, "question")} in ${U.dur(sec.seconds)}. ${info.calculator ? "An on-screen calculator is available (Alt+C)." : "There's no calculator in this subtest."}</p>
        <p>${esc(instructionText(sec.section))}</p>
        <p class="ucat-muted">${esc(info.marking)}</p>
        <p>The subtest starts automatically when the instruction time ends, or press Next to start now.</p>
        ${P.readOnly ? `<div class="ucat-banner is-warn">${ic("warn")} Open in another tab. <button type="button" class="ucat-btn ucat-btn-sm" data-act="p-takeover">Continue in this tab</button></div>` : ""}
      </div></div>
      <footer class="ucat-p-foot"><span class="ucat-spacer"></span><button type="button" class="ucat-btn ucat-btn-primary" data-act="p-start-section" ${P.readOnly ? "disabled" : ""}>Next ›</button></footer>
    </div>`);
  }
  function instructionText(id) {
    return {
      vr: "Read each passage and answer the questions using only the information given. For statements, choose True, False or Can't tell.",
      dm: "Each question stands alone. Some ask you to choose one answer; others ask Yes or No for each of five statements.",
      qr: "Each set of data is followed by questions. Use the information given and the calculator where helpful.",
      sj: "Rate each response or action for how appropriate or important it is in the scenario.",
    }[id];
  }
  function breakHtml(s) {
    const t = timerInfo(s);
    return shellBare(`<div class="ucat-player ucat-instr"><header class="ucat-p-head"><div class="ucat-p-title"><strong>Rest break</strong></div><div class="ucat-p-tools"><span class="ucat-p-timer"><span class="ucat-sr">Break time remaining: </span><span id="ucatTimerVal">${t.text}</span></span></div></header>
      <div class="ucat-instr-body"><div class="ucat-card"><h1 data-pfocus tabindex="-1">Rest break</h1><p>Your next subtest is ${esc(A.section(s.sections[s.mock.sectionIndex + 1].section).name)}. Its instructions start when the break ends.</p></div></div>
      <footer class="ucat-p-foot"><span class="ucat-spacer"></span><button type="button" class="ucat-btn ucat-btn-primary" data-act="p-end-break" ${P.readOnly ? "disabled" : ""}>End break now</button></footer></div>`);
  }

  // ================================================================ ticking
  function startTick() {
    stopTick();
    P.lastTick = Date.now(); P.lastPersist = Date.now();
    P.tick = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", onVis);
  }
  function stopTick() { if (P && P.tick) clearInterval(P.tick); if (P) P.tick = null; document.removeEventListener("visibilitychange", onVis); }
  function onVis() { if (!P) return; if (document.visibilityState === "hidden") { accrue(); persist(true); } else P.lastTick = Date.now(); }
  function accrue() {
    if (!P) return;
    const now = Date.now(), dt = (now - (P.lastTick || now)) / 1000; P.lastTick = now;
    const s = P.s;
    if (P.readOnly || s.status !== "active" || document.visibilityState === "hidden") return;
    if (s.kind === "mock" && s.mock.phase !== "questions") return;
    if (s.mode === "tutor" && s.responses[s.cur].checked) return;
    if (dt > 0 && dt < 30) s.responses[s.cur].activeSeconds = Math.round((s.responses[s.cur].activeSeconds + dt) * 10) / 10;
  }
  function tick() {
    const s = P.s;
    if (s.status !== "active") return;
    accrue();
    if (!P.readOnly) takeLock(s.id);
    const now = Date.now();
    // Phase changes / expiry
    if (s.kind === "mock") {
      if (now >= s.mock.phaseDeadline && !P.readOnly) {
        const was = s.mock.phase;
        catchUp(s, now);
        if (s.mock.phase === "done") {
          stopTick();
          A.db.submitSession(s.id, s).then((done) => { P.s = done; A.ls.del(lockKey(s.id)); timeUpDialog(true, () => A.go("/app/results/" + done.id, { from: "mocks" })); })
            .catch((ex) => { setSaveState("failed"); UI.toast("Couldn't submit: " + ex.message); startTick(); });
          return;
        }
        persist(true); renderPlayer();
        if (was === "questions") { announce("Time expired."); timeUpDialog(false); }
        return;
      }
    } else if (s.deadline && now >= s.deadline && !P.expiring) { expirePractice(); return; }
    // Timer text + low-time warnings (announced once, not every second)
    const t = timerInfo(s);
    const v = A.root().querySelector("#ucatTimerVal");
    if (t && v) {
      v.textContent = t.text;
      const box = A.root().querySelector("#ucatTimer"); if (box) box.classList.toggle("is-low", !!t.low);
      if (t.left != null) {
        const key = (s.kind === "mock" ? s.mock.sectionIndex + s.mock.phase : "") + "|";
        if (t.left <= 300 && t.left > 60 && !P.warned[key + 5] && (s.kind === "mock" ? s.mock.phase === "questions" && mockSection(s).seconds > 600 : (s.durationSec || 0) > 600)) { P.warned[key + 5] = 1; announce("5 minutes remaining."); }
        if (t.left <= 60 && !P.warned[key + 1] && (s.kind !== "mock" || s.mock.phase === "questions")) { P.warned[key + 1] = 1; announce("1 minute remaining."); }
      }
    }
    if (now - P.lastPersist > 5000) persist(true);
  }
  function announce(text) { const a = A.root().querySelector("#ucatAnnounce"); if (a) { a.textContent = ""; setTimeout(() => { a.textContent = text; }, 50); } }

  async function expirePractice() {
    P.expiring = true; stopTick();
    const s = P.s;
    try {
      const done = await A.db.submitSession(s.id, s);
      P.s = done;
      timeUpDialog(true, () => A.go("/app/results/" + done.id));
    } catch (ex) { P.expiring = false; setSaveState("failed"); UI.toast("Time is up, but submitting failed: " + ex.message + ". Your answers are kept; retrying…"); setTimeout(expirePractice, 3000); }
  }
  function timeUpDialog(final, after0) {
    // Only move on if the student is still on this session (the auto-close timer outlives navigation).
    const here = location.hash.split("?")[0];
    const after = after0 && (() => { if (location.hash.split("?")[0] === here) after0(); });
    const d = UI.dialog(`<h2 id="ucatDlgTitle">${ic("clock")} Time is up</h2><p>${final ? "Your answers have been submitted." : "This subtest has ended and your answers were saved. The next part has started."}</p>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn ucat-btn-primary" data-dlg="close" data-autofocus>${final ? "See results" : "Continue"}</button></div>`, { alert: true, onClose: () => { if (after) after(); } });
    if (final && after) setTimeout(() => d.close(), 4000);
  }

  // ================================================================ actions
  async function begin(btn) {
    if (btn.disabled) return;
    A.busy(btn, true, "Starting…");
    try {
      const s = await A.db.beginSession(P.s.id); // idempotent: repeated clicks reuse the same deadline
      P.s = s; takeLock(s.id); renderPlayer(); startTick();
    } catch (ex) { A.busy(btn, false); UI.toast("Couldn't start: " + ex.message); }
  }
  async function backToConfig() {
    const s = P.s;
    if (s.status === "ready") await A.db.abandonSession(s.id).catch(() => {});
    if (s.kind === "mock") A.go("/app/mocks");
    else if (s.config && s.config.builder) A.go("/app/practice", s.config.builder);
    else A.go("/app/practice", { section: s.section });
  }
  function go(dir) {
    const s = P.s; if (s.status !== "active") return;
    if (s.kind === "mock" && s.mock.phase !== "questions") return;
    const [a, b] = range(s), j = s.cur + dir;
    if (j < a) return;
    if (j >= b) { if (s.kind === "mock") navigator(); else finishDialog(); return; }
    moveTo(j);
  }
  function moveTo(j) {
    const s = P.s; accrue();
    s.cur = j; s.responses[j].seen = true;
    persist(true); renderPlayer();
  }
  function toggleFlag() {
    const s = P.s; if (P.readOnly || s.status !== "active") return;
    if (s.kind === "mock" && s.mock.phase !== "questions") return;
    const r = s.responses[s.cur]; r.flagged = !r.flagged;
    renderPlayer(); persist();
  }
  function onAnswer(e) {
    const s = P.s, i = s.cur;
    if (locked(s, i)) return;
    const q = s.items[i].q, r = s.responses[i];
    const ms = /^ms-(\d+)$/.exec(e.target.name);
    if (ms) { const k = +ms[1]; const a = Array.isArray(r.answer) ? r.answer.slice() : q.statements.map(() => null); a[k] = e.target.value === "Y"; r.answer = a; }
    else if (e.target.name === "opt") r.answer = Number(e.target.value);
    else return;
    r.changedAt = Date.now();
    // Update visuals in place (keeps focus on the radio)
    const el = A.root();
    if (ms) el.querySelectorAll(`[name="${e.target.name}"]`).forEach((x) => x.closest(".ucat-yn").classList.toggle("is-on", x.checked));
    else el.querySelectorAll(".ucat-opt").forEach((lab) => lab.classList.toggle("is-on", lab.querySelector("input").checked));
    const chk = el.querySelector("[data-act=p-check]");
    if (chk) { const ok = M.isComplete(q, r.answer); chk.disabled = !ok; const why = el.querySelector("#ucatCheckWhy"); if (why) why.hidden = ok; if (ok) chk.removeAttribute("aria-describedby"); }
    persist();
  }
  function selectLetter(k) {
    const s = P.s, i = s.cur, q = s.items[i].q;
    if (q.format === "multi" || locked(s, i) || k >= q.options.length) return;
    const input = A.root().querySelector(`.ucat-opt input[value="${k}"]`);
    if (input) { input.checked = true; input.dispatchEvent(new Event("change", { bubbles: true })); input.focus(); }
  }
  function checkAnswer() {
    const s = P.s, r = s.responses[s.cur], q = s.items[s.cur].q;
    if (s.mode !== "tutor" || r.checked || !M.isComplete(q, r.answer) || P.readOnly) return;
    accrue(); r.checked = true; r.checkedAt = Date.now();
    renderPlayer(); persist();
    const fb = A.root().querySelector("#ucatFeedback"); if (fb) fb.focus();
  }
  async function bookmark(b) {
    const on = b.getAttribute("aria-pressed") !== "true";
    await A.db.setBookmark(b.dataset.qid, on);
    b.setAttribute("aria-pressed", String(on)); b.innerHTML = ic("bookmark") + (on ? " In your notebook" : " Add to notebook");
    UI.toast(on ? "Added to your notebook." : "Removed from your notebook.");
  }
  async function takeOver() {
    const s = await A.db.getSession(P.s.id);
    P.s = s; P.readOnly = false; takeLock(s.id);
    if (s.status === "submitted") { A.go("/app/results/" + s.id); return; }
    renderPlayer(); startTick(); UI.toast("You're now working in this tab.");
  }

  function counts() {
    const s = P.s, [a, b] = range(s); let answered = 0, flagged = 0;
    for (let i = a; i < b; i++) { if (M.isComplete(s.items[i].q, s.responses[i].answer)) answered++; if (s.responses[i].flagged) flagged++; }
    return { answered, unanswered: b - a - answered, flagged, total: b - a };
  }

  function navigator(filter) {
    const s = P.s; if (s.status !== "active") return;
    if (s.kind === "mock" && s.mock.phase !== "questions") return;
    const [a, b] = range(s);
    filter = filter || "all";
    const c = counts();
    const items = [];
    for (let i = a; i < b; i++) {
      const r = s.responses[i], done = M.isComplete(s.items[i].q, r.answer);
      if (filter === "unanswered" && done) continue;
      if (filter === "flagged" && !r.flagged) continue;
      const status = done ? "answered" : r.seen ? "incomplete" : "unseen";
      items.push(`<button type="button" class="ucat-nav-cell is-${status} ${r.flagged ? "is-flagged" : ""} ${i === s.cur ? "is-current" : ""}" data-dlg="goto" data-i="${i}" ${i === s.cur ? 'aria-current="true"' : ""} aria-label="Question ${i - a + 1}: ${done ? "answered" : r.seen ? "unanswered" : "unseen"}${r.flagged ? ", flagged" : ""}">${i - a + 1}${r.flagged ? ic("flag", "ucat-nav-flagi") : ""}</button>`);
    }
    const mock = s.kind === "mock";
    const d = UI.dialog(`<div class="ucat-nav-head"><h2 id="ucatDlgTitle">${mock ? "Review screen" : "Navigator"}</h2><button type="button" class="ucat-iconbtn" data-dlg="close" aria-label="Close navigator">${ic("close")}</button></div>
      <p class="ucat-muted">${c.answered} answered · ${c.unanswered} unanswered · ${c.flagged} flagged</p>
      <div class="ucat-seg ucat-seg-sm" role="group" aria-label="Show">${[["all", mock ? "Review all" : "All"], ["unanswered", mock ? "Review incomplete" : "Unanswered"], ["flagged", mock ? "Review flagged" : "Flagged"]].map(([v, l]) => `<button type="button" data-dlg="filter" data-f="${v}" aria-pressed="${filter === v}" class="${filter === v ? "is-on" : ""}">${l}</button>`).join("")}</div>
      <div class="ucat-nav-grid">${items.join("") || `<p class="ucat-muted">No ${filter} questions.</p>`}</div>
      <p class="ucat-legend"><span class="ucat-nav-cell is-answered is-mini"></span>Answered <span class="ucat-nav-cell is-incomplete is-mini"></span>Unanswered <span class="ucat-nav-cell is-unseen is-mini"></span>Unseen <span class="ucat-nav-cell is-mini is-current"></span>Current ${ic("flag")} Flagged</p>
      <div class="ucat-dlg-actions">${mock ? '<button type="button" class="ucat-btn ucat-btn-danger" data-dlg="end">End review</button>' : '<button type="button" class="ucat-btn" data-dlg="finish">Finish session</button>'}</div>`,
    { side: true, onAction: (act, btn, dlg) => {
      if (act === "goto") { const i = Number(btn.dataset.i); dlg.close(); moveTo(i); }
      if (act === "filter") { dlg.close(); navigator(btn.dataset.f); }
      if (act === "finish") { dlg.close(); finishDialog(); }
      if (act === "end") { dlg.close(); finishDialog(); }
    } });
    return d;
  }

  function finishDialog() {
    const s = P.s; if (s.status !== "active" || P.readOnly) return;
    if (s.kind === "mock" && s.mock.phase !== "questions") return;
    const c = counts(), mock = s.kind === "mock";
    const last = mock && s.mock.sectionIndex === s.sections.length - 1;
    UI.dialog(`<h2 id="ucatDlgTitle">${mock ? `End ${esc(A.section(mockSection(s).section).name)}?` : "Finish this session?"}</h2>
      <ul class="ucat-finish-counts"><li><strong>${c.answered}</strong> answered</li><li><strong>${c.unanswered}</strong> unanswered</li><li><strong>${c.flagged}</strong> flagged</li></ul>
      <p>${mock ? (last ? "This is the last subtest. Ending it submits the mock for marking." : "You can't come back to this subtest once it ends. The next subtest's instructions start straight away.") : "Submitting locks your answers and marks the session."}${c.unanswered ? " There's no penalty for guessing, so it's worth answering every question." : ""}</p>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close" data-autofocus>Return to questions</button>
        ${c.unanswered ? '<button type="button" class="ucat-btn" data-dlg="unanswered">Review unanswered</button>' : ""}
        <button type="button" class="ucat-btn ucat-btn-primary" data-dlg="submit">${mock ? (last ? "End and submit mock" : "End subtest") : "Submit session"}</button></div>`,
    { alert: true, onAction: (act, btn, dlg) => {
      if (act === "unanswered") { const [a, b] = range(s); for (let i = a; i < b; i++) if (!M.isComplete(s.items[i].q, s.responses[i].answer)) { dlg.close(); moveTo(i); return; } }
      if (act === "submit") { if (btn.disabled) return; btn.disabled = true; dlg.close(); if (mock) endSection(); else submit(); }
    } });
  }

  function endSection() {
    const s = P.s; accrue();
    finishSection(s, Date.now());
    if (s.mock.phase === "done") { submit(true); return; }
    persist(true); renderPlayer();
  }

  async function submit(isMock) {
    const s = P.s; stopTick(); accrue();
    try {
      const done = await A.db.submitSession(s.id, s); // idempotent
      P.s = done; A.ls.del("ucatPending:" + s.id); A.ls.del(lockKey(s.id));
      A.go("/app/results/" + done.id, isMock || done.kind === "mock" ? { from: "mocks" } : null);
    } catch (ex) {
      startTick();
      UI.dialog(`<h2 id="ucatDlgTitle">Couldn't submit</h2><p>${esc(ex.message)}</p><p>Your answers are still here. Nothing has been marked yet.</p><div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close">Back to questions</button><button type="button" class="ucat-btn ucat-btn-primary" data-dlg="retry">Try again</button></div>`, { onAction: (a, b, d) => { if (a === "retry") { d.close(); submit(isMock); } } });
    }
  }

  function exitDialog() {
    const s = P.s;
    const timed = s.status === "active" && (s.kind === "mock" || (s.mode === "timed" && s.deadline));
    if (s.status !== "active") { A.go("/app/overview"); return; }
    UI.dialog(`<h2 id="ucatDlgTitle">Leave this ${s.kind === "mock" ? "mock" : "session"}?</h2>
      <p>${timed ? "The countdown keeps running while you're away. You can resume from Overview, but time that passes still counts." : "Your answers, flags and place are saved. Resume any time from Overview."}</p>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close" data-autofocus>Keep practising</button><button type="button" class="ucat-btn ucat-btn-primary" data-dlg="leave">${timed ? "Leave with timer running" : "Save and leave"}</button></div>`,
    { onAction: async (a, b, d) => { if (a === "leave") { d.close(); accrue(); await persist(true); A.go("/app/overview"); } } });
  }

  function shortcutsDialog() {
    UI.dialog(`<h2 id="ucatDlgTitle">Keyboard shortcuts</h2><h3>Official UCAT shortcuts</h3>
      <dl class="ucat-dl ucat-keys-dl">${A.examConfig.shortcuts.map((x) => `<dt><kbd>${esc(x.keys)}</kbd></dt><dd>${esc(x.action)}</dd>`).join("")}</dl>
      <h3>UCAT Mentor extras</h3><dl class="ucat-dl ucat-keys-dl"><dt><kbd>?</kbd></dt><dd>Show this list</dd><dt><kbd>Esc</kbd></dt><dd>Close a dialog</dd></dl>
      <p class="ucat-muted">Shortcuts pause while the calculator is open or you're typing.</p>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn ucat-btn-primary" data-dlg="close">Close</button></div>`);
  }

  function onKey(e) {
    if (!P || UI.openDialogs()) return;
    if (e.target.closest && e.target.closest("input[type=text],input:not([type]),textarea,select,.ucat-calc")) return;
    const s = P.s;
    const k = (e.key || "").toLowerCase(), is = (ch) => k === ch || e.code === "Key" + ch.toUpperCase();
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (s.status === "ready") return;
      if (s.kind === "mock" && s.mock.phase === "instructions" && is("n")) { e.preventDefault(); A.current().page.actions["p-start-section"](); return; }
      if (is("n")) { e.preventDefault(); go(1); }
      else if (is("p")) { e.preventDefault(); go(-1); }
      else if (is("f")) { e.preventDefault(); toggleFlag(); }
      else if (is("v")) { e.preventDefault(); navigator(); }
      else if (is("c") && calcAllowed()) { e.preventDefault(); A.calc.toggle(); }
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === "?") { e.preventDefault(); shortcutsDialog(); return; }
    if (A.calc && A.calc.isOpen()) return;
    if (s.status === "active" && /^[a-e]$/.test(k) && (s.kind !== "mock" || s.mock.phase === "questions")) { selectLetter(L.toLowerCase().indexOf(k)); }
  }

  // ================================================================ resizable split
  function bindSplit(el) {
    const div = el.querySelector(".ucat-p-divider"), wrap = el.querySelector(".ucat-p-split");
    if (!div) return;
    const set = (pct) => { pct = Math.max(25, Math.min(75, Math.round(pct))); const w = wrap.getBoundingClientRect().width; if (w * pct / 100 < 260 || w * (100 - pct) / 100 < 260) return; wrap.style.setProperty("--ucat-split", pct + "%"); div.setAttribute("aria-valuenow", pct); A.ls.set("ucatSplit", pct); };
    div.addEventListener("pointerdown", (e) => {
      div.setPointerCapture(e.pointerId);
      const move = (ev) => { const r = wrap.getBoundingClientRect(); set(((ev.clientX - r.left) / r.width) * 100); };
      const up = () => { div.removeEventListener("pointermove", move); div.removeEventListener("pointerup", up); };
      div.addEventListener("pointermove", move); div.addEventListener("pointerup", up);
    });
    div.addEventListener("keydown", (e) => { const v = Number(div.getAttribute("aria-valuenow")); if (e.key === "ArrowLeft") { e.preventDefault(); set(v - 5); } if (e.key === "ArrowRight") { e.preventDefault(); set(v + 5); } });
  }

  A.player = { catchUp, TAB, answerHtml, feedbackHtml };
})(window);
