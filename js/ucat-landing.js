/* UCAT Mentor public landing page: sample question, student stories wall,
   "How practice works" tabs and the contact form. Plain JS, no globals
   except window.UCATLanding (used by tests). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const CFG = window.UCAT_LANDING || {};
  const params = new URLSearchParams(location.search);
  const DEV = document.documentElement.hasAttribute("data-dev") || params.get("dev") === "1";
  const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
  const show = (key, on) => $$(`[data-needs="${key}"]`).forEach((n) => { n.hidden = !on; });

  /* ---------- 1. Sample question (never saved anywhere) ---------- */
  const SAMPLES = [
    {
      prompt: "How much do 350 masks cost?",
      options: ["$37.50", "$43.75", "$50.00", "$21.88"],
      answer: 1,
      work: ["350 ÷ 50 = 7 boxes", "7 × $6.25 = $43.75"],
      right: "Work out the boxes first, then multiply by the box price.",
    },
    {
      prompt: "The clinic needs 1,250 gloves. How much will they pay?",
      options: ["$100.80", "$105.00", "$109.20", "$117.60"],
      answer: 2,
      work: ["1,250 ÷ 100 = 12.5, so 13 whole boxes", "13 × $8.40 = $109.20"],
      right: "Boxes are sold whole, so 12.5 rounds up to 13.",
    },
    {
      prompt: "With $50, what is the largest number of swabs the clinic can buy?",
      options: ["10", "1,800", "2,000", "2,040"],
      answer: 2,
      work: ["$50 ÷ $4.90 = 10.2, so 10 whole boxes", "10 × 200 = 2,000 swabs"],
      right: "Round down to whole boxes, then convert boxes to swabs.",
    },
  ];
  let qi = 0, secs = 0, tick = 0;
  const flags = new Set(), done = new Map(); // in memory only, never saved
  const form = $("#sample");
  const fmt = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  function startTimer() {
    clearInterval(tick); secs = 0; $("#lp-timer").textContent = fmt(0);
    tick = setInterval(() => { if (!document.hidden) { secs++; $("#lp-timer").textContent = fmt(secs); } }, 1000);
  }
  function renderSample() {
    const q = SAMPLES[qi];
    $("#lp-q-prompt").textContent = q.prompt;
    const box = $("#lp-opts"); box.textContent = "";
    q.options.forEach((o, i) => {
      const lab = el("label", "lp-opt");
      const inp = el("input"); inp.type = "radio"; inp.name = "lp-ans"; inp.value = String(i);
      lab.append(inp, el("span", "lp-opt-l", "ABCD"[i]), el("span", "lp-opt-t", o));
      box.append(lab);
    });
    $("#lp-feedback").textContent = ""; $("#lp-feedback").className = "lp-feedback";
    $("#lp-check").disabled = false;
    $("#lp-q-count").textContent = `${qi + 1} of ${SAMPLES.length}`;
    $("#lp-prev").disabled = qi === 0;
    $("#lp-another").disabled = qi === SAMPLES.length - 1;
    $("#lp-flag").setAttribute("aria-pressed", String(flags.has(qi)));
    const prev = done.get(qi);
    if (prev) { form.querySelector(`input[value="${prev.pick}"]`).checked = true; check(prev.secs); }
    else startTimer();
  }
  function check(fixedSecs) {
    const q = SAMPLES[qi];
    const pick = form.querySelector("input[name=lp-ans]:checked");
    const fb = $("#lp-feedback");
    if (!pick) { fb.className = "lp-feedback is-hint"; fb.textContent = "Pick an answer first."; return; }
    clearInterval(tick);
    const took = fixedSecs != null ? fixedSecs : secs; $("#lp-timer").textContent = fmt(took);
    done.set(qi, { pick: pick.value, secs: took });
    const ok = Number(pick.value) === q.answer;
    $$("input[name=lp-ans]", form).forEach((inp) => {
      inp.disabled = true;
      const lab = inp.closest(".lp-opt");
      if (Number(inp.value) === q.answer) lab.classList.add("is-right");
      else if (inp === pick) lab.classList.add("is-wrong");
    });
    fb.className = "lp-feedback " + (ok ? "is-right" : "is-wrong"); fb.textContent = "";
    const head = el("p", "lp-fb-head");
    head.append(el("strong", null, ok ? "Correct." : `Not quite. It's ${"ABCD"[q.answer]}, ${q.options[q.answer]}.`), el("span", "lp-fb-time", `${fmt(took)} on this one`));
    fb.append(head);
    const ol = el("ol", "lp-work"); q.work.forEach((w) => ol.append(el("li", null, w))); fb.append(ol);
    fb.append(el("p", null, q.right));
    $("#lp-check").disabled = true;
  }
  form.addEventListener("submit", (e) => {
    e.preventDefault(); check();
    if ($("#lp-check").disabled) ($("#lp-another").disabled ? $("#lp-prev") : $("#lp-another")).focus();
  });
  const go = (d) => {
    qi = Math.min(SAMPLES.length - 1, Math.max(0, qi + d)); renderSample();
    const f = form.querySelector("input[name=lp-ans]:not(:disabled)");
    (f || $("#lp-flag")).focus();
  };
  $("#lp-another").addEventListener("click", () => go(1));
  $("#lp-prev").addEventListener("click", () => go(-1));
  $("#lp-flag").addEventListener("click", (e) => {
    if (flags.has(qi)) flags.delete(qi); else flags.add(qi);
    e.currentTarget.setAttribute("aria-pressed", String(flags.has(qi)));
  });
  let calc = null;
  $("#lp-calc").addEventListener("click", (e) => {
    if (!window.UCATCalc) return;
    if (!calc) calc = UCATCalc.create();
    calc.toggle(); e.currentTarget.setAttribute("aria-pressed", String(calc.isOpen()));
    if (calc.isOpen()) { const k = calc.el.querySelector("button[data-k='7']"); k && k.focus(); }
  });
  document.addEventListener("click", (e) => { if (calc && e.target.closest(".ucat-calc-close")) $("#lp-calc").setAttribute("aria-pressed", "false"); });
  renderSample();

  /* ---------- 2. Card walls: build notes, student stories, reviews ---------- */
  const KINDS = ["experience", "platform"];

  // Student material: keep only well-formed, approved, non-withdrawn items. Each id appears once.
  function normalise(raw) {
    const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.stories) ? raw.stories : []);
    const seen = new Set(); const out = [];
    for (const s of list) {
      if (!s || typeof s !== "object" || s.withdrawn || s.approved === false) continue;
      const id = typeof s.id === "string" && s.id.trim(); if (!id || seen.has(id)) continue;
      if (!KINDS.includes(s.kind)) continue;
      const quote = typeof s.quote === "string" ? s.quote.trim() : "";
      const video = s.video && typeof s.video.src === "string" && s.video.src ? s.video : null;
      if (!quote && !video) continue;
      const name = typeof s.name === "string" && s.name.trim() ? s.name.trim() : "Anonymous";
      const topic = s.kind === "platform" ? "Using UCAT Mentor" : (typeof s.topic === "string" && s.topic.trim()) || "Test day";
      const hl = typeof s.highlight === "string" && s.highlight && quote.includes(s.highlight) ? s.highlight : null;
      const ex = typeof s.excerpt === "string" && s.excerpt && quote.includes(s.excerpt) && s.excerpt.length < quote.length ? s.excerpt : null;
      seen.add(id);
      out.push({ id, kind: s.kind, topic, quote, name, anon: /^anonymous$/i.test(name), initials: typeof s.initials === "string" ? s.initials.slice(0, 3) : "",
        status: typeof s.status === "string" ? s.status : "", year: s.year ? String(s.year) : "", highlight: hl, excerpt: ex,
        portrait: typeof s.portrait === "string" ? s.portrait : "", video, transcript: typeof s.transcript === "string" ? s.transcript : "" });
    }
    return out;
  }
  function quoteNode(text, hl) {
    const p = el("p");
    const i = hl ? text.indexOf(hl) : -1;
    if (i < 0) { p.textContent = text; return p; }
    p.append(document.createTextNode(text.slice(0, i)), el("mark", "lp-hl", hl), document.createTextNode(text.slice(i + hl.length)));
    return p;
  }
  const LINE_FACE = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="15" r="6"/><path d="M9 33c1.5-6 6-9 11-9s9.5 3 11 9"/></svg>';
  function byline(s) {
    const by = el("div", "lp-by");
    const av = el("span", "lp-av");
    if (s.portrait) { const img = el("img"); img.src = s.portrait; img.alt = ""; img.loading = "lazy"; av.append(img); }
    else if (!s.anon && (s.initials || s.name)) av.textContent = s.initials || s.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    else av.innerHTML = LINE_FACE;
    av.setAttribute("aria-hidden", "true");
    const who = el("div", "lp-who"); who.append(el("strong", null, s.name));
    const meta = [s.status, s.year && `UCAT ${s.year}`].filter(Boolean).join(" · ");
    if (meta) who.append(el("span", null, meta));
    by.append(av, who); return by;
  }
  function topicNode(s) {
    const t = el("p", "lp-topic", s.topic);
    if (s.kind === "platform") t.append(el("span", "lp-kind", "Platform review"));
    return t;
  }
  function noteBody(s, head) { const f = document.createDocumentFragment(); f.append(el(head, "lp-note-t", s.title), el("p", "lp-note-b", s.body)); return f; }
  function card(s) {
    const li = el("li", "lp-card");
    li.dataset.id = s.id;
    li.append(topicNode(s));
    if (s.kind === "note") {
      li.classList.add("lp-card-note");
      li.dataset.len = s.body.length < 170 ? "s" : s.body.length < 250 ? "m" : "l";
      li.append(noteBody(s, "h3"));
      return li;
    }
    const len = (s.excerpt || s.quote).length;
    li.dataset.len = s.video ? "v" : len < 120 ? "s" : len < 220 ? "m" : "l";
    if (s.video) {
      li.classList.add("lp-card-video");
      const b = el("button", "lp-play"); b.type = "button"; b.dataset.story = s.id; b.dataset.open = "video";
      b.setAttribute("aria-label", `Play video from ${s.name}`);
      if (s.video.poster) { const img = el("img"); img.src = s.video.poster; img.alt = ""; img.loading = "lazy"; b.append(img); }
      b.append(el("span", "lp-play-i")); li.append(b);
      if (s.quote) li.append(el("p", "lp-caption", s.excerpt || s.quote));
    } else {
      const bq = el("blockquote", "lp-quote"); bq.append(quoteNode(s.excerpt || s.quote, s.highlight)); li.append(bq);
      if (s.excerpt) { const b = el("button", "lp-more", "Read full response"); b.type = "button"; b.dataset.story = s.id; b.dataset.open = "full"; li.append(b); }
    }
    li.append(byline(s));
    return li;
  }

  const SPEEDS = [18, 14, 16]; // px per second; odd rows move left, even rows right
  const walls = {};
  let activeWall = null; // the wall whose dialog is open

  // opts: { rows: [{ key, label }] | null, minTwo: n }  rows = fixed labelled rows (notes)
  function makeWall(section, opts = {}) {
    const q = (s) => section.querySelector(`[data-w="${s}"]`);
    const wall = q("wall");
    const W = { items: [], rows: [], paused: false, hold: new Set(), visible: true, raf: 0, last: 0, mode: "", section, opts };
    const running = () => !W.paused && !W.hold.size && W.visible && !document.hidden && W.rows.some((r) => r.moving);
    const onWall = () => W.items.filter((s) => s.wall !== false);

    function pickMode() {
      const n = onWall().length, w = innerWidth;
      if (n <= 2) return "still";
      if (w < 720) return "swipe";
      if (opts.rows) return "two";
      return n >= 8 && w >= 1024 ? "two" : "one";
    }
    function groups() {
      const items = onWall();
      if (opts.rows) {
        const byRow = opts.rows.map((r) => items.filter((s) => s.row === r.key));
        if (W.mode !== "swipe" && W.mode !== "still") return byRow.map((list, i) => ({ list, label: opts.rows[i].label }));
        const mixed = []; // phones: interleave the two kinds of card
        for (let i = 0; i < Math.max(...byRow.map((l) => l.length)); i++) byRow.forEach((l) => { if (l[i]) mixed.push(l[i]); });
        return [{ list: mixed }];
      }
      const rowsN = W.mode === "two" ? 2 : 1;
      return Array.from({ length: rowsN }, (_, r) => ({ list: items.filter((_, i) => i % rowsN === r) }));
    }
    function build() {
      cancelAnimationFrame(W.raf); W.raf = 0;
      const n = W.items.length;
      section.hidden = !n; show(section.dataset.section, !!n);
      wall.textContent = ""; W.rows = [];
      if (!n) return;
      W.mode = pickMode();
      wall.className = "lp-wall is-" + W.mode + (opts.rows ? " is-labelled" : "");
      const gs = groups();
      gs.forEach((g, r) => {
        if (g.label) wall.append(el("p", "lp-row-label", g.label));
        const ul = el("ul", "lp-row");
        ul.setAttribute("aria-label", g.label || (gs.length === 2 ? `Row ${r + 1}` : section.querySelector("h2").textContent));
        g.list.forEach((s) => ul.append(card(s)));
        const vp = el("div", "lp-track"); vp.append(ul); wall.append(vp);
        W.rows.push({ vp, ul, dir: r % 2 === 0 ? 1 : -1, speed: SPEEDS[r] || 14, pos: 0, set: 0, moving: false });
      });
      // Clone a row only when it can loop seamlessly and motion is wanted.
      const canMove = !reduceMQ.matches && (W.mode === "one" || W.mode === "two");
      W.rows.forEach((row, r) => {
        const origs = Array.from(row.ul.children); if (!origs.length) return;
        if (canMove && row.ul.scrollWidth > row.vp.clientWidth + 160) {
          origs.forEach((c) => { const k = c.cloneNode(true); k.setAttribute("aria-hidden", "true"); k.inert = true; k.classList.add("is-clone"); row.ul.append(k); });
          row.set = row.ul.children[origs.length].offsetLeft - origs[0].offsetLeft;
          row.moving = true;
          row.pos = r % 2 === 0 ? (r ? origs[0].offsetWidth / 2 : 0) : Math.max(1, row.set - origs[0].offsetWidth / 3); // stagger rows
          row.vp.scrollLeft = row.pos;
        }
        row.vp.classList.toggle("is-snap", !row.moving);
      });
      syncToggle();
      W.last = 0; W.raf = requestAnimationFrame(tick);
    }
    function tick(t) {
      const dt = W.last ? Math.min((t - W.last) / 1000, 0.1) : 0; W.last = t;
      if (running()) {
        W.rows.forEach((row) => {
          if (!row.moving) return;
          row.pos += row.dir * row.speed * dt;
          if (row.dir > 0 && row.pos >= row.set) row.pos -= row.set;
          if (row.dir < 0 && row.pos <= 0) row.pos += row.set;
          row.vp.scrollLeft = row.pos;
        });
      }
      W.raf = requestAnimationFrame(tick);
    }
    function syncToggle() {
      const tg = q("toggle");
      tg.hidden = !W.rows.some((r) => r.moving);
      tg.setAttribute("aria-pressed", String(W.paused));
      tg.setAttribute("aria-label", W.paused ? "Play" : "Pause");
      tg.classList.toggle("is-paused", W.paused);
      const still = W.mode === "still" && W.items.length === onWall().length;
      section.querySelector(".lp-wall-ctrls").hidden = still;
      q("prev").hidden = q("next").hidden = W.mode === "still";
    }
    function userPause() {
      if (!W.paused) { W.paused = true; syncToggle(); }
      W.rows.forEach((r) => { r.pos = r.vp.scrollLeft; });
    }
    function step(dir) {
      userPause();
      const smooth = reduceMQ.matches ? "auto" : "smooth";
      W.rows.forEach((row) => {
        const first = row.ul.children[0]; if (!first) return;
        const gap = parseFloat(getComputedStyle(row.ul).columnGap) || 20;
        const d = first.offsetWidth + gap;
        if (row.moving) {
          if (dir < 0 && row.vp.scrollLeft < d) row.vp.scrollLeft += row.set;
          if (dir > 0 && row.vp.scrollLeft + d > row.set + 1) row.vp.scrollLeft -= row.set;
        }
        row.vp.scrollBy({ left: dir * d, behavior: smooth });
        row.pos = row.vp.scrollLeft + dir * d;
      });
    }
    q("prev").addEventListener("click", () => step(-1));
    q("next").addEventListener("click", () => step(1));
    q("toggle").addEventListener("click", () => {
      W.paused = !W.paused;
      if (!W.paused) W.rows.forEach((r) => { r.pos = r.vp.scrollLeft || r.pos; if (r.moving && r.pos <= 0) r.pos = r.set; });
      syncToggle();
    });
    q("all").addEventListener("click", (e) => openAll(W, e.currentTarget));
    wall.addEventListener("mouseenter", () => W.hold.add("hover"));
    wall.addEventListener("mouseleave", () => W.hold.delete("hover"));
    wall.addEventListener("focusin", () => { W.hold.add("focus"); wall.classList.add("has-focus"); });
    wall.addEventListener("focusout", (e) => { if (!wall.contains(e.relatedTarget)) { W.hold.delete("focus"); wall.classList.remove("has-focus"); W.rows.forEach((r) => { r.pos = r.vp.scrollLeft; }); } });
    // Any hands-on scrolling (drag, touch, trackpad, arrow keys) counts as manual navigation.
    wall.addEventListener("pointerdown", (e) => { if (!e.target.closest("button")) userPause(); });
    wall.addEventListener("touchstart", userPause, { passive: true });
    wall.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) userPause(); }, { passive: true });
    wall.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); } });
    if ("IntersectionObserver" in window) new IntersectionObserver((ents) => { W.visible = ents[0].isIntersecting; W.last = 0; }).observe(wall);
    let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (W.items.length && pickMode() !== W.mode) build(); }, 150); });
    reduceMQ.addEventListener && reduceMQ.addEventListener("change", () => W.items.length && build());
    document.addEventListener("visibilitychange", () => { W.last = 0; });
    W.set = (items, fixture) => { W.items = items; W.paused = false; W.hold.delete("dialog"); const d = q("devnote"); if (d) d.hidden = !fixture; build(); return items.length; };
    return W;
  }

  // Dialogs: the full stationary list (filterable) and a single full response / video.
  const dlgAll = $("#lp-all"), dlgOne = $("#lp-one");
  let returnTo = null, returnY = 0;
  function openDialog(d, from) {
    returnTo = from || document.activeElement; returnY = scrollY;
    if (activeWall) activeWall.hold.add("dialog");
    d.showModal();
  }
  [dlgAll, dlgOne].forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    d.addEventListener("close", () => {
      $$("video", d).forEach((v) => v.pause());
      if (d === dlgOne) $("#lp-one-body").textContent = "";
      if (!dlgAll.open && !dlgOne.open && activeWall) activeWall.hold.delete("dialog");
      if (scrollY !== returnY) scrollTo(0, returnY);
      if (returnTo && document.contains(returnTo)) returnTo.focus({ preventScroll: true });
    });
  });
  function fullBody(s) {
    const wrap = el("div", "lp-one");
    if (s.video) {
      const v = el("video"); v.controls = true; v.playsInline = true; v.preload = "metadata"; v.src = s.video.src;
      if (s.video.poster) v.poster = s.video.poster;
      if (s.video.captions) { const tr = el("track"); tr.kind = "captions"; tr.src = s.video.captions; tr.srclang = "en"; tr.label = "English"; tr.default = true; v.append(tr); }
      wrap.append(v);
      if (s.transcript || s.quote) { const det = el("details", "lp-transcript"); det.append(el("summary", null, "Transcript"), el("p", null, s.transcript || s.quote)); wrap.append(det); }
    } else {
      const bq = el("blockquote", "lp-quote"); bq.append(quoteNode(s.quote, s.highlight)); wrap.append(bq);
    }
    wrap.append(byline(s)); return wrap;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-open]"); if (!b) return;
    const sec = b.closest("[data-section]");
    const w = sec ? walls[sec.dataset.section] : activeWall; if (!w) return;
    const s = w.items.find((x) => x.id === b.dataset.story); if (!s) return;
    activeWall = w;
    $("#lp-one-h").textContent = s.topic;
    $("#lp-one-body").textContent = ""; $("#lp-one-body").append(fullBody(s));
    openDialog(dlgOne, b);
    if (s.video) { const v = $("#lp-one-body video"); v && v.focus(); }
  });

  let filter = "all";
  const NOUN = { notes: ["note", "notes"], stories: ["story", "stories"], reviews: ["review", "reviews"] };
  function renderList(W) {
    const list = $("#lp-list"); list.textContent = "";
    const shown = W.items.filter((s) => filter === "all" || s.topic === filter);
    shown.forEach((s) => {
      const li = el("li", "lp-item"); li.append(topicNode(s));
      if (s.kind === "note") { li.classList.add("lp-item-note"); li.append(noteBody(s, "h3")); list.append(li); return; }
      if (s.video) {
        const b = el("button", "lp-textbtn", "Watch video"); b.type = "button"; b.dataset.story = s.id; b.dataset.open = "video"; li.append(b);
        if (s.transcript || s.quote) li.append(el("p", "lp-caption", s.transcript || s.quote));
      } else if (s.excerpt) {
        const bq = el("blockquote", "lp-quote"); const short = quoteNode(s.excerpt, s.highlight); const full = quoteNode(s.quote, s.highlight); full.hidden = true;
        bq.append(short, full); li.append(bq);
        const b = el("button", "lp-textbtn", "Read full response"); b.type = "button"; b.setAttribute("aria-expanded", "false");
        b.addEventListener("click", () => { const open = full.hidden; full.hidden = !open; short.hidden = open; b.setAttribute("aria-expanded", String(open)); b.textContent = open ? "Show less" : "Read full response"; });
        li.append(b);
      } else {
        const bq = el("blockquote", "lp-quote"); bq.append(quoteNode(s.quote, s.highlight)); li.append(bq);
      }
      li.append(byline(s)); list.append(li);
    });
    const [one, many] = NOUN[W.section.dataset.section] || ["item", "items"];
    $("#lp-count").textContent = `${shown.length} ${shown.length === 1 ? one : many}`;
  }
  function renderFilters(W) {
    const box = $("#lp-filters"); box.textContent = "";
    const topics = [...new Set(W.items.map((s) => s.topic))];
    box.hidden = topics.length < 2;
    [["all", "All"], ...topics.map((t) => [t, t])].forEach(([v, label]) => {
      const lab = el("label", "lp-chip"); const inp = el("input"); inp.type = "radio"; inp.name = "lp-filter"; inp.value = v; inp.checked = v === filter;
      inp.addEventListener("change", () => { filter = v; renderList(W); });
      lab.append(inp, el("span", null, label)); box.append(lab);
    });
  }
  function openAll(W, from) {
    activeWall = W; filter = "all";
    $("#lp-all-h").textContent = W.section.querySelector("h2").textContent;
    renderFilters(W); renderList(W); openDialog(dlgAll, from); $("#lp-all [data-close]").focus();
  }

  function setSurvey(raw) {
    const sv = raw && !Array.isArray(raw) && raw.survey; if (!sv) return;
    const body = walls.stories.section.querySelector('[data-w="about"]');
    const add = (label, v) => { if (v) { const p = el("p"); p.append(el("strong", null, label + ": "), document.createTextNode(String(v))); body.prepend(p); } };
    add("Respondents", sv.respondents); add("Collected", sv.period); add("We asked", sv.question);
  }
  // Experience stories and platform reviews come from the same approved file but never share a section.
  function setStories(raw, opts = {}) {
    const all = normalise(raw);
    setSurvey(raw);
    walls.stories.set(all.filter((s) => s.kind === "experience"), opts.fixture);
    return all.length;
  }
  async function getJSON(url, fallback) { try { const r = await fetch(url, { cache: "no-cache" }); return r.ok ? await r.json() : fallback; } catch (_) { return fallback; } }
  async function loadWalls() {
    const n = Number(params.get("fixtures") || document.documentElement.dataset.fixtures || 0);
    if (DEV && n) {
      setStories((await getJSON("tests/fixtures/stories.json", [])).slice(0, n), { fixture: true }); return;
    }
    setStories(await getJSON("data/student-stories.json", []));
  }
  walls.stories = makeWall($('[data-section="stories"]'));

  /* ---------- 3. How practice works ---------- */
  const HOW = {
    choose: { text: "Pick a subtest and the question types you want to work on.", img: "img/how-choose.jpg", alt: "The practice builder with Quantitative Reasoning selected, its question categories and a two-set summary bar." },
    pace: { text: "Get feedback as you go, practise untimed or work against the clock.", img: "img/how-pace.jpg", alt: "A Quantitative Reasoning question in tutor mode, showing the checked answer and its explanation." },
    review: { text: "Check the explanation, see how long you spent and save a question for later.", img: "img/how-review.jpg", alt: "The question review screen with your answer, the correct answer, the time taken and the explanation." },
  };
  const tabs = $$("[data-how]");
  function selectTab(t, focus) {
    tabs.forEach((b) => { const on = b === t; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    const h = HOW[t.dataset.how];
    $("#lp-how-text").textContent = h.text;
    const img = $("#lp-how-img"); img.src = h.img; img.alt = h.alt;
    $("#lp-how-panel").setAttribute("aria-labelledby", t.id);
    if (focus) t.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t));
    t.addEventListener("keydown", (e) => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (k) { e.preventDefault(); selectTab(tabs[(i + k + tabs.length) % tabs.length], true); }
      if (e.key === "Home") { e.preventDefault(); selectTab(tabs[0], true); }
      if (e.key === "End") { e.preventDefault(); selectTab(tabs[tabs.length - 1], true); }
    });
  });
  Object.values(HOW).forEach((h) => { const i = new Image(); i.src = h.img; });

  /* ---------- 4. Contact ---------- */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function initContact() {
    const endpoint = (CFG.contactEndpoint || "").trim(), email = (CFG.contactEmail || "").trim();
    const on = !!(endpoint || email || DEV);
    $("#contact").hidden = !on; show("contact", on);
    if (!on) return;
    if (CFG.privacyHref) { const p = $("#lp-privacy"); p.hidden = false; p.append("Read the "); const a = el("a", null, "privacy policy"); a.href = CFG.privacyHref; p.append(a, "."); }
    const f = $("#lp-contact-form");
    if (!endpoint && email) {
      f.hidden = true; const m = $("#lp-mailto"); m.hidden = false;
      const a = el("a", "lp-btn lp-btn-primary lp-btn-block", "Email me"); a.href = "mailto:" + encodeURIComponent(email).replace("%40", "@");
      m.append(a, el("span", "lp-mailto-addr", email)); return;
    }
    $("#lp-contact-dev").hidden = !!endpoint;
    let sending = false;
    const setErr = (name, msg) => {
      const inp = f.elements[name], p = $(`#lp-${name === "message" ? "msg" : name}-err`);
      p.textContent = msg || ""; inp.setAttribute("aria-invalid", msg ? "true" : "false");
      if (msg) inp.setAttribute("aria-describedby", p.id); else inp.removeAttribute("aria-describedby");
      return !msg;
    };
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); if (sending) return;
      const d = { name: f.elements.name.value.trim(), email: f.elements.email.value.trim(), message: f.elements.message.value.trim() };
      const ok = [
        setErr("name", d.name ? null : "Enter your name."),
        setErr("email", !d.email ? "Enter your email." : EMAIL_RE.test(d.email) ? null : "Enter a valid email, like name@example.com."),
        setErr("message", d.message.length >= 5 ? null : "Write a short message."),
      ];
      const status = $("#lp-form-status");
      if (ok.includes(false)) { f.querySelector("[aria-invalid=true]").focus(); status.textContent = ""; return; }
      if (!endpoint) { status.className = "lp-form-status is-err"; status.textContent = "This form isn't connected yet, so nothing was sent."; return; }
      sending = true; const btn = $("#lp-send"); btn.disabled = true; btn.textContent = "Sending…"; status.className = "lp-form-status"; status.textContent = "";
      try {
        const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(d) });
        if (!res.ok) throw new Error(String(res.status));
        f.reset(); status.className = "lp-form-status is-ok"; status.textContent = "Thanks, your message was sent. I'll reply by email.";
      } catch (_) {
        status.className = "lp-form-status is-err"; status.textContent = "That didn't send. Your message is still here, so try again in a moment.";
      } finally { sending = false; btn.disabled = false; btn.textContent = "Send message"; }
    });
  }

  /* ---------- 5. Share your UCAT experience (kept private; nothing is published automatically) ---------- */
  function initShare() {
    const endpoint = (CFG.contactEndpoint || "").trim();
    const sec = $("#share"); sec.hidden = !(endpoint || DEV);
    if (sec.hidden) return;
    $("#lp-share-dev").hidden = !!endpoint;
    const f = $("#lp-share-form"), status = $("#lp-share-status"), btn = $("#lp-share-send");
    let sending = false;
    const err = (inp, p, msg) => { p.textContent = msg || ""; inp.setAttribute("aria-invalid", msg ? "true" : "false"); if (msg) inp.setAttribute("aria-describedby", p.id); else inp.removeAttribute("aria-describedby"); return !msg; };
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); if (sending) return;
      const d = { type: "ucat-experience", experience: f.elements.experience.value.trim(), name: f.elements.name.value.trim(), year: f.elements.year.value.trim(), consentToQuote: f.elements.consent.checked };
      const ok = [
        err(f.elements.experience, $("#lp-exp-err"), d.experience.length >= 10 ? null : "Tell us a little more (a sentence or two)."),
        err(f.elements.year, $("#lp-exp-year-err"), !d.year || /^20\d\d$/.test(d.year) ? null : "Use a year like 2025."),
      ];
      if (ok.includes(false)) { f.querySelector("[aria-invalid=true]").focus(); status.textContent = ""; return; }
      if (!endpoint) { status.className = "lp-form-status is-err"; status.textContent = "This form isn't connected yet, so nothing was sent."; return; }
      sending = true; btn.disabled = true; btn.textContent = "Sending…"; status.className = "lp-form-status"; status.textContent = "";
      try {
        const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(d) });
        if (!res.ok) throw new Error(String(res.status));
        f.reset(); status.className = "lp-form-status is-ok"; status.textContent = "Thanks for sharing. It stays private unless you said we can quote it.";
      } catch (_) {
        status.className = "lp-form-status is-err"; status.textContent = "That didn't send. Your answer is still here, so try again in a moment.";
      } finally { sending = false; btn.disabled = false; btn.textContent = "Share"; }
    });
  }

  /* ---------- Smooth bits: header shadow on scroll, sections fade in ---------- */
  (function smooth() {
    const nav = $(".lp-nav");
    const onScroll = () => nav.classList.toggle("is-scrolled", scrollY > 8);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    if (reduceMQ.matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$(".lp-stories-intro, .lp-share, .lp-how, .lp-contact").forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.top < innerHeight) return; // already on screen: show as is
      n.classList.add("lp-reveal"); io.observe(n);
    });
  })();

  initContact();
  initShare();
  loadWalls();
  window.UCATLanding = { setStories, normalise, walls, get state() { return walls.stories; } };
})();
