// Sanity tests for js/ucat/studio/cloud.js against a hand-written FAKE
// supabase-js client (no network, no real Supabase). The fake imitates the
// RPC semantics of supabase/migrations/*.sql closely enough to test the
// client logic: error mapping, shapes, idempotent submit, import.
// Run: node --test supabase/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

// ------------------------------------------------------------ browser-ish context
function makeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, _map: m,
  };
}
function makeContext(url = "http://localhost:3111/practice.html") {
  const logs = [];
  const ctx = {
    console: { log: (...a) => logs.push(a), warn: (...a) => logs.push(a), error: (...a) => logs.push(a), info: (...a) => logs.push(a), debug: (...a) => logs.push(a) },
    localStorage: makeStorage(), navigator: { onLine: true }, crypto: globalThis.crypto, TextEncoder, URLSearchParams, URL, atob, btoa,
    setTimeout, clearTimeout, Promise, Date, Math, JSON,
  };
  const u = new URL(url);
  ctx.location = { href: u.href, pathname: u.pathname, search: u.search, hash: u.hash };
  ctx.history = { state: null, replaceState(st, _t, next) { const n = new URL(next, u.origin); ctx.location.pathname = n.pathname; ctx.location.search = n.search; ctx.location.hash = n.hash; ctx.location.href = n.href; } };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ["js/ucat/qr-bank.js", "js/ucat/vr-bank.js", "js/ucat/dm-bank.js", "js/ucat/studio/core.js", "js/ucat/studio/cloud.js"]) {
    vm.runInContext(read(f), ctx, { filename: f });
  }
  ctx.UCATApp.boot();
  ctx._logs = logs;
  return ctx;
}

