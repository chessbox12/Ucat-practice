/* UCAT Mentor core: utilities, exam configuration, question catalogue,
 * marking and the data layer.
 *
 * The data layer is "local-first": every read/write goes through the async
 * `UCATApp.db` API below and is stored in this browser's localStorage. The
 * API is shaped like a server (ownership checks, idempotent submit, marking
 * done inside `submitSession`) so it can be swapped for Supabase later
 * without touching the pages. Everything is `ucat`-prefixed so the app can be
 * merged into the MMI Mentor site.
 */
(function (root) {
  "use strict";
  const A = (root.UCATApp = root.UCATApp || {});

  // ================================================================ utils
  const U = (A.util = {});
  U.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.uid = (p) => (p || "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  U.now = () => Date.now();
  U.plural = (n, w, pl) => `${n} ${n === 1 ? w : pl || w + "s"}`;
  U.mmss = (sec) => { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
  U.dur = (sec) => {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h) return `${h} h ${m} min`;
    if (m) return s ? `${m} min ${s} s` : `${m} min`;
    return `${s} s`;
  };
  U.pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  U.fmtMarks = (x) => String(Math.round(x * 10) / 10);
  U.hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  U.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  U.shuffle = (arr, rand) => { const a = arr.slice(); rand = rand || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  U.dayKey = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  U.parseDay = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  U.addDays = (k, n) => { const d = U.parseDay(k); d.setDate(d.getDate() + n); return U.dayKey(d); };
  U.today = () => U.dayKey(Date.now());
  U.fmtDate = (t, o) => new Date(t).toLocaleDateString("en-AU", o || { day: "numeric", month: "short", year: "numeric" });
  U.fmtDateTime = (t) => new Date(t).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  U.fmtDay = (k, o) => U.parseDay(k).toLocaleDateString("en-AU", o || { weekday: "short", day: "numeric", month: "short" });
  U.daysBetween = (a, b) => Math.round((U.parseDay(b) - U.parseDay(a)) / 864e5);
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.clone = (x) => JSON.parse(JSON.stringify(x));

  // ================================================================ exam configuration
  /* Official rules, kept apart from practice rules. Verified against the
   * UCAT ANZ website on the date below. The ANZ test-format page currently
   * describes UCAT ANZ 2027 and says details are not yet confirmed, so the
   * format is labelled by the year it was verified for. */
  const SRC = {
    format: "https://www.ucat.edu.au/ucat-anz/test-format/",
    extended: "https://ucat.edu.au/about-ucat-anz/test-format/extended-tests",
    tools: "https://www.ucat.edu.au/prepare/test-tools",
    marking: "https://www.ucat.ac.uk/ucat/test-format/",
  };
  A.examConfig = {
    id: "anz-2026-v1",
    region: "ANZ",
    label: "UCAT ANZ (2026 format)",
    year: 2026,
    verifiedOn: "2026-12-18",
    sources: SRC,
    notes: [
      "The official page describes UCAT ANZ 2027 with the same subtests, counts and timings, but says 2027 details are not yet confirmed.",
      "Each subtest is scaled 300 to 900 officially. This app shows raw marks only and never converts them.",
      "The test cannot be paused once started.",
    ],
    sections: [
      { id: "vr", name: "Verbal Reasoning", short: "VR", questions: 44, instructionSec: 90, seconds: 22 * 60, calculator: false, formats: ["single"], marking: "1 mark per correct answer, no negative marking." },
      { id: "dm", name: "Decision Making", short: "DM", questions: 35, instructionSec: 90, seconds: 37 * 60, calculator: true, formats: ["single", "multi"], marking: "Single-answer questions 1 mark. Five-statement Yes/No questions 2 marks, 1 mark if partly correct (4 of 5)." },
      { id: "qr", name: "Quantitative Reasoning", short: "QR", questions: 36, instructionSec: 120, seconds: 26 * 60, calculator: true, formats: ["single"], marking: "1 mark per correct answer, no negative marking." },
      { id: "sj", name: "Situational Judgement", short: "SJT", questions: 69, instructionSec: 90, seconds: 26 * 60, calculator: false, formats: ["rating"], marking: "Full marks for the correct answer, partial marks for an answer close to it (officially unspecified; this app gives 0.5 for one step away)." },
    ],
    navigation: "Within a subtest you can move back and forward, flag questions and use the Navigator or review screen. You cannot return to an earlier subtest.",
    shortcuts: [
      { keys: "Alt + N", action: "Next question or screen" }, { keys: "Alt + P", action: "Previous question" },
      { keys: "Alt + F", action: "Flag for review" }, { keys: "Alt + V", action: "Open the Navigator" },
      { keys: "Alt + C", action: "Open the calculator (DM and QR)" }, { keys: "Letter keys", action: "Select that answer option" },
    ],
    lowTimeSec: 300,
    // Access arrangements (times in seconds). SA versions add rest-break time.
    accommodations: [
      { id: "standard", name: "Standard", times: { vr: 1320, dm: 2220, qr: 1560, sj: 1560 }, breakSec: 0 },
      { id: "sen10", name: "UCATANZ SEN10 (10 min extra per hour)", times: { vr: 1540, dm: 2590, qr: 1820, sj: 1820 }, breakSec: 0 },
      { id: "sen", name: "UCATANZ SEN (25% extra time)", times: { vr: 1650, dm: 2775, qr: 1950, sj: 1950 }, breakSec: 0 },
      { id: "sa", name: "UCATANZ SA (rest breaks)", times: { vr: 1320, dm: 2220, qr: 1560, sj: 1560 }, breakSec: 20 * 60 },
      { id: "sensa", name: "UCATANZ SENSA (25% extra + rest breaks)", times: { vr: 1650, dm: 2775, qr: 1950, sj: 1950 }, breakSec: 25 * 60 },
    ],
  };
  A.section = (id) => A.examConfig.sections.find((s) => s.id === id);
  A.accommodation = (id) => A.examConfig.accommodations.find((a) => a.id === id) || A.examConfig.accommodations[0];
  A.secPerQ = (id, accId) => { const s = A.section(id); return A.accommodation(accId).times[id] / s.questions; };

  // Practice rules (platform settings, not official).
  A.practiceRules = {
    lengths: [10, 20, 30],
    maxCustom: 120,
    minDurationSec: 30,
    maxDurationSec: 3 * 3600,
    recentDays: 7,
    previouslyIncorrect: "Your latest submitted answer to the question was incorrect, partly correct or left blank.",
    modes: {
      tutor: { name: "Tutor", blurb: "Instant feedback" },
      untimed: { name: "Untimed", blurb: "No clock, marked at the end" },
      timed: { name: "Timed", blurb: "Real exam pace" },
    },
    mistakeCategories: [
      { id: "misread", name: "Misread information" }, { id: "method", name: "Method gap" },
      { id: "calc", name: "Calculation error" }, { id: "time", name: "Time pressure" },
      { id: "guess", name: "Guess" }, { id: "other", name: "Other" },
    ],
    reportCategories: [
      { id: "answer", name: "Incorrect answer" }, { id: "explanation", name: "Unclear explanation" },
      { id: "format", name: "Formatting issue" }, { id: "other", name: "Other" },
    ],
  };

  // ================================================================ question types
  A.types = {
    vr: [{ id: "tf", name: "True / False / Can't tell", lesson: "vr-tfc" }, { id: "mc", name: "Reading comprehension", lesson: "vr-comprehension" }],
    dm: [
      { id: "syllogism", name: "Syllogisms", lesson: "dm-syllogisms" }, { id: "ordering", name: "Logic puzzles", lesson: "dm-puzzles" },
      { id: "venn", name: "Venn diagrams", lesson: "dm-venn" }, { id: "probability", name: "Probability", lesson: "dm-probability" },
      { id: "table", name: "Interpreting information", lesson: "dm-puzzles" }, { id: "argument", name: "Strong arguments", lesson: "dm-arguments" },
    ],
    qr: [],
    sj: [{ id: "appropriateness", name: "Appropriateness", lesson: "sj-ratings" }, { id: "importance", name: "Importance", lesson: "sj-ratings" }],
  };
  A.typeName = (section, type) => ((A.types[section] || []).find((t) => t.id === type) || { name: type }).name;
  A.difficulties = [{ id: "intro", name: "Introductory" }, { id: "inter", name: "Intermediate" }, { id: "chall", name: "Challenging" }];
  A.difficultyName = (id) => (A.difficulties.find((d) => d.id === id) || { name: id }).name;

  // ================================================================ catalogue
  /* Built-in sample content is generated deterministically from the banks
   * (fixed seeds), so every question has a stable id. Admin-authored
   * questions and edits live in `ucatContent` and override/extend it. */
  const C = (A.content = { stimuli: {}, questions: {}, order: [] });
  const QR_DIFF = { "phone-plans": "intro", currency: "intro", survey: "intro", train: "inter", dosing: "inter", sales: "inter", room: "inter", fuel: "inter", savings: "chall", exam: "chall" };
  const DM_DIFF = { venn: "intro", probability: "inter", table: "inter", argument: "intro", syllogism: "chall", ordering: "chall" };

  function addStim(id, section, title, html) { C.stimuli[id] = { id, section, title, html, sample: true }; }
  function addQ(q) {
    q.sample = true; q.status = "published"; q.v = 1; q.versions = null;
    C.questions[q.id] = q; C.order.push(q.id);
  }
  function fromBankQ(bq) {
    if (bq.kind === "multi") return { format: "multi", prompt: bq.prompt, statements: bq.statements.slice(), answers: bq.answers.slice(), explanation: bq.explanation };
    if (bq.kind === "rating") return { format: "rating", prompt: bq.prompt, options: bq.options.slice(), answer: bq.answer, explanation: bq.explanation };
    return { format: "single", prompt: bq.prompt, options: bq.options.slice(), answer: bq.answer, explanation: bq.explanation };
  }

  function buildCatalogue() {
    const QR = root.UCAT_QR, VR = root.UCAT_VR, DM = root.UCAT_DM;
    if (QR) {
      A.types.qr = QR.templates.map((t) => ({ id: t.id, name: t.topic, lesson: "qr-" + (t.id === "savings" || t.id === "sales" || t.id === "survey" ? "percent" : t.id === "train" || t.id === "fuel" || t.id === "dosing" ? "rates" : "tables") }));
      QR.templates.forEach((t) => {
        for (let seed = 1; seed <= 3; seed++) {
          QR._setRandom(U.rng(U.hash("qr|" + t.id + "|" + seed)));
          const s = QR.generateSet(t.id);
          const sid = `qr-${t.id}-${seed}`;
          addStim(sid, "qr", s.title, s.stimulusHtml);
          s.questions.forEach((bq, i) => addQ(Object.assign({ id: `${sid}-q${i + 1}`, section: "qr", type: t.id, stimulusId: sid, pos: i, preview: seed === 1, difficulty: i === 0 ? "intro" : i === 3 ? "chall" : QR_DIFF[t.id] }, fromBankQ(bq))));
        }
      });
      QR._setRandom(null);
    }
    if (VR) {
      const TF = ["True", "False", "Can't tell"], TFI = { T: 0, F: 1, C: 2 };
      VR.passages.forEach((p, pi) => {
        const sid = `vr-${p.id}`;
        addStim(sid, "vr", p.title, p.text.map((para) => "<p>" + U.esc(para) + "</p>").join(""));
        const rand = U.rng(U.hash("vr|" + p.id));
        p.questions.forEach((q, i) => {
          let f;
          if (q.type === "tf") f = { format: "single", prompt: q.statement, options: TF.slice(), answer: TFI[q.a], explanation: q.explanation };
          else { const opts = U.shuffle(q.options, rand); f = { format: "single", prompt: q.prompt, options: opts, answer: opts.indexOf(q.options[0]), explanation: q.explanation }; }
          addQ(Object.assign({ id: `${sid}-q${i + 1}`, section: "vr", type: q.type, stimulusId: sid, pos: i, preview: pi < 4, difficulty: q.type === "tf" ? (q.a === "C" ? "chall" : "inter") : i < 2 ? "inter" : "chall" }, f));
        });
      });
    }
    if (DM) {
      const seen = new Set();
      DM.types.forEach((type) => {
        for (let seed = 1; seed <= 8; seed++) {
          DM._setRandom(U.rng(U.hash("dm|" + type + "|" + seed)));
          const s = DM.generateSet(type);
          const bq = s.questions[0];
          const key = s.stimulusHtml + "|" + bq.prompt;
          if (seen.has(key)) continue;
          seen.add(key);
          const sid = `dm-${type}-${seed}`;
          addStim(sid, "dm", s.title, s.stimulusHtml);
          addQ(Object.assign({ id: `${sid}-q1`, section: "dm", type, stimulusId: sid, pos: 0, preview: seed <= 2, difficulty: DM_DIFF[type] }, fromBankQ(bq)));
        }
      });
      DM._setRandom(null);
    }
    // Sample SJ content can be added through the content admin.
    applyAuthored();
  }

  /* Authored content: { stimuli: {id: stim}, questions: {id: {current fields..., versions: [...]}}, archived: {id:true} } */
  const CONTENT_KEY = "ucatContent";
  function loadAuthored() { try { return JSON.parse(localStorage.getItem(CONTENT_KEY)) || { stimuli: {}, questions: {}, status: {} }; } catch (e) { return { stimuli: {}, questions: {}, status: {} }; } }
  function applyAuthored() {
    const a = loadAuthored();
    Object.values(a.stimuli || {}).forEach((s) => { C.stimuli[s.id] = s; });
    Object.values(a.questions || {}).forEach((q) => {
      if (!C.questions[q.id]) C.order.push(q.id);
      C.questions[q.id] = q;
    });
    Object.entries(a.status || {}).forEach(([id, st]) => { if (C.questions[id]) C.questions[id] = Object.assign({}, C.questions[id], { status: st }); });
  }
  A.contentStore = {
    load: loadAuthored,
    save(a) { localStorage.setItem(CONTENT_KEY, JSON.stringify(a)); C.stimuli = {}; C.questions = {}; C.order = []; buildCatalogue(); },
    rebuild() { C.stimuli = {}; C.questions = {}; C.order = []; buildCatalogue(); },
  };
  A.question = (id) => C.questions[id];
  A.stimulus = (id) => C.stimuli[id];
  /* Guests (preview mode) see the small preview sample only. */
  A.published = (section) => {
    const guest = A.auth && A.auth.isGuest && A.auth.isGuest();
    return C.order.map((id) => C.questions[id]).filter((q) => q && q.status === "published" && (!section || q.section === section) && (!guest || q.preview));
  };

  // ================================================================ marking
  const M = (A.marking = {});
  M.max = (q) => (q.format === "multi" ? 2 : 1);
  M.isComplete = (q, a) => (q.format === "multi" ? Array.isArray(a) && a.length === q.statements.length && a.every((v) => v === true || v === false) : a != null);
  M.mark = (q, a) => {
    if (!M.isComplete(q, a)) {
      if (q.format === "multi" && Array.isArray(a) && a.some((v) => v != null)) { /* partly answered: marks for what's there */ }
      else return { marks: 0, max: M.max(q), outcome: "unanswered" };
    }
    let marks;
    if (q.format === "multi") { const wrong = q.answers.filter((v, k) => a[k] !== v).length; marks = wrong === 0 ? 2 : wrong === 1 ? 1 : 0; }
    else if (q.format === "rating") marks = a === q.answer ? 1 : Math.abs(a - q.answer) === 1 ? 0.5 : 0;
    else marks = a === q.answer ? 1 : 0;
    const max = M.max(q);
    return { marks, max, outcome: marks === max ? "correct" : marks > 0 ? "partial" : "incorrect" };
  };
  /* One scoring summary used by every page. `rows` are per-question results
   * ({marks, max, outcome}) across any number of sessions. Percentages are
   * computed from totals, never by averaging rounded session percentages.
   *   marksPct = marks earned / marks available (partial credit counts)
   *   fullPct  = fully correct / questions presented (skipped count as not correct) */
  M.tally = (rows) => {
    const t = { presented: 0, answered: 0, skipped: 0, full: 0, partial: 0, incorrect: 0, marks: 0, max: 0 };
    rows.forEach((r) => {
      t.presented++; t.marks += r.marks || 0; t.max += r.max || 0;
      if (r.outcome === "unanswered") t.skipped++; else t.answered++;
      if (r.outcome === "correct") t.full++; else if (r.outcome === "partial") t.partial++; else if (r.outcome === "incorrect") t.incorrect++;
    });
    t.marksPct = t.max ? Math.round((t.marks / t.max) * 100) : null;
    t.fullPct = t.presented ? Math.round((t.full / t.presented) * 100) : null;
    return t;
  };
  M.outcomeName = { correct: "Correct", partial: "Partly correct", incorrect: "Incorrect", unanswered: "Unanswered" };

  // ================================================================ storage helpers
  /* Guest (preview) data lives in sessionStorage so it stays in this tab only
   * and never mixes with an account's data. Every other key is localStorage. */
  const isGuestKey = (k) => /^ucat(Data|Sess|Draft|NoteDraft):guest/.test(k) || k === "ucatGuest";
  const store = (k) => (isGuestKey(k) ? root.sessionStorage : root.localStorage);
  const LS = {
    get(k, d) { try { const v = JSON.parse(store(k).getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { store(k).setItem(k, JSON.stringify(v)); }, // throws on quota: callers surface "Save failed"
    del(k) { try { store(k).removeItem(k); } catch (e) {} },
  };
  A.ls = LS;
  const delay = (v) => new Promise((res) => setTimeout(() => res(v), 0));
  const fail = (code, message) => { const e = new Error(message || code); e.code = code; return Promise.reject(e); };

  // ================================================================ auth (local accounts)
  const ACCOUNTS = "ucatAccounts", AUTH = "ucatAuth";
  async function sha(text) {
    if (root.crypto && root.crypto.subtle) {
      const buf = await root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return "h" + U.hash(text).toString(16);
  }
  const GUEST = "ucatGuest";
  const guestUser = () => { const g = LS.get(GUEST, null); return g ? { id: g.id, name: "Guest", email: "", role: "guest", guest: true, createdAt: g.at } : null; };
  /* Preview mode: no account, no form. Data stays in this tab (sessionStorage). */
  A.guest = {
    current: guestUser,
    start() { if (!guestUser()) LS.set(GUEST, { id: "guest" + U.uid(""), at: U.now() }); return guestUser(); },
    exit() {
      const g = guestUser(); if (!g) return;
      try { Object.keys(root.sessionStorage).filter((k) => k.indexOf(":" + g.id) !== -1).forEach((k) => root.sessionStorage.removeItem(k)); } catch (e) {}
      LS.del(GUEST);
    },
  };
  const localAuth = (A.localAuth = {
    mode: "local",
    ready: () => Promise.resolve(),
    passwordRules: [
      { test: (p) => p.length >= 8, text: "At least 8 characters" },
      { test: (p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), text: "Contains a letter and a number" },
    ],
    current() {
      const s = LS.get(AUTH, null);
      if (!s) return null;
      const u = LS.get(ACCOUNTS, []).find((x) => x.id === s.userId);
      return u ? { id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt } : null;
    },
    async signUp({ name, email, password }) {
      const accts = LS.get(ACCOUNTS, []);
      email = String(email).trim().toLowerCase();
      if (accts.some((a) => a.email === email)) return fail("email_taken", "An account with this email already exists on this device. Sign in instead.");
      A.guest.exit();
      const salt = U.uid("s");
      const u = { id: U.uid("u"), name: name.trim(), email, salt, hash: await sha(salt + password), role: accts.length ? "student" : "admin", createdAt: U.now() };
      accts.push(u); LS.set(ACCOUNTS, accts); LS.set(AUTH, { userId: u.id, at: U.now() });
      return delay(auth.current());
    },
    async signIn({ email, password }) {
      email = String(email).trim().toLowerCase();
      const u = LS.get(ACCOUNTS, []).find((a) => a.email === email);
      if (!u || u.hash !== (await sha(u.salt + password))) return fail("bad_credentials", "That email and password don't match an account on this device.");
      A.guest.exit();
      LS.set(AUTH, { userId: u.id, at: U.now() });
      return delay(auth.current());
    },
    async signOut() { LS.del(AUTH); A.db._cache = null; return delay(true); },
    async requestReset() { return fail("unavailable", "Accounts on this site are stored in this browser, so there's no email reset yet. No email was sent."); },
    async updatePassword() { return fail("unavailable", "Password changes need online accounts, which aren't switched on yet."); },
    storageNote: "Accounts are stored in this browser only, not online.",
    /* Checks a browser-only account's password without signing in (used before importing its progress online). */
    async verify({ email, password }) {
      email = String(email || "").trim().toLowerCase();
      const u = LS.get(ACCOUNTS, []).find((a) => a.email === email);
      if (!u || u.hash !== (await sha(u.salt + password))) return fail("bad_credentials", "That email and password don't match an account saved in this browser.");
      return { id: u.id, name: u.name, email: u.email };
    },
    hasLocalAccounts: () => LS.get(ACCOUNTS, []).length > 0,
    async updateName(name) {
      const s = LS.get(AUTH, null), accts = LS.get(ACCOUNTS, []);
      const u = s && accts.find((a) => a.id === s.userId);
      if (!u) return fail("auth", "Please sign in again.");
      u.name = name.trim(); LS.set(ACCOUNTS, accts); return delay(auth.current());
    },
  });
  /* Facade used by every page: a signed-in account (local or cloud) wins,
   * otherwise the preview guest, otherwise nobody. */
  A.backend = { auth: localAuth, db: null };
  const auth = (A.auth = new Proxy({}, {
    get(_, k) {
      const b = A.backend.auth;
      if (k === "current") return () => b.current() || guestUser();
      if (k === "isGuest") return () => !b.current() && !!guestUser();
      if (k === "signOut") return async () => { if (!b.current() && guestUser()) { A.guest.exit(); return true; } return b.signOut(); };
      return b[k];
    },
  }));

  // ================================================================ data layer
  /* Per-user blob: prefs, session index, bookmarks, notes, lessons, tasks.
   * Each session lives in its own key so answering one question rewrites a
   * small record. */
  const dataKey = (uid) => "ucatData:" + uid;
  const sessKey = (uid, sid) => "ucatSess:" + uid + ":" + sid;
  const REPORTS = "ucatReports";
  function me() { const u = auth.current(); if (!u) { const e = new Error("Please sign in."); e.code = "auth"; throw e; } return u; }
  function blob(uid) {
    const b = LS.get(dataKey(uid), null) || {};
    b.prefs = Object.assign(defaultPrefs(), b.prefs || {});
    if (uid.indexOf("guest") === 0) b.prefs.onboarded = true;
    b.sessions = b.sessions || [];
    b.bookmarks = b.bookmarks || {};
    b.notes = b.notes || {};
    b.lessons = b.lessons || {};
    b.tasks = b.tasks || [];
    return b;
  }
  function saveBlob(uid, b) { LS.set(dataKey(uid), b); }
  function defaultPrefs() {
    return {
      onboarded: false, region: "ANZ", examYear: 2026, examDate: null, notBooked: false, accommodation: "standard",
      studyDays: [1, 2, 3, 4, 5], weeklyMinutes: 300, weakSections: [], theme: "system",
      textSize: "normal", reducedMotion: false, lastPractice: {}, lastSection: "vr",
    };
  }

  function summarize(s) {
    const answered = s.items.filter((it, i) => M.isComplete(it.q, s.responses[i].answer)).length;
    return {
      id: s.id, kind: s.kind, title: s.title, section: s.section, mode: s.mode, status: s.status, count: s.items.length, answered,
      createdAt: s.createdAt, startedAt: s.startedAt, submittedAt: s.submittedAt, lastActivity: s.lastActivity, retryOf: s.retryOf || null,
      mockId: s.mockId || null, result: s.result ? { marks: s.result.marks, max: s.result.max, correct: s.result.correct, total: s.result.total } : null,
      activeSeconds: s.result ? s.result.activeSeconds : null, elapsedSeconds: s.result ? s.result.elapsedSeconds : null,
    };
  }
  function indexSession(uid, s) {
    const b = blob(uid);
    const i = b.sessions.findIndex((x) => x.id === s.id);
    const sum = summarize(s);
    if (i === -1) b.sessions.unshift(sum); else b.sessions[i] = sum;
    saveBlob(uid, b);
  }
  function loadSession(uid, id) { const s = LS.get(sessKey(uid, id), null); return s && s.userId === uid ? s : null; }
  function storeSession(s) { LS.set(sessKey(s.userId, s.id), s); indexSession(s.userId, s); }

  function finaliseIfExpired(s) {
    if (s.status !== "active") return s;
    if (s.kind === "mock") return s; // mocks are advanced by the player per section
    if (s.deadline && U.now() >= s.deadline) return doSubmit(s, s.deadline);
    return s;
  }

  function doSubmit(s, at) {
    if (s.status === "submitted") return s; // idempotent
    let marks = 0, max = 0, correct = 0, incorrect = 0, partial = 0, unanswered = 0, active = 0;
    const items = s.items.map((it, i) => {
      const r = s.responses[i];
      const m = M.mark(it.q, r.answer);
      marks += m.marks; max += m.max; active += r.activeSeconds || 0;
      if (m.outcome === "correct") correct++; else if (m.outcome === "partial") partial++; else if (m.outcome === "unanswered") unanswered++; else incorrect++;
      return { marks: m.marks, max: m.max, outcome: m.outcome };
    });
    const end = Math.min(at || U.now(), s.deadline || Infinity);
    s.result = {
      items, marks, max, correct, partial, incorrect, unanswered, total: s.items.length,
      activeSeconds: Math.round(active), elapsedSeconds: Math.round((end - (s.startedAt || end)) / 1000),
      createdAt: U.now(), timeExpired: !!(s.deadline && (at || U.now()) >= s.deadline),
    };
    s.status = "submitted"; s.submittedAt = end; s.lastActivity = U.now();
    storeSession(s);
    return s;
  }

  const db = (A.localDb = {
    mode: "local",
    async prefs() { const u = me(); return delay(blob(u.id).prefs); },
    async savePrefs(patch) { const u = me(); const b = blob(u.id); b.prefs = Object.assign(b.prefs, patch); saveBlob(u.id, b); return delay(b.prefs); },
    prefsSync() { const u = auth.current(); return u ? blob(u.id).prefs : defaultPrefs(); },

    async listSessions() { const u = me(); return delay(blob(u.id).sessions.slice()); },
    async getSession(id) {
      const u = me();
      const s = loadSession(u.id, id);
      if (!s) return fail("not_found", "We couldn't find that session.");
      return delay(finaliseIfExpired(s));
    },
    /* config: {kind, title, section, mode, durationSec, itemIds, retryOf, mockId, sections(for mocks)} */
    async createSession(config) {
      const u = me();
      const ids = config.itemIds || [];
      const items = ids.map((qid) => {
        const q = A.question(qid);
        if (!q || (q.status !== "published" && !config.allowUnpublished)) throw Object.assign(new Error("A selected question is no longer available."), { code: "unavailable" });
        const st = A.stimulus(q.stimulusId);
        return { qid, v: q.v, stimulusId: q.stimulusId, section: q.section, type: q.type, q: U.clone(stripMeta(q)), stim: st ? { id: st.id, title: st.title, html: st.html } : null };
      });
      if (!items.length) return fail("empty", "No questions match these settings.");
      const s = {
        id: U.uid("s"), userId: u.id, kind: config.kind || "practice", title: config.title, section: config.section, mode: config.mode,
        durationSec: config.durationSec || null, examConfigId: A.examConfig.id, config: U.clone(config.summary || {}),
        retryOf: config.retryOf || null, mockId: config.mockId || null, sections: config.sections || null, breakSec: config.breakSec || 0, retake: !!config.retake,
        items, responses: items.map(() => ({ answer: null, flagged: false, checked: false, activeSeconds: 0, seen: false, changedAt: null })),
        status: "ready", cur: 0, createdAt: U.now(), startedAt: null, deadline: null, lastActivity: U.now(),
        mock: config.kind === "mock" ? { sectionIndex: 0, phase: "instructions", phaseStartedAt: null, phaseDeadline: null, sectionDeadlines: [], done: [] } : null,
      };
      storeSession(s);
      const b = blob(u.id); // remember last config per section
      if (config.summary && config.kind === "practice" && !config.retryOf) { b.prefs.lastPractice[config.section] = config.summary.builder || null; b.prefs.lastSection = config.section; saveBlob(u.id, b); }
      return delay(s);
    },
    /* Begin is atomic and idempotent: the deadline is set once. */
    async beginSession(id) {
      const u = me();
      const s = loadSession(u.id, id);
      if (!s) return fail("not_found", "We couldn't find that session.");
      if (s.status === "ready") {
        s.status = "active"; s.startedAt = U.now(); s.lastActivity = U.now();
        if (s.mode === "timed" && s.durationSec) s.deadline = s.startedAt + s.durationSec * 1000;
        if (s.kind === "mock") { s.mock.phaseStartedAt = U.now(); s.mock.phaseDeadline = U.now() + s.sections[0].instructionSec * 1000; }
        s.responses[0].seen = true;
        storeSession(s);
      }
      return delay(s);
    },
    /* Save the whole live session state (answers, flags, position, timings). */
    async saveSession(s) {
      const u = me();
      if (s.userId !== u.id) return fail("forbidden", "This session belongs to another account.");
      const stored = loadSession(u.id, s.id);
      if (!stored) return fail("not_found", "We couldn't find that session.");
      if (stored.status === "submitted" || stored.status === "abandoned") return fail("locked", "This session has already ended.");
      s.lastActivity = U.now();
      storeSession(s);
      return delay(true);
    },
    async submitSession(id, live) {
      const u = me();
      let s = loadSession(u.id, id);
      if (!s) return fail("not_found", "We couldn't find that session.");
      if (s.status === "submitted") return delay(s);
      if (live && s.status === "active") { s.responses = live.responses; s.cur = live.cur; if (live.mock) s.mock = live.mock; }
      return delay(doSubmit(s, U.now()));
    },
    async abandonSession(id) {
      const u = me();
      const s = loadSession(u.id, id);
      if (!s) return fail("not_found", "We couldn't find that session.");
      if (s.status === "submitted") return fail("locked", "Completed sessions can't be discarded.");
      s.status = "abandoned"; s.abandonedAt = U.now();
      storeSession(s);
      return delay(s);
    },
    /* All submitted item records for analytics (first-attempt flags included). */
    async records() {
      const u = me();
      const b = blob(u.id);
      const subs = b.sessions.filter((x) => x.status === "submitted").sort((a, c) => a.submittedAt - c.submittedAt);
      const out = [], seen = new Set();
      subs.forEach((sum) => {
        const s = loadSession(u.id, sum.id);
        if (!s || !s.result) return;
        s.items.forEach((it, i) => {
          const r = s.result.items[i], resp = s.responses[i];
          out.push({ qid: it.qid, section: it.section, type: it.type, stimulusId: it.stimulusId, outcome: r.outcome, marks: r.marks, max: r.max,
            seconds: resp.activeSeconds || 0, at: s.submittedAt, sessionId: s.id, kind: s.kind, mode: s.mode, retry: !!s.retryOf, first: !seen.has(it.qid), flagged: resp.flagged, pos: i });
          seen.add(it.qid);
        });
      });
      return delay(out);
    },
    async seenRecently(days) {
      const u = me();
      const since = U.now() - days * 864e5, ids = new Set();
      blob(u.id).sessions.filter((x) => (x.lastActivity || x.createdAt) >= since && x.status !== "ready").forEach((sum) => {
        const s = loadSession(u.id, sum.id);
        if (s) s.items.forEach((it, i) => { if (s.responses[i].seen) ids.add(it.qid); });
      });
      return delay(ids);
    },

    async bookmarks() { const u = me(); return delay(Object.assign({}, blob(u.id).bookmarks)); },
    async setBookmark(qid, on) { const u = me(); const b = blob(u.id); if (on) b.bookmarks[qid] = { at: U.now() }; else delete b.bookmarks[qid]; saveBlob(u.id, b); return delay(!!on); },
    async notes() { const u = me(); return delay(Object.assign({}, blob(u.id).notes)); },
    async saveNote(qid, patch) {
      const u = me(); const b = blob(u.id);
      const n = Object.assign({ note: "", category: null, reviewedAt: null, updatedAt: null }, b.notes[qid] || {}, patch, { updatedAt: U.now() });
      if (!n.note && !n.category && !n.reviewedAt) delete b.notes[qid]; else b.notes[qid] = n;
      saveBlob(u.id, b); return delay(n);
    },
    async lessonProgress() { const u = me(); return delay(Object.assign({}, blob(u.id).lessons)); },
    async setLesson(id, status) { const u = me(); const b = blob(u.id); if (status) b.lessons[id] = { status, at: U.now() }; else delete b.lessons[id]; saveBlob(u.id, b); return delay(b.lessons[id] || null); },
    async tasks() { const u = me(); return delay(blob(u.id).tasks.slice()); },
    async saveTask(t) {
      const u = me(); const b = blob(u.id);
      if (!t.id) { t.id = U.uid("t"); t.createdAt = U.now(); b.tasks.push(t); }
      else { const i = b.tasks.findIndex((x) => x.id === t.id); if (i === -1) return fail("not_found", "That task no longer exists."); b.tasks[i] = t; }
      saveBlob(u.id, b); return delay(t);
    },
    async deleteTask(id) { const u = me(); const b = blob(u.id); b.tasks = b.tasks.filter((x) => x.id !== id); saveBlob(u.id, b); return delay(true); },

    async createReport(r) {
      const u = me();
      const all = LS.get(REPORTS, []);
      const rep = Object.assign({ id: U.uid("r"), userId: u.id, status: "open", createdAt: U.now(), history: [{ at: U.now(), status: "open", by: u.name }] }, r);
      all.unshift(rep); LS.set(REPORTS, all); return delay(rep);
    },
    async reports() { const u = me(); if (u.role !== "admin") return fail("forbidden", "Admins only."); return delay(LS.get(REPORTS, [])); },
    async setReportStatus(id, status) {
      const u = me(); if (u.role !== "admin") return fail("forbidden", "Admins only.");
      const all = LS.get(REPORTS, []); const r = all.find((x) => x.id === id);
      if (!r) return fail("not_found", "Report not found.");
      r.status = status; r.history.push({ at: U.now(), status, by: u.name }); LS.set(REPORTS, all); return delay(r);
    },
  });

  A.backend.db = db;
  /* Guests always use the local (tab-only) store, even when cloud accounts are on. */
  A.db = new Proxy({}, { get(_, k) { return (A.auth.isGuest() ? db : A.backend.db)[k]; }, set(_, k, v) { A.backend.db[k] = v; return true; } });

  function stripMeta(q) { const o = Object.assign({}, q); delete o.versions; return o; }

  A.boot = function () { if (!C.order.length) buildCatalogue(); };
})(window);
