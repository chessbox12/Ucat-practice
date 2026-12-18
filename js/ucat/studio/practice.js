/* UCAT Studio: practice builder, results and question review. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon, M = A.marking, R = A.practiceRules;

  // ================================================================ shared analytics helpers
  /* Latest outcome and first-attempt stats per question from submitted records. */
  A.questionStats = (records) => {
    const by = {};
    records.forEach((r) => {
      const s = by[r.qid] || (by[r.qid] = { attempts: 0, first: null, latest: null, latestAt: 0 });
      s.attempts++;
      if (r.first) s.first = r.outcome;
      if (r.at >= s.latestAt) { s.latest = r.outcome; s.latestAt = r.at; s.latestSession = r.sessionId; }
    });
    return by;
  };
  A.sectionsWithContent = () => A.examConfig.sections.filter((s) => A.published(s.id).length);

  // ================================================================ builder
  /* Builder state lives in the query string so Back restores it.
   * section, types (comma list), pool, diff (comma list or ""), len, custom, mode, mins, secs, recent, shuffle */
  function defaults(section) {
    return { section, types: (A.types[section] || []).map((t) => t.id).join(","), pool: "all", diff: "", len: "20", custom: "", mode: "timed", mins: "", secs: "", recent: "", shuffle: "1" };
  }
  function builderState(ctx) {
    const q = ctx.query;
    const section = A.section(q.section) ? q.section : ctx.prefs.lastSection || "vr";
    const base = Object.assign(defaults(section), q.section ? {} : ctx.prefs.lastPractice[section] || {});
    const st = Object.assign(base, Object.fromEntries(Object.entries(q).filter(([k]) => k in base)));
    st.section = section;
    return st;
  }

  /* Eligible questions for a builder state (before applying the length). */
  function eligible(st, data) {
    const types = st.types ? st.types.split(",").filter(Boolean) : [];
    const diffs = st.diff ? st.diff.split(",").filter(Boolean) : [];
    return A.published(st.section).filter((q) =>
      types.includes(q.type) &&
      (!diffs.length || diffs.includes(q.difficulty)) &&
      poolOk(st.pool, q, data) &&
      !(st.recent && data.recent.has(q.id)));
  }
  function poolOk(pool, q, data) {
    const s = data.qstats[q.id];
    if (pool === "unattempted") return !s;
    if (pool === "incorrect") return !!s && s.latest !== "correct";
    if (pool === "bookmarked") return !!data.bookmarks[q.id];
    return true;
  }
  function groupsOf(qs) {
    const map = new Map();
    qs.forEach((q) => { if (!map.has(q.stimulusId)) map.set(q.stimulusId, []); map.get(q.stimulusId).push(q); });
    return Array.from(map.values()).map((g) => g.sort((a, b) => a.pos - b.pos));
  }
  /* Picks whole groups. Returns {ids, actual, requested, adjusted, available}. */
  A.selectGroups = (qs, n, shuffle, seed) => {
    let groups = groupsOf(qs);
    const available = qs.length;
    if (shuffle) groups = U.shuffle(groups, U.rng(seed));
    const chosen = []; let total = 0;
    groups.forEach((g) => { if (total + g.length <= n) { chosen.push(g); total += g.length; } });
    if (!chosen.length && groups.length) { const g = groups.slice().sort((a, b) => a.length - b.length)[0]; chosen.push(g); total = g.length; }
    return { ids: chosen.flat().map((q) => q.id), actual: total, requested: n, adjusted: total !== n && available >= n, available, groups: chosen.length };
  };
  function requested(st) { return st.len === "custom" ? parseInt(st.custom, 10) : parseInt(st.len, 10); }
  function validCustom(st) {
    if (st.len !== "custom") return null;
    if (!/^\d+$/.test(String(st.custom).trim())) return "Enter a whole number of questions.";
    const n = parseInt(st.custom, 10);
    if (n < 1) return "Choose at least 1 question.";
    if (n > R.maxCustom) return `Choose at most ${R.maxCustom} questions.`;
    return null;
  }
  function durationSec(st, actual, accId) {
    if (st.mode !== "timed") return null;
    if (st.mins !== "" || st.secs !== "") return (parseInt(st.mins || "0", 10) || 0) * 60 + (parseInt(st.secs || "0", 10) || 0);
    return Math.round(actual * A.secPerQ(st.section, accId));
  }
  function durationError(st) {
    if (st.mode !== "timed" || (st.mins === "" && st.secs === "")) return null;
    const ok = (v) => v === "" || /^\d+$/.test(String(v).trim());
    if (!ok(st.mins) || !ok(st.secs)) return "Use whole minutes and seconds.";
    if (parseInt(st.secs || "0", 10) > 59) return "Seconds must be 0 to 59.";
    const total = (parseInt(st.mins || "0", 10) || 0) * 60 + (parseInt(st.secs || "0", 10) || 0);
    if (total < R.minDurationSec) return `Choose at least ${R.minDurationSec} seconds.`;
    if (total > R.maxDurationSec) return "Choose 3 hours or less.";
    return null;
  }

  async function builderData() {
    const [records, bookmarks, recent] = await Promise.all([A.db.records(), A.db.bookmarks(), A.db.seenRecently(R.recentDays)]);
    return { records, bookmarks, recent, qstats: A.questionStats(records) };
  }

  function computeBuilder(ctx) {
    const st = builderState(ctx), data = ctx.state.data;
    const sec = A.section(st.section);
    const types = A.types[st.section] || [];
    const selTypes = st.types ? st.types.split(",").filter(Boolean) : [];
    const diffs = st.diff ? st.diff.split(",").filter(Boolean) : [];
    // Per-type counts use every filter except the type selection itself.
    const all = A.published(st.section);
    const passes = (q) => (!diffs.length || diffs.includes(q.difficulty)) && poolOk(st.pool, q, data) && !(st.recent && data.recent.has(q.id));
    const rows = types.map((t) => {
      const ofType = all.filter((q) => q.type === t.id);
      const answered = ofType.filter((q) => data.qstats[q.id]);
      const firsts = answered.filter((q) => data.qstats[q.id].first != null);
      const firstOk = firsts.filter((q) => data.qstats[q.id].first === "correct").length;
      return { t, available: ofType.filter(passes).length, answered: answered.length, acc: firsts.length ? U.pct(firstOk, firsts.length) : null, n: firsts.length };
    });
    const qs = eligible(st, data);
    const qsNoRecent = st.recent ? eligible(Object.assign({}, st, { recent: "" }), data) : qs;
    const n = requested(st);
    const lenErr = validCustom(st);
    const sel = !lenErr && n ? A.selectGroups(qs, n, st.shuffle === "1", ctx.state.seed) : null;
    const durErr = durationError(st);
    const dur = sel ? durationSec(st, sel.actual, ctx.prefs.accommodation) : null;
    let blocker = null;
    if (!all.length) blocker = `${sec.name} has no sample questions yet.`;
    else if (!selTypes.length) blocker = "Choose at least one question type.";
    else if (lenErr) blocker = lenErr;
    else if (durErr) blocker = durErr;
    else if (!qs.length) blocker = st.recent && qsNoRecent.length ? "Every matching question was seen in the last 7 days." : "No questions match these filters.";
    else if (sel && sel.available < n) blocker = "short";
    return { st, sec, rows, qs, sel, n, dur, blocker, lenErr, durErr, qsNoRecent, selTypes, diffs };
  }

  A.pages.practice = {
    title: "Practice",
    crumbs: null,
    async render(ctx) {
      ctx.state.data = await builderData();
      ctx.state.seed = ctx.state.seed || (Date.now() >>> 0);
      return builderHtml(ctx);
    },
    after(root, ctx) { bindBuilder(root, ctx); },
    actions: {
      "b-section": (b) => A.go("/app/practice", { section: b.dataset.section }),
      "b-all": (b, e, ctx) => updateBuilder(ctx, { types: (A.types[builderState(ctx).section] || []).map((t) => t.id).join(",") }),
      "b-clear": (b, e, ctx) => updateBuilder(ctx, { types: "" }),
      "b-use-available": (b, e, ctx) => { const c = computeBuilder(ctx); updateBuilder(ctx, { len: "custom", custom: String(c.sel.available) }); },
      "b-drop-recent": (b, e, ctx) => updateBuilder(ctx, { recent: "" }),
      "b-suggested": (b, e, ctx) => updateBuilder(ctx, { mins: "", secs: "" }),
      "b-reset": (b, e, ctx) => { const st = builderState(ctx); history.replaceState(null, "", A.href("/app/practice", Object.assign(defaults(st.section), { types: (A.types[st.section] || []).map((t) => t.id).join(",") }))); refreshBuilder(ctx, true); UI.toast("Settings reset for " + A.section(st.section).name + "."); },
      "b-start": (b, e, ctx) => startFromBuilder(b, ctx),
    },
  };
  function updateBuilder(ctx, patch) {
    const st = Object.assign(builderState(ctx), patch);
    history.replaceState(null, "", A.href("/app/practice", st));
    refreshBuilder(ctx);
  }
  function refreshBuilder(ctx, full) {
    const r = A.current();
    r.ctx.query = Object.fromEntries(new URLSearchParams(location.hash.split("?")[1] || ""));
    const main = A.root().querySelector(".ucat-builder");
    if (!main) return;
    const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null;
    main.outerHTML = builderHtml(r.ctx, true);
    bindBuilder(A.root(), r.ctx);
    if (focusKey) { const f = A.root().querySelector(`[data-fk="${focusKey}"]`); if (f) f.focus(); }
  }

  function builderHtml(ctx) {
    const c = computeBuilder(ctx), st = c.st;
    const sections = A.examConfig.sections;
    const pools = [["all", "All eligible questions"], ["unattempted", "Unattempted"], ["incorrect", "Previously incorrect"], ["bookmarked", "Bookmarked"]];
    const typeNames = c.selTypes.map((t) => A.typeName(st.section, t));
    const short = c.blocker === "short";
    const canStart = !c.blocker || (short && false);
    const accName = A.accommodation(ctx.prefs.accommodation).name;
    const per = A.secPerQ(st.section, ctx.prefs.accommodation);
    return `<div class="ucat-page ucat-builder">
      <div class="ucat-seg ucat-section-tabs" role="tablist" aria-label="Section">${sections.map((s) => `<button type="button" role="tab" aria-selected="${s.id === st.section}" class="${s.id === st.section ? "is-on" : ""}" data-act="b-section" data-section="${s.id}" data-fk="sec-${s.id}">${ic(s.id)}<span>${esc(s.short)}</span><span class="ucat-sr"> ${esc(s.name)}</span></button>`).join("")}</div>
      <div class="ucat-builder-grid">
        <form class="ucat-builder-form" novalidate onsubmit="return false">
          <section class="ucat-card" aria-labelledby="bt-h">
            <div class="ucat-card-head"><h2 id="bt-h">Question types</h2><div class="ucat-row"><button type="button" class="ucat-btn ucat-btn-sm" data-act="b-all" data-fk="b-all">Select all</button><button type="button" class="ucat-btn ucat-btn-sm" data-act="b-clear" data-fk="b-clear">Clear selection</button></div></div>
            ${c.rows.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col"><span class="ucat-sr">Selected</span></th><th scope="col">Question type</th><th scope="col">Available</th><th scope="col">Answered before</th><th scope="col">First-attempt accuracy ${UI.tip("Share of these questions you got fully right the first time you submitted them. Retries are not counted.")}</th></tr></thead><tbody>
              ${c.rows.map((r) => `<tr><td><input type="checkbox" id="bt-${r.t.id}" name="types" value="${r.t.id}" ${c.selTypes.includes(r.t.id) ? "checked" : ""} data-fk="t-${r.t.id}"></td><th scope="row"><label for="bt-${r.t.id}">${esc(r.t.name)}</label></th><td>${r.available}</td><td>${r.answered}</td><td>${r.acc == null ? '<span class="ucat-muted">No data yet</span>' : `${r.acc}% <span class="ucat-muted">(${r.n})</span>`}</td></tr>`).join("")}
            </tbody></table></div>` : UI.empty("No question types", "This section has no sample questions yet.")}
            ${!c.selTypes.length && c.rows.length ? `<p class="ucat-err">${ic("warn")} Choose at least one question type.</p>` : ""}
          </section>
          <section class="ucat-card"><fieldset class="ucat-fieldset"><legend><h2>Question pool</h2></legend>
            <div class="ucat-radio-row">${pools.map(([v, l]) => `<label class="ucat-pill"><input type="radio" name="pool" value="${v}" ${st.pool === v ? "checked" : ""} data-fk="pool-${v}"><span>${l}</span></label>`).join("")}</div>
            <p class="ucat-help">${st.pool === "incorrect" ? esc("Previously incorrect: " + R.previouslyIncorrect) : st.pool === "unattempted" ? "Questions you've never submitted an answer for." : st.pool === "bookmarked" ? "Questions you've bookmarked in review." : "Every published question of the selected types."}</p></fieldset></section>
          <section class="ucat-card"><fieldset class="ucat-fieldset"><legend><h2>Difficulty</h2></legend>
            <div class="ucat-radio-row"><label class="ucat-pill"><input type="checkbox" name="diffAll" ${!c.diffs.length ? "checked" : ""} data-fk="d-all"><span>All</span></label>${A.difficulties.map((d) => `<label class="ucat-pill"><input type="checkbox" name="diff" value="${d.id}" ${c.diffs.includes(d.id) ? "checked" : ""} data-fk="d-${d.id}"><span>${d.name}</span></label>`).join("")}</div>
            <p class="ucat-help">Difficulty labels are our own editorial estimates, not official UCAT classifications.</p></fieldset></section>
          <section class="ucat-card"><fieldset class="ucat-fieldset"><legend><h2>Session length</h2></legend>
            <div class="ucat-radio-row">${R.lengths.map((n) => `<label class="ucat-pill"><input type="radio" name="len" value="${n}" ${st.len === String(n) ? "checked" : ""} data-fk="len-${n}"><span>${n}</span></label>`).join("")}<label class="ucat-pill"><input type="radio" name="len" value="custom" ${st.len === "custom" ? "checked" : ""} data-fk="len-custom"><span>Custom</span></label></div>
            ${st.len === "custom" ? `<div class="ucat-inline-field ${c.lenErr ? "has-error" : ""}"><label for="b-custom">Number of questions</label><input id="b-custom" name="custom" inputmode="numeric" value="${esc(st.custom)}" data-fk="custom" aria-describedby="b-custom-help" ${c.lenErr ? 'aria-invalid="true"' : ""}><span class="ucat-help" id="b-custom-help">${c.lenErr ? ic("warn") + " " + esc(c.lenErr) : `${c.qs.length} available with these filters`}</span></div>` : ""}
            ${c.sel && c.sel.adjusted ? `<p class="ucat-note">${ic("info")} ${plural(c.sel.actual, "question")} instead of ${c.n}: questions that share a passage or data set are kept together, so the session uses ${plural(c.sel.groups, "complete group")}.</p>` : ""}
            ${c.blocker === "short" ? `<div class="ucat-note is-warn">${ic("warn")} Only ${plural(c.sel.available, "question")} match these filters. <button type="button" class="ucat-btn ucat-btn-sm" data-act="b-use-available" data-fk="use-avail">Use available questions</button></div>` : ""}
            ${st.recent && !c.qs.length && c.qsNoRecent.length ? `<div class="ucat-note is-warn">${ic("warn")} Excluding questions seen in the last 7 days leaves none. <button type="button" class="ucat-btn ucat-btn-sm" data-act="b-drop-recent" data-fk="drop-recent">Include recent questions</button></div>` : ""}
          </fieldset></section>
          <section class="ucat-card"><fieldset class="ucat-fieldset"><legend><h2>Mode</h2></legend>
            <div class="ucat-mode-grid">${Object.entries(R.modes).map(([id, m]) => `<label class="ucat-choice"><input type="radio" name="mode" value="${id}" ${st.mode === id ? "checked" : ""} data-fk="mode-${id}"><span><strong>${m.name}</strong><small>${esc(m.blurb)}</small></span></label>`).join("")}</div></fieldset>
            ${st.mode === "timed" ? `<div class="ucat-timing"><h3>Timing <span class="ucat-badge">Practice setting</span></h3>
              <p>Suggested: <strong>${c.sel ? U.dur(Math.round(c.sel.actual * per)) : "–"}</strong> <span class="ucat-muted">(${c.sel ? c.sel.actual : 0} questions × ${Math.round(per * 10) / 10} s, the real ${esc(c.sec.short)} pace for ${esc(accName)})</span></p>
              <div class="ucat-dur ${c.durErr ? "has-error" : ""}"><span id="b-dur-l">Custom duration</span><label><span class="ucat-sr">Minutes</span><input name="mins" inputmode="numeric" value="${esc(st.mins)}" placeholder="min" aria-labelledby="b-dur-l" data-fk="mins"></label> : <label><span class="ucat-sr">Seconds</span><input name="secs" inputmode="numeric" value="${esc(st.secs)}" placeholder="sec" data-fk="secs"></label>
                ${st.mins !== "" || st.secs !== "" ? `<button type="button" class="ucat-linkbtn" data-act="b-suggested" data-fk="sugg">Use suggested</button>` : ""}</div>
              ${c.durErr ? `<p class="ucat-err">${ic("warn")} ${esc(c.durErr)}</p>` : ""}</div>` : ""}
          </section>
          <section class="ucat-card"><h2>More options</h2>
            <label class="ucat-check"><input type="checkbox" name="recent" ${st.recent ? "checked" : ""} data-fk="recent"> Exclude questions seen in the last ${R.recentDays} days</label>
            <label class="ucat-check"><input type="checkbox" name="shuffle" ${st.shuffle === "1" ? "checked" : ""} data-fk="shuffle"> Shuffle question groups <span class="ucat-muted">(questions inside a passage stay in order; answer options never move)</span></label>
          </section>
        </form>
        <aside class="ucat-card ucat-summary" aria-labelledby="bs-h">
          <h2 id="bs-h">Session summary</h2>
          <dl class="ucat-dl">
            <dt>Section</dt><dd>${esc(c.sec.name)}</dd>
            <dt>Types</dt><dd>${typeNames.length ? (typeNames.length === c.rows.length ? "All types" : esc(typeNames.join(", "))) : '<span class="ucat-err-text">None selected</span>'}</dd>
            <dt>Pool</dt><dd>${esc(pools.find((p) => p[0] === st.pool)[1])}${c.diffs.length ? ", " + esc(c.diffs.map(A.difficultyName).join(", ")) : ""}</dd>
            <dt>Questions</dt><dd><strong>${c.sel && !c.blocker ? c.sel.actual : "–"}</strong>${c.sel && c.sel.adjusted ? ` <span class="ucat-muted">(asked for ${c.n})</span>` : ""}</dd>
            <dt>Mode</dt><dd>${esc(R.modes[st.mode].name)}</dd>
            <dt>Duration</dt><dd>${st.mode === "timed" ? (c.dur ? U.dur(c.dur) + (st.mins !== "" || st.secs !== "" ? " (custom)" : " (suggested)") : "–") : "No countdown"}</dd>
          </dl>
          ${c.blocker && c.blocker !== "short" ? `<p class="ucat-note is-warn" id="b-why">${ic("info")} ${esc(c.blocker)}</p>` : short ? `<p class="ucat-note is-warn" id="b-why">${ic("info")} Not enough questions for that length.</p>` : ""}
          <div class="ucat-summary-actions"><button type="button" class="ucat-btn" data-act="b-reset" data-fk="reset">Reset</button>
            <button type="button" class="ucat-btn ucat-btn-primary" data-act="b-start" data-fk="start" ${canStart ? "" : 'disabled aria-describedby="b-why"'}>Start session</button></div>
        </aside>
      </div></div>`;
  }

  function bindBuilder(root, ctx) {
    const f = root.querySelector(".ucat-builder-form"); if (!f) return;
    f.addEventListener("change", (e) => {
      const t = e.target, st = builderState(A.current().ctx), patch = {};
      if (t.name === "types") patch.types = Array.from(f.querySelectorAll("[name=types]:checked")).map((x) => x.value).join(",");
      else if (t.name === "pool") patch.pool = t.value;
      else if (t.name === "diffAll") patch.diff = "";
      else if (t.name === "diff") patch.diff = Array.from(f.querySelectorAll("[name=diff]:checked")).map((x) => x.value).join(",");
      else if (t.name === "len") { patch.len = t.value; if (t.value === "custom" && !st.custom) patch.custom = st.len !== "custom" ? st.len : "20"; }
      else if (t.name === "mode") patch.mode = t.value;
      else if (t.name === "recent") patch.recent = t.checked ? "1" : "";
      else if (t.name === "shuffle") patch.shuffle = t.checked ? "1" : "";
      else return;
      updateBuilder(A.current().ctx, patch);
    });
    const typing = U.debounce((name, value) => updateBuilder(A.current().ctx, { [name]: value }), 350);
    f.addEventListener("input", (e) => { if (["custom", "mins", "secs"].includes(e.target.name)) typing(e.target.name, e.target.value); });
  }

  async function startFromBuilder(btn, ctx) {
    if (btn.disabled) return;
    A.busy(btn, true, "Creating…");
    try {
      // Recheck availability against fresh data before creating the session.
      ctx.state.data = await builderData();
      const c = computeBuilder(ctx);
      if (c.blocker) { A.busy(btn, false); refreshBuilder(ctx); UI.toast("Availability changed. Check the summary before starting."); return; }
      const st = c.st;
      const s = await A.db.createSession({
        kind: "practice", section: st.section, mode: st.mode, durationSec: c.dur,
        title: `${c.sec.name} ${R.modes[st.mode].name.toLowerCase()} practice`,
        itemIds: st.shuffle === "1" ? c.sel.ids : c.sel.ids,
        summary: { builder: st, types: c.selTypes, pool: st.pool, requested: c.n, actual: c.sel.actual, adjusted: c.sel.adjusted, accommodation: ctx.prefs.accommodation },
      });
      A.go("/app/practice/session/" + s.id);
    } catch (ex) { A.busy(btn, false); UI.toast("Couldn't create the session: " + ex.message); }
  }

  /* Retry / practise-selected sessions from explicit question ids (groups kept whole by caller). */
  A.startCustom = async ({ ids, title, section, mode, retryOf, summary }) => {
    const prefs = await A.db.prefs();
    const dur = mode === "timed" ? Math.round(ids.length * A.secPerQ(section, prefs.accommodation)) : null;
    const s = await A.db.createSession({ kind: "practice", section, mode: mode || "tutor", durationSec: dur, title, itemIds: ids, retryOf, summary: Object.assign({ accommodation: prefs.accommodation }, summary || {}) });
    A.go("/app/practice/session/" + s.id);
  };

  // ================================================================ results
  const PAGE = 25;
  function sessionSections(s) {
    if (s.sections) return s.sections.map((x) => x.section);
    return [s.section];
  }
  A.sessionLabel = (s) => (s.kind === "mock" ? "Mock" : s.retryOf ? "Retry" : "Practice");

  A.pages.results = {
    title: (ctx) => (ctx.state.s ? ctx.state.s.title : "Results"),
    crumbs: (ctx) => [ctx.query.from === "mocks" ? { label: "Mock Exams", href: A.href("/app/mocks") } : ctx.query.from === "notebook" ? { label: "Review Notebook", href: A.href("/app/notebook") } : { label: "Practice", href: A.href("/app/practice") }, { label: "Results" }],
    async render(ctx) {
      const s = await A.db.getSession(ctx.params.id);
      ctx.state.s = s;
      if (s.status === "active" || s.status === "ready") return `<div class="ucat-page">${UI.empty("This session isn't finished", "Results appear once you submit it.", `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice/session/" + s.id)}">Resume session</a>`)}</div>`;
      if (s.status === "abandoned") return `<div class="ucat-page">${UI.empty("Abandoned session", `You discarded this session ${s.abandonedAt ? "on " + U.fmtDateTime(s.abandonedAt) : ""}. Abandoned sessions aren't marked or counted in your stats.`, `<a class="ucat-btn" href="${A.href("/app/overview")}">Back to overview</a>`)}</div>`;
      const [bookmarks] = await Promise.all([A.db.bookmarks()]);
      ctx.state.bookmarks = bookmarks;
      return resultsHtml(ctx, s);
    },
    actions: {
      "r-retry": async (b, e, ctx) => {
        const s = ctx.state.s;
        const missed = s.items.map((it, i) => ({ it, r: s.result.items[i] })).filter((x) => x.r.outcome !== "correct");
        const ids = missed.map((x) => x.it.qid).filter((id) => { const q = A.question(id); return q && q.status === "published"; });
        const gone = missed.length - ids.length;
        const ok = await UI.confirm({ title: "Retry missed questions?", confirm: `Start retry (${plural(ids.length, "question")})`,
          body: `<p>A new tutor-mode session with the ${plural(ids.length, "question")} you got wrong, partly right or left blank.</p><p>This result stays as it is; the retry is saved separately and marked as a retry.</p>${gone ? `<p class="ucat-muted">${plural(gone, "question has", "questions have")} since been archived and can't be retried.</p>` : ""}` });
        if (!ok || !ids.length) return;
        await A.startCustom({ ids, section: s.section || s.items[0].section, mode: "tutor", retryOf: s.id, title: "Retry: " + s.title, summary: { pool: "retry" } });
      },
      "r-similar": (b, e, ctx) => { const s = ctx.state.s; const sec = s.items[0].section; const types = Array.from(new Set(s.items.filter((it) => it.section === sec).map((it) => it.type))); A.go("/app/practice", { section: sec, types: types.join(","), pool: "all" }); },
      "r-sort": (b) => { A.setQuery({ sort: b.dataset.sort, page: "" }); A.rerender(); },
      "r-clear": () => { A.setQuery({ outcome: "", bm: "", page: "" }); A.rerender(); },
      "r-page": (b) => { A.setQuery({ page: b.dataset.page }); A.rerender(); },
      "r-chart": (b) => { A.setQuery({ chart: b.dataset.mode }); A.rerender(); },
      "r-bookmark": async (b, e, ctx) => { const id = b.dataset.qid, on = !ctx.state.bookmarks[id]; await A.db.setBookmark(id, on); if (on) ctx.state.bookmarks[id] = { at: Date.now() }; else delete ctx.state.bookmarks[id]; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("is-on", on); b.querySelector(".ucat-sr").textContent = on ? "Remove bookmark" : "Bookmark"; UI.toast(on ? "Bookmarked." : "Bookmark removed."); },
    },
    after(root) {
      root.querySelectorAll("[data-filter]").forEach((s) => s.addEventListener("change", () => { A.setQuery({ [s.dataset.filter]: s.value, page: "" }); A.rerender(); }));
    },
  };

  function resultsHtml(ctx, s) {
    const r = s.result, q = ctx.query;
    const from = q.from || "";
    const secs = sessionSections(s).map((id) => A.section(id).name);
    const acc = U.pct(r.correct, r.total);
    const rows = s.items.map((it, i) => ({ i, it, res: r.items[i], resp: s.responses[i], bm: !!ctx.state.bookmarks[it.qid] }));
    let list = rows.filter((x) => (!q.outcome || (q.outcome === "mistakes" ? x.res.outcome !== "correct" : x.res.outcome === q.outcome)) && (!q.bm || x.bm));
    if (q.sort === "time-desc") list.sort((a, b) => b.resp.activeSeconds - a.resp.activeSeconds);
    else if (q.sort === "time-asc") list.sort((a, b) => a.resp.activeSeconds - b.resp.activeSeconds);
    const pages = Math.max(1, Math.ceil(list.length / PAGE)), page = Math.min(pages, Math.max(1, parseInt(q.page || "1", 10)));
    const shown = list.slice((page - 1) * PAGE, page * PAGE);
    const firstMistake = rows.find((x) => x.res.outcome !== "correct");
    const reviewHref = (qid, filter) => A.href(`/app/results/${s.id}/question/${encodeURIComponent(qid)}`, { filter, from });
    const missed = rows.filter((x) => x.res.outcome !== "correct").length;
    const timing = s.kind === "mock" ? "Official timings (" + esc(A.accommodation(s.config.accommodation).name) + ")" : s.mode === "timed" ? `Timed, ${U.dur(s.durationSec)}` : s.mode === "tutor" ? "Tutor, no countdown" : "Untimed";
    const tile = (label, value, sub, tip) => `<div class="ucat-stat"><span class="ucat-stat-label">${label}${tip ? UI.tip(tip) : ""}</span><span class="ucat-stat-value">${value}</span>${sub ? `<span class="ucat-stat-sub">${sub}</span>` : ""}</div>`;
    const sortLink = (key, label) => `<button type="button" class="ucat-th-sort" data-act="r-sort" data-sort="${key}" aria-pressed="${(q.sort || "num") === key}">${label}</button>`;
    return `<div class="ucat-page ucat-results">
      <section class="ucat-card ucat-results-head">
        <div><p class="ucat-eyebrow">${esc(A.sessionLabel(s))}${s.retryOf ? " of an earlier session" : ""}${r.timeExpired ? " · time ran out" : ""}</p>
          <h2>${esc(s.title)}</h2>
          <p class="ucat-muted">${U.fmtDateTime(s.submittedAt)} · ${esc(secs.join(", "))} · ${plural(r.total, "question")} · ${timing}</p></div>
        <div class="ucat-row ucat-results-actions">
          <a class="ucat-btn ucat-btn-primary ${firstMistake ? "" : "is-disabled"}" ${firstMistake ? `href="${reviewHref(firstMistake.it.qid, "mistakes")}"` : 'aria-disabled="true" title="No mistakes to review"'}>Review mistakes</a>
          <a class="ucat-btn" href="${reviewHref(s.items[0].qid, "all")}">Review all</a>
          <button type="button" class="ucat-btn" data-act="r-retry" ${missed ? "" : 'disabled title="Nothing to retry"'}>Retry missed (${missed})</button>
          <button type="button" class="ucat-btn" data-act="r-similar">Practise similar</button>
          <a class="ucat-btn ucat-btn-ghost" href="${A.href("/app/overview")}">Back to overview</a>
        </div>
      </section>
      <section class="ucat-stats" aria-label="Summary">
        ${tile("Correct", r.correct, `of ${r.total}`)}${tile("Incorrect", r.incorrect + r.partial, r.partial ? `${r.partial} partly correct` : "")}${tile("Unanswered", r.unanswered)}
        ${tile("Raw marks", `${U.fmtMarks(r.marks)} / ${r.max}`, "", "Marks earned, including partial credit (Decision Making Yes/No sets earn 1 of 2 marks with one statement wrong). Not a scaled UCAT score.")}
        ${tile("Accuracy", acc + "%", "fully correct", "Questions answered fully correctly divided by all questions in the session. Partly correct and unanswered questions count as not correct.")}
        ${tile("Active time", U.dur(r.activeSeconds), r.elapsedSeconds !== r.activeSeconds ? `${U.dur(r.elapsedSeconds)} elapsed` : "", "Active time counts time a question was on screen while this tab was visible. Elapsed time runs from Begin to submission.")}
      </section>
      ${s.kind === "mock" ? mockBreakdown(s) : ""}
      <section class="ucat-card"><div class="ucat-card-head"><h2>Time per question</h2>
        <div class="ucat-seg ucat-seg-sm" role="group" aria-label="Chart grouping"><button type="button" aria-pressed="${q.chart !== "group"}" class="${q.chart !== "group" ? "is-on" : ""}" data-act="r-chart" data-mode="q">Question</button><button type="button" aria-pressed="${q.chart === "group"}" class="${q.chart === "group" ? "is-on" : ""}" data-act="r-chart" data-mode="group">Group by passage</button></div></div>
        ${A.timeChart(s, q.chart === "group")}
      </section>
      <section class="ucat-card" aria-labelledby="rq-h">
        <div class="ucat-card-head"><h2 id="rq-h">Questions</h2>
          <div class="ucat-row ucat-filters">
            <label>Outcome <select data-filter="outcome"><option value="">All</option><option value="mistakes" ${q.outcome === "mistakes" ? "selected" : ""}>Mistakes</option>${["correct", "partial", "incorrect", "unanswered"].map((o) => `<option value="${o}" ${q.outcome === o ? "selected" : ""}>${M.outcomeName[o]}</option>`).join("")}</select></label>
            <label>Bookmark <select data-filter="bm"><option value="">All</option><option value="1" ${q.bm ? "selected" : ""}>Bookmarked</option></select></label>
            <button type="button" class="ucat-linkbtn" data-act="r-clear" ${q.outcome || q.bm ? "" : "disabled"}>Clear filters</button></div></div>
        ${shown.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl ucat-qtable"><thead><tr>
          <th scope="col">${sortLink("num", "#")}</th><th scope="col">Type</th><th scope="col">Result</th><th scope="col">Marks</th>
          <th scope="col">${sortLink(q.sort === "time-desc" ? "time-asc" : "time-desc", "Time " + (q.sort === "time-desc" ? "↓" : q.sort === "time-asc" ? "↑" : ""))}</th><th scope="col">Flag</th><th scope="col">Bookmark</th><th scope="col"><span class="ucat-sr">Review</span></th></tr></thead><tbody>
          ${shown.map((x) => `<tr><td>${x.i + 1}</td><td>${esc(A.typeName(x.it.section, x.it.type))}${s.kind === "mock" ? ` <span class="ucat-muted">${esc(A.section(x.it.section).short)}</span>` : ""}</td><td>${UI.outcome(x.res.outcome)}</td><td>${U.fmtMarks(x.res.marks)}/${x.res.max}</td><td>${Math.round(x.resp.activeSeconds)} s</td>
            <td>${x.resp.flagged ? `<span class="ucat-flag-on" title="Flagged">${ic("flag")}<span class="ucat-sr">Flagged</span></span>` : '<span class="ucat-muted">–</span>'}</td>
            <td><button type="button" class="ucat-iconbtn ucat-bm ${x.bm ? "is-on" : ""}" data-act="r-bookmark" data-qid="${esc(x.it.qid)}" aria-pressed="${x.bm}">${ic("bookmark")}<span class="ucat-sr">${x.bm ? "Remove bookmark" : "Bookmark"}</span></button></td>
            <td><a class="ucat-btn ucat-btn-sm" href="${reviewHref(x.it.qid, q.outcome === "mistakes" ? "mistakes" : "all")}">Review<span class="ucat-sr"> question ${x.i + 1}</span></a></td></tr>`).join("")}
        </tbody></table></div>
        ${pages > 1 ? `<nav class="ucat-pager" aria-label="Pages">${Array.from({ length: pages }, (_, k) => `<button type="button" class="ucat-btn ucat-btn-sm ${k + 1 === page ? "is-on" : ""}" data-act="r-page" data-page="${k + 1}" ${k + 1 === page ? 'aria-current="page"' : ""}>${k + 1}</button>`).join("")}</nav>` : ""}`
        : UI.empty("No questions match", "Try clearing the filters.", '<button type="button" class="ucat-btn" data-act="r-clear">Clear filters</button>')}
      </section></div>`;
  }

  function mockBreakdown(s) {
    return `<section class="ucat-card"><h2>Section breakdown</h2><div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Section</th><th scope="col">Raw marks</th><th scope="col">Accuracy</th><th scope="col">Unanswered</th><th scope="col">Time used</th><th scope="col">Time allowed</th></tr></thead><tbody>
      ${s.sections.map((sec, k) => {
        let m = 0, mx = 0, ok = 0, un = 0, t = 0; const n = sec.end - sec.start;
        for (let i = sec.start; i < sec.end; i++) { const r = s.result.items[i]; m += r.marks; mx += r.max; if (r.outcome === "correct") ok++; if (r.outcome === "unanswered") un++; t += s.responses[i].activeSeconds; }
        const used = s.mock.done[k] && s.mock.done[k].usedSec != null ? s.mock.done[k].usedSec : t;
        return `<tr><th scope="row">${esc(A.section(sec.section).name)}</th><td>${U.fmtMarks(m)} / ${mx}</td><td>${U.pct(ok, n)}%</td><td>${un}</td><td>${U.dur(used)}</td><td>${U.dur(sec.seconds)}</td></tr>`;
      }).join("")}</tbody></table></div><p class="ucat-muted">Raw marks only. Official UCAT scores are scaled from 300 to 900 by a method that isn't published, so no conversion is shown.</p></section>`;
  }

  /* Bar chart of active seconds per question (or per passage group). */
  A.timeChart = (s, grouped) => {
    const r = s.result;
    let bars = s.items.map((it, i) => ({ label: String(i + 1), name: "Question " + (i + 1), s: s.responses[i].activeSeconds || 0, o: r.items[i].outcome }));
    if (grouped) {
      const g = [];
      s.items.forEach((it, i) => { const last = g[g.length - 1]; if (last && last.stim === it.stimulusId) { last.s += bars[i].s; last.m += r.items[i].marks; last.max += r.items[i].max; last.n++; } else g.push({ stim: it.stimulusId, s: bars[i].s, m: r.items[i].marks, max: r.items[i].max, n: 1, from: i + 1 }); });
      bars = g.map((x, k) => ({ label: String(k + 1), name: `Group ${k + 1} (questions ${x.from}–${x.from + x.n - 1})`, s: x.s, o: x.m === x.max ? "correct" : x.m > 0 ? "partial" : "incorrect" }));
    }
    const W = 760, H = 260, L = 46, B = 34, T = 14, pw = W - L - 12, ph = H - B - T;
    const pace = grouped ? null : A.secPerQ(s.items[0].section, (s.config && s.config.accommodation) || "standard");
    const maxS = Math.max(10, pace || 0, ...bars.map((b) => b.s)) * 1.1;
    const avg = bars.reduce((a, b) => a + b.s, 0) / bars.length;
    const bw = pw / bars.length, y = (v) => T + ph - (v / maxS) * ph;
    const step = maxS > 240 ? 60 : maxS > 120 ? 30 : maxS > 60 ? 20 : 10;
    const ticks = []; for (let v = 0; v <= maxS; v += step) ticks.push(v);
    const every = Math.ceil(bars.length / 24);
    const color = { correct: "good", partial: "warn", incorrect: "bad", unanswered: "muted" };
    return `<figure class="ucat-chart-fig"><svg class="ucat-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Seconds spent per ${grouped ? "group" : "question"}. Average ${Math.round(avg)} seconds.">
      ${ticks.map((v) => `<line x1="${L}" x2="${W - 12}" y1="${y(v)}" y2="${y(v)}" class="ucat-c-grid"/><text x="${L - 6}" y="${y(v) + 4}" class="ucat-c-axis" text-anchor="end">${v}</text>`).join("")}
      ${bars.map((b, k) => `<rect x="${L + k * bw + bw * 0.16}" y="${y(b.s)}" width="${Math.max(1.5, bw * 0.68)}" height="${Math.max(1, T + ph - y(b.s))}" rx="2" class="ucat-c-${color[b.o]}"><title>${esc(b.name)}: ${Math.round(b.s)} s, ${M.outcomeName[b.o]}</title></rect>${k % every === 0 ? `<text x="${L + k * bw + bw / 2}" y="${H - B + 16}" class="ucat-c-axis" text-anchor="middle">${b.label}</text>` : ""}`).join("")}
      <line x1="${L}" x2="${W - 12}" y1="${y(avg)}" y2="${y(avg)}" class="ucat-c-avg"/>
      ${pace ? `<line x1="${L}" x2="${W - 12}" y1="${y(pace)}" y2="${y(pace)}" class="ucat-c-pace"/>` : ""}
      <text x="14" y="${T + ph / 2}" class="ucat-c-axis" transform="rotate(-90 14 ${T + ph / 2})" text-anchor="middle">Seconds</text></svg>
      <figcaption class="ucat-legend"><span class="ucat-key is-good"></span>Correct <span class="ucat-key is-warn"></span>Partly correct <span class="ucat-key is-bad"></span>Incorrect <span class="ucat-key is-muted"></span>Unanswered <span class="ucat-key is-avg"></span>Your average (${Math.round(avg)} s)${pace ? ` <span class="ucat-key is-pace"></span>Real-test pace (${Math.round(pace)} s)` : ""}</figcaption>
      <details class="ucat-datatable"><summary>Show as table</summary><table class="ucat-tbl"><thead><tr><th scope="col">${grouped ? "Group" : "Question"}</th><th scope="col">Seconds</th><th scope="col">Outcome</th></tr></thead><tbody>${bars.map((b) => `<tr><td>${esc(b.name)}</td><td>${Math.round(b.s)}</td><td>${M.outcomeName[b.o]}</td></tr>`).join("")}</tbody></table></details></figure>`;
  };

  // ================================================================ question review
  A.pages.review = {
    title: "Question review",
    crumbs: (ctx) => [{ label: "Results", href: A.href("/app/results/" + ctx.params.id, { from: ctx.query.from, outcome: ctx.query.filter === "mistakes" ? "mistakes" : "" }) }, { label: "Question " + ((ctx.state.idx || 0) + 1) }],
    async render(ctx) {
      const s = await A.db.getSession(ctx.params.id);
      if (s.status !== "submitted") throw Object.assign(new Error("This session hasn't been submitted, so there's nothing to review yet."), { code: "not_found" });
      const idx = s.items.findIndex((it) => it.qid === ctx.params.qid);
      if (idx === -1) throw Object.assign(new Error("That question isn't part of this session."), { code: "not_found" });
      const [bookmarks, notes] = await Promise.all([A.db.bookmarks(), A.db.notes()]);
      Object.assign(ctx.state, { s, idx, bookmarks, notes });
      return reviewHtml(ctx);
    },
    after(root, ctx) {
      const ta = root.querySelector("#rv-note"); if (!ta) return;
      const state = root.querySelector("#rv-note-state");
      const qid = ctx.state.s.items[ctx.state.idx].qid;
      const draftKey = "ucatNoteDraft:" + qid;
      const saveNow = async () => {
        state.innerHTML = "Saving…";
        try { await A.db.saveNote(qid, { note: ta.value }); A.ls.del(draftKey); state.innerHTML = ic("check") + " Saved"; }
        catch (ex) { A.ls.set(draftKey, ta.value); state.innerHTML = `${ic("warn")} Not saved <button type="button" class="ucat-linkbtn" data-act="rv-retry">Retry</button>`; }
      };
      ctx.state.saveNote = saveNow;
      const deb = U.debounce(saveNow, 700);
      ta.addEventListener("input", () => { state.textContent = "Unsaved changes"; try { A.ls.set(draftKey, ta.value); } catch (e) {} deb(); });
      const cat = root.querySelector("#rv-cat");
      cat.addEventListener("change", async () => { await A.db.saveNote(qid, { category: cat.value || null }); UI.toast(cat.value ? "Mistake category saved." : "Mistake category cleared."); });
    },
    leave() { const c = A.current(); if (c && c.ctx.state.saveNote) { const ta = A.root().querySelector("#rv-note"); if (ta && A.root().querySelector("#rv-note-state").textContent === "Unsaved changes") c.ctx.state.saveNote(); } },
    actions: {
      "rv-retry": (b, e, ctx) => ctx.state.saveNote(),
      "rv-bookmark": async (b, e, ctx) => { const qid = b.dataset.qid, on = b.getAttribute("aria-pressed") !== "true"; await A.db.setBookmark(qid, on); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("is-on", on); b.lastChild.textContent = on ? " Bookmarked" : " Bookmark"; UI.toast(on ? "Added to your notebook." : "Bookmark removed."); },
      "rv-similar": (b, e, ctx) => { const it = ctx.state.s.items[ctx.state.idx]; A.go("/app/practice", { section: it.section, types: it.type }); },
      "rv-report": (b, e, ctx) => reportDialog(ctx.state.s.items[ctx.state.idx]),
    },
    key(e, ctx) {
      if (e.target.closest("textarea,input,select")) return;
      if (e.altKey && (e.key === "n" || e.code === "KeyN")) { const a = A.root().querySelector("[data-rv-next]"); if (a) { e.preventDefault(); a.click(); } }
      if (e.altKey && (e.key === "p" || e.code === "KeyP")) { const a = A.root().querySelector("[data-rv-prev]"); if (a) { e.preventDefault(); a.click(); } }
    },
  };

  function reviewHtml(ctx) {
    const { s, idx, bookmarks, notes } = ctx.state;
    const filter = ctx.query.filter === "mistakes" ? "mistakes" : "all";
    const list = s.items.map((it, i) => i).filter((i) => filter === "all" || s.result.items[i].outcome !== "correct");
    const posIn = list.indexOf(idx);
    const it = s.items[idx], q = it.q, r = s.result.items[idx], resp = s.responses[idx];
    const note = notes[it.qid] || {};
    const live = A.question(it.qid);
    const lesson = (A.types[it.section] || []).find((t) => t.id === it.type);
    const link = (i, attr, label) => i == null ? `<span class="ucat-btn is-disabled" aria-disabled="true">${label}</span>` : `<a class="ucat-btn" ${attr} href="${A.href(`/app/results/${s.id}/question/${encodeURIComponent(s.items[i].qid)}`, { filter, from: ctx.query.from })}">${label}</a>`;
    const prev = posIn > 0 ? list[posIn - 1] : null, next = posIn >= 0 && posIn < list.length - 1 ? list[posIn + 1] : null;
    return `<div class="ucat-page ucat-review">
      <div class="ucat-review-bar"><a class="ucat-linkbtn" href="${A.href("/app/results/" + s.id, { from: ctx.query.from, outcome: filter === "mistakes" ? "mistakes" : "" })}">‹ Back to results</a>
        <span class="ucat-muted">${posIn >= 0 ? `${posIn + 1} of ${list.length} in ${filter === "mistakes" ? "mistakes" : "all questions"}` : `Question ${idx + 1} (not in this filter)`}</span>
        <span class="ucat-row">${link(prev, "data-rv-prev", "‹ Previous")}${link(next, "data-rv-next", "Next ›")}</span></div>
      <div class="ucat-review-grid">
        <section class="ucat-card ucat-stim" aria-label="Stimulus"><h2 class="ucat-stim-title">${esc(it.stim ? it.stim.title : "")}</h2><div class="ucat-stim-body">${it.stim ? it.stim.html : ""}</div></section>
        <section class="ucat-card ucat-review-main" aria-labelledby="rv-q">
          <p class="ucat-eyebrow">Question ${idx + 1} · ${esc(A.typeName(it.section, it.type))} ${it.q.sample ? UI.badge("Sample") : ""} ${UI.outcome(r.outcome)} <span class="ucat-muted">${U.fmtMarks(r.marks)}/${r.max} marks · ${Math.round(resp.activeSeconds)} s</span></p>
          <h2 id="rv-q" class="ucat-prompt">${esc(q.prompt)}</h2>
          ${A.answerReview(q, resp.answer)}
          <div class="ucat-explain"><h3>Explanation</h3><p>${esc(q.explanation)}</p>
            ${q.whyWrong && q.whyWrong.some(Boolean) ? `<h3>Why the other options are wrong</h3><ul>${q.whyWrong.map((w, k) => (w ? `<li><strong>${"ABCDE"[k]}.</strong> ${esc(w)}</li>` : "")).join("")}</ul>` : ""}
            ${q.method ? `<h3>Efficient method</h3><p>${esc(q.method)}</p>` : ""}${q.trap ? `<h3>Common trap</h3><p>${esc(q.trap)}</p>` : ""}</div>
          ${live && live.v !== it.v ? `<p class="ucat-note">${ic("info")} This question has been edited since you answered it. You're seeing the version you were given (v${it.v}).</p>` : ""}
        </section>
        <aside class="ucat-card ucat-review-side" aria-label="Your notes">
          <button type="button" class="ucat-btn ucat-btn-block ucat-bm ${bookmarks[it.qid] ? "is-on" : ""}" data-act="rv-bookmark" data-qid="${esc(it.qid)}" aria-pressed="${!!bookmarks[it.qid]}">${ic("bookmark")}<span>${bookmarks[it.qid] ? " Bookmarked" : " Bookmark"}</span></button>
          <div class="ucat-field"><label for="rv-note">Personal note</label><textarea id="rv-note" rows="6" placeholder="What will you do differently next time?">${esc(A.ls.get("ucatNoteDraft:" + it.qid, null) || note.note || "")}</textarea><p class="ucat-help" id="rv-note-state" role="status" aria-live="polite">${A.ls.get("ucatNoteDraft:" + it.qid, null) ? "Unsaved changes restored" : note.updatedAt ? "Saved" : "Notes save automatically"}</p></div>
          <div class="ucat-field"><label for="rv-cat">Mistake category</label><select id="rv-cat"><option value="">None</option>${R.mistakeCategories.map((c) => `<option value="${c.id}" ${note.category === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select></div>
          ${lesson ? `<p><a href="${A.href("/app/learn/" + lesson.lesson)}">${ic("learn")} Related lesson</a></p>` : ""}
          <button type="button" class="ucat-btn ucat-btn-block" data-act="rv-similar">Practise similar questions</button>
          <button type="button" class="ucat-linkbtn" data-act="rv-report">${ic("report")} Report a problem</button>
        </aside>
      </div></div>`;
  }

  /* Shows the student answer and the key side by side, by format. */
  A.answerReview = (q, a) => {
    const L = "ABCDE";
    if (q.format === "multi") {
      const yn = (v) => (v === true ? "Yes" : v === false ? "No" : "No answer");
      return `<table class="ucat-tbl ucat-ms-review"><thead><tr><th scope="col">Statement</th><th scope="col">Your answer</th><th scope="col">Correct</th></tr></thead><tbody>
        ${q.statements.map((st, k) => { const mine = a ? a[k] : null, ok = mine === q.answers[k]; return `<tr class="${ok ? "is-good" : "is-bad"}"><td>${esc(st)}</td><td>${ok ? ic("check") : ic("x")} ${yn(mine)}</td><td>${yn(q.answers[k])}</td></tr>`; }).join("")}</tbody></table>`;
    }
    return `<ul class="ucat-opts-review">${q.options.map((o, k) => {
      const mine = a === k, key = q.answer === k;
      return `<li class="${key ? "is-key" : ""} ${mine && !key ? "is-wrong" : ""}"><span class="ucat-opt-letter">${L[k]}</span><span>${esc(o)}</span>${mine ? `<span class="ucat-tag">Your answer</span>` : ""}${key ? `<span class="ucat-tag is-good">Correct answer</span>` : ""}</li>`;
    }).join("")}</ul>${a == null ? `<p class="ucat-muted">You didn't answer this question.</p>` : ""}`;
  };

  function reportDialog(it) {
    UI.dialog(`<h2 id="ucatDlgTitle">Report a problem</h2><form class="ucat-form" novalidate>
      <fieldset class="ucat-fieldset"><legend>What's wrong?</legend>${R.reportCategories.map((c, k) => `<label class="ucat-check"><input type="radio" name="category" value="${c.id}" ${k === 0 ? "checked" : ""}> ${c.name}</label>`).join("")}</fieldset>
      ${UI.field({ id: "rp-text", label: "Details (optional)", type: "textarea", attrs: 'name="text" rows="4"' })}
      <p class="ucat-help">Reports go to the content team. Your result won't change automatically.</p>
      <p class="ucat-form-error" role="alert" hidden></p>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close">Cancel</button><button type="submit" class="ucat-btn ucat-btn-primary">Send report</button></div></form>`, {
      onAction() {},
    });
    const f = A.root().querySelector(".ucat-modal form");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = f.querySelector("[type=submit]"); if (btn.disabled) return;
      const d = UI.formData(f); A.busy(btn, true, "Sending…");
      try {
        await A.db.createReport({ questionId: it.qid, version: it.v, category: d.category, text: d.text || "" });
        f.closest(".ucat-modal-wrap").querySelector("[data-dlg=close]").click();
        UI.toast("Thanks. Your report was saved.");
      } catch (ex) { A.busy(btn, false); const a = f.querySelector(".ucat-form-error"); a.textContent = "Couldn't send: " + ex.message; a.hidden = false; }
    });
  }
  A.reportDialog = reportDialog;
})(window);