// ------------------------------------------------------------ fake supabase
const iso = (d = new Date()) => d.toISOString();
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function fakeSupabase(opts = {}) {
  const T = { profiles: [], preferences: [], sessions: [], session_items: [], responses: [], notes: [], bookmarks: [], lessons: [], tasks: [], reports: [] };
  const users = new Map(); // email -> {id, password, confirmed, name, created_at}
  let session = null; let listener = null; let n = 0;
  const calls = { rpc: [], submitWrites: 0 };
  const net = { fail: null }; // set to an Error to simulate fetch failure
  const uidNow = () => session && session.user.id;
  const owns = (table, row) => {
    const me = uidNow(); if (!me) return false;
    if (table === "profiles") return row.id === me;
    if (table === "session_items" || table === "responses") return T.sessions.some((s) => s.id === row.session_id && s.user_id === me);
    if (table === "reports") return row.user_id === me || T.profiles.some((p) => p.id === me && p.role === "admin");
    return row.user_id === me;
  };
  const pk = { profiles: ["id"], preferences: ["user_id"], sessions: ["id"], session_items: ["session_id", "position"], responses: ["session_id", "position"], notes: ["user_id", "question_id"], bookmarks: ["user_id", "question_id"], lessons: ["user_id", "lesson_id"], tasks: ["user_id", "id"], reports: ["id"] };
  const sameKey = (t, a, b) => pk[t].every((k) => a[k] === b[k]);
  const err = (code, message, status = 400) => ({ code, message, status, details: null, hint: null });

  class Q {
    constructor(t) { this.t = t; this.op = "select"; this.f = []; this.wantRows = false; this.one = null; this.rng = null; }
    select() { if (this.op === "select") this.op = "select"; this.wantRows = true; return this; }
    insert(p) { this.op = "insert"; this.payload = [].concat(p); return this; }
    upsert(p, o = {}) { this.op = "upsert"; this.payload = [].concat(p); this.ignore = !!o.ignoreDuplicates; return this; }
    update(p) { this.op = "update"; this.payload = p; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c, v) { this.f.push((r) => r[c] === v); return this; }
    neq(c, v) { this.f.push((r) => r[c] !== v); return this; }
    in(c, a) { this.f.push((r) => a.includes(r[c])); return this; }
    gte(c, v) { this.f.push((r) => r[c] >= v); return this; }
    order() { return this; }
    range(a, b) { this.rng = [a, b]; return this; }
    maybeSingle() { this.one = "maybe"; return this; }
    single() { this.one = "single"; return this; }
    then(res, rej) { return Promise.resolve().then(() => this.exec()).then(res, rej); }
    exec() {
      if (net.fail) throw net.fail;
      if (!uidNow()) return { data: this.one ? null : [], error: null };
      const rows = T[this.t];
      const vis = rows.filter((r) => owns(this.t, r) && this.f.every((f) => f(r)));
      if (this.op === "select") {
        let out = clone(vis);
        if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
        if (this.one) return { data: out[0] || null, error: null };
        return { data: out, error: null };
      }
      if (this.op === "insert" || this.op === "upsert") {
        for (const p of this.payload) {
          if (!owns(this.t, p)) return { data: null, error: err("42501", "new row violates row-level security policy") };
          const ex = rows.find((r) => sameKey(this.t, r, p));
          if (ex) { if (this.op === "insert") return { data: null, error: err("23505", "duplicate key") }; if (!this.ignore) Object.assign(ex, clone(p)); }
          else rows.push(clone(p));
        }
        return { data: this.wantRows ? clone(this.payload) : null, error: null };
      }
      if (this.op === "update") {
        if (this.t === "sessions" && this.payload.status && this.payload.status !== "abandoned") return { data: null, error: err("42501", "Use begin_session() or submit_session()") };
        vis.forEach((r) => { Object.assign(r, clone(this.payload)); if (this.t === "sessions") { r.last_activity = iso(); if (this.payload.status === "abandoned") r.abandoned_at = iso(); } });
        return { data: this.wantRows ? clone(vis) : null, error: null };
      }
      if (this.op === "delete") { T[this.t] = rows.filter((r) => !vis.includes(r)); return { data: null, error: null }; }
    }
  }

  const rpcs = {
    create_session({ p_session: p, p_items }) {
      const me = uidNow();
      if (T.sessions.some((s) => s.id === p.id)) return { error: err("23505", "duplicate key") };
      const row = { id: p.id, user_id: me, kind: p.kind || "practice", title: p.title, section: p.section, mode: p.mode, status: "ready", source: "cloud", duration_sec: p.duration_sec, break_sec: p.break_sec || 0, retake: !!p.retake, exam_config_id: p.exam_config_id, config: p.config || {}, mock: p.mock, sections: p.sections, extra: p.extra || {}, cur: 0, item_count: p_items.length, answered: 0, retry_of: p.retry_of, mock_id: p.mock_id, created_at: iso(), started_at: null, deadline: null, submitted_at: null, abandoned_at: null, last_activity: iso(), result: null, result_summary: null, client_submit_id: null };
      T.sessions.push(row);
      p_items.forEach((it, i) => T.session_items.push(Object.assign({ session_id: p.id, position: i }, clone(it))));
      p_items.forEach((_, i) => T.responses.push({ session_id: p.id, position: i, answer: null, flagged: false, checked: false, checked_at: null, active_seconds: 0, seen: false, changed_at: null, extra: {} }));
      return { data: clone(row) };
    },
    begin_session({ p_session_id }) {
      const s = T.sessions.find((x) => x.id === p_session_id && x.user_id === uidNow());
      if (!s) return { error: err("P0002", "We couldn't find that session.") };
      if (s.status === "ready") {
        const t = Date.now(); s.status = "active"; s.started_at = iso(new Date(t));
        if (s.mode === "timed" && s.duration_sec) s.deadline = iso(new Date(t + s.duration_sec * 1000));
        if (s.kind === "mock" && s.mock) s.mock = Object.assign({}, s.mock, { phaseStartedAt: t, phaseDeadline: t + (s.sections[0].instructionSec || 0) * 1000 });
        T.responses.find((r) => r.session_id === s.id && r.position === 0).seen = true;
      }
      return { data: clone(s) };
    },
    submit_session({ p_session_id, p_responses, p_result, p_client_submit_id, p_state }) {
      const s = T.sessions.find((x) => x.id === p_session_id && x.user_id === uidNow());
      if (!s) return { error: err("P0002", "We couldn't find that session.") };
      if (s.status === "submitted") return { data: clone(s) };
      if (s.status === "abandoned") return { error: err("UCLCK", "This session has already ended.") };
      if (T.sessions.some((x) => x !== s && x.user_id === s.user_id && p_client_submit_id && x.client_submit_id === p_client_submit_id)) return { error: err("23505", "duplicate key") };
      calls.submitWrites++;
      (p_responses || []).forEach((r, i) => {
        const row = T.responses.find((x) => x.session_id === s.id && x.position === i);
        Object.assign(row, { answer: r.answer, flagged: r.flagged, checked: r.checked, checked_at: r.checkedAt ? iso(new Date(r.checkedAt)) : null, active_seconds: r.activeSeconds, seen: r.seen, changed_at: r.changedAt ? iso(new Date(r.changedAt)) : null, extra: r.extra || {} });
      });
      const nowMs = Date.now(), dl = s.deadline ? Date.parse(s.deadline) : Infinity;
      Object.assign(s, { status: "submitted", result: clone(p_result), result_summary: { marks: p_result.marks, max: p_result.max, correct: p_result.correct, total: p_result.total, activeSeconds: p_result.activeSeconds, elapsedSeconds: p_result.elapsedSeconds }, submitted_at: iso(new Date(Math.min(nowMs, dl))), client_submit_id: p_client_submit_id, cur: p_state && p_state.cur != null ? p_state.cur : s.cur, answered: p_state ? p_state.answered : s.answered });
      return { data: clone(s) };
    },
    import_session({ p_session: p, p_items, p_responses }) {
      if (T.sessions.some((s) => s.id === p.id)) return { data: false };
      T.sessions.push({ id: p.id, user_id: uidNow(), kind: p.kind, title: p.title, section: p.section, mode: p.mode, status: "submitted", source: "import", duration_sec: p.duration_sec, break_sec: p.break_sec, retake: p.retake, exam_config_id: p.exam_config_id, config: p.config, mock: p.mock, sections: p.sections, extra: p.extra || {}, cur: p.cur, item_count: p_items.length, answered: p.answered, retry_of: p.retry_of, mock_id: p.mock_id, created_at: p.created_at, started_at: p.started_at, deadline: p.deadline, submitted_at: p.submitted_at, last_activity: p.last_activity, result: p.result, result_summary: { marks: p.result.marks, max: p.result.max, correct: p.result.correct, total: p.result.total } });
      p_items.forEach((it, i) => T.session_items.push(Object.assign({ session_id: p.id, position: i }, clone(it))));
      p_responses.forEach((r, i) => T.responses.push({ session_id: p.id, position: i, answer: r.answer, flagged: r.flagged, checked: r.checked, active_seconds: r.activeSeconds, seen: r.seen, changed_at: r.changedAt ? iso(new Date(r.changedAt)) : null, extra: r.extra || {} }));
      return { data: true };
    },
  };

  function newUser(email, password, name, confirmed) {
    const u = { id: "00000000-0000-4000-8000-" + String(++n).padStart(12, "0"), email, password, confirmed, name, created_at: iso() };
    users.set(email, u);
    T.profiles.push({ id: u.id, name: name || "", role: "student", created_at: u.created_at });
    T.preferences.push({ user_id: u.id, prefs: {} });
    return u;
  }
  const pub = (u) => ({ id: u.id, email: u.email, user_metadata: { name: u.name }, created_at: u.created_at });
  const setSess = (u, ev) => { session = u ? { access_token: "tok-" + u.id, refresh_token: "ref", user: pub(u) } : null; if (listener) listener(ev, session); };

  const client = {
    from: (t) => new Q(t),
    rpc: async (name, args) => { calls.rpc.push(name); if (net.fail) throw net.fail; if (!uidNow()) return { data: null, error: err("28000", "Please sign in.") }; const r = rpcs[name](clone(args)); return { data: r.data ?? null, error: r.error || null }; },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: (cb) => { listener = cb; return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: async ({ email, password }) => {
        if (net.fail) throw net.fail;
        if (opts.rateLimited) return { data: {}, error: { name: "AuthApiError", status: 429, code: "over_request_rate_limit", message: "Request rate limit reached" } };
        const u = users.get(email);
        if (!u || u.password !== password) return { data: { user: null, session: null }, error: { name: "AuthApiError", status: 400, code: "invalid_credentials", message: "Invalid login credentials" } };
        if (!u.confirmed) return { data: { user: null, session: null }, error: { name: "AuthApiError", status: 400, code: "email_not_confirmed", message: "Email not confirmed" } };
        setSess(u, "SIGNED_IN"); return { data: { user: pub(u), session }, error: null };
      },
      signUp: async ({ email, password, options }) => {
        if (users.has(email)) return { data: {}, error: { name: "AuthApiError", status: 422, code: "user_already_exists", message: "User already registered" } };
        const u = newUser(email, password, options && options.data && options.data.name, !opts.confirmEmail);
        if (opts.confirmEmail) return { data: { user: pub(u), session: null }, error: null };
        setSess(u, "SIGNED_IN"); return { data: { user: pub(u), session }, error: null };
      },
      signOut: async () => { setSess(null, "SIGNED_OUT"); return { error: null }; },
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      updateUser: async () => ({ data: { user: session && session.user }, error: null }),
      exchangeCodeForSession: async (code) => {
        if (code !== "good-code") return { data: {}, error: { name: "AuthApiError", status: 400, code: "flow_state_not_found", message: "invalid flow state" } };
        const u = [...users.values()][0]; setSess(u, "SIGNED_IN"); return { data: { user: pub(u), session, redirectType: opts.redirectType || null }, error: null };
      },
      setSession: async () => ({ data: {}, error: null }),
    },
  };
  return { client, T, users, calls, net, newUser, makeAdmin: (id) => { T.profiles.find((p) => p.id === id).role = "admin"; } };
}

