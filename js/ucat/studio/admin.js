/* UCAT Studio: content administration (admin accounts only).
 * Questions, versions, preview through the student player, archive,
 * JSON bulk import and question reports. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon, M = A.marking;
  const STATUSES = [["draft", "Draft"], ["review", "Ready for review"], ["published", "Published"], ["archived", "Archived"]];
  const statusName = (s) => (STATUSES.find((x) => x[0] === s) || [s, s])[1];
  const PAGE = 40;

  function requireAdmin() { const u = A.auth.current(); if (!u || u.role !== "admin") { const e = new Error("Admins only."); e.code = "forbidden"; throw e; } return u; }
  function store() { requireAdmin(); return A.contentStore.load(); }
  function commit(a) { requireAdmin(); A.contentStore.save(a); }
  const FIELDS = ["section", "type", "difficulty", "stimulusId", "format", "prompt", "options", "answer", "statements", "answers", "explanation", "whyWrong", "method", "trap", "lessonId"];
  const pick = (q) => Object.fromEntries(FIELDS.filter((k) => q[k] !== undefined).map((k) => [k, U.clone(q[k])]));

  /* Validation shared by publish and import. Returns a list of messages. */
  function validate(q) {
    const e = [];
    if (!A.section(q.section)) e.push("Choose a section.");
    if (!q.type) e.push("Choose a question type.");
    if (!q.prompt || !q.prompt.trim()) e.push("Write the question stem.");
    if (!q.stimulusId || !A.stimulus(q.stimulusId)) e.push("Choose or create a stimulus.");
    if (!q.explanation || !q.explanation.trim()) e.push("Write an explanation.");
    if (q.format === "multi") {
      if (!Array.isArray(q.statements) || q.statements.length !== 5 || q.statements.some((s) => !String(s).trim())) e.push("Yes/No questions need exactly 5 statements.");
      if (!Array.isArray(q.answers) || q.answers.length !== (q.statements || []).length || q.answers.some((v) => v !== true && v !== false)) e.push("Give a Yes or No answer for every statement.");
    } else if (q.format === "single" || q.format === "rating") {
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 5 || q.options.some((o) => !String(o).trim())) e.push("Give 2 to 5 answer options.");
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) e.push("Mark which option is correct.");
      if (q.format === "rating" && q.options && q.options.length !== 4) e.push("Rating questions use a 4-point scale.");
    } else e.push("Choose an answer format.");
    if (q.whyWrong && q.options && q.whyWrong.length > q.options.length) e.push("There are more “why wrong” notes than options.");
    return e;
  }

  A.pages.admin = {
    title: "Content admin",
    async render(ctx) {
      requireAdmin();
      const view = ctx.query.view || "list";
      if (view === "edit") return editorHtml(ctx);
      if (view === "import") return importHtml(ctx);
      if (view === "reports") return reportsHtml(ctx, await A.db.reports());
      return listHtml(ctx);
    },
    after(root, ctx) {
      root.querySelectorAll("[data-af]").forEach((s) => s.addEventListener("change", () => { A.setQuery({ [s.dataset.af]: s.value, page: "" }); A.rerender(); }));
      const search = root.querySelector("#adm-search");
      if (search) search.addEventListener("input", U.debounce(() => { A.setQuery({ q: search.value, page: "" }); A.rerender(); }, 300));
      if (ctx.query.view === "edit") bindEditor(root, ctx);
      if (ctx.query.view === "import") bindImport(root, ctx);
      root.querySelectorAll("[data-rep]").forEach((s) => s.addEventListener("change", async () => { await A.db.setReportStatus(s.dataset.rep, s.value); UI.toast("Report marked " + s.options[s.selectedIndex].text.toLowerCase() + "."); A.rerender(); }));
    },
    actions: {
      "a-preview": (b) => preview(A.question(b.dataset.id)),
      "a-archive": async (b) => {
        const q = A.question(b.dataset.id);
        const ok = await UI.confirm({ title: `Archive ${q.id}?`, danger: true, confirm: "Archive question", body: "<p>It won't be chosen for new sessions. Past results that used it stay readable.</p>" });
        if (!ok) return;
        const a = store(); if (a.questions[q.id]) a.questions[q.id].status = "archived"; else a.status[q.id] = "archived"; commit(a); UI.toast("Question archived."); A.rerender();
      },
      "a-restore": (b) => { const a = store(), id = b.dataset.id; if (a.questions[id]) a.questions[id].status = "published"; else delete a.status[id]; commit(a); UI.toast("Question restored to published."); A.rerender(); },
      "a-page": (b) => { A.setQuery({ page: b.dataset.page }); A.rerender(); },
    },
  };

  function adminTabs(view) {
    return `<div class="ucat-tabs" role="tablist" aria-label="Admin">${[["list", "Questions"], ["edit", "New question"], ["import", "Bulk import"], ["reports", "Reports"]].map(([v, l]) => `<a role="tab" href="${A.href("/app/admin", { view: v })}" aria-selected="${view === v}" class="${view === v ? "is-on" : ""}">${l}</a>`).join("")}</div>`;
  }

  function listHtml(ctx) {
    const q = ctx.query;
    const all = A.content.order.map((id) => A.question(id)).filter(Boolean);
    const list = all.filter((x) => (!q.q || x.id.toLowerCase().includes(q.q.toLowerCase())) && (!q.section || x.section === q.section) && (!q.type || x.type === q.type) && (!q.status || x.status === q.status));
    const pages = Math.max(1, Math.ceil(list.length / PAGE)), page = Math.min(pages, Math.max(1, parseInt(q.page || "1", 10)));
    const types = q.section ? A.types[q.section] || [] : [];
    return `<div class="ucat-page">${adminTabs("list")}
      <div class="ucat-row ucat-filters"><label>Search ID <input id="adm-search" type="search" value="${esc(q.q || "")}" placeholder="e.g. vr-sleep"></label>
        <label>Section <select data-af="section"><option value="">All</option>${A.examConfig.sections.map((s) => `<option value="${s.id}" ${q.section === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
        <label>Type <select data-af="type" ${q.section ? "" : "disabled"}><option value="">All</option>${types.map((t) => `<option value="${t.id}" ${q.type === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label>
        <label>Status <select data-af="status"><option value="">All</option>${STATUSES.map(([v, l]) => `<option value="${v}" ${q.status === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <a class="ucat-btn ucat-btn-primary" href="${A.href("/app/admin", { view: "edit" })}">${ic("plus")} Create question</a></div>
      <p class="ucat-muted">${plural(list.length, "question")}. Built-in sample questions are generated from the original sample banks; editing one saves a new version.</p>
      <div class="ucat-card ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">ID</th><th scope="col">Section · type</th><th scope="col">Difficulty</th><th scope="col">Status</th><th scope="col">Version</th><th scope="col"><span class="ucat-sr">Actions</span></th></tr></thead><tbody>
        ${list.slice((page - 1) * PAGE, page * PAGE).map((x) => `<tr><td><code>${esc(x.id)}</code>${x.sample ? " " + UI.badge("Sample") : ""}${x.draft ? " " + UI.badge("Unpublished edits", "warn") : ""}<div class="ucat-muted ucat-clip">${esc(x.prompt)}</div></td>
          <td>${esc(A.section(x.section).short)} · ${esc(A.typeName(x.section, x.type))}</td><td>${esc(A.difficultyName(x.difficulty))}</td><td>${UI.badge(statusName(x.status), x.status === "published" ? "good" : x.status === "archived" ? "muted" : "warn")}</td><td>v${x.v || 0}</td>
          <td><div class="ucat-row ucat-row-tight"><a class="ucat-btn ucat-btn-sm" href="${A.href("/app/admin", { view: "edit", id: x.id })}">Edit</a><button type="button" class="ucat-btn ucat-btn-sm" data-act="a-preview" data-id="${esc(x.id)}">Preview</button>
            ${x.status === "archived" ? `<button type="button" class="ucat-btn ucat-btn-sm" data-act="a-restore" data-id="${esc(x.id)}">Restore</button>` : `<button type="button" class="ucat-btn ucat-btn-sm ucat-btn-ghost" data-act="a-archive" data-id="${esc(x.id)}">Archive</button>`}</div></td></tr>`).join("")}
      </tbody></table></div>
      ${pages > 1 ? `<nav class="ucat-pager" aria-label="Pages">${Array.from({ length: pages }, (_, k) => `<button type="button" class="ucat-btn ucat-btn-sm ${k + 1 === page ? "is-on" : ""}" data-act="a-page" data-page="${k + 1}" ${k + 1 === page ? 'aria-current="page"' : ""}>${k + 1}</button>`).join("")}</nav>` : ""}</div>`;
  }

  // ---------------------------------------------------------------- editor
  function editorHtml(ctx) {
    const id = ctx.query.id;
    const live = id ? A.question(id) : null;
    if (id && !live) throw Object.assign(new Error("That question doesn't exist."), { code: "not_found" });
    const src = live ? Object.assign({}, live, live.draft || {}) : { section: "sj", type: "appropriateness", difficulty: "inter", format: "rating", options: ["A very appropriate thing to do", "Appropriate, but not ideal", "Inappropriate, but not awful", "A very inappropriate thing to do"], answer: null, prompt: "", explanation: "", stimulusId: "" };
    ctx.state.edit = { id, live };
    const sec = src.section, stims = Object.values(A.content.stimuli).filter((s) => s.section === sec);
    const opts = (src.options || []).join("\n"), stmts = (src.statements || []).join("\n");
    const types = A.types[sec] || [];
    return `<div class="ucat-page">${adminTabs("edit")}
      <form class="ucat-card ucat-form ucat-editor" novalidate>
        <h2>${live ? `Edit <code>${esc(live.id)}</code> <span class="ucat-muted">(live v${live.v || 0}, ${esc(statusName(live.status))})</span>` : "New question"}</h2>
        ${live && live.status === "published" ? `<p class="ucat-note">${ic("info")} This question is published. Saving a draft keeps the live version unchanged; publishing creates v${(live.v || 0) + 1}. Past results keep the version they used.</p>` : ""}
        <div class="ucat-grid3">
          ${UI.field({ id: "ed-section", label: "Section", type: "select", value: sec, attrs: 'name="section"', options: A.examConfig.sections.map((s) => ({ value: s.id, label: s.name })) })}
          ${UI.field({ id: "ed-type", label: "Type", type: "select", value: src.type, attrs: 'name="type"', options: types.map((t) => ({ value: t.id, label: t.name })) })}
          ${UI.field({ id: "ed-diff", label: "Difficulty", type: "select", value: src.difficulty, attrs: 'name="difficulty"', options: A.difficulties.map((d) => ({ value: d.id, label: d.name })) })}
        </div>
        ${UI.field({ id: "ed-stim", label: "Shared stimulus", type: "select", value: src.stimulusId, attrs: 'name="stimulusId"', options: [{ value: "", label: "Choose…" }, { value: "__new", label: "+ New stimulus" }].concat(stims.map((s) => ({ value: s.id, label: `${s.title} (${s.id})` }))) })}
        <div class="ucat-newstim" hidden>${UI.field({ id: "ed-stitle", label: "New stimulus title", attrs: 'name="stimTitle"' })}${UI.field({ id: "ed-stext", label: "New stimulus text (paragraphs separated by a blank line)", type: "textarea", attrs: 'name="stimText" rows="6"' })}</div>
        ${UI.field({ id: "ed-prompt", label: "Stem", type: "textarea", value: src.prompt, attrs: 'name="prompt" rows="2"' })}
        ${UI.field({ id: "ed-format", label: "Answer format", type: "select", value: src.format, attrs: 'name="format"', options: [{ value: "single", label: "Single choice (2–5 options)" }, { value: "multi", label: "Five Yes/No statements (2 marks, 1 if one wrong)" }, { value: "rating", label: "4-point rating (1 mark exact, 0.5 one step away)" }] })}
        <div data-fmt="single rating">${UI.field({ id: "ed-options", label: "Options (one per line)", type: "textarea", value: opts, attrs: 'name="options" rows="5"' })}
          ${UI.field({ id: "ed-answer", label: "Correct option", type: "select", value: src.answer == null ? "" : src.answer, attrs: 'name="answer"', options: [{ value: "", label: "Choose…" }].concat((src.options || ["", "", "", ""]).map((o, k) => ({ value: k, label: "ABCDE"[k] + (o ? ". " + o.slice(0, 50) : "") }))) })}
          ${UI.field({ id: "ed-why", label: "Why each other option is wrong (one per line, matching option order; leave the correct one blank)", type: "textarea", value: (src.whyWrong || []).join("\n"), attrs: 'name="whyWrong" rows="4"' })}</div>
        <div data-fmt="multi">${UI.field({ id: "ed-stmts", label: "Statements (exactly 5, one per line)", type: "textarea", value: stmts, attrs: 'name="statements" rows="5"' })}
          ${UI.field({ id: "ed-yn", label: "Answers (Y or N for each statement, e.g. YNNYN)", value: (src.answers || []).map((v) => (v ? "Y" : "N")).join(""), attrs: 'name="answers" maxlength="5"' })}</div>
        ${UI.field({ id: "ed-expl", label: "Explanation", type: "textarea", value: src.explanation, attrs: 'name="explanation" rows="3"' })}
        <div class="ucat-grid2">${UI.field({ id: "ed-method", label: "Solving strategy (optional)", type: "textarea", value: src.method || "", attrs: 'name="method" rows="2"' })}${UI.field({ id: "ed-trap", label: "Common trap (optional)", type: "textarea", value: src.trap || "", attrs: 'name="trap" rows="2"' })}</div>
        ${UI.field({ id: "ed-lesson", label: "Related lesson", type: "select", value: src.lessonId || "", attrs: 'name="lessonId"', options: [{ value: "", label: "None" }].concat(Object.entries(A.lessons).map(([k, l]) => ({ value: k, label: l.title }))) })}
        <p class="ucat-help">Marking follows the answer format: ${esc(A.section(sec).marking)}</p>
        <div class="ucat-form-error" role="alert" hidden></div>
        <label class="ucat-check"><input type="checkbox" name="approved"> I've reviewed this question and approve it for publication</label>
        <div class="ucat-form-actions"><a class="ucat-btn ucat-btn-ghost" href="${A.href("/app/admin")}">Back to list</a><span class="ucat-spacer"></span>
          <button type="button" class="ucat-btn" data-ed="preview">Preview</button><button type="button" class="ucat-btn" data-ed="draft">Save draft</button><button type="button" class="ucat-btn" data-ed="review">Mark ready for review</button><button type="button" class="ucat-btn ucat-btn-primary" data-ed="publish">Publish</button></div>
        ${live && live.versions && live.versions.length ? `<details><summary>Version history</summary><ul>${live.versions.map((v) => `<li>v${v.v} · ${v.publishedAt ? U.fmtDateTime(v.publishedAt) : "built-in sample"}</li>`).join("")}<li>v${live.v} (live)</li></ul></details>` : ""}
      </form></div>`;
  }
  function readEditor(f) {
    const d = UI.formData(f);
    const lines = (s) => String(s || "").split("\n").map((x) => x.trim());
    const q = { section: d.section, type: d.type, difficulty: d.difficulty, stimulusId: d.stimulusId, format: d.format, prompt: d.prompt.trim(), explanation: d.explanation.trim(), method: d.method.trim(), trap: d.trap.trim(), lessonId: d.lessonId };
    if (d.format === "multi") { q.statements = lines(d.statements).filter(Boolean); q.answers = String(d.answers || "").toUpperCase().split("").filter((c) => c === "Y" || c === "N").map((c) => c === "Y"); }
    else { q.options = lines(d.options).filter(Boolean); q.answer = d.answer === "" ? null : Number(d.answer); const w = lines(d.whyWrong); q.whyWrong = w.some(Boolean) ? w : undefined; }
    return { q, d };
  }
  function bindEditor(root, ctx) {
    const f = root.querySelector(".ucat-editor");
    const syncFmt = () => f.querySelectorAll("[data-fmt]").forEach((x) => { x.hidden = !x.dataset.fmt.split(" ").includes(f.format.value); });
    const syncStim = () => { root.querySelector(".ucat-newstim").hidden = f.stimulusId.value !== "__new"; };
    f.format.addEventListener("change", syncFmt); f.stimulusId.addEventListener("change", syncStim); syncFmt(); syncStim();
    f.section.addEventListener("change", () => {
      const s = f.section.value;
      f.type.innerHTML = (A.types[s] || []).map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
      f.stimulusId.innerHTML = `<option value="">Choose…</option><option value="__new">+ New stimulus</option>` + Object.values(A.content.stimuli).filter((x) => x.section === s).map((x) => `<option value="${esc(x.id)}">${esc(x.title)} (${esc(x.id)})</option>`).join("");
      syncStim();
    });
    f.options.addEventListener("input", () => { const o = f.options.value.split("\n").map((x) => x.trim()).filter(Boolean); const cur = f.answer.value; f.answer.innerHTML = `<option value="">Choose…</option>` + o.map((x, k) => `<option value="${k}" ${String(k) === cur ? "selected" : ""}>${"ABCDE"[k] || "?"}. ${esc(x.slice(0, 50))}</option>`).join(""); });
    f.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-ed]"); if (!b) return;
      const { q, d } = readEditor(f);
      const errBox = f.querySelector(".ucat-form-error"); errBox.hidden = true;
      const a = store();
      // create stimulus if requested
      if (q.stimulusId === "__new") {
        if (!d.stimTitle.trim() || !d.stimText.trim()) { errBox.innerHTML = `${ic("warn")} Give the new stimulus a title and text.`; errBox.hidden = false; f.stimTitle.focus(); return; }
        const sid = q.section + "-a-" + U.uid("").slice(-6);
        a.stimuli[sid] = { id: sid, section: q.section, title: d.stimTitle.trim(), html: d.stimText.trim().split(/\n\s*\n/).map((p) => "<p>" + esc(p.trim()) + "</p>").join("") };
        commit(a); q.stimulusId = sid;
      }
      if (b.dataset.ed === "preview") { const probs = validate(q); if (probs.length) { errBox.innerHTML = ic("warn") + " Preview needs: " + probs.map(esc).join(" "); errBox.hidden = false; return; } preview(Object.assign({ id: "preview" }, q)); return; }
      const live = ctx.state.edit.live;
      const id = live ? live.id : q.section + "-a-" + U.uid("").slice(-8);
      const a2 = store();
      const rec = a2.questions[id] || (live ? Object.assign(U.clone(live), { versions: live.versions || [] }) : { id, status: "draft", v: 0, versions: [] });
      if (b.dataset.ed === "publish") {
        const probs = validate(q);
        if (!d.approved) probs.push("Tick the approval box to publish.");
        if (probs.length) { errBox.innerHTML = `${ic("warn")} Can't publish yet:<ul>${probs.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`; errBox.hidden = false; errBox.focus && errBox.setAttribute("tabindex", "-1"); errBox.focus(); return; }
        if (rec.v > 0) rec.versions = (rec.versions || []).concat(Object.assign(pick(rec), { v: rec.v, publishedAt: rec.publishedAt || null }));
        Object.assign(rec, q, { status: "published", v: (rec.v || 0) + 1, publishedAt: Date.now(), sample: false, pos: rec.pos != null ? rec.pos : 0 });
        delete rec.draft;
        a2.questions[id] = rec; delete a2.status[id]; commit(a2);
        UI.toast(`Published v${rec.v}.`); A.go("/app/admin", { view: "edit", id }, { replace: true });
        return;
      }
      // Save draft / mark ready for review
      if (rec.status === "published") rec.draft = q; else Object.assign(rec, q, { status: b.dataset.ed === "review" ? "review" : "draft", pos: rec.pos != null ? rec.pos : 0 });
      if (rec.status === "published" && b.dataset.ed === "review") rec.draft.reviewRequested = true;
      a2.questions[id] = rec; commit(a2);
      UI.toast(b.dataset.ed === "review" ? "Saved and marked ready for review." : "Draft saved. Nothing was published.");
      A.go("/app/admin", { view: "edit", id }, { replace: true });
    });
  }

  // ---------------------------------------------------------------- preview
  function preview(q) {
    if (!q) return;
    const st = A.stimulus(q.stimulusId);
    const d = UI.dialog(`<div class="ucat-nav-head"><h2 id="ucatDlgTitle">Preview ${q.id !== "preview" ? `<code>${esc(q.id)}</code>` : ""}</h2><button type="button" class="ucat-iconbtn" data-dlg="close" aria-label="Close preview">${ic("close")}</button></div>
      <p class="ucat-muted">Rendered with the student player. No attempt is recorded.</p>
      <div class="ucat-preview"><section class="ucat-p-stim"><h3 class="ucat-stim-title">${esc(st ? st.title : "")}</h3><div class="ucat-stim-body">${st ? st.html : ""}</div></section>
        <section class="ucat-p-q"><h3 class="ucat-prompt">${esc(q.prompt)}</h3><div class="ucat-p-answers" id="pvAns">${A.player.answerHtml(q, null, false, false)}</div>
          <button type="button" class="ucat-btn ucat-btn-sm" data-dlg="reveal">Show answer</button><div id="pvOut"></div></section></div>`,
    { wide: true, onAction: (a, b, dlg) => {
      if (a !== "reveal") return;
      const box = dlg.el.querySelector("#pvAns");
      let ans = null;
      if (q.format === "multi") ans = q.statements.map((_, k) => { const c = box.querySelector(`[name=ms-${k}]:checked`); return c ? c.value === "Y" : null; });
      else { const c = box.querySelector("[name=opt]:checked"); ans = c ? Number(c.value) : null; }
      if (!M.isComplete(q, ans)) { dlg.el.querySelector("#pvOut").innerHTML = `<p class="ucat-note">Correct answer: ${q.format === "multi" ? q.answers.map((v) => (v ? "Yes" : "No")).join(", ") : "ABCDE"[q.answer] + ". " + esc(q.options[q.answer])}</p><p>${esc(q.explanation)}</p>`; return; }
      box.innerHTML = A.player.answerHtml(q, ans, true, true);
      dlg.el.querySelector("#pvOut").innerHTML = A.player.feedbackHtml(q, ans, q.id).replace(/<button[\s\S]*?<\/button>/, "");
    } });
    d.el.querySelector("#pvAns").addEventListener("change", (e) => { const lab = e.target.closest(".ucat-opt, .ucat-yn"); if (!lab) return; d.el.querySelectorAll(`[name="${e.target.name}"]`).forEach((x) => x.closest("label").classList.toggle("is-on", x.checked)); });
  }

  // ---------------------------------------------------------------- import
  const SAMPLE = JSON.stringify([{ section: "sj", type: "appropriateness", difficulty: "inter", stimulus: { title: "Late to a ward round (sample)", text: "A medical student is running late to a ward round because their bus broke down." }, prompt: "How appropriate is it for the student to message the registrar to say they're running late?", format: "rating", options: ["A very appropriate thing to do", "Appropriate, but not ideal", "Inappropriate, but not awful", "A very inappropriate thing to do"], answer: 0, explanation: "Letting the team know early is courteous and lets them plan." }], null, 2);
  function importHtml(ctx) {
    return `<div class="ucat-page">${adminTabs("import")}<section class="ucat-card"><h2>Bulk import</h2>
      <p>Paste a JSON array of questions. Each item needs <code>section</code>, <code>type</code>, <code>difficulty</code>, <code>prompt</code>, <code>format</code> (<code>single</code>, <code>multi</code> or <code>rating</code>), the options or statements, the answer and an <code>explanation</code>. Give either an existing <code>stimulusId</code> or a new <code>stimulus</code> with <code>title</code> and <code>text</code>. Items are imported as <strong>Ready for review</strong>; nothing is published until approved.</p>
      <details><summary>Example</summary><pre class="ucat-code">${esc(SAMPLE)}</pre></details>
      <form class="ucat-form" novalidate>${UI.field({ id: "imp-json", label: "JSON", type: "textarea", attrs: 'name="json" rows="12" spellcheck="false"' })}
        <div class="ucat-form-actions"><span class="ucat-spacer"></span><button type="button" class="ucat-btn" data-imp="validate">Validate</button></div></form>
      <div id="impOut" role="status" aria-live="polite"></div></section></div>`;
  }
  function bindImport(root) {
    const f = root.querySelector("form"), out = root.querySelector("#impOut");
    let pending = null;
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-imp]"); if (!b) return;
      if (b.dataset.imp === "validate") {
        let arr;
        try { arr = JSON.parse(f.json.value); } catch (ex) { out.innerHTML = `<p class="ucat-err">${ic("warn")} That isn't valid JSON: ${esc(ex.message)}</p>`; pending = null; return; }
        if (!Array.isArray(arr)) { out.innerHTML = `<p class="ucat-err">${ic("warn")} The JSON must be an array of questions.</p>`; return; }
        const rows = arr.map((item, i) => {
          const q = { section: item.section, type: item.type, difficulty: item.difficulty || "inter", format: item.format, prompt: item.prompt, options: item.options, answer: item.answer, statements: item.statements, answers: item.answers, explanation: item.explanation, method: item.method, trap: item.trap, whyWrong: item.whyWrong, stimulusId: item.stimulusId };
          const errs = [];
          if (item.stimulus) { if (!item.stimulus.title || !(item.stimulus.text || item.stimulus.html)) errs.push("Stimulus needs a title and text."); else q.stimulusId = "__pending"; }
          const v = validate(Object.assign({}, q, { stimulusId: q.stimulusId === "__pending" ? Object.keys(A.content.stimuli)[0] : q.stimulusId }));
          if (A.section(q.section) && !(A.types[q.section] || []).some((t) => t.id === q.type)) errs.push(`Unknown type “${q.type}” for ${q.section}.`);
          if (!A.difficulties.some((d) => d.id === q.difficulty)) errs.push("Difficulty must be intro, inter or chall.");
          return { i, item, q, errs: errs.concat(v) };
        });
        const ok = rows.filter((r) => !r.errs.length), bad = rows.filter((r) => r.errs.length);
        pending = ok;
        out.innerHTML = `<h3>Preview</h3><p><strong>${ok.length}</strong> ready to import · <strong>${bad.length}</strong> with errors</p>
          ${bad.length ? `<ul class="ucat-err-list">${bad.map((r) => `<li>Item ${r.i + 1}: ${r.errs.map(esc).join(" ")}</li>`).join("")}</ul>` : ""}
          ${ok.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">#</th><th scope="col">Section · type</th><th scope="col">Stem</th></tr></thead><tbody>${ok.map((r) => `<tr><td>${r.i + 1}</td><td>${esc(r.q.section)} · ${esc(r.q.type)}</td><td>${esc(r.q.prompt)}</td></tr>`).join("")}</tbody></table></div>
            <button type="button" class="ucat-btn ucat-btn-primary" data-imp="confirm">Import ${plural(ok.length, "question")}${bad.length ? `, skip ${bad.length}` : ""}</button>` : ""}`;
      }
      if (b.dataset.imp === "confirm" && pending) {
        const ok = await UI.confirm({ title: "Import questions?", confirm: `Import ${plural(pending.length, "question")}`, body: `<p>They'll be added as <strong>Ready for review</strong> and won't appear to students until published.</p>` });
        if (!ok) return;
        const a = store(); let imported = 0; const failed = [];
        pending.forEach((r) => {
          try {
            if (r.item.stimulus) { const sid = r.q.section + "-a-" + U.uid("").slice(-6); a.stimuli[sid] = { id: sid, section: r.q.section, title: r.item.stimulus.title, html: r.item.stimulus.html || String(r.item.stimulus.text).split(/\n\s*\n/).map((p) => "<p>" + esc(p.trim()) + "</p>").join("") }; r.q.stimulusId = sid; }
            const id = r.q.section + "-a-" + U.uid("").slice(-8);
            a.questions[id] = Object.assign({ id, status: "review", v: 0, versions: [], pos: 0 }, r.q); imported++;
          } catch (ex) { failed.push(r.i + 1); }
        });
        try { commit(a); } catch (ex) { out.innerHTML = `<p class="ucat-err">${ic("warn")} Import failed: ${esc(ex.message)}. Nothing was saved.</p>`; return; }
        pending = null;
        out.innerHTML = `<p class="ucat-note is-good">${ic("check")} Imported ${plural(imported, "question")}${failed.length ? `; ${failed.length} failed (items ${failed.join(", ")})` : ""}. <a href="${A.href("/app/admin", { status: "review" })}">Review them</a>.</p>`;
      }
    });
  }

  // ---------------------------------------------------------------- reports
  function reportsHtml(ctx, reports) {
    return `<div class="ucat-page">${adminTabs("reports")}<section class="ucat-card"><h2>Question reports</h2>
      ${reports.length ? `<div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Date</th><th scope="col">Question</th><th scope="col">Category</th><th scope="col">Details</th><th scope="col">Status</th><th scope="col">History</th></tr></thead><tbody>
        ${reports.map((r) => `<tr><td>${U.fmtDate(r.createdAt, { day: "numeric", month: "short" })}</td><td><a href="${A.href("/app/admin", { view: "edit", id: r.questionId })}"><code>${esc(r.questionId)}</code></a> v${r.version}</td><td>${esc((A.practiceRules.reportCategories.find((c) => c.id === r.category) || {}).name || r.category)}</td><td>${esc(r.text || "–")}</td>
          <td><select data-rep="${r.id}" aria-label="Status">${[["open", "Open"], ["investigating", "Investigating"], ["resolved", "Resolved"]].map(([v, l]) => `<option value="${v}" ${r.status === v ? "selected" : ""}>${l}</option>`).join("")}</select></td>
          <td><ul class="ucat-small">${r.history.map((h) => `<li>${U.fmtDateTime(h.at)}: ${esc(h.status)} (${esc(h.by)})</li>`).join("")}</ul></td></tr>`).join("")}</tbody></table></div>`
      : UI.empty("No reports", "Reports students send from question review appear here.")}</section></div>`;
  }
})(window);
