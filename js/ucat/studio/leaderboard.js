/* UCAT Studio: live leaderboard.
 *
 * Every signed-in student publishes one small row of totals (questions
 * answered, first-try accuracy, this week's count, day streak). The board
 * reads everyone's rows and updates live.
 *
 * Two backends, same interface (list / upsert / remove / subscribe):
 *  - Supabase, when js/ucat/config.js has a project URL + publishable key.
 *    Each browser signs in anonymously, row-level security lets a student
 *    write only their own row, and Realtime pushes every change. Setup:
 *    supabase/leaderboard.sql.
 *  - Local, otherwise: rows for the accounts on this device, kept in
 *    localStorage (`ucatBoard`) and synced across tabs with storage events.
 */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc } = U;
  const UI = A.ui, ic = UI.icon;

  const TABLE = "ucat_leaderboard";
  const MIN_ACC = 50; // questions needed to rank on accuracy
  const SDK = "js/ucat/vendor/supabase.js";

  // ================================================================ stats
  const weekKey = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return U.dayKey(d); }; // Monday

  /* Totals from this student's finished sessions. Accuracy counts first tries
   * only (like the Overview), so retrying a set can't inflate it. */
  async function myStats() {
    const recs = await A.db.records();
    const answered = recs.filter((r) => r.outcome !== "unanswered");
    const firsts = answered.filter((r) => r.first);
    const wk = weekKey(Date.now());
    const days = Array.from(new Set(answered.map((r) => U.dayKey(r.at)))).sort();
    return {
      answered: answered.length,
      first_answered: firsts.length,
      first_correct: firsts.filter((r) => r.outcome === "correct").length,
      week_key: wk,
      week_answered: answered.filter((r) => weekKey(r.at) === wk).length,
      ...streaks(days),
    };
  }
  /* days: sorted unique day keys with at least one answered question. */
  function streaks(days) {
    let best = 0, run = 0, prev = null;
    days.forEach((d) => { run = prev && U.addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; });
    const last = days[days.length - 1] || null;
    const alive = last && (last === U.today() || last === U.addDays(U.today(), -1));
    return { streak: alive ? run : 0, best_streak: best, last_day: last };
  }
  // Rows don't change while a student is away, so decay stale values when reading.
  const liveStreak = (r) => (r.last_day && r.last_day >= U.addDays(U.today(), -1) ? r.streak || 0 : 0);
  const weekCount = (r) => (r.week_key === weekKey(Date.now()) ? r.week_answered || 0 : 0);
  const accuracy = (r) => (r.first_answered ? r.first_correct / r.first_answered : 0);

  const METRICS = {
    answered: { label: "Questions", value: (r) => r.answered || 0, fmt: (v) => v.toLocaleString("en-AU"), unit: "answered", tip: "All questions answered in finished sessions." },
    week: { label: "This week", value: weekCount, fmt: (v) => v.toLocaleString("en-AU"), unit: "this week", tip: "Questions answered since Monday." },
    accuracy: { label: "Accuracy", value: accuracy, fmt: (v) => Math.round(v * 100) + "%", unit: "first try", tip: `Right on the first try. Needs ${MIN_ACC}+ questions to rank.`, eligible: (r) => (r.first_answered || 0) >= MIN_ACC },
    streak: { label: "Streak", value: liveStreak, fmt: (v) => v + (v === 1 ? " day" : " days"), unit: "in a row", tip: "Days in a row with at least one question answered." },
  };
  function rank(rows, metric) {
    const m = METRICS[metric];
    const tiebreak = (a, b) => (b.answered || 0) - (a.answered || 0) || String(a.display_name).localeCompare(String(b.display_name));
    const list = rows.filter((r) => (!m.eligible || m.eligible(r)) && m.value(r) > 0).sort((a, b) => m.value(b) - m.value(a) || tiebreak(a, b));
    let pos = 0, lastV = null;
    return list.map((r, i) => { const v = m.value(r); if (v !== lastV) { pos = i + 1; lastV = v; } return { row: r, rank: pos, value: v }; });
  }

  // ================================================================ backends
  const cfg = () => root.UCAT_CONFIG || {};
  const online = () => !!(cfg().supabaseUrl && cfg().supabaseKey);

  const local = {
    kind: "local",
    KEY: "ucatBoard",
    all() { return A.ls.get(this.KEY, {}); },
    async me() { const u = A.auth.current(); return u ? u.id : null; },
    async list() { return Object.values(this.all()); },
    async upsert(row) { const id = await this.me(); const all = this.all(); all[id] = Object.assign({}, row, { user_id: id, updated_at: new Date().toISOString() }); A.ls.set(this.KEY, all); emit(); },
    async remove() { const id = await this.me(); const all = this.all(); delete all[id]; A.ls.set(this.KEY, all); emit(); },
    subscribe(cb) {
      const onStore = (e) => { if (e.key === local.KEY) cb(); };
      root.addEventListener("storage", onStore); listeners.add(cb);
      return () => { root.removeEventListener("storage", onStore); listeners.delete(cb); };
    },
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f());

  let sdkP = null;
  function loadSdk() {
    if (root.supabase && root.supabase.createClient) return Promise.resolve(root.supabase);
    if (sdkP) return sdkP;
    sdkP = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = (cfg().assetBase || "") + SDK + "?v=2.120.1";
      s.onload = () => (root.supabase ? res(root.supabase) : rej(new Error("Leaderboard library didn't load.")));
      s.onerror = () => { sdkP = null; rej(new Error("Leaderboard library didn't load.")); };
      document.head.appendChild(s);
    });
    return sdkP;
  }
  const remote = {
    kind: "supabase",
    clients: {},
    /* One anonymous Supabase user per local account on this browser. */
    async client() {
      const u = A.auth.current(); if (!u) throw Object.assign(new Error("Please sign in."), { code: "auth" });
      if (this.clients[u.id]) return this.clients[u.id];
      const sb = await loadSdk();
      const c = sb.createClient(cfg().supabaseUrl, cfg().supabaseKey, { auth: { storageKey: "ucatSb:" + u.id, persistSession: true, autoRefreshToken: true } });
      let { data } = await c.auth.getSession();
      if (!data.session) { const r = await c.auth.signInAnonymously(); if (r.error) throw r.error; data = r.data; }
      this.clients[u.id] = { c, uid: data.session.user.id };
      return this.clients[u.id];
    },
    async me() { return (await this.client()).uid; },
    async list() {
      const { c } = await this.client();
      const { data, error } = await c.from(TABLE).select("*").order("answered", { ascending: false }).limit(1000);
      if (error) throw error;
      return data || [];
    },
    async upsert(row) { const { c, uid } = await this.client(); const { error } = await c.from(TABLE).upsert(Object.assign({}, row, { user_id: uid })); if (error) throw error; },
    async remove() { const { c, uid } = await this.client(); const { error } = await c.from(TABLE).delete().eq("user_id", uid); if (error) throw error; },
    subscribe(cb, onStatus) {
      let ch = null, cl = null, gone = false, poll = null;
      this.client().then(({ c }) => {
        if (gone) return;
        cl = c;
        ch = c.channel("ucat-lb").on("postgres_changes", { event: "*", schema: "public", table: TABLE }, () => cb())
          .subscribe((st) => onStatus && onStatus(st === "SUBSCRIBED" ? "live" : st === "CHANNEL_ERROR" || st === "TIMED_OUT" ? "polling" : "connecting"));
      }).catch(() => onStatus && onStatus("offline"));
      poll = setInterval(cb, 60000); // safety net if the socket drops quietly
      return () => { gone = true; clearInterval(poll); if (ch) cl.removeChannel(ch); };
    },
  };

  // ================================================================ service
  const LB = (A.leaderboard = {
    MIN_ACC, METRICS, rank, streaks, weekKey,
    backend: () => LB._backend || (online() ? remote : local),
    _setBackend(b) { LB._backend = b; }, // tests
    defaultName(u) { const p = String(u.name || "").trim().split(/\s+/); return (p[0] + (p[1] ? " " + p[1][0].toUpperCase() : "")).slice(0, 24) || "Student"; },
    prefs() { const p = A.db.prefsSync(); return { name: p.lbName || LB.defaultName(A.auth.current() || {}), hidden: !!p.lbHidden }; },
    /* Publish (or withdraw) this student's row. */
    async sync() {
      if (!A.auth.current()) return null;
      const p = LB.prefs(), be = LB.backend();
      if (p.hidden) { await be.remove(); return null; }
      const row = Object.assign({ display_name: p.name }, await myStats());
      await be.upsert(row);
      return row;
    },
  });
  // Publish after every finished session (practice, mocks, expiry submits).
  const submit = A.db.submitSession;
  A.db.submitSession = async function () { const s = await submit.apply(this, arguments); LB.sync().catch((e) => console.warn("Leaderboard sync failed:", e && e.message)); return s; };

  // ================================================================ page
  const TABS = Object.keys(METRICS);
  const initials = (n) => String(n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const medal = (n) => (n <= 3 ? ["gold", "silver", "bronze"][n - 1] : "");

  function rowHtml(x, metric, me) {
    const r = x.row, mine = r.user_id === me, m = METRICS[metric];
    const sub = metric === "accuracy" ? `${(r.first_answered || 0).toLocaleString("en-AU")} q` : metric === "streak" ? `best ${r.best_streak || 0}` : `${Math.round(accuracy(r) * 100)}% acc`;
    return `<li class="ucat-lb-row ${mine ? "is-me" : ""}" data-uid="${esc(r.user_id)}" data-v="${esc(m.fmt(x.value))}">
      <span class="ucat-lb-rank ${medal(x.rank) ? "is-" + medal(x.rank) : ""}">${x.rank}</span>
      <span class="ucat-avatar" aria-hidden="true">${esc(initials(r.display_name))}</span>
      <span class="ucat-lb-name">${esc(r.display_name)}${mine ? ' <span class="ucat-badge is-good">You</span>' : ""}</span>
      <span class="ucat-lb-sub">${esc(sub)}</span>
      <strong class="ucat-lb-val">${esc(m.fmt(x.value))}</strong></li>`;
  }
  function podiumHtml(top, metric) {
    if (top.length < 3) return "";
    const m = METRICS[metric], order = [top[1], top[0], top[2]];
    return `<ol class="ucat-lb-podium" aria-label="Top 3">${order.map((x) => `<li class="is-${medal(x.rank) || "none"}">
      <span class="ucat-avatar">${esc(initials(x.row.display_name))}</span><span class="ucat-lb-pname">${esc(x.row.display_name)}</span>
      <strong>${esc(m.fmt(x.value))}</strong><span class="ucat-lb-step"><span class="ucat-sr">Rank </span>${x.rank}</span></li>`).join("")}</ol>`;
  }
  function boardHtml(st, metric) {
    const ranked = rank(st.rows, metric), m = METRICS[metric];
    const mine = ranked.find((x) => x.row.user_id === st.me);
    const meRow = st.rows.find((r) => r.user_id === st.me);
    const shown = ranked.slice(0, 100);
    const meLine = st.hidden ? `<span>${ic("user")} You're hidden from the board.</span>`
      : mine ? `<span>Your rank <strong>#${mine.rank}</strong> of ${ranked.length}</span><strong>${esc(m.fmt(mine.value))}</strong>`
      : m.eligible && meRow && !m.eligible(meRow) ? `<span>${MIN_ACC - (meRow.first_answered || 0)} more questions to rank on accuracy</span>`
      : `<span>Answer a question to get on the board</span><a class="ucat-btn ucat-btn-sm ucat-btn-primary" href="${A.href("/app/practice")}">Practise</a>`;
    return `${podiumHtml(shown, metric)}
      <div class="ucat-lb-me" aria-live="polite">${meLine}</div>
      ${shown.length ? `<ol class="ucat-card ucat-lb-list" aria-label="${esc(m.label)} ranking">${shown.map((x) => rowHtml(x, metric, st.me)).join("")}</ol>`
        : `<div class="ucat-card">${UI.empty("No one here yet", metric === "accuracy" ? `Answer ${MIN_ACC} questions to rank.` : "Be the first.", `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice")}">Start practice</a>`)}</div>`}`;
  }
  const statusHtml = (s) => {
    const map = { live: ["is-live", "Live", "Updates as students finish sessions."], connecting: ["", "Connecting…", ""], polling: ["is-warn", "Live (slow)", "Live link dropped. Refreshing every minute."], offline: ["is-bad", "Offline", "Couldn't reach the leaderboard."], device: ["", "This device", "Only accounts on this device are shown until the online leaderboard is switched on."] };
    const [cls, label, tip] = map[s] || map.device;
    return `<span class="ucat-lb-status ${cls}"><span class="ucat-lb-dot" aria-hidden="true"></span>${label}${tip ? UI.tip(tip, "About the leaderboard") : ""}</span>`;
  };

  async function load(ctx) {
    const be = LB.backend();
    const [rows, me] = await Promise.all([be.list(), be.me()]);
    Object.assign(ctx.state, { rows, me, hidden: LB.prefs().hidden });
  }

  A.pages.leaderboard = {
    title: "Leaderboard",
    async render(ctx) {
      const metric = TABS.includes(ctx.query.by) ? ctx.query.by : "answered";
      ctx.state.metric = metric;
      ctx.state.status = LB.backend().kind === "local" ? "device" : "connecting";
      let err = null;
      try { await LB.sync(); } catch (e) { err = e; }
      try { await load(ctx); } catch (e) { err = e; ctx.state.rows = []; ctx.state.me = null; ctx.state.status = "offline"; }
      const p = LB.prefs();
      return `<div class="ucat-page ucat-lb ucat-narrow-lg">
        <div class="ucat-lb-head">
          <div class="ucat-seg" role="tablist" aria-label="Rank by">${TABS.map((t) => `<a role="tab" href="${A.href("/app/leaderboard", { by: t })}" aria-selected="${t === metric}" class="${t === metric ? "is-on" : ""}">${esc(METRICS[t].label)}</a>`).join("")}</div>
          <span class="ucat-spacer"></span>
          <span data-lb-status>${statusHtml(ctx.state.status)}</span>
          <button type="button" class="ucat-btn ucat-btn-sm" data-act="lb-me" aria-label="Leaderboard name and visibility">${ic("user")} ${esc(p.hidden ? "Hidden" : p.name)}</button>
        </div>
        <p class="ucat-lb-metric ucat-muted ucat-small">${esc(METRICS[metric].tip)}</p>
        ${err && ctx.state.status === "offline" ? `<p class="ucat-note">${ic("warn")} ${esc(err.message || "Couldn't reach the leaderboard.")}</p>` : ""}
        <div class="ucat-lb-body">${boardHtml(ctx.state, metric)}</div>
      </div>`;
    },
    after(rootEl, ctx) {
      const be = LB.backend();
      const setStatus = (s) => { ctx.state.status = s; const n = rootEl.querySelector("[data-lb-status]"); if (n) n.innerHTML = statusHtml(s); };
      const refresh = U.debounce(async () => {
        try { await load(ctx); } catch (e) { setStatus("offline"); return; }
        const body = rootEl.querySelector(".ucat-lb-body"); if (!body) return;
        const before = {}; body.querySelectorAll(".ucat-lb-row").forEach((li) => { before[li.dataset.uid] = li.dataset.v; });
        body.innerHTML = boardHtml(ctx.state, ctx.state.metric);
        body.querySelectorAll(".ucat-lb-row").forEach((li) => { if (before[li.dataset.uid] !== li.dataset.v) li.classList.add("is-bump"); });
        if (ctx.state.status === "offline") setStatus(be.kind === "local" ? "device" : "live");
      }, 400);
      ctx.state.unsub = be.subscribe(refresh, setStatus);
      ctx.state.onVis = () => { if (document.visibilityState === "visible") refresh(); };
      document.addEventListener("visibilitychange", ctx.state.onVis);
    },
    leave() {
      const c = A.current(); const st = c && c.ctx.state;
      if (st && st.unsub) st.unsub();
      if (st && st.onVis) document.removeEventListener("visibilitychange", st.onVis);
    },
    actions: {
      "lb-me"() {
        const p = LB.prefs();
        UI.dialog(`<h2 id="ucatDlgTitle">Leaderboard</h2>
          <form class="ucat-form" data-lb-form novalidate>
            ${UI.field({ id: "lb-name", label: "Display name", value: p.name, attrs: 'name="name" maxlength="24" autocomplete="off" required data-autofocus', help: "Everyone can see this. Avoid your full name." })}
            <label class="ucat-check"><input type="checkbox" name="show" ${p.hidden ? "" : "checked"}> Show me on the leaderboard</label>
            <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close">Cancel</button><button type="submit" class="ucat-btn ucat-btn-primary">Save</button></div>
          </form>`);
        const f = A.root().querySelector("[data-lb-form]");
        f.addEventListener("submit", async (e) => {
          e.preventDefault();
          const name = String(new FormData(f).get("name") || "").replace(/\s+/g, " ").trim().slice(0, 24);
          const err = f.querySelector(".ucat-form-error");
          if (!name) { f.querySelector("[name=name]").focus(); if (!err) f.querySelector("[name=name]").insertAdjacentHTML("afterend", '<p class="ucat-form-error">Enter a name.</p>'); return; }
          const btn = f.querySelector("[type=submit]"); btn.disabled = true;
          try {
            await A.db.savePrefs({ lbName: name, lbHidden: !f.querySelector("[name=show]").checked });
            await LB.sync();
            UI.reset(); A.rerender(); UI.toast("Saved.");
          } catch (ex) { btn.disabled = false; UI.toast("Couldn't save: " + ex.message); }
        });
      },
    },
  };
})(window);