function setup(o = {}) {
  const ctx = makeContext(o.url);
  const fake = fakeSupabase(o);
  const cloud = ctx.UCATCloud.create({ supabaseUrl: "https://example.supabase.co", supabaseKey: "sb_publishable_test" }, { createClient: () => fake.client });
  return { ctx, fake, cloud, A: ctx.UCATApp };
}
async function rejectsCode(p, code) {
  try { await p; } catch (e) { assert.equal(e.code, code, `expected code ${code}, got ${e.code} (${e.message})`); assert.ok(e.message && e.message.length < 120); return e; }
  assert.fail(`expected rejection with code ${code}`);
}
const keys = (o) => Object.keys(o).sort();
// Objects from the vm context have other-realm prototypes: compare as plain JSON.
const plain = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const deq = (a, b, m) => assert.deepStrictEqual(plain(a), plain(b), m);

// ------------------------------------------------------------ tests
test("nothing happens at load time; create() validates config", () => {
  const ctx = makeContext();
  assert.equal(typeof ctx.UCATCloud.create, "function");
  assert.throws(() => ctx.UCATCloud.create({}), /configured/);
  const fakeJwt = "x." + Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url") + ".y";
  assert.throws(() => ctx.UCATCloud.create({ supabaseUrl: "https://x.supabase.co", supabaseKey: fakeJwt }), /publishable/);
  assert.throws(() => ctx.UCATCloud.create({ supabaseUrl: "https://x.supabase.co", supabaseKey: "sb_secret_abc" }), /publishable/);
});

