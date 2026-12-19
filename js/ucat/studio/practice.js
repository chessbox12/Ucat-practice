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
  /* "2 fully correct · 1 partly correct · 1 incorrect · 1 skipped" (zeros left out except fully correct). */
  A.tallyText = (t) => [`${t.full} fully correct`, t.partial ? `${t.partial} partly correct` : "", t.incorrect ? `${t.incorrect} incorrect` : "", t.skipped ? `${t.skipped} skipped` : ""].filter(Boolean).join(" · ");
  A.marksHeadline = (t) => (t.max ? `${t.marksPct}% · ${U.fmtMarks(t.marks)} of ${plural(t.max, "mark")}` : "–");
  A.sectionsWithContent = () => A.examConfig.sections.filter((s) => A.published(s.id).length);

  // ================================================================ builder
  /* Builder state is a per-profile, per-subtest draft (ucatDraft:<uid>), so
   * switching subtests, refreshing or reopening Practice keeps each subtest's
   * own selection. An explicitly empty category list stays empty: only a
   * subtest with no draft at all starts from the defaults. The URL only
   * carries the subtest; deep links may add filters once (see applyLink). */
  const POOLS = ["all", "unattempted", "incorrect", "bookmarked"];
  const typeIds = (section) => (A.types[section] || []).map((t) => t.id);
  function defaults(section) {
    return { section, types: typeIds(section), pool: "all", diff: [], len: 20, mode: "timed", mins: "", secs: "", recent: false, shuffle: true };
  }
  const listOf = (v) => (Array.isArray(v) ? v.slice() : typeof v === "string" ? v.split(",").filter(Boolean) : null);
  /* Accepts the current draft shape, legacy saved builder states (strings) and query strings. */
  function norm(o, section) {
    const r = defaults(section);
    if (!o) return r;
    const valid = typeIds(section);
    const t = listOf(o.types); if (t) r.types = valid.filter((id) => t.includes(id)); // keep a stable order, drop unknown ids
    if (POOLS.includes(o.pool)) r.pool = o.pool;
    const d = listOf(o.diff); if (d) r.diff = A.difficulties.map((x) => x.id).filter((id) => d.includes(id));
    const len = o.len === "custom" ? parseInt(o.custom, 10) : parseInt(o.len, 10);
    if (len > 0) r.len = Math.min(len, R.maxCustom);
    if (R.modes[o.mode]) r.mode = o.mode;
    if (o.mins != null) r.mins = String(o.mins); if (o.secs != null) r.secs = String(o.secs);
    if (o.recent != null) r.recent = o.recent === true || o.recent === "1";
    if (o.shuffle != null) r.shuffle = o.shuffle === true || o.shuffle === "1";
    return r;
  }
  const draftKey = () => { const u = A.auth.current(); return u ? "ucatDraft:" + u.id : null; };
  const loadDrafts = () => { const k = draftKey(); return (k && A.ls.get(k, null)) || {}; };
  function saveDraft(st) {
    const k = draftKey(); if (!k) return;
    const all = loadDrafts(); const o = Object.assign({}, st); delete o.section;
    all[st.section] = o; all._section = st.section;
    try { A.ls.set(k, all); } catch (e) { /* storage full: the draft just won't survive a refresh */ }
  }
  A.practiceDraft = { load: loadDrafts, key: draftKey };
  const usable = (id) => A.section(id) && A.published(id).length;
  function currentSection(ctx) {
    const q = ctx.query.section, d = loadDrafts()._section;
    if (usable(q)) return q;
    if (usable(d)) return d;
    if (usable(ctx.prefs.lastSection)) return ctx.prefs.lastSection;
    return (A.sectionsWithContent()[0] || A.examConfig.sections[0]).id;
  }
  function builderState(ctx) {
    const section = currentSection(ctx);
    const d = loadDrafts()[section];
    const st = d ? norm(d, section) : norm(ctx.prefs.lastPractice && ctx.prefs.lastPractice[section], section);
    st.section = section;
    return st;
  }
  /* Links such as "Practise similar" carry filters in the query: apply them
   * to that subtest's draft once, then drop them from the URL. */
  const LINK_KEYS = ["types", "pool", "diff", "len", "custom", "mode", "recent", "shuffle"];
  function applyLink(ctx) {
    const q = ctx.query;
    if (!LINK_KEYS.some((k) => k in q)) return;
    const st = builderState(ctx);
    const patch = {}; LINK_KEYS.forEach((k) => { if (k in q) patch[k] = q[k]; });
    if (patch.types === undefined) patch.types = st.types;
    const next = norm(Object.assign({}, st, patch), st.section); next.section = st.section;
    saveDraft(next);
    history.replaceState(null, "", A.href("/app/practice", { section: st.section }));
    ctx.query = { section: st.section };
  }

  /* Eligible questions: union of the chosen categories (deduplicated by id),
   * intersected with pool, difficulty and the recent filter. The same
   * function feeds the counts, the preview and session creation. */
  function passes(st, q, data) {
    return (!st.diff.length || st.diff.includes(q.difficulty)) && poolOk(st.pool, q, data) && !(st.recent && data.recent.has(q.id));
  }
  A.eligibleQuestions = (st, data, all) => {
    const seen = new Set();
    return (all || A.published(st.section)).filter((q) => {
      if (seen.has(q.id) || !(q.types || [q.type]).some((t) => st.types.includes(t)) || !passes(st, q, data)) return false;
      seen.add(q.id); return true;
    });
  };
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
  /* Session lengths that whole passages can make (subset sums of group sizes). */
  A.lengthOptions = (qs, cap) => {
    cap = cap || R.maxCustom;
    const reach = new Uint8Array(cap + 1); reach[0] = 1;
    groupsOf(qs).forEach((g) => { for (let t = cap - g.length; t >= 0; t--) if (reach[t]) reach[t + g.length] = 1; });
    const out = []; for (let t = 1; t <= cap; t++) if (reach[t]) out.push(t);
    return out;
  };
  /* Picks whole groups totalling exactly n when possible (else the largest
   * achievable total below n). Deterministic for a given seed. */
  A.selectGroups = (qs, n, shuffle, seed) => {
    let groups = groupsOf(qs);
    const available = qs.length;
    if (shuffle) groups = U.shuffle(groups, U.rng(seed));
    n = Math.max(0, Math.min(n, available));
    const can = [new Uint8Array(n + 1)]; can[0][0] = 1;
    groups.forEach((g, i) => { const nx = can[i].slice(); for (let t = 0; t + g.length <= n; t++) if (can[i][t]) nx[t + g.length] = 1; can.push(nx); });
    let t = n; while (t > 0 && !can[groups.length][t]) t--;
    let chosen = [];
    if (t === 0 && groups.length && n > 0) { chosen = [groups.slice().sort((a, b) => a.length - b.length)[0]]; t = chosen[0].length; }
    else { let rem = t; for (let i = groups.length; i >= 1; i--) { if (can[i - 1][rem]) continue; chosen.unshift(groups[i - 1]); rem -= groups[i - 1].length; } }
    return { ids: chosen.flat().map((q) => q.id), actual: t, requested: n, adjusted: t !== n, available, groups: chosen.length };
  };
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
    const all = A.published(st.section);
    // Per-category counts use every filter except the category selection itself.
    const rows = types.map((t) => {
      const ofType = all.filter((q) => q.type === t.id);
      const firsts = ofType.filter((q) => data.qstats[q.id] && data.qstats[q.id].first != null);
      const firstOk = firsts.filter((q) => data.qstats[q.id].first === "correct").length;
      return { t, total: ofType.length, available: ofType.filter((q) => passes(st, q, data)).length, acc: firsts.length ? U.pct(firstOk, firsts.length) : null, n: firsts.length };
    }).filter((r) => r.total);
    const selTypes = st.types.filter((id) => rows.some((r) => r.t.id === id));
    const qs = A.eligibleQuestions(st, data, all);
    const qsNoRecent = st.recent ? A.eligibleQuestions(Object.assign({}, st, { recent: false }), data, all) : qs;
    const opts = A.lengthOptions(qs);
    // Snap the wanted length to the nearest achievable one at or below it.
    let n = 0; opts.forEach((o) => { if (o <= st.len) n = o; }); if (!n && opts.length) n = opts[0];
    const sel = n ? A.selectGroups(qs, n, st.shuffle, ctx.state.seed) : null;
    const durErr = durationError(st);
    const dur = sel ? durationSec(st, sel.actual, ctx.prefs.accommodation) : null;
    let blocker = null;
    if (!all.length) blocker = `${sec.name} has no questions yet.`;
    else if (!selTypes.length) blocker = "Choose at least one category.";
    else if (durErr) blocker = durErr;
    else if (!qs.length) blocker = st.recent && qsNoRecent.length ? "Every matching question was seen in the last 7 days." : "No questions match these filters.";
    return { st, sec, rows, qs, sel, n, opts, dur, blocker, durErr, qsNoRecent, selTypes };
  }
  A.computeBuilder = computeBuilder;

  A.pages.practice = {
    title: "Practice",
    crumbs: null,
    async render(ctx) {
      applyLink(ctx);
      const data = await builderData();
      ctx.state.data = data;
      ctx.state.seed = ctx.state.seed || (Date.now() >>> 0);
      return builderHtml(ctx);
    },
    after(root, ctx) { bindBuilder(root, ctx); const st = builderState(ctx); saveDraft(st); },
    actions: {
      "b-section": (b) => A.go("/app/practice", { section: b.dataset.section }),
      "b-all": (b, e, ctx) => updateBuilder(ctx, { types: computeBuilder(ctx).rows.map((r) => r.t.id) }),
      "b-clear": (b, e, ctx) => updateBuilder(ctx, { types: [] }),
      "b-step": (b, e, ctx) => { const c = computeBuilder(ctx); const i = Math.max(0, Math.min(c.opts.length - 1, c.opts.indexOf(c.n) + (+b.dataset.d))); if (c.opts.length) updateBuilder(ctx, { len: c.opts[i] }); },
      "b-drop-recent": (b, e, ctx) => updateBuilder(ctx, { recent: false }),
      "b-suggested": (b, e, ctx) => updateBuilder(ctx, { mins: "", secs: "" }),
      "b-reset-filters": (b, e, ctx) => { updateBuilder(ctx, { pool: "all", diff: [], recent: false }); UI.toast("Filters reset. Your categories are unchanged."); },
      "b-reset": (b, e, ctx) => { const st = builderState(ctx); const d = defaults(st.section); updateBuilder(ctx, Object.assign(d, { types: st.types, mode: st.mode, len: st.len })); UI.toast("Options reset for " + A.section(st.section).name + "."); },
      "b-start": (b, e, ctx) => startFromBuilder(b, ctx),
    },
  };
  function updateBuilder(ctx, patch) {
    const st = Object.assign(builderState(ctx), patch);
    saveDraft(st);
    refreshBuilder(ctx);
  }
  function refreshBuilder() {
    const r = A.current();
    const main = A.root().querySelector(".ucat-builder");
    if (!main) return;
    const ae = document.activeElement;
    const focusKey = ae && ae.dataset ? ae.dataset.fk : null;
    main.outerHTML = builderHtml(r.ctx, true);
    bindBuilder(A.root(), r.ctx);
    if (focusKey) { const f = A.root().querySelector(`[data-fk="${focusKey}"]`); if (f && !f.disabled) f.focus(); else { const h = A.root().querySelector("#b-cat-h"); if (h) h.focus(); } }
  }

  let moreOpen = false;
  const MODE_ICONS = { tutor: "check", timed: "clock", untimed: "pause" };
  function builderHtml(ctx) {
    const c = computeBuilder(ctx), st = c.st;
    ctx.state.opts = c.opts;
    const sections = A.examConfig.sections;
    const pools = [["all", "All"], ["unattempted", "New"], ["incorrect", "Missed"], ["bookmarked", "Bookmarked"]];
    const canStart = !c.blocker && !!c.sel;
    const per = A.secPerQ(st.section, ctx.prefs.accommodation);
    const accName = A.accommodation(ctx.prefs.accommodation).name;
    const seg = (name, items, cur, fk) => `<div class="ucat-seg" role="radiogroup" aria-label="Questions from">${items.map(([v, l]) => `<label class="${String(cur) === String(v) ? "is-on" : ""}"><input type="radio" class="ucat-sr" name="${name}" value="${v}" ${String(cur) === String(v) ? "checked" : ""} data-fk="${fk}-${v}"><span>${l}</span></label>`).join("")}</div>`;
    const changed = st.pool !== "all" || st.diff.length || st.recent || !st.shuffle || st.mins !== "" || st.secs !== "";
    const actual = c.sel ? c.sel.actual : 0;
    const durTxt = st.mode === "timed" ? (c.dur ? U.dur(c.dur) : "–") : "No clock";
    const allOn = c.selTypes.length === c.rows.length, noneOn = !c.selTypes.length;
    const idx = Math.max(0, c.opts.indexOf(c.n));
    const guest = A.auth.isGuest();
    const step = (num, label, extra, body, hid) => `<section class="ucat-step"><header class="ucat-step-head"><span class="ucat-step-num">${num}</span><h2 ${hid ? `id="${hid}" tabindex="-1"` : ""}>${label}</h2>${extra || ""}</header><div class="ucat-step-body">${body}</div></section>`;
    const sizes = Array.from(new Set(groupsOf(c.qs).map((g) => g.length))).sort((a, b) => a - b);
    const hint = sizes.length === 1 && sizes[0] > 1 ? `In sets of ${sizes[0]}` : sizes.length > 1 ? "Whole passages" : "";
    const countBody = c.opts.length ? `<div class="ucat-qcount">
          <button type="button" class="ucat-iconbtn ucat-qcount-btn" data-act="b-step" data-d="-1" data-fk="len-dn" aria-label="Fewer questions" ${idx <= 0 ? "disabled" : ""}>−</button>
          <input type="range" name="len" min="0" max="${c.opts.length - 1}" step="1" value="${idx}" data-fk="len" aria-label="Number of questions" aria-valuetext="${plural(actual, "question")}" ${c.opts.length > 1 ? "" : "disabled"}>
          <button type="button" class="ucat-iconbtn ucat-qcount-btn" data-act="b-step" data-d="1" data-fk="len-up" aria-label="More questions" ${idx >= c.opts.length - 1 ? "disabled" : ""}>+</button>
          <output class="ucat-qcount-val" id="ucatLenOut" for="ucatLenRange" aria-live="polite"><strong>${actual}</strong><span>of ${c.qs.length}</span></output>
        </div>
        <div class="ucat-qcount-ticks" aria-hidden="true"><span>${c.opts[0]}</span><span>${c.opts[c.opts.length - 1]}</span></div>`
      : `<div class="ucat-qcount-empty" role="status"><span>${noneOn ? "Choose at least one category." : "No questions available with these filters."}</span>${!noneOn && (st.pool !== "all" || st.diff.length || st.recent) ? `<button type="button" class="ucat-btn ucat-btn-sm" data-act="b-reset-filters" data-fk="reset-filters">Reset filters</button>` : ""}</div>`;
    return `<div class="ucat-page ucat-builder ucat-narrow">
      <form class="ucat-builder-form" novalidate onsubmit="return false">
      ${step(1, "Subtest", "", `<div class="ucat-sec-pick" role="radiogroup" aria-label="Subtest">${sections.map((s) => { const k = A.published(s.id).length; const on = s.id === st.section; return `<button type="button" role="radio" aria-checked="${on}" class="ucat-sec-tile ${on ? "is-on" : ""}" data-act="b-section" data-section="${s.id}" data-fk="sec-${s.id}" ${k ? "" : 'disabled aria-disabled="true"'}>${ic(s.id)}<strong>${esc(s.short)}</strong><span>${esc(s.name)}</span>${k ? "" : '<em class="ucat-soon">Coming soon</em>'}</button>`; }).join("")}</div>`)}
      ${step(2, "Categories", c.rows.length ? `<span class="ucat-cat-actions"><button type="button" class="ucat-linkbtn" data-act="b-all" data-fk="b-all" ${allOn ? "disabled" : ""}>Select all</button><button type="button" class="ucat-linkbtn" data-act="b-clear" data-fk="b-clear" ${noneOn ? "disabled" : ""}>Clear</button></span>` : "",
        c.rows.length ? `<fieldset class="ucat-cat-fs"><legend class="ucat-sr">Categories in ${esc(c.sec.name)}</legend><div class="ucat-cat-grid">${c.rows.map((r) => { const on = c.selTypes.includes(r.t.id); return `<label class="ucat-cat ${on ? "is-on" : ""}"><input type="checkbox" name="types" value="${r.t.id}" ${on ? "checked" : ""} data-fk="t-${r.t.id}"><span class="ucat-cat-box" aria-hidden="true">${ic("check")}</span><span class="ucat-cat-name">${esc(r.t.name)}</span><span class="ucat-cat-meta"><span class="ucat-cat-n">${r.available} available</span>${r.acc != null ? `<span class="ucat-cat-acc" title="First attempts at ${plural(r.n, "question")}">${r.acc}% fully correct</span>` : ""}</span></label>`; }).join("")}</div></fieldset>
          <p class="ucat-quiet" id="b-cat-sum" aria-live="polite">${noneOn ? `${ic("warn")} Choose at least one category.` : `${c.selTypes.length} of ${c.rows.length} selected · ${plural(c.qs.length, "question")} eligible`}</p>` : `<p class="ucat-muted">No categories yet.</p>`, "b-cat-h")}
      ${step(3, "Mode", "", `<div class="ucat-mode-grid" role="radiogroup" aria-label="Mode">${Object.entries(R.modes).map(([id, m]) => `<label class="ucat-mode ${st.mode === id ? "is-on" : ""}"><input type="radio" class="ucat-sr" name="mode" value="${id}" ${st.mode === id ? "checked" : ""} data-fk="mode-${id}">${ic(MODE_ICONS[id] || "check")}<strong>${esc(m.name)}</strong><span>${esc(m.blurb)}</span></label>`).join("")}</div>`)}
      ${step(4, "Questions", hint ? `<span class="ucat-step-hint">${hint}</span>` : "", countBody)}
      ${st.recent && !c.qs.length && c.qsNoRecent.length ? `<p class="ucat-quiet is-warn">${ic("warn")} None left after skipping recent ones. <button type="button" class="ucat-linkbtn" data-act="b-drop-recent" data-fk="drop-recent">Include them</button></p>` : ""}
      ${c.blocker ? `<p class="ucat-quiet is-warn" id="b-why" role="status">${ic("warn")} ${esc(c.blocker)}</p>` : ""}
      ${guest ? `<p class="ucat-quiet">${ic("info")} Preview sample: a few sets per subtest. <a href="${A.href("/signup")}">Create a free account</a> for the full bank.</p>` : ""}
      <details class="ucat-more" ${moreOpen ? "open" : ""}><summary>More options${changed ? ' <span class="ucat-dot" aria-label="changed"></span>' : ""}</summary>
        <div class="ucat-more-body">
        <div class="ucat-b-block"><span class="ucat-b-label">Questions from ${UI.tip("Missed = your latest answer was wrong, partly right or blank.")}</span>
          ${seg("pool", pools, st.pool, "pool")}</div>
        <div class="ucat-b-block"><span class="ucat-b-label">Difficulty</span>
          <div class="ucat-radio-row"><label class="ucat-pill"><input type="checkbox" name="diffAll" ${!st.diff.length ? "checked" : ""} data-fk="d-all"><span>Any</span></label>${A.difficulties.map((d) => `<label class="ucat-pill"><input type="checkbox" name="diff" value="${d.id}" ${st.diff.includes(d.id) ? "checked" : ""} data-fk="d-${d.id}"><span>${d.name}</span></label>`).join("")}</div></div>
        ${st.mode === "timed" ? `<div class="ucat-b-block"><span class="ucat-b-label">Time limit ${UI.tip(`Default is real ${c.sec.short} pace: ${Math.round(per * 10) / 10} s a question (${accName}).`)}</span>
          <div class="ucat-dur ${c.durErr ? "has-error" : ""}"><label><span class="ucat-sr">Minutes</span><input name="mins" inputmode="numeric" value="${esc(st.mins)}" placeholder="${Math.floor(Math.round(actual * per) / 60)}" data-fk="mins"></label> min <label><span class="ucat-sr">Seconds</span><input name="secs" inputmode="numeric" value="${esc(st.secs)}" placeholder="${Math.round(actual * per) % 60}" data-fk="secs"></label> s
            ${st.mins !== "" || st.secs !== "" ? `<button type="button" class="ucat-linkbtn" data-act="b-suggested" data-fk="sugg">Default</button>` : ""}</div>
          ${c.durErr ? `<p class="ucat-err">${ic("warn")} ${esc(c.durErr)}</p>` : ""}</div>` : ""}
        <div class="ucat-b-block">
          <label class="ucat-check"><input type="checkbox" name="recent" ${st.recent ? "checked" : ""} data-fk="recent"> Skip questions seen this week</label>
          <label class="ucat-check"><input type="checkbox" name="shuffle" ${st.shuffle ? "checked" : ""} data-fk="shuffle"> Shuffle</label></div>
        ${changed ? `<button type="button" class="ucat-linkbtn" data-act="b-reset" data-fk="reset">Reset options</button>` : ""}
        </div></details>
      <div class="ucat-startbar">
        <div class="ucat-startbar-sum"><strong>${esc(c.sec.short)} · <span id="ucatSumN">${actual}</span> ${actual === 1 ? "question" : "questions"}</strong><span id="ucatSumT">${esc(R.modes[st.mode].name)} · ${durTxt}</span></div>
        <button type="button" class="ucat-btn ucat-btn-primary ucat-btn-lg" data-act="b-start" data-fk="start" ${canStart ? "" : 'disabled aria-describedby="b-why"'}>Start</button>
      </div>
      </form></div>`;
  }

  function bindBuilder(root, ctx) {
    const f = root.querySelector(".ucat-builder-form"); if (!f) return;
    f.addEventListener("change", (e) => {
      const t = e.target, patch = {};
      if (t.name === "types") patch.types = Array.from(f.querySelectorAll("[name=types]:checked")).map((x) => x.value);
      else if (t.name === "pool") patch.pool = t.value;
      else if (t.name === "diffAll") patch.diff = [];
      else if (t.name === "diff") patch.diff = Array.from(f.querySelectorAll("[name=diff]:checked")).map((x) => x.value);
      else if (t.name === "len") { const o = A.current().ctx.state.opts || []; patch.len = o[+t.value] || o[0]; }
      else if (t.name === "mode") patch.mode = t.value;
      else if (t.name === "recent") patch.recent = t.checked;
      else if (t.name === "shuffle") patch.shuffle = t.checked;
      else return;
      updateBuilder(A.current().ctx, patch);
    });
    const typing = U.debounce((name, value) => updateBuilder(A.current().ctx, { [name]: value }), 350);
    f.addEventListener("input", (e) => {
      if (["mins", "secs"].includes(e.target.name)) typing(e.target.name, e.target.value);
      if (e.target.name === "len") { // live label while dragging; commit on change
        const o = A.current().ctx.state.opts || [], v = o[+e.target.value] || 0;
        const out = root.querySelector("#ucatLenOut strong"), sn = root.querySelector("#ucatSumN");
        if (out) out.textContent = v; if (sn) sn.textContent = v;
        e.target.setAttribute("aria-valuetext", plural(v, "question"));
        const st = builderState(A.current().ctx), sT = root.querySelector("#ucatSumT");
        if (sT && st.mode === "timed" && st.mins === "" && st.secs === "") sT.textContent = `${R.modes.timed.name} · ${U.dur(Math.round(v * A.secPerQ(st.section, A.current().ctx.prefs.accommodation)))}`;
      }
    });
    const more = root.querySelector(".ucat-more"); if (more) more.addEventListener("toggle", () => { moreOpen = more.open; });
  }

  async function startFromBuilder(btn, ctx) {
    if (btn.disabled) return;
    A.busy(btn, true, "Creating…");
    try {
      // Recheck availability against fresh data before creating the session.
      ctx.state.data = await builderData();
      const c = computeBuilder(ctx);
      if (c.blocker || !c.sel) { A.busy(btn, false); refreshBuilder(ctx); UI.toast("Availability changed. Check the summary before starting."); return; }
      const st = c.st;
      const s = await A.db.createSession({
        kind: "practice", section: st.section, mode: st.mode, durationSec: c.dur,
        title: `${c.sec.name} ${R.modes[st.mode].name.toLowerCase()} practice`,
        itemIds: c.sel.ids,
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
    crumbs: (ctx) => [ctx.query.from === "mocks" ? { label: "Mocks", href: A.href("/app/mocks") } : ctx.query.from === "notebook" ? { label: "Notebook", href: A.href("/app/notebook") } : { label: "Practice", href: A.href("/app/practice") }, { label: "Results" }],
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
      "r-filt": (b) => { A.setQuery({ outcome: b.dataset.o, bm: b.dataset.bm, page: "" }); A.rerender(); },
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
    const t = M.tally(r.items);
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
        <div class="ucat-res-score">
          <span class="ucat-res-big" aria-describedby="ucatResSub">${t.marksPct}%</span>
          <div><p class="ucat-res-sub" id="ucatResSub">${U.fmtMarks(t.marks)} of ${plural(t.max, "mark")}${r.timeExpired ? " · time ran out" : ""}</p>
          <p class="ucat-res-detail">${A.tallyText(t)}</p>
          <p class="ucat-muted ucat-res-meta">${esc(secs.join(", "))} · ${U.fmtDateTime(s.submittedAt)}</p></div>
        </div>
        <div class="ucat-results-actions">
          <div class="ucat-row">
            <a class="ucat-btn ucat-btn-primary ${firstMistake ? "" : "is-disabled"}" ${firstMistake ? `href="${reviewHref(firstMistake.it.qid, "mistakes")}"` : 'aria-disabled="true" title="No mistakes to review"'}>Review mistakes</a>
            <button type="button" class="ucat-btn" data-act="r-retry" ${missed ? "" : 'disabled title="Nothing to retry"'}>Retry ${missed}</button>
          </div>
          <div class="ucat-res-links"><a href="${reviewHref(s.items[0].qid, "all")}">Review all</a><span aria-hidden="true">·</span><button type="button" class="ucat-linkbtn" data-act="r-similar">Practise similar</button></div>
        </div>
      </section>
      <section class="ucat-stats ucat-stats-3" aria-label="Summary">
        ${tile("Fully correct", `${t.full} / ${t.presented}`, `${t.fullPct}% of questions`, "Questions answered fully right. Skipped questions count as not correct.")}
        ${tile("Time", U.dur(r.activeSeconds), "", "Time with a question on screen.")}
        ${tile("Per question", U.dur(Math.round(r.activeSeconds / Math.max(1, t.presented))), `all ${t.presented} questions`, "Active time divided by every question presented, including skipped ones. " + timing)}
      </section>
      ${s.kind === "mock" ? mockBreakdown(s) : ""}
      <section class="ucat-card"><div class="ucat-card-head"><h2>Time per question</h2>
        <div class="ucat-seg ucat-seg-sm" role="group" aria-label="Chart grouping"><button type="button" aria-pressed="${q.chart !== "group"}" class="${q.chart !== "group" ? "is-on" : ""}" data-act="r-chart" data-mode="q">Question</button><button type="button" aria-pressed="${q.chart === "group"}" class="${q.chart === "group" ? "is-on" : ""}" data-act="r-chart" data-mode="group">By passage</button></div></div>
        ${A.timeChart(s, q.chart === "group")}
      </section>
      <section class="ucat-card" aria-labelledby="rq-h">
        <div class="ucat-card-head"><h2 id="rq-h">Questions</h2>
          <div class="ucat-seg ucat-seg-sm" role="group" aria-label="Show">${[["", "", "All"], ["mistakes", "", "Mistakes"], ["", "1", "Bookmarked"]].map(([o, bm, l]) => { const on = (q.outcome || "") === o && (q.bm || "") === bm; return `<button type="button" data-act="r-filt" data-o="${o}" data-bm="${bm}" aria-pressed="${on}" class="${on ? "is-on" : ""}">${l}</button>`; }).join("")}</div></div>
        ${shown.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl ucat-qtable"><thead><tr>
          <th scope="col">${sortLink("num", "#")}</th><th scope="col">Type</th><th scope="col">Result</th>
          <th scope="col">${sortLink(q.sort === "time-desc" ? "time-asc" : "time-desc", "Time " + (q.sort === "time-desc" ? "↓" : q.sort === "time-asc" ? "↑" : ""))}</th><th scope="col"><span class="ucat-sr">Bookmark</span></th><th scope="col"><span class="ucat-sr">Review</span></th></tr></thead><tbody>
          ${shown.map((x) => `<tr><td>${x.i + 1}${x.resp.flagged ? ` <span class="ucat-flag-on" title="Flagged">${ic("flag")}<span class="ucat-sr">Flagged</span></span>` : ""}</td><td>${esc(A.typeName(x.it.section, x.it.type))}${s.kind === "mock" ? ` <span class="ucat-muted">${esc(A.section(x.it.section).short)}</span>` : ""}</td><td>${UI.outcome(x.res.outcome)}${x.res.outcome === "partial" ? ` <span class="ucat-muted">${U.fmtMarks(x.res.marks)}/${x.res.max}</span>` : ""}</td><td>${Math.round(x.resp.activeSeconds)} s</td>
            <td><button type="button" class="ucat-iconbtn ucat-bm ${x.bm ? "is-on" : ""}" data-act="r-bookmark" data-qid="${esc(x.it.qid)}" aria-pressed="${x.bm}">${ic("bookmark")}<span class="ucat-sr">${x.bm ? "Remove bookmark" : "Bookmark"}</span></button></td>
            <td><a class="ucat-btn ucat-btn-sm" href="${reviewHref(x.it.qid, q.outcome === "mistakes" ? "mistakes" : "all")}">Review<span class="ucat-sr"> question ${x.i + 1}</span></a></td></tr>`).join("")}
        </tbody></table></div>
        ${pages > 1 ? `<nav class="ucat-pager" aria-label="Pages">${Array.from({ length: pages }, (_, k) => `<button type="button" class="ucat-btn ucat-btn-sm ${k + 1 === page ? "is-on" : ""}" data-act="r-page" data-page="${k + 1}" ${k + 1 === page ? 'aria-current="page"' : ""}>${k + 1}</button>`).join("")}</nav>` : ""}`
        : UI.empty("No questions match", "Try clearing the filters.", '<button type="button" class="ucat-btn" data-act="r-clear">Clear filters</button>')}
      </section></div>`;
  }

  function mockBreakdown(s) {
    return `<section class="ucat-card"><h2>Section breakdown</h2><div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Section</th><th scope="col">Raw marks</th><th scope="col">Fully correct</th><th scope="col">Unanswered</th><th scope="col">Time used</th><th scope="col">Time allowed</th></tr></thead><tbody>
      ${s.sections.map((sec, k) => {
        let m = 0, mx = 0, ok = 0, un = 0, t = 0; const n = sec.end - sec.start;
        for (let i = sec.start; i < sec.end; i++) { const r = s.result.items[i]; m += r.marks; mx += r.max; if (r.outcome === "correct") ok++; if (r.outcome === "unanswered") un++; t += s.responses[i].activeSeconds; }
        const used = s.mock.done[k] && s.mock.done[k].usedSec != null ? s.mock.done[k].usedSec : t;
        return `<tr><th scope="row">${esc(A.section(sec.section).name)}</th><td>${U.fmtMarks(m)} / ${mx} (${U.pct(m, mx)}%)</td><td>${ok} / ${n}</td><td>${un}</td><td>${U.dur(used)}</td><td>${U.dur(sec.seconds)}</td></tr>`;
      }).join("")}</tbody></table></div><p class="ucat-muted ucat-small">Raw marks only (official scaling isn't published).</p></section>`;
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
