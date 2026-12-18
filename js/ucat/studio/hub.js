/* UCAT Studio: overview dashboard, mock exams, review notebook and progress. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon, M = A.marking, R = A.practiceRules;

  const SECTIONS = () => A.examConfig.sections;
  const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return d.getTime(); }; // Monday

  // ================================================================ mocks: definitions
  const MOCKS = [
    { id: "diagnostic", kind: "diagnostic", title: "Introductory diagnostic", blurb: "A short mix of Verbal Reasoning, Decision Making and Quantitative Reasoning at real-test pace.", plan: [["vr", 8], ["dm", 6], ["qr", 8]] },
    { id: "full-a", kind: "full", title: "Full mock A", blurb: "Every subtest with sample questions, in official order and timing.", plan: "full" },
    { id: "full-b", kind: "full", title: "Full mock B", blurb: "A second full mock with a different selection of sample questions.", plan: "full" },
    { id: "section-vr", kind: "section", section: "vr", title: "Verbal Reasoning section mock", blurb: "One full Verbal Reasoning subtest.", plan: [["vr", 44]] },
    { id: "section-dm", kind: "section", section: "dm", title: "Decision Making section mock", blurb: "One full Decision Making subtest.", plan: [["dm", 35]] },
    { id: "section-qr", kind: "section", section: "qr", title: "Quantitative Reasoning section mock", blurb: "One full Quantitative Reasoning subtest.", plan: [["qr", 36]] },
    { id: "section-sj", kind: "section", section: "sj", title: "Situational Judgement section mock", blurb: "One full Situational Judgement subtest.", plan: [["sj", 69]] },
  ];
  A.mocks = MOCKS;
  /* Resolves a mock's sections and fixed question selection (same every attempt). */
  function mockPlan(mock, accId) {
    const acc = A.accommodation(accId);
    const plan = mock.plan === "full" ? SECTIONS().map((s) => [s.id, s.questions]) : mock.plan;
    const parts = [], missing = [];
    plan.forEach(([sec, n]) => {
      const pool = A.published(sec);
      if (!pool.length) { missing.push(sec); return; }
      const sel = A.selectGroups(pool, n, true, U.hash(mock.id + "|" + sec));
      const info = A.section(sec);
      const seconds = n === info.questions ? acc.times[sec] : Math.round(sel.actual * A.secPerQ(sec, accId));
      parts.push({ section: sec, ids: sel.ids, n: sel.actual, short: sel.actual < n, instructionSec: info.instructionSec, seconds });
    });
    return { parts, missing, acc, totalSec: parts.reduce((a, p) => a + p.instructionSec + p.seconds, 0) + (parts.length > 1 ? acc.breakSec : 0), count: parts.reduce((a, p) => a + p.n, 0) };
  }
  async function startMock(mock, retake) {
    const prefs = await A.db.prefs();
    const plan = mockPlan(mock, prefs.accommodation);
    if (!plan.parts.length) throw new Error("This mock has no sample questions yet.");
    let pos = 0;
    const sections = plan.parts.map((p) => { const x = { section: p.section, start: pos, end: pos + p.n, instructionSec: p.instructionSec, seconds: p.seconds }; pos += p.n; return x; });
    const s = await A.db.createSession({
      kind: "mock", mockId: mock.id, title: mock.title + (retake ? " (retake)" : ""), section: plan.parts[0].section, mode: "timed",
      itemIds: plan.parts.flatMap((p) => p.ids), sections, breakSec: plan.parts.length > 1 ? plan.acc.breakSec : 0, retake,
      summary: { accommodation: prefs.accommodation, mock: mock.id },
    });
    A.go("/app/practice/session/" + s.id);
  }
  function mockStatus(mock, sessions) {
    const mine = sessions.filter((x) => x.mockId === mock.id);
    const live = mine.find((x) => x.status === "active" || (x.status === "ready"));
    const done = mine.filter((x) => x.status === "submitted").sort((a, b) => b.submittedAt - a.submittedAt);
    return { live, done, latest: done[0], status: live ? "in-progress" : done.length ? "completed" : "not-started" };
  }

  // ================================================================ mocks: pages
  A.pages.mocks = {
    title: "Mock Exams",
    async render(ctx) {
      const sessions = await A.db.listSessions();
      const tab = ctx.query.tab === "section" ? "section" : "full";
      const status = ctx.query.status || "";
      const secF = ctx.query.section || "";
      const list = MOCKS.filter((m) => (tab === "full" ? m.kind !== "section" : m.kind === "section") && (!secF || m.section === secF))
        .map((m) => ({ m, st: mockStatus(m, sessions), plan: mockPlan(m, ctx.prefs.accommodation) }))
        .filter((x) => !status || x.st.status === status);
      return `<div class="ucat-page">
        <div class="ucat-tabs" role="tablist" aria-label="Mock type"><a role="tab" href="${A.href("/app/mocks", { tab: "full", status })}" aria-selected="${tab === "full"}" class="${tab === "full" ? "is-on" : ""}">Full mocks</a><a role="tab" href="${A.href("/app/mocks", { tab: "section", status })}" aria-selected="${tab === "section"}" class="${tab === "section" ? "is-on" : ""}">Section mocks</a></div>
        <div class="ucat-row ucat-filters">
          ${tab === "section" ? `<label>Section <select data-mq="section"><option value="">All sections</option>${SECTIONS().map((s) => `<option value="${s.id}" ${secF === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : ""}
          <label>Status <select data-mq="status"><option value="">Any status</option><option value="not-started" ${status === "not-started" ? "selected" : ""}>Not started</option><option value="in-progress" ${status === "in-progress" ? "selected" : ""}>In progress</option><option value="completed" ${status === "completed" ? "selected" : ""}>Completed</option></select></label>
          <span class="ucat-muted">Timing: ${esc(A.accommodation(ctx.prefs.accommodation).name)} · <a href="${A.href("/app/settings", { tab: "exam" })}">change</a></span>
        </div>
        ${list.length ? `<div class="ucat-mock-grid">${list.map(({ m, st, plan }) => mockCard(m, st, plan)).join("")}</div>` : UI.empty("No mocks match", "Try a different status or section.", `<a class="ucat-btn" href="${A.href("/app/mocks", { tab })}">Clear filters</a>`)}
        <p class="ucat-muted">Mocks use original sample questions and follow the ${esc(A.examConfig.label)}. Results show raw marks only; no scaled scores are estimated.</p>
      </div>`;
    },
    after(root) { root.querySelectorAll("[data-mq]").forEach((s) => s.addEventListener("change", () => { A.setQuery({ [s.dataset.mq]: s.value }); A.rerender(); })); },
    actions: { "m-retake": (b) => retake(MOCKS.find((m) => m.id === b.dataset.id)) },
  };
  function mockCard(m, st, plan) {
    const r = st.latest && st.latest.result;
    const secNames = plan.parts.map((p) => A.section(p.section).short).join(" · ");
    const badge = st.status === "in-progress" ? UI.badge("In progress", "warn") : st.status === "completed" ? UI.badge("Completed", "good") : UI.badge("Not started");
    const empty = !plan.parts.length;
    return `<article class="ucat-card ucat-mock">
      <div class="ucat-card-head"><h2>${esc(m.title)}</h2>${badge}</div>
      <p>${esc(m.blurb)}</p>
      <dl class="ucat-dl ucat-dl-inline"><dt>Format</dt><dd>${esc(A.examConfig.label)}${m.kind === "diagnostic" ? " (shortened)" : ""}</dd><dt>Subtests</dt><dd>${empty ? "None yet" : esc(secNames)}</dd>
        <dt>Duration</dt><dd>${empty ? "–" : U.dur(plan.totalSec)}</dd><dt>Questions</dt><dd>${plan.count}</dd>
        ${r ? `<dt>Latest result</dt><dd>${U.fmtMarks(r.marks)} / ${r.max} raw marks · ${U.fmtDate(st.latest.submittedAt)}</dd>` : ""}</dl>
      ${plan.missing.length && !empty ? `<p class="ucat-note">${ic("info")} ${esc(plan.missing.map((x) => A.section(x).name).join(", "))} isn't included yet: there are no sample questions for it.</p>` : ""}
      ${empty ? `<p class="ucat-note">${ic("info")} No sample questions for this subtest yet.</p>` : ""}
      <div class="ucat-row">${empty ? "" : st.status === "in-progress" ? `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice/session/" + st.live.id)}">Resume</a>` : st.status === "completed" ? `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/results/" + st.latest.id, { from: "mocks" })}">Review</a><button type="button" class="ucat-btn" data-act="m-retake" data-id="${m.id}">Retake</button>` : `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/mocks/" + m.id)}">View details</a>`}
        ${st.status !== "not-started" && !empty ? `<a class="ucat-linkbtn" href="${A.href("/app/mocks/" + m.id)}">Details</a>` : ""}</div>
    </article>`;
  }
  async function retake(m) {
    const ok = await UI.confirm({ title: `Retake ${m.title}?`, confirm: "Retake mock", body: `<p>You've seen these questions before, so your result may be higher than a fresh attempt would be.</p><p>Your earlier results stay as they are. The new attempt is labelled as a retake.</p>` });
    if (ok) A.go("/app/mocks/" + m.id, { retake: 1 });
  }

  A.pages.mock = {
    title: (ctx) => (ctx.state.m ? ctx.state.m.title : "Mock"),
    crumbs: (ctx) => [{ label: "Mock Exams", href: A.href("/app/mocks") }, { label: ctx.state.m ? ctx.state.m.title : "Mock" }],
    async render(ctx) {
      const m = MOCKS.find((x) => x.id === ctx.params.id);
      if (!m) throw Object.assign(new Error("That mock doesn't exist."), { code: "not_found" });
      ctx.state.m = m;
      const sessions = await A.db.listSessions();
      const st = mockStatus(m, sessions), plan = mockPlan(m, ctx.prefs.accommodation);
      const retakeMode = ctx.query.retake === "1" || (st.status === "completed");
      return `<div class="ucat-page ucat-prose-page"><section class="ucat-card">
        <p class="ucat-eyebrow">${m.kind === "section" ? "Section mock" : m.kind === "diagnostic" ? "Diagnostic" : "Full mock"} · ${esc(A.examConfig.label)}</p>
        <h2>${esc(m.title)}</h2><p>${esc(m.blurb)}</p>
        ${plan.parts.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Order</th><th scope="col">Subtest</th><th scope="col">Questions</th><th scope="col">Instructions</th><th scope="col">Time</th><th scope="col">Calculator</th></tr></thead><tbody>
          ${plan.parts.map((p, k) => `<tr><td>${k + 1}</td><th scope="row">${esc(A.section(p.section).name)}</th><td>${p.n}</td><td>${U.dur(p.instructionSec)}</td><td>${U.dur(p.seconds)}</td><td>${A.section(p.section).calculator ? "Yes" : "No"}</td></tr>`).join("")}</tbody></table></div>
          <p><strong>Total:</strong> about ${U.dur(plan.totalSec)}${plan.parts.length > 1 && plan.acc.breakSec ? `, including ${U.dur(plan.acc.breakSec)} of rest breaks` : ""}.</p>` : `<p class="ucat-note">${ic("info")} There are no sample questions for this subtest yet.</p>`}
        ${plan.missing.length && plan.parts.length ? `<p class="ucat-note">${ic("info")} Not included: ${esc(plan.missing.map((x) => A.section(x).name).join(", "))}, which has no sample questions yet.</p>` : ""}
        <h3>Rules</h3><ul><li>${esc(A.examConfig.navigation)}</li><li>Each subtest begins with a timed instruction screen. When it ends, the subtest starts automatically.</li><li>The countdown can't be paused and keeps running if you leave or refresh.</li><li>${plan.parts.some((p) => A.section(p.section).calculator) ? "An on-screen calculator is available in Decision Making and Quantitative Reasoning only." : "No calculator in this mock."}</li></ul>
        <h3>Your timing arrangement</h3><p>${esc(plan.acc.name)}. <a href="${A.href("/app/settings", { tab: "exam" })}">Change in Settings</a> (applies to mocks you start afterwards).</p>
        ${retakeMode && st.status === "completed" ? `<p class="ucat-note is-warn">${ic("warn")} You've completed this mock before. A retake keeps your earlier result and is labelled as a retake.</p>` : ""}
        <div class="ucat-form-actions"><a class="ucat-btn" href="${A.href("/app/mocks")}">Back to mocks</a>
          ${st.status === "in-progress" ? `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice/session/" + st.live.id)}">Resume mock</a>` : plan.parts.length ? `<button type="button" class="ucat-btn ucat-btn-primary" data-act="m-start" data-retake="${st.status === "completed" ? 1 : ""}">${st.status === "completed" ? "Start retake" : "Start mock"}</button>` : ""}</div>
      </section></div>`;
    },
    actions: {
      "m-start": async (b, e, ctx) => {
        if (b.disabled) return; A.busy(b, true, "Preparing…");
        try { await startMock(ctx.state.m, !!b.dataset.retake); } catch (ex) { A.busy(b, false); UI.toast(ex.message); }
      },
    },
  };

  // ================================================================ overview
  A.pages.overview = {
    title: "Overview",
    primary: () => `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice")}">Start practice</a>`,
    async render(ctx) {
      const [sessions, records, tasks] = await Promise.all([A.db.listSessions(), A.db.records(), A.db.tasks()]);
      Object.assign(ctx.state, { sessions, records, tasks });
      const p = ctx.prefs, first = (ctx.user.name || "").split(/\s+/)[0];
      const wk = weekStart();
      const answeredRecs = records.filter((r) => r.outcome !== "unanswered");
      const firsts = records.filter((r) => r.first);
      const thisWeek = sessions.filter((s) => s.status === "submitted" && s.submittedAt >= wk);
      const weekSec = thisWeek.reduce((a, s) => a + (s.activeSeconds || 0), 0);
      const days = p.examDate ? U.daysBetween(U.today(), p.examDate) : null;
      const live = sessions.filter((s) => s.status === "active" || (s.status === "ready"));
      const stat = (label, value, tip) => `<div class="ucat-stat"><span class="ucat-stat-label">${label}${UI.tip(tip)}</span><span class="ucat-stat-value">${value}</span></div>`;
      const today = U.today();
      const todays = tasks.filter((t) => t.date === today).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
      return `<div class="ucat-page ucat-overview">
        <section class="ucat-welcome"><div><h2>Welcome back, ${esc(first)}</h2>
          <p class="ucat-muted">${days != null ? (days > 0 ? `<strong>${plural(days, "day")}</strong> until your exam on ${U.fmtDay(p.examDate, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.` : days === 0 ? "<strong>Your exam is today.</strong> Good luck." : `Your exam date (${U.fmtDay(p.examDate)}) has passed.`) : "No exam date set."}
          <button type="button" class="ucat-linkbtn" data-act="o-date">${p.examDate ? "Change date" : "Set exam date"}</button></p></div></section>
        <section class="ucat-stats" aria-label="Your numbers">
          ${stat("Questions answered", answeredRecs.length, "Questions you answered in submitted sessions (practice and mocks). Opening a question without answering doesn't count; abandoned sessions are left out.")}
          ${stat("First-attempt accuracy", firsts.length ? U.pct(firsts.filter((r) => r.outcome === "correct").length, firsts.length) + "%" : "–", "Of the questions you've submitted, the share you got fully right the first time. Retries are excluded.")}
          ${stat("Practice time this week", U.dur(weekSec), "Active time in sessions submitted since Monday: time a question was on screen while the tab was visible.")}
          ${stat("Sessions this week", thisWeek.length, "Practice sessions and mocks submitted since Monday. Abandoned sessions aren't counted.")}
        </section>
        ${live.length ? `<section class="ucat-card" aria-labelledby="ov-live"><h2 id="ov-live">Unfinished ${live.length === 1 ? "session" : "sessions"}</h2>${live.map((s) => `<div class="ucat-resume-row">
          <div><strong>${esc(s.title)}</strong><span class="ucat-muted">${s.kind === "mock" ? "Mock" : esc(R.modes[s.mode].name)} · ${s.answered} of ${s.count} answered · ${s.status === "ready" ? "not started" : "last active " + U.fmtDateTime(s.lastActivity)}</span></div>
          <div class="ucat-row"><a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice/session/" + s.id)}">Resume</a><button type="button" class="ucat-btn" data-act="o-discard" data-id="${s.id}" data-title="${esc(s.title)}">Discard</button></div></div>`).join("")}</section>` : ""}
        <div class="ucat-ov-grid">
          ${suggestionHtml(records, sessions)}
          <section class="ucat-card" aria-labelledby="ov-tasks"><div class="ucat-card-head"><h2 id="ov-tasks">Today's tasks</h2><a class="ucat-linkbtn" href="${A.href("/app/planner", { date: today })}">View planner</a></div>
            ${todays.length ? `<ul class="ucat-tasklist">${todays.map((t) => `<li><label class="ucat-check"><input type="checkbox" data-task="${t.id}" ${t.done ? "checked" : ""}><span class="${t.done ? "is-done" : ""}">${esc(t.title)}</span></label><span class="ucat-muted">${t.section ? esc(A.section(t.section).short) + " · " : ""}${t.minutes} min</span>${A.taskLink ? A.taskLink(t) : ""}</li>`).join("")}</ul>` : UI.empty("Nothing planned for today", "Add tasks in the Study Planner.", `<a class="ucat-btn ucat-btn-sm" href="${A.href("/app/planner", { date: today })}">Open planner</a>`)}
          </section>
        </div>
        <section aria-labelledby="ov-sec"><h2 id="ov-sec" class="ucat-section-h">Sections</h2><div class="ucat-sec-grid">${SECTIONS().map((s) => sectionCard(s, records)).join("")}</div></section>
        <section class="ucat-card" aria-labelledby="ov-recent"><h2 id="ov-recent">Recent sessions</h2>${recentTable(sessions)}</section>
      </div>`;
    },
    after(root) {
      root.querySelectorAll("[data-task]").forEach((c) => c.addEventListener("change", async () => {
        const t = A.current().ctx.state.tasks.find((x) => x.id === c.dataset.task);
        t.done = c.checked; t.doneAt = c.checked ? Date.now() : null; await A.db.saveTask(t);
        c.nextElementSibling.classList.toggle("is-done", c.checked); UI.toast(c.checked ? "Task completed." : "Task marked as not done.");
      }));
    },
    actions: {
      "o-date": (b, e, ctx) => examDateDialog(ctx.prefs),
      "o-discard": async (b) => {
        const ok = await UI.confirm({ title: "Discard this session?", danger: true, confirm: "Discard session", body: `<p><strong>${esc(b.dataset.title)}</strong> will be marked as abandoned. It won't be marked or counted in your stats, and it can't be resumed.</p>` });
        if (!ok) return;
        await A.db.abandonSession(b.dataset.id); UI.toast("Session discarded."); A.rerender();
      },
    },
  };

  function examDateDialog(p) {
    const d = UI.dialog(`<h2 id="ucatDlgTitle">${p.examDate ? "Change exam date" : "Set exam date"}</h2><form class="ucat-form" novalidate>
      ${UI.field({ id: "ed-date", label: "Exam date", type: "date", value: p.examDate || "", attrs: `name="date" min="${U.today()}" required data-autofocus` })}
      <div class="ucat-dlg-actions">${p.examDate ? '<button type="button" class="ucat-btn ucat-btn-ghost" data-dlg="clear">Clear date</button>' : ""}<span class="ucat-spacer"></span><button type="button" class="ucat-btn" data-dlg="close">Cancel</button><button type="submit" class="ucat-btn ucat-btn-primary">Save</button></div></form>`,
    { onAction: async (a, b, dlg) => {
      if (a !== "clear") return;
      dlg.close();
      const ok = await UI.confirm({ title: "Clear your exam date?", confirm: "Clear date", body: "<p>The countdown will be removed from your overview. You can set a date again any time.</p>" });
      if (ok) { await A.db.savePrefs({ examDate: null, notBooked: true }); UI.toast("Exam date cleared."); A.rerender(); }
    } });
    const f = d.el.querySelector("form");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = f.date.value;
      if (!v) { A.setFieldError(f, "date", "Choose a date."); f.date.focus(); return; }
      if (v < U.today()) { A.setFieldError(f, "date", "Choose today or a later date."); f.date.focus(); return; }
      await A.db.savePrefs({ examDate: v, notBooked: false }); d.close(); UI.toast("Exam date saved."); A.rerender();
    });
  }

  function suggestionHtml(records, sessions) {
    const firsts = records.filter((r) => r.first);
    const by = {};
    firsts.forEach((r) => { const k = r.section + "|" + r.type; const x = by[k] || (by[k] = { section: r.section, type: r.type, n: 0, ok: 0 }); x.n++; if (r.outcome === "correct") x.ok++; });
    const enough = Object.values(by).filter((x) => x.n >= 6).sort((a, b) => a.ok / a.n - b.ok / b.n);
    const diagDone = sessions.some((s) => s.mockId === "diagnostic" && s.status === "submitted");
    let body;
    if (enough.length && enough[0].ok / enough[0].n < 0.85) {
      const x = enough[0], acc = U.pct(x.ok, x.n);
      body = `<p class="ucat-sugg-title">${esc(A.section(x.section).name)}: ${esc(A.typeName(x.section, x.type))}</p>
        <p>Your first-attempt accuracy here is ${acc}%, the lowest of your question types with enough data. A focused 10-question tutor session would help.</p>
        <p class="ucat-muted">Based on ${plural(x.n, "first attempt")}.</p>
        <a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice", { section: x.section, types: x.type, len: "10", mode: "tutor", pool: "all" })}">Configure practice</a>`;
    } else if (!diagDone && firsts.length < 20) {
      body = `<p class="ucat-sugg-title">Take the introductory diagnostic</p><p>There isn't enough practice data yet to spot strengths or weaknesses. The diagnostic gives a quick first picture across three subtests.</p><p class="ucat-muted">${plural(firsts.length, "question")} answered so far.</p>
        <a class="ucat-btn ucat-btn-primary" href="${A.href("/app/mocks/diagnostic")}">View diagnostic</a>`;
    } else {
      const counts = SECTIONS().filter((s) => A.published(s.id).length).map((s) => ({ s, n: firsts.filter((r) => r.section === s.id).length })).sort((a, b) => a.n - b.n);
      const x = counts[0];
      body = `<p class="ucat-sugg-title">${esc(x.s.name)}: mixed practice</p><p>You've answered the fewest ${esc(x.s.name)} questions, so a 20-question timed set there will round out your data.</p><p class="ucat-muted">Based on ${plural(x.n, "first attempt")} in this section.</p>
        <a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice", { section: x.s.id, len: "20", mode: "timed", pool: "unattempted" })}">Configure practice</a>`;
    }
    return `<section class="ucat-card ucat-sugg" aria-labelledby="ov-sugg"><h2 id="ov-sugg">Suggested next</h2>${body}</section>`;
  }

  function sectionCard(sec, records) {
    const recs = records.filter((r) => r.section === sec.id);
    const firsts = recs.filter((r) => r.first), answered = recs.filter((r) => r.outcome !== "unanswered");
    const acc = firsts.length ? U.pct(firsts.filter((r) => r.outcome === "correct").length, firsts.length) : null;
    const avg = answered.length ? Math.round(answered.reduce((a, r) => a + r.seconds, 0) / answered.length) : null;
    const bySession = {};
    recs.forEach((r) => { const x = bySession[r.sessionId] || (bySession[r.sessionId] = { at: r.at, ok: 0, n: 0 }); x.n++; if (r.outcome === "correct") x.ok++; });
    const pts = Object.values(bySession).sort((a, b) => a.at - b.at).slice(-8);
    const has = A.published(sec.id).length > 0;
    return `<article class="ucat-card ucat-sec-card"><div class="ucat-card-head"><h3>${ic(sec.id)} ${esc(sec.name)}</h3></div>
      ${has ? `<dl class="ucat-dl ucat-dl-inline"><dt>First-attempt accuracy</dt><dd>${acc == null ? "–" : acc + "%"}</dd><dt>Answered</dt><dd>${answered.length}</dd><dt>Avg active time</dt><dd>${avg == null ? "–" : avg + " s"}</dd></dl>
        ${pts.length >= 3 ? sparkline(pts.map((p) => (p.ok / p.n) * 100), sec.name) : `<p class="ucat-muted ucat-small">A trend appears after 3 sessions.</p>`}
        <div class="ucat-row"><a class="ucat-btn ucat-btn-sm ucat-btn-primary" href="${A.href("/app/practice", { section: sec.id })}">Practise</a><a class="ucat-linkbtn" href="${A.href("/app/progress", { section: sec.id })}">View progress</a></div>`
        : `<p class="ucat-muted">No sample questions yet.</p>`}
    </article>`;
  }
  function sparkline(vals, name) {
    const W = 160, H = 36, n = vals.length;
    const pts = vals.map((v, i) => `${(i / (n - 1)) * (W - 8) + 4},${H - 4 - (v / 100) * (H - 8)}`).join(" ");
    return `<svg class="ucat-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)} accuracy over your last ${n} sessions: ${vals.map((v) => Math.round(v) + "%").join(", ")}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  }
  function recentTable(sessions) {
    const rows = sessions.filter((s) => !(s.status === "abandoned" && !s.startedAt)).slice(0, 8);
    if (!rows.length) return UI.empty("No sessions yet", "Your practice sessions and mocks will appear here.", `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice")}">Start practice</a>`);
    return `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Date</th><th scope="col">Session</th><th scope="col">Mode</th><th scope="col">Result</th><th scope="col">Duration</th><th scope="col">Status</th><th scope="col"><span class="ucat-sr">Action</span></th></tr></thead><tbody>
      ${rows.map((s) => {
        const st = s.status === "submitted" ? UI.badge("Completed", "good") : s.status === "abandoned" ? UI.badge("Abandoned", "muted") : UI.badge("In progress", "warn");
        const act = s.status === "submitted" ? `<a class="ucat-btn ucat-btn-sm" href="${A.href("/app/results/" + s.id, s.kind === "mock" ? { from: "mocks" } : null)}">Review</a>` : s.status === "abandoned" ? `<a class="ucat-btn ucat-btn-sm" href="${A.href("/app/results/" + s.id)}">View summary</a>` : `<a class="ucat-btn ucat-btn-sm" href="${A.href("/app/practice/session/" + s.id)}">Resume</a>`;
        return `<tr><td>${U.fmtDate(s.submittedAt || s.lastActivity || s.createdAt, { day: "numeric", month: "short" })}</td><td>${esc(s.title)}</td><td>${s.kind === "mock" ? "Mock" : esc(R.modes[s.mode].name)}${s.retryOf ? " · retry" : ""}</td>
          <td>${s.result ? `${U.fmtMarks(s.result.marks)}/${s.result.max} (${U.pct(s.result.correct, s.result.total)}%)` : "–"}</td><td>${s.elapsedSeconds != null ? U.dur(s.elapsedSeconds) : "–"}</td><td>${st}</td><td>${act}</td></tr>`;
      }).join("")}</tbody></table></div>`;
  }

  // ================================================================ notebook
  const NB_TABS = [["bookmarked", "Bookmarked"], ["mistakes", "Mistakes"], ["notes", "Notes"], ["reviewed", "Reviewed"]];
  async function notebookItems() {
    const [records, bookmarks, notes] = await Promise.all([A.db.records(), A.db.bookmarks(), A.db.notes()]);
    const stats = A.questionStats(records);
    const ids = new Set([...Object.keys(bookmarks), ...Object.keys(notes), ...Object.keys(stats).filter((id) => stats[id].latest !== "correct")]);
    const lastRec = {}; records.forEach((r) => { if (!lastRec[r.qid] || r.at >= lastRec[r.qid].at) lastRec[r.qid] = r; });
    return Array.from(ids).map((id) => {
      const q = A.question(id), rec = lastRec[id], n = notes[id] || {};
      const section = q ? q.section : rec && rec.section, type = q ? q.type : rec && rec.type;
      const stim = q ? A.stimulus(q.stimulusId) : null;
      return { id, q, section, type, label: (stim ? stim.title : id) + (q && q.pos != null && q.section !== "dm" ? ` · Q${q.pos + 1}` : ""), prompt: q ? q.prompt : "",
        latest: stats[id] ? stats[id].latest : null, sessionId: rec ? rec.sessionId : null, at: Math.max(rec ? rec.at : 0, bookmarks[id] ? bookmarks[id].at : 0, n.updatedAt || 0),
        bookmarked: !!bookmarks[id], note: n.note || "", category: n.category || null, reviewedAt: n.reviewedAt || null, stimulusId: q ? q.stimulusId : null };
    }).filter((x) => x.section);
  }
  A.pages.notebook = {
    title: "Review Notebook",
    async render(ctx) {
      const q = ctx.query, tab = NB_TABS.some((t) => t[0] === q.tab) ? q.tab : "bookmarked";
      const all = await notebookItems();
      ctx.state.items = all; ctx.state.sel = ctx.state.sel || new Set();
      const since = q.date === "7" ? Date.now() - 7 * 864e5 : q.date === "30" ? Date.now() - 30 * 864e5 : 0;
      const list = all.filter((x) => (tab === "bookmarked" ? x.bookmarked : tab === "mistakes" ? x.latest && x.latest !== "correct" : tab === "notes" ? !!x.note : !!x.reviewedAt)
        && (!q.section || x.section === q.section) && (!q.type || x.type === q.type) && (!q.cat || x.category === q.cat) && (!since || x.at >= since)
        && (!q.rev || (q.rev === "yes" ? !!x.reviewedAt : !x.reviewedAt))).sort((a, b) => b.at - a.at);
      ctx.state.list = list;
      const counts = Object.fromEntries(NB_TABS.map(([id]) => [id, all.filter((x) => (id === "bookmarked" ? x.bookmarked : id === "mistakes" ? x.latest && x.latest !== "correct" : id === "notes" ? !!x.note : !!x.reviewedAt)).length]));
      const filtered = q.section || q.type || q.cat || q.date || q.rev;
      const types = q.section ? A.types[q.section] || [] : [];
      return `<div class="ucat-page ucat-notebook">
        <div class="ucat-tabs" role="tablist" aria-label="Notebook">${NB_TABS.map(([id, l]) => `<a role="tab" href="${A.href("/app/notebook", Object.assign({}, q, { tab: id }))}" aria-selected="${tab === id}" class="${tab === id ? "is-on" : ""}">${l} <span class="ucat-count">${counts[id]}</span></a>`).join("")}</div>
        <div class="ucat-row ucat-filters">
          <label>Section <select data-nf="section"><option value="">All</option>${SECTIONS().map((s) => `<option value="${s.id}" ${q.section === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
          <label>Type <select data-nf="type" ${q.section ? "" : 'disabled title="Choose a section first"'}><option value="">All</option>${types.map((t) => `<option value="${t.id}" ${q.type === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label>
          <label>Mistake category <select data-nf="cat"><option value="">All</option>${R.mistakeCategories.map((c) => `<option value="${c.id}" ${q.cat === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select></label>
          <label>Date <select data-nf="date"><option value="">Any time</option><option value="7" ${q.date === "7" ? "selected" : ""}>Last 7 days</option><option value="30" ${q.date === "30" ? "selected" : ""}>Last 30 days</option></select></label>
          <label>Status <select data-nf="rev"><option value="">All</option><option value="no" ${q.rev === "no" ? "selected" : ""}>Not reviewed</option><option value="yes" ${q.rev === "yes" ? "selected" : ""}>Reviewed</option></select></label>
          <button type="button" class="ucat-linkbtn" data-act="n-clear" ${filtered ? "" : "disabled"}>Clear filters</button>
        </div>
        <div class="ucat-bulk" ${ctx.state.sel.size ? "" : "hidden"} role="region" aria-label="Selected items"><span><strong id="nbSelCount">${ctx.state.sel.size}</strong> selected</span>
          <button type="button" class="ucat-btn ucat-btn-sm ucat-btn-primary" data-act="n-practise">Practise selected</button><button type="button" class="ucat-btn ucat-btn-sm" data-act="n-bulk-reviewed">Mark reviewed</button><button type="button" class="ucat-btn ucat-btn-sm ucat-btn-ghost" data-act="n-sel-clear">Clear selection</button></div>
        ${list.length ? `<div class="ucat-card ucat-table-wrap"><table class="ucat-tbl ucat-nb-table"><thead><tr><th scope="col"><input type="checkbox" data-act="n-sel-all" aria-label="Select all shown" ${list.every((x) => ctx.state.sel.has(x.id)) ? "checked" : ""}></th><th scope="col">Question</th><th scope="col">Section · type</th><th scope="col">Latest outcome</th><th scope="col">Category</th><th scope="col">Note</th><th scope="col">Last reviewed</th><th scope="col"><span class="ucat-sr">Actions</span></th></tr></thead><tbody>
          ${list.map((x) => `<tr><td><input type="checkbox" data-sel="${esc(x.id)}" ${ctx.state.sel.has(x.id) ? "checked" : ""} aria-label="Select ${esc(x.label)}"></td>
            <td><strong>${esc(x.label)}</strong>${x.bookmarked ? ` <span class="ucat-bm is-on" title="Bookmarked">${ic("bookmark")}<span class="ucat-sr">Bookmarked</span></span>` : ""}<div class="ucat-muted ucat-clip">${esc(x.prompt)}</div></td>
            <td>${esc(A.section(x.section).short)} · ${esc(A.typeName(x.section, x.type))}</td><td>${x.latest ? UI.outcome(x.latest) : '<span class="ucat-muted">Not attempted</span>'}</td>
            <td>${x.category ? esc(R.mistakeCategories.find((c) => c.id === x.category).name) : '<span class="ucat-muted">–</span>'}</td><td class="ucat-clip">${x.note ? esc(x.note.slice(0, 80)) : '<span class="ucat-muted">–</span>'}</td>
            <td>${x.reviewedAt ? U.fmtDate(x.reviewedAt, { day: "numeric", month: "short" }) : '<span class="ucat-muted">Not yet</span>'}</td>
            <td><div class="ucat-row ucat-row-tight">${x.sessionId ? `<a class="ucat-btn ucat-btn-sm" href="${A.href(`/app/results/${x.sessionId}/question/${encodeURIComponent(x.id)}`, { from: "notebook" })}">Open review</a>` : ""}
              <button type="button" class="ucat-btn ucat-btn-sm" data-act="n-reviewed" data-id="${esc(x.id)}" data-on="${x.reviewedAt ? "" : 1}">${x.reviewedAt ? "Mark unreviewed" : "Mark reviewed"}</button>
              ${x.bookmarked ? `<button type="button" class="ucat-btn ucat-btn-sm ucat-btn-ghost" data-act="n-unbookmark" data-id="${esc(x.id)}">Remove bookmark</button>` : ""}</div></td></tr>`).join("")}
          </tbody></table></div>`
        : `<div class="ucat-card">${UI.empty(filtered ? "Nothing matches these filters" : emptyTitle(tab), filtered ? "Try clearing the filters." : emptyText(tab), filtered ? '<button type="button" class="ucat-btn" data-act="n-clear">Clear filters</button>' : `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice")}">Start practice</a>`)}</div>`}
        <p class="ucat-muted">Mistakes are questions whose latest submitted answer was incorrect, partly correct or blank. Marking one reviewed doesn't change that result.</p>
      </div>`;
    },
    after(root, ctx) {
      root.querySelectorAll("[data-nf]").forEach((s) => s.addEventListener("change", () => { const patch = { [s.dataset.nf]: s.value }; if (s.dataset.nf === "section") patch.type = ""; A.setQuery(patch); A.rerender(); }));
      root.querySelectorAll("[data-sel]").forEach((c) => c.addEventListener("change", () => { if (c.checked) ctx.state.sel.add(c.dataset.sel); else ctx.state.sel.delete(c.dataset.sel); syncBulk(root, ctx); }));
      const all = root.querySelector("[data-act=n-sel-all]");
      if (all) all.addEventListener("change", () => { ctx.state.list.forEach((x) => (all.checked ? ctx.state.sel.add(x.id) : ctx.state.sel.delete(x.id))); root.querySelectorAll("[data-sel]").forEach((c) => { c.checked = all.checked; }); syncBulk(root, ctx); });
    },
    actions: {
      "n-sel-all": () => {},
      "n-clear": () => { A.setQuery({ section: "", type: "", cat: "", date: "", rev: "" }); A.rerender(); },
      "n-sel-clear": (b, e, ctx) => { ctx.state.sel.clear(); A.rerender(); },
      "n-reviewed": async (b) => { await A.db.saveNote(b.dataset.id, { reviewedAt: b.dataset.on ? Date.now() : null }); UI.toast(b.dataset.on ? "Marked reviewed." : "Marked not reviewed."); A.rerender(); },
      "n-unbookmark": async (b) => { await A.db.setBookmark(b.dataset.id, false); UI.toast("Bookmark removed."); A.rerender(); },
      "n-bulk-reviewed": async (b, e, ctx) => { for (const id of ctx.state.sel) await A.db.saveNote(id, { reviewedAt: Date.now() }); UI.toast(plural(ctx.state.sel.size, "item") + " marked reviewed."); ctx.state.sel.clear(); A.rerender(); },
      "n-practise": (b, e, ctx) => practiseSelected(ctx),
    },
  };
  function syncBulk(root, ctx) { const bar = root.querySelector(".ucat-bulk"); bar.hidden = !ctx.state.sel.size; root.querySelector("#nbSelCount").textContent = ctx.state.sel.size; }
  const emptyTitle = (t) => ({ bookmarked: "No bookmarks yet", mistakes: "No mistakes to review", notes: "No notes yet", reviewed: "Nothing reviewed yet" }[t]);
  const emptyText = (t) => ({ bookmarked: "Bookmark questions from a results review or with “Add to notebook” in tutor mode.", mistakes: "Questions you get wrong in submitted sessions appear here automatically.", notes: "Notes you write while reviewing a question appear here.", reviewed: "Items you mark as reviewed appear here." }[t]);
  async function practiseSelected(ctx) {
    const chosen = ctx.state.items.filter((x) => ctx.state.sel.has(x.id));
    const usable = chosen.filter((x) => x.q && x.q.status === "published");
    const secs = Array.from(new Set(usable.map((x) => x.section)));
    const ok = await UI.confirm({ title: "Practise selected questions?", confirm: `Start session (${plural(usable.length, "question")})`,
      body: `<p>A new tutor-mode session with ${plural(usable.length, "question")} from ${esc(secs.map((s) => A.section(s).name).join(", "))}.</p><p>Each question comes with its passage or data. Other questions from the same passage aren't added, so you only see what you picked.</p>${usable.length < chosen.length ? `<p class="ucat-muted">${plural(chosen.length - usable.length, "selected question is", "selected questions are")} archived and can't be practised.</p>` : ""}<p class="ucat-muted">This is saved as a separate retry session; your earlier results don't change.</p>` });
    if (!ok || !usable.length) return;
    // Keep questions from the same passage together, in passage order.
    const ids = usable.sort((a, b) => (a.stimulusId + a.q.pos).localeCompare(b.stimulusId + b.q.pos)).map((x) => x.id);
    ctx.state.sel.clear();
    await A.startCustom({ ids, section: secs[0], mode: "tutor", retryOf: "notebook", title: "Notebook practice", summary: { pool: "notebook" } });
  }

  // ================================================================ progress
  A.pages.progress = {
    title: "Progress",
    async render(ctx) {
      const q = ctx.query;
      const [records, sessions] = await Promise.all([A.db.records(), A.db.listSessions()]);
      const range = q.range || "30";
      let from = 0, to = Infinity;
      if (range === "custom") { from = q.from ? U.parseDay(q.from).getTime() : 0; to = q.to ? U.parseDay(q.to).getTime() + 864e5 - 1 : Infinity; }
      else if (range !== "all") from = Date.now() - Number(range) * 864e5;
      const rangeErr = range === "custom" && q.from && q.to && q.from > q.to ? "The start date must be on or before the end date." : null;
      const recs = records.filter((r) => (!q.section || r.section === q.section) && r.at >= from && r.at <= to && (q.activity === "practice" ? r.kind === "practice" : q.activity === "mock" ? r.kind === "mock" : true) && (q.attempts === "all" ? true : r.first));
      const hide = new Set((q.hide || "").split(",").filter(Boolean));
      const secs = q.section ? [A.section(q.section)] : SECTIONS().filter((s) => recs.some((r) => r.section === s.id));
      const byDay = (fn) => secs.map((s) => {
        const days = {};
        recs.filter((r) => r.section === s.id).forEach((r) => { const k = U.dayKey(r.at); (days[k] = days[k] || []).push(r); });
        return { id: s.id, name: s.name, points: Object.keys(days).sort().map((k) => Object.assign({ x: k, n: days[k].length }, fn(days[k]))) };
      });
      const accSeries = byDay((rs) => ({ y: (rs.filter((r) => r.outcome === "correct").length / rs.length) * 100 }));
      const timeSeries = byDay((rs) => { const a = rs.filter((r) => r.outcome !== "unanswered"); return { y: a.length ? a.reduce((t, r) => t + r.seconds, 0) / a.length : 0 }; });
      const countSeries = byDay((rs) => ({ y: rs.filter((r) => r.outcome !== "unanswered").length }));
      const mocks = sessions.filter((s) => s.kind === "mock" && s.status === "submitted" && s.submittedAt >= from && s.submittedAt <= to).sort((a, b) => a.submittedAt - b.submittedAt);
      // type table
      const types = {};
      recs.forEach((r) => { const k = r.section + "|" + r.type; const x = types[k] || (types[k] = { section: r.section, type: r.type, n: 0, ok: 0, sec: 0, answered: 0, last: 0 }); x.n++; if (r.outcome === "correct") x.ok++; if (r.outcome !== "unanswered") { x.sec += r.seconds; x.answered++; } x.last = Math.max(x.last, r.at); });
      const sel = (name, opts, val) => `<select data-pf="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(val || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      return `<div class="ucat-page ucat-progress">
        <div class="ucat-card ucat-row ucat-filters" role="group" aria-label="Filters">
          <label>Section ${sel("section", [["", "All sections"]].concat(SECTIONS().map((s) => [s.id, s.name])), q.section)}</label>
          <label>Date range ${sel("range", [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["all", "All time"], ["custom", "Custom"]], range)}</label>
          ${range === "custom" ? `<label>From <input type="date" data-pf="from" value="${esc(q.from || "")}"></label><label>To <input type="date" data-pf="to" value="${esc(q.to || "")}"></label>` : ""}
          <label>Activity ${sel("activity", [["", "Practice and mocks"], ["practice", "Practice only"], ["mock", "Mocks only"]], q.activity)}</label>
          <label>Attempts ${sel("attempts", [["", "First attempts"], ["all", "All attempts"]], q.attempts)}</label>
        </div>
        ${rangeErr ? `<p class="ucat-err">${ic("warn")} ${rangeErr}</p>` : ""}
        <p class="ucat-muted">${plural(recs.length, "question record")} in this view. ${q.attempts === "all" ? "Includes retries and repeat attempts." : "Only the first time you submitted each question."}</p>
        <div class="ucat-chart-grid">
          ${chartCard("Accuracy over time", "Share of questions answered fully correctly each day. Unanswered questions count as not correct.", lineChart(accSeries, { max: 100, unit: "%", hide, fmt: (v) => Math.round(v) + "%" }), accSeries, hide, (v) => Math.round(v) + "%")}
          ${chartCard("Average response time", "Average active seconds per answered question each day.", lineChart(timeSeries, { unit: "s", hide, fmt: (v) => Math.round(v) + " s" }), timeSeries, hide, (v) => Math.round(v) + " s")}
          ${chartCard("Questions answered", "Questions answered (not left blank) each day.", barChart(countSeries, hide), countSeries, hide, (v) => String(v))}
          <section class="ucat-card"><h2>Mock performance</h2>${mocks.length ? mockHistory(mocks) : UI.empty("No mocks in this range", "Completed mocks appear here with their raw marks.", `<a class="ucat-btn ucat-btn-sm" href="${A.href("/app/mocks")}">Browse mocks</a>`)}</section>
        </div>
        <section class="ucat-card"><h2>By question type</h2>${Object.keys(types).length ? `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Type</th><th scope="col">Attempts</th><th scope="col">Accuracy</th><th scope="col">Avg active time</th><th scope="col">Last practised</th><th scope="col"><span class="ucat-sr">Practise</span></th></tr></thead><tbody>
          ${Object.values(types).sort((a, b) => a.ok / a.n - b.ok / b.n).map((x) => `<tr><th scope="row">${esc(A.section(x.section).short)} · ${esc(A.typeName(x.section, x.type))}</th><td>${x.n}</td><td>${U.pct(x.ok, x.n)}%</td><td>${x.answered ? Math.round(x.sec / x.answered) + " s" : "–"}</td><td>${U.fmtDate(x.last, { day: "numeric", month: "short" })}</td><td><a class="ucat-btn ucat-btn-sm" href="${A.href("/app/practice", { section: x.section, types: x.type })}">Practise</a></td></tr>`).join("")}
        </tbody></table></div>` : UI.empty("No data in this view", "Submit a practice session or mock to see your numbers.", `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/practice")}">Start practice</a>`)}</section>
        <section class="ucat-card"><h2>How these are calculated</h2><ul>
          <li>Only submitted sessions count. Abandoned and in-progress sessions are excluded.</li>
          <li>First attempts use the first time you submitted each question; retries and repeats only appear with “All attempts”.</li>
          <li>Accuracy counts fully correct answers. Partly correct (for example 4 of 5 Decision Making statements) counts as not correct here; raw marks with partial credit are on each result page.</li>
          <li>Response time is active time: a question on screen while the tab is visible. Time with the tab hidden isn't counted. Unanswered questions are left out of averages.</li>
          <li>Practice and mock modes are shown together unless you filter by activity; no combined score is calculated.</li>
          <li>A line is only drawn once there are at least 2 days of data.</li></ul></section>
      </div>`;
    },
    after(root) {
      root.querySelectorAll("[data-pf]").forEach((s) => s.addEventListener("change", () => { A.setQuery({ [s.dataset.pf]: s.value }, { push: true }); A.rerender(); }));
    },
    actions: {
      "pg-series": (b, e, ctx) => { const hide = new Set((ctx.query.hide || "").split(",").filter(Boolean)); if (hide.has(b.dataset.id)) hide.delete(b.dataset.id); else hide.add(b.dataset.id); A.setQuery({ hide: Array.from(hide).join(",") }); A.rerender(); },
    },
  };
  const SERIES_CLASS = { vr: "s1", dm: "s2", qr: "s3", sj: "s4" };
  function legend(series, hide) {
    return `<div class="ucat-legend" role="group" aria-label="Series">${series.map((s) => `<button type="button" class="ucat-legend-btn" data-act="pg-series" data-id="${s.id}" aria-pressed="${!hide.has(s.id)}"><span class="ucat-key is-${SERIES_CLASS[s.id]}"></span>${esc(s.name)}</button>`).join("")}</div>`;
  }
  function chartCard(title, tip, chart, series, hide, fmt) {
    const shown = series.filter((s) => !hide.has(s.id));
    return `<section class="ucat-card"><div class="ucat-card-head"><h2>${title} ${UI.tip(tip)}</h2></div>${series.length > 1 ? legend(series, hide) : ""}${chart}
      ${shown.some((s) => s.points.length) ? `<details class="ucat-datatable"><summary>Show as table</summary><table class="ucat-tbl"><thead><tr><th scope="col">Date</th>${shown.map((s) => `<th scope="col">${esc(s.name)}</th>`).join("")}</tr></thead><tbody>
        ${Array.from(new Set(shown.flatMap((s) => s.points.map((p) => p.x)))).sort().map((d) => `<tr><td>${U.fmtDay(d)}</td>${shown.map((s) => { const p = s.points.find((x) => x.x === d); return `<td>${p ? fmt(p.y) + ` <span class="ucat-muted">(n=${p.n})</span>` : "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></details>` : ""}</section>`;
  }
  function axisDays(series) { return Array.from(new Set(series.flatMap((s) => s.points.map((p) => p.x)))).sort(); }
  function lineChart(series, o) {
    const shown = series.filter((s) => !o.hide.has(s.id));
    const days = axisDays(shown);
    if (days.length < 2) return `<p class="ucat-chart-empty">${days.length ? "Only one day of data so far. A trend appears after 2 days." : "No data in this view yet."}</p>`;
    const W = 640, H = 220, Lp = 44, B = 30, T = 12, pw = W - Lp - 14, ph = H - B - T;
    const max = o.max || Math.max(10, ...shown.flatMap((s) => s.points.map((p) => p.y))) * 1.15;
    const x = (d) => Lp + (days.indexOf(d) / (days.length - 1)) * pw, y = (v) => T + ph - (v / max) * ph;
    const ticks = o.max === 100 ? [0, 25, 50, 75, 100] : [0, max / 2, max].map((v) => Math.round(v));
    const every = Math.ceil(days.length / 6);
    return `<svg class="ucat-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart; see the table below for values">
      ${ticks.map((v) => `<line x1="${Lp}" x2="${W - 14}" y1="${y(v)}" y2="${y(v)}" class="ucat-c-grid"/><text x="${Lp - 6}" y="${y(v) + 4}" text-anchor="end" class="ucat-c-axis">${v}${o.unit === "%" ? "%" : ""}</text>`).join("")}
      ${days.map((d, i) => (i % every === 0 || i === days.length - 1 ? `<text x="${x(d)}" y="${H - 10}" text-anchor="middle" class="ucat-c-axis">${esc(U.fmtDay(d, { day: "numeric", month: "short" }))}</text>` : "")).join("")}
      ${shown.map((s) => `<g class="ucat-series is-${SERIES_CLASS[s.id]}">${s.points.length > 1 ? `<polyline fill="none" stroke-width="2" points="${s.points.map((p) => x(p.x) + "," + y(p.y)).join(" ")}"/>` : ""}
        ${s.points.map((p) => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="4" tabindex="0" role="img" aria-label="${esc(s.name)}, ${esc(U.fmtDay(p.x))}: ${o.fmt(p.y)}, ${p.n} questions"><title>${esc(s.name)} · ${esc(U.fmtDay(p.x))}: ${o.fmt(p.y)} (n=${p.n})</title></circle>`).join("")}</g>`).join("")}
    </svg>`;
  }
  function barChart(series, hide) {
    const shown = series.filter((s) => !hide.has(s.id));
    const days = axisDays(shown);
    if (!days.length) return `<p class="ucat-chart-empty">No data in this view yet.</p>`;
    const W = 640, H = 220, Lp = 44, B = 30, T = 12, pw = W - Lp - 14, ph = H - B - T;
    const totals = days.map((d) => shown.reduce((a, s) => a + ((s.points.find((p) => p.x === d) || {}).y || 0), 0));
    const max = Math.max(5, ...totals) * 1.15, bw = pw / days.length, y = (v) => T + ph - (v / max) * ph;
    const every = Math.ceil(days.length / 6);
    return `<svg class="ucat-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart of questions answered per day; see the table below for values">
      ${[0, Math.round(max / 2), Math.round(max)].map((v) => `<line x1="${Lp}" x2="${W - 14}" y1="${y(v)}" y2="${y(v)}" class="ucat-c-grid"/><text x="${Lp - 6}" y="${y(v) + 4}" text-anchor="end" class="ucat-c-axis">${v}</text>`).join("")}
      ${days.map((d, i) => { let base = 0; return shown.map((s) => { const p = s.points.find((q) => q.x === d); if (!p || !p.y) return ""; const y0 = y(base + p.y), h = y(base) - y0; base += p.y;
        return `<rect x="${Lp + i * bw + bw * 0.18}" y="${y0}" width="${Math.max(2, bw * 0.64)}" height="${h}" class="ucat-series-fill is-${SERIES_CLASS[s.id]}" tabindex="0" role="img" aria-label="${esc(s.name)}, ${esc(U.fmtDay(d))}: ${p.y} questions"><title>${esc(s.name)} · ${esc(U.fmtDay(d))}: ${p.y}</title></rect>`; }).join("") + (i % every === 0 || i === days.length - 1 ? `<text x="${Lp + i * bw + bw / 2}" y="${H - 10}" text-anchor="middle" class="ucat-c-axis">${esc(U.fmtDay(d, { day: "numeric", month: "short" }))}</text>` : ""); }).join("")}
    </svg>`;
  }
  function mockHistory(mocks) {
    return `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Date</th><th scope="col">Mock</th><th scope="col">Raw marks</th><th scope="col">Share of marks</th></tr></thead><tbody>
      ${mocks.map((s) => { const p = U.pct(s.result.marks, s.result.max); return `<tr><td>${U.fmtDate(s.submittedAt, { day: "numeric", month: "short" })}</td><td><a href="${A.href("/app/results/" + s.id, { from: "mocks" })}">${esc(s.title)}</a></td><td>${U.fmtMarks(s.result.marks)} / ${s.result.max}</td><td><span class="ucat-meter" aria-hidden="true"><span style="width:${p}%"></span></span> ${p}%</td></tr>`; }).join("")}</tbody></table></div>`;
  }
})(window);