test("auth: sign-in / sign-up error mapping", async () => {
  const { cloud, fake } = setup();
  await cloud.auth.ready();
  fake.newUser("a@x.test", "goodpass1", "Ann", true);
  fake.newUser("u@x.test", "goodpass1", "Una", false);
  await rejectsCode(cloud.auth.signIn({ email: "a@x.test", password: "wrong" }), "bad_credentials");
  await rejectsCode(cloud.auth.signIn({ email: "nobody@x.test", password: "wrong" }), "bad_credentials");
  await rejectsCode(cloud.auth.signIn({ email: "u@x.test", password: "goodpass1" }), "email_unconfirmed");
  await rejectsCode(cloud.auth.signUp({ name: "A", email: "a@x.test", password: "goodpass1" }), "email_taken");
  await rejectsCode(cloud.auth.signUp({ name: "A", email: "new@x.test", password: "short" }), "weak_password");
  fake.net.fail = new TypeError("Failed to fetch");
  await rejectsCode(cloud.auth.signIn({ email: "a@x.test", password: "goodpass1" }), "offline");
  fake.net.fail = null;
  const { cloud: c2 } = setup({ rateLimited: true });
  await rejectsCode(c2.auth.signIn({ email: "a@x.test", password: "x" }), "rate_limited");
  const u = await cloud.auth.signIn({ email: " A@X.test ", password: "goodpass1" });
  deq(keys(u), ["createdAt", "email", "id", "name", "role"]);
  assert.equal(u.name, "Ann"); assert.equal(u.role, "student"); assert.equal(typeof u.createdAt, "number");
});

test("auth: sign-up with email confirmation returns {pending: 'confirm'}; without it signs in", async () => {
  const a = setup({ confirmEmail: true });
  deq(await a.cloud.auth.signUp({ name: "Zed", email: "z@x.test", password: "goodpass1" }, { redirectTo: "http://localhost:3111/practice.html" }), { pending: "confirm" });
  assert.equal(a.cloud.auth.current(), null);
  const b = setup();
  let changed = 0; b.cloud.auth.onChange(() => changed++);
  const u = await b.cloud.auth.signUp({ name: "Zed", email: "z@x.test", password: "goodpass1" });
  assert.equal(u.name, "Zed"); assert.equal(b.cloud.auth.current().email, "z@x.test"); assert.ok(changed >= 1);
  await b.cloud.auth.signOut();
  assert.equal(b.cloud.auth.current(), null);
  await rejectsCode(b.cloud.db.listSessions(), "auth");
});

test("db: createSession -> beginSession -> saveSession -> submitSession is idempotent", async () => {
  const { cloud, fake, A } = setup();
  await cloud.auth.signUp({ name: "Sam", email: "s@x.test", password: "goodpass1" });
  const qs = A.published("qr").slice(0, 4);
  const s0 = await cloud.db.createSession({ kind: "practice", section: "qr", mode: "untimed", title: "QR", itemIds: qs.map((q) => q.id), summary: { builder: { len: 4 } } });
  assert.equal(s0.status, "ready"); assert.equal(s0.items.length, 4); assert.equal(s0.items[0].q.answer, qs[0].answer);
  assert.equal(cloud.db.prefsSync().lastSection, "qr", "createSession remembers the last practice config");
  const s = await cloud.db.beginSession(s0.id);
  assert.equal(s.status, "active"); assert.equal(s.responses[0].seen, true); assert.equal(typeof s.startedAt, "number");
  const again = await cloud.db.beginSession(s0.id);
  assert.equal(again.startedAt, s.startedAt, "begin is idempotent");

  s.responses[0].answer = qs[0].answer; s.responses[0].activeSeconds = 12.5; s.responses[0].changedAt = Date.now();
  s.responses[1].answer = (qs[1].answer + 1) % qs[1].options.length; s.responses[1].checkedAt = 123; s.responses[1].struck = [2];
  s.cur = 1;
  assert.equal(await cloud.db.saveSession(s), true);
  const row = fake.T.responses.find((r) => r.session_id === s.id && r.position === 0);
  assert.equal(row.answer, qs[0].answer); assert.equal(row.active_seconds, 12.5);
  const reloaded = await cloud.db.getSession(s.id);
  assert.equal(reloaded.cur, 1); deq(reloaded.responses[1].struck, [2], "unknown response keys round-trip"); assert.equal(reloaded.responses[1].checkedAt, 123);

  // double click: two concurrent submits, then a late retry with different answers
  const [d1, d2] = await Promise.all([cloud.db.submitSession(s.id, s), cloud.db.submitSession(s.id, s)]);
  assert.equal(d1.status, "submitted"); deq(d1.result, d2.result);
  assert.equal(fake.calls.submitWrites, 1, "only one submit reached the server");
  assert.equal(d1.result.correct, 1); assert.equal(d1.result.incorrect, 1); assert.equal(d1.result.unanswered, 2); assert.equal(d1.result.total, 4);
  const live = JSON.parse(JSON.stringify(s)); live.responses.forEach((r, i) => { r.answer = qs[i].answer; });
  const d3 = await cloud.db.submitSession(s.id, live);
  deq(d3.result, d1.result, "resubmitting doesn't change the result");
  assert.equal(d3.submittedAt, d1.submittedAt);
  await rejectsCode(cloud.db.saveSession(live), "locked");
  await rejectsCode(cloud.db.abandonSession(s.id), "locked");
  const sess = fake.T.sessions.find((x) => x.id === s.id);
  assert.ok(sess.client_submit_id, "submit carries a client_submit_id");

  const list = await cloud.db.listSessions();
  assert.equal(list[0].id, s.id); assert.equal(list[0].status, "submitted"); assert.equal(list[0].count, 4); assert.equal(list[0].answered, 2);
  deq(list[0].result, { marks: 1, max: 4, correct: 1, total: 4 });
});

test("db: session, summary and record shapes match the local db in core.js", async () => {
  const { cloud, A, ctx } = setup();
  await cloud.auth.signUp({ name: "Kim", email: "k@x.test", password: "goodpass1" });
  await A.auth.signUp({ name: "Kim", email: "k@x.test", password: "goodpass1" }); // local account, same context
  const ids = A.published("dm").slice(0, 3).map((q) => q.id);
  const cfg = { kind: "practice", section: "dm", mode: "tutor", title: "DM", itemIds: ids, summary: {} };
  const [lc, cc] = [await A.db.createSession(cfg), await cloud.db.createSession(cfg)];
  deq(keys(cc), keys(lc));
  deq(keys(cc.items[0]), keys(lc.items[0]));
  deq(keys(cc.responses[0]), keys(lc.responses[0]));
  for (const [db, s0] of [[A.db, lc], [cloud.db, cc]]) {
    const s = await db.beginSession(s0.id);
    s.responses[0].answer = A.question(ids[0]).format === "multi" ? [true, true, true, true, true] : 0;
    await db.saveSession(s);
    await db.submitSession(s.id, s);
  }
  const [ll, cl] = [await A.db.listSessions(), await cloud.db.listSessions()];
  deq(keys(cl[0]), keys(ll[0]));
  const [lr, cr] = [await A.db.records(), await cloud.db.records()];
  assert.equal(cr.length, 3);
  deq(keys(cr[0]), keys(lr[0]));
  deq(cr.map((r) => [r.qid, r.outcome, r.first, r.pos]), lr.map((r) => [r.qid, r.outcome, r.first, r.pos]));
  const [ls_, cs] = [await A.db.getSession(lc.id), await cloud.db.getSession(cc.id)];
  deq(keys(cs.result), keys(ls_.result));
  // retry of the same questions: first-attempt flags go false
  const r2 = await cloud.db.createSession(Object.assign({}, cfg, { retryOf: cc.id }));
  await cloud.db.beginSession(r2.id); await cloud.db.submitSession(r2.id);
  const recs = await cloud.db.records();
  assert.equal(recs.length, 6); deq(recs.slice(3).map((r) => r.first), [false, false, false]); assert.equal(recs[3].retry, true);
  const seen = await cloud.db.seenRecently(7);
  assert.equal(seen.constructor.name, "Set"); assert.ok(seen.has(ids[0]));
});

test("db: an expired timed session is submitted on load at its deadline", async () => {
  const { cloud, fake, A } = setup();
  await cloud.auth.signUp({ name: "T", email: "t@x.test", password: "goodpass1" });
  const s = await cloud.db.createSession({ kind: "practice", section: "qr", mode: "timed", durationSec: 60, title: "T", itemIds: [A.published("qr")[0].id] });
  await cloud.db.beginSession(s.id);
  const row = fake.T.sessions.find((x) => x.id === s.id);
  row.started_at = new Date(Date.now() - 120000).toISOString(); row.deadline = new Date(Date.now() - 60000).toISOString();
  const got = await cloud.db.getSession(s.id);
  assert.equal(got.status, "submitted"); assert.equal(got.submittedAt, Date.parse(row.deadline)); assert.equal(got.result.timeExpired, true);
});

test("db: prefs, notes, bookmarks, lessons, tasks, reports", async () => {
  const { cloud, fake } = setup();
  const u = await cloud.auth.signUp({ name: "P", email: "p@x.test", password: "goodpass1" });
  assert.equal(cloud.db.prefsSync().theme, "system");
  await cloud.db.savePrefs({ theme: "dark" });
  assert.equal(cloud.db.prefsSync().theme, "dark"); assert.equal((await cloud.db.prefs()).accommodation, "standard");
  assert.equal(fake.T.preferences.find((p) => p.user_id === u.id).prefs.theme, "dark");
  const n = await cloud.db.saveNote("q1", { note: "hi" });
  deq(keys(n), ["category", "note", "reviewedAt", "updatedAt"]);
  await cloud.db.saveNote("q1", { category: "calc" });
  assert.equal((await cloud.db.notes()).q1.note, "hi");
  await cloud.db.saveNote("q1", { note: "", category: null });
  deq(await cloud.db.notes(), {});
  assert.equal(await cloud.db.setBookmark("q2", true), true);
  assert.ok((await cloud.db.bookmarks()).q2.at);
  await cloud.db.setBookmark("q2", false); deq(await cloud.db.bookmarks(), {});
  assert.equal((await cloud.db.setLesson("vr-tfc", "complete")).status, "complete");
  assert.equal((await cloud.db.lessonProgress())["vr-tfc"].status, "complete");
  const t = await cloud.db.saveTask({ title: "Do QR", date: "2026-12-20" });
  assert.ok(t.id && t.createdAt);
  t.done = true; await cloud.db.saveTask(t);
  assert.equal((await cloud.db.tasks())[0].done, true);
  await rejectsCode(cloud.db.saveTask({ id: "nope", title: "x" }), "not_found");
  await cloud.db.deleteTask(t.id); deq(await cloud.db.tasks(), []);
  const rep = await cloud.db.createReport({ questionId: "q1", version: 1, category: "answer", text: "?" });
  assert.equal(rep.status, "open"); assert.equal(rep.history[0].by, "P");
  await rejectsCode(cloud.db.reports(), "forbidden");
  fake.makeAdmin(u.id);
  await cloud.auth.signOut(); await cloud.auth.signIn({ email: "p@x.test", password: "goodpass1" });
  assert.equal(cloud.auth.current().role, "admin");
  const all = await cloud.db.reports();
  assert.equal(all.length, 1); deq(keys(all[0]), keys(rep));
  const upd = await cloud.db.setReportStatus(rep.id, "resolved");
  assert.equal(upd.status, "resolved"); assert.equal(upd.history.length, 2);
});

test("importLocal: dry run preview, import, repeat is a no-op, local data untouched, no passwords sent", async () => {
  const { cloud, fake, A, ctx } = setup();
  const local = await A.auth.signUp({ name: "L", email: "l@x.test", password: "localpass1" });
  const ids = A.published("vr").slice(0, 2).map((q) => q.id);
  const ls = await A.db.createSession({ kind: "practice", section: "vr", mode: "untimed", title: "VR", itemIds: ids });
  const s = await A.db.beginSession(ls.id); s.responses[0].answer = 0; await A.db.saveSession(s); await A.db.submitSession(s.id, s);
  await A.db.createSession({ kind: "practice", section: "vr", mode: "untimed", title: "unfinished", itemIds: ids }); // not imported
  await A.db.saveNote(ids[0], { note: "local note" }); await A.db.setBookmark(ids[1], true);
  await A.db.saveTask({ title: "local task" }); await A.db.setLesson("vr-tfc", "in-progress");
  const before = JSON.stringify([...ctx.localStorage._map]);

  await cloud.auth.signUp({ name: "C", email: "c@x.test", password: "goodpass1" });
  const preview = await cloud.importLocal(local.id, { dryRun: true });
  deq(preview, { sessions: 1, notes: 1, bookmarks: 1, tasks: 1, lessons: 1 });
  assert.equal(fake.T.sessions.length, 0, "dry run writes nothing");
  const done = await cloud.importLocal(local.id);
  assert.equal(done.sessions, 1); assert.equal(done.notes, 1); assert.equal(done.tasks, 1);
  deq(await cloud.importLocal(local.id, { dryRun: true }), { sessions: 0, notes: 0, bookmarks: 0, tasks: 0, lessons: 0 });
  assert.equal((await cloud.importLocal(local.id)).sessions, 0);
  assert.equal(fake.T.sessions.length, 1);
  const recs = await cloud.db.records();
  assert.equal(recs.length, 2); assert.equal(recs[0].sessionId, ls.id);
  const imported = await cloud.db.getSession(ls.id);
  assert.equal(imported.status, "submitted"); deq(imported.result.items, (await A.db.getSession(ls.id)).result.items);
  assert.equal(JSON.stringify([...ctx.localStorage._map].filter(([k]) => !k.startsWith("ucatAuthPending"))), JSON.stringify(JSON.parse(before).filter(([k]) => !k.startsWith("ucatAuthPending"))), "local data untouched");
  const everything = JSON.stringify(fake.T);
  assert.ok(!everything.includes("localpass1") && !/"(hash|salt)"/.test(everything), "no password material uploaded");
});

test("handleCallback: PKCE code, expired link, route hash, URL cleaned", async () => {
  const a = setup({ url: "http://localhost:3111/practice.html?code=good-code#/app/overview", redirectType: "PASSWORD_RECOVERY" });
  a.fake.newUser("r@x.test", "goodpass1", "R", true);
  const r1 = await a.cloud.auth.handleCallback();
  assert.equal(r1.type, "recovery"); assert.equal(r1.error, null);
  assert.equal(a.ctx.location.search, ""); assert.equal(a.ctx.location.hash, "#/app/overview");
  assert.equal(a.cloud.auth.current().email, "r@x.test");

  const b = setup({ url: "http://localhost:3111/practice.html?code=stale" });
  const r2 = await b.cloud.auth.handleCallback();
  assert.equal(r2.error.code, "expired_link"); assert.equal(b.ctx.location.search, "");

  const c = setup({ url: "http://localhost:3111/practice.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired" });
  const r3 = await c.cloud.auth.handleCallback();
  assert.equal(r3.error.code, "expired_link"); assert.equal(c.ctx.location.hash, "");

  const d = setup({ url: "http://localhost:3111/practice.html?x=1#/app/practice?type=tf" });
  deq(await d.cloud.auth.handleCallback(), { type: null, error: null });
  assert.equal(d.ctx.location.hash, "#/app/practice?type=tf");

  const e = setup({ url: "http://localhost:3111/practice.html?code=good-code" });
  e.fake.newUser("s@x.test", "goodpass1", "S", true);
  await e.cloud.auth.signUp({ name: "S2", email: "s2@x.test", password: "goodpass1" }).catch(() => {});
  e.ctx.localStorage.setItem("ucatAuthPending", JSON.stringify({ type: "signup", at: Date.now() }));
  assert.equal((await e.cloud.auth.handleCallback()).type, "signup");
});

test("never logs tokens or passwords", async () => {
  const { cloud, fake, ctx } = setup();
  fake.newUser("a@x.test", "secretpass9", "A", true);
  await cloud.auth.signIn({ email: "a@x.test", password: "wrong-secret" }).catch(() => {});
  await cloud.auth.signIn({ email: "a@x.test", password: "secretpass9" });
  const logged = JSON.stringify(ctx._logs);
  assert.ok(!/secretpass9|wrong-secret|tok-/.test(logged));
  assert.ok(!ctx.localStorage._map.has("ucatAccounts"), "cloud sign-in never writes local password hashes");
});
