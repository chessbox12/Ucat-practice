/* UCAT Studio cloud backend (Supabase).
 *
 * Defines `window.UCATCloud = { create(config) }`. Nothing happens at load
 * time. `create({ supabaseUrl, supabaseKey })` returns `{ auth, db, importLocal }`
 * with the same API as the local `UCATApp.auth` / `UCATApp.db` in core.js, so
 * pages don't change. supabase-js v2 is loaded lazily, on first use, with a
 * dynamic `import()` of the esm.sh ESM build (see SDK_URL).
 *
 * Use only the publishable (anon) key here, never the service_role key.
 * Marking still happens in the browser (the question bank and its answer keys
 * are generated client-side); the server owns start/deadline/submit times and
 * freezes submitted sessions. See docs/supabase.md.
 *
 * Test-only: `create(config, { createClient })` injects a supabase-js
 * compatible factory instead of loading the SDK.
 */
(function (root) {
  "use strict";
  const SDK_URL = "https://esm.sh/@supabase/supabase-js@2";
  const PAGE = 1000; // PostgREST max rows per request on Supabase by default

  function create(config, opts) {
    config = config || {};
    opts = opts || {};
    if (!config.supabaseUrl || !config.supabaseKey) throw Object.assign(new Error("Cloud sync isn't configured."), { code: "unavailable" });
    if (/service_role/.test(jwtRole(config.supabaseKey)) || /^sb_secret_/.test(config.supabaseKey)) {
      throw Object.assign(new Error("Use the publishable key, never a secret key, in the browser."), { code: "unavailable" });
    }
    const A = () => root.UCATApp || {};
    const ls = opts.storage || root.localStorage;

    // ------------------------------------------------------------ helpers
    const uid = (p) => (A().util && A().util.uid ? A().util.uid(p) : (p || "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
    const now = () => Date.now();
    const toIso = (ms) => (ms == null || ms === "" ? null : new Date(ms).toISOString());
    const toMs = (iso) => (iso == null ? null : typeof iso === "number" ? iso : Date.parse(iso));
    const own = new WeakSet(); // errors this module made (already mapped)
    const err = (code, message, cause) => { const e = new Error(message); e.code = code; if (cause && cause.code) e.detail = String(cause.code); own.add(e); return e; };
    const offline = () => root.navigator && root.navigator.onLine === false;

    let clientP = null;
    function client() {
      if (!clientP) {
        const factory = opts.createClient ? Promise.resolve(opts.createClient) : import(SDK_URL).then((m) => m.createClient);
        clientP = factory.then((createClient) => createClient(config.supabaseUrl, config.supabaseKey, {
          auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true, autoRefreshToken: true, storageKey: "ucatSupabaseAuth" },
        })).catch((e) => { clientP = null; throw err("offline", "Couldn't reach the sync service. Check your connection.", e); });
      }
      return clientP;
    }

    function mapAuthError(e) {
      if (!e) return err("auth", "Something went wrong. Please try again.");
      const code = String(e.code || ""), msg = String(e.message || ""), status = e.status;
      if (offline() || e.name === "AuthRetryableFetchError" || status === 0 || /failed to fetch|network|load failed/i.test(msg)) return err("offline", "You're offline. Check your connection and try again.", e);
      if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) return err("bad_credentials", "Email or password is incorrect.", e);
      if (code === "email_not_confirmed" || /email not confirmed/i.test(msg)) return err("email_unconfirmed", "Confirm your email first. Check your inbox.", e);
      if (code === "user_already_exists" || code === "email_exists" || /already (registered|exists)/i.test(msg)) return err("email_taken", "An account with this email already exists. Sign in instead.", e);
      if (code === "weak_password" || code === "same_password" || /password.*(weak|short|at least|characters|different)/i.test(msg)) return err("weak_password", code === "same_password" ? "Choose a password you haven't used here." : "Choose a stronger password.", e);
      if (status === 429 || /rate.?limit|too many/i.test(code + " " + msg)) return err("rate_limited", "Too many attempts. Wait a minute and try again.", e);
      if (/otp_expired|flow_state|bad_code_verifier|bad_jwt|session_not_found/.test(code) || /expired|invalid.*(link|code|token)|code verifier/i.test(msg)) return err("expired_link", "This link has expired or was opened in another browser. Request a new one.", e);
      if (code === "signup_disabled" || code === "email_provider_disabled" || status === 503) return err("unavailable", "Sign-up is turned off right now.", e);
      return err("auth", "Something went wrong. Please try again.", e);
    }
    function mapDbError(e) {
      if (!e) return err("unavailable", "Something went wrong.");
      const code = String(e.code || ""), msg = String(e.message || "");
      if (offline() || /failed to fetch|network|load failed/i.test(msg)) return err("offline", "You're offline. Changes weren't saved.", e);
      if (code === "PGRST301" || code === "28000" || /jwt/i.test(msg)) return err("auth", "Please sign in again.", e);
      if (code === "P0002" || code === "PGRST116") return err("not_found", "We couldn't find that.", e);
      if (code === "UCLCK") return err("locked", "This session has already ended.", e);
      if (code === "42501") return err("forbidden", "You don't have access to that.", e);
      if (code === "23505") return err("conflict", "That already exists.", e);
      if (code === "22023") return err("invalid", msg || "Invalid request.", e);
      return err("unavailable", "Couldn't save. Please try again.", e);
    }
    async function run(q) {
      let r;
      try { r = await q; } catch (e) { throw mapDbError(e); }
      if (r && r.error) throw mapDbError(r.error);
      return r ? r.data : null;
    }
    async function fetchAll(make) {
      const out = [];
      for (let from = 0; ; from += PAGE) {
        const rows = (await run(make().range(from, from + PAGE - 1))) || [];
        out.push(...rows);
        if (rows.length < PAGE) return out;
      }
    }
    const chunks = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };

    function defaultPrefs() {
      return {
        onboarded: false, region: "ANZ", examYear: 2026, examDate: null, notBooked: false, accommodation: "standard",
        studyDays: [1, 2, 3, 4, 5], weeklyMinutes: 300, weakSections: [], theme: "system", sidebarCollapsed: false,
        textSize: "normal", reducedMotion: false, lastPractice: {}, lastSection: "vr",
      };
    }

    // ------------------------------------------------------------ state
    let user = null;            // {id, name, email, role, createdAt}
    let prefsCache = defaultPrefs();
    let readyP = null;
    const listeners = new Set();
    const cache = { sessions: null, sessionsAt: 0, items: {}, saved: {}, records: null, notes: null, bookmarks: null, lessons: null, tasks: null };
    function resetCache() {
      cache.sessions = null; cache.sessionsAt = 0; cache.items = {}; cache.saved = {}; cache.records = null;
      cache.notes = null; cache.bookmarks = null; cache.lessons = null; cache.tasks = null;
    }
    function notify() { const u = auth.current(); listeners.forEach((cb) => { try { cb(u); } catch (e) { /* listener error */ } }); }

    async function loadUser(su) {
      if (!su) { user = null; prefsCache = defaultPrefs(); resetCache(); return null; }
      const sb = await client();
      if (!user || user.id !== su.id) resetCache();
      const [prof, pref] = await Promise.all([
        run(sb.from("profiles").select("id,name,role,created_at").eq("id", su.id).maybeSingle()),
        run(sb.from("preferences").select("prefs").eq("user_id", su.id).maybeSingle()),
      ]);
      const meta = su.user_metadata || {};
      user = {
        id: su.id, name: (prof && prof.name) || meta.name || "", email: su.email || "",
        role: (prof && prof.role) || "student", createdAt: toMs((prof && prof.created_at) || su.created_at) || now(),
      };
      prefsCache = Object.assign(defaultPrefs(), (pref && pref.prefs) || {});
      return user;
    }

    // supabase-js normally returns {error}, but a thrown fetch error must map too.
    async function authCall(fn) {
      let r;
      try { r = await fn(); } catch (e) { throw own.has(e) ? e : mapAuthError(e); }
      if (r && r.error) throw mapAuthError(r.error);
      return (r && r.data) || {};
    }
    function checkPassword(pw) {
      const bad = auth.passwordRules.filter((r) => !r.test(String(pw || "")));
      if (bad.length) throw err("weak_password", "Password needs: " + bad.map((r) => r.text.toLowerCase()).join(", ") + ".");
    }

    // ------------------------------------------------------------ auth
    const PENDING = "ucatAuthPending"; // which email flow this browser started (PKCE links only work in the same browser)
    const auth = {
      mode: "cloud",
      passwordRules: [
        { test: (p) => p.length >= 8, text: "At least 8 characters" },
        { test: (p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), text: "Contains a letter and a number" },
      ],
      ready() {
        if (!readyP) {
          readyP = (async () => {
            const sb = await client();
            const s = (await authCall(() => sb.auth.getSession())).session;
            try { await loadUser(s && s.user); } catch (e) { if (e.code === "auth") { user = null; } else throw e; }
            sb.auth.onAuthStateChange((event, session) => {
              // Don't call supabase inside this callback (supabase-js can deadlock); defer.
              setTimeout(async () => {
                const su = session && session.user;
                if (event === "SIGNED_OUT" || !su) { if (user) { await loadUser(null); notify(); } return; }
                if (!user || user.id !== su.id || event === "USER_UPDATED") {
                  try { await loadUser(su); } catch (e) { /* keep previous state */ }
                  notify();
                }
              }, 0);
            });
            return auth.current();
          })().catch((e) => { readyP = null; throw e; });
        }
        return readyP;
      },
      current() { return user ? Object.assign({}, user) : null; },
      onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },

      async signUp({ name, email, password }, o) {
        checkPassword(password);
        const sb = await client();
        const d = await authCall(() => sb.auth.signUp({
          email: String(email || "").trim().toLowerCase(), password,
          options: { data: { name: String(name || "").trim().slice(0, 100) }, emailRedirectTo: o && o.redirectTo },
        }));
        if (!d.session) { setPending("signup"); return { pending: "confirm" }; }
        await loadUser(d.user || d.session.user); notify();
        return auth.current();
      },
      async signIn({ email, password }) {
        const sb = await client();
        const d = await authCall(() => sb.auth.signInWithPassword({ email: String(email || "").trim().toLowerCase(), password }));
        await loadUser(d.user || (d.session && d.session.user)); notify();
        return auth.current();
      },
      async signOut() {
        const sb = await client();
        try { await sb.auth.signOut(); } catch (e) { /* still clear locally */ }
        await loadUser(null); notify();
        return true;
      },
      async requestReset(email, o) {
        const sb = await client();
        await authCall(() => sb.auth.resetPasswordForEmail(String(email || "").trim().toLowerCase(), { redirectTo: o && o.redirectTo }));
        setPending("recovery");
        return true;
      },
      async updatePassword(pw) {
        checkPassword(pw);
        const sb = await client();
        await authCall(() => sb.auth.updateUser({ password: pw }));
        return true;
      },
      async updateName(name) {
        const u = me(); const sb = await client();
        name = String(name || "").trim().slice(0, 100);
        await run(sb.from("profiles").update({ name }).eq("id", u.id));
        user.name = name; notify();
        return auth.current();
      },
      /* Call before the hash router runs. Handles ?code= (PKCE) and
       * #access_token=... (implicit) links, plus error params, then cleans the URL. */
      async handleCallback() {
        const loc = root.location;
        if (!loc) return { type: null, error: null };
        const q = new URLSearchParams(loc.search || "");
        const hashStr = (loc.hash || "").replace(/^#/, "");
        // A route hash ("#/app/...") is never an auth callback, even if its query has type=.
        const isAuthHash = hashStr.charAt(0) !== "/" && /(^|&)(access_token|error|error_code|error_description)=/.test(hashStr);
        const h = new URLSearchParams(isAuthHash ? hashStr : "");
        const code = q.get("code");
        const errParam = q.get("error") || h.get("error") || q.get("error_code") || h.get("error_code");
        const accessToken = h.get("access_token");
        if (!code && !errParam && !accessToken) return { type: null, error: null };

        const pending = takePending();
        let type = h.get("type") || q.get("type") || pending || null;
        let error = null;
        try {
          const sb = await client();
          if (errParam) {
            const ec = q.get("error_code") || h.get("error_code") || errParam;
            error = mapAuthError({ code: ec, message: q.get("error_description") || h.get("error_description") || ec });
            if (error.code === "auth") error = err("expired_link", "This link has expired or was already used. Request a new one.");
          } else if (code) {
            const r = await sb.auth.exchangeCodeForSession(code);
            if (r.error) throw r.error;
            if (r.data && r.data.redirectType === "PASSWORD_RECOVERY") type = "recovery";
            await loadUser(r.data && (r.data.user || (r.data.session && r.data.session.user)));
          } else {
            const r = await sb.auth.setSession({ access_token: accessToken, refresh_token: h.get("refresh_token") || "" });
            if (r.error) throw r.error;
            await loadUser(r.data && (r.data.user || (r.data.session && r.data.session.user)));
          }
        } catch (e) {
          error = e && own.has(e) ? e : mapAuthError(e);
          if (error.code === "auth") error = err("expired_link", "This link has expired or was opened in another browser. Request a new one.");
        }
        type = normaliseType(type);
        cleanUrl(q, hashStr, isAuthHash);
        if (!error) notify();
        return { type, error };
      },
    };
    function normaliseType(t) {
      if (!t) return "signup";
      if (t === "recovery" || t === "PASSWORD_RECOVERY") return "recovery";
      if (t === "magiclink" || t === "magic_link") return "magiclink";
      return "signup"; // signup, invite, email_change, email: an email confirmation
    }
    function setPending(type) { try { ls && ls.setItem(PENDING, JSON.stringify({ type, at: now() })); } catch (e) { /* storage full */ } }
    function takePending() {
      try {
        const v = ls && JSON.parse(ls.getItem(PENDING) || "null");
        if (ls) ls.removeItem(PENDING);
        return v && now() - v.at < 7 * 864e5 ? v.type : null;
      } catch (e) { return null; }
    }
    function cleanUrl(q, hashStr, hashHadParams) {
      ["code", "error", "error_code", "error_description", "type", "state"].forEach((k) => q.delete(k));
      const search = q.toString();
      const hash = hashHadParams ? "" : hashStr ? "#" + hashStr : "";
      const url = root.location.pathname + (search ? "?" + search : "") + hash;
      try { root.history.replaceState(root.history.state, "", url); } catch (e) { /* non-browser */ }
    }
    function me() { if (!user) throw err("auth", "Please sign in."); return user; }

    // ------------------------------------------------------------ session mapping
    const RESP_KEYS = ["answer", "flagged", "checked", "checkedAt", "activeSeconds", "seen", "changedAt"];
    const SESSION_KEYS = ["id", "userId", "kind", "title", "section", "mode", "durationSec", "examConfigId", "config", "retryOf", "mockId", "sections", "breakSec", "retake",
      "items", "responses", "status", "cur", "createdAt", "startedAt", "deadline", "lastActivity", "submittedAt", "abandonedAt", "mock", "result", "source"];
    function respFromRow(r) {
      const o = Object.assign({}, r.extra || {}, {
        answer: r.answer == null ? null : r.answer, flagged: !!r.flagged, checked: !!r.checked, activeSeconds: Number(r.active_seconds) || 0,
        seen: !!r.seen, changedAt: toMs(r.changed_at),
      });
      if (r.checked_at) o.checkedAt = toMs(r.checked_at);
      return o;
    }
    function respToRpc(r) {
      const extra = {};
      Object.keys(r || {}).forEach((k) => { if (RESP_KEYS.indexOf(k) === -1) extra[k] = r[k]; });
      return { answer: r.answer == null ? null : r.answer, flagged: !!r.flagged, checked: !!r.checked, checkedAt: r.checkedAt || null,
        activeSeconds: Number(r.activeSeconds) || 0, seen: !!r.seen, changedAt: r.changedAt || null, extra };
    }
    function respToRow(sid, i, r) {
      const x = respToRpc(r);
      return { session_id: sid, position: i, answer: x.answer, flagged: x.flagged, checked: x.checked, checked_at: toIso(x.checkedAt),
        active_seconds: x.activeSeconds, seen: x.seen, changed_at: toIso(x.changedAt), extra: x.extra };
    }
    function itemFromRow(r) {
      const snap = r.snapshot || {};
      return { qid: r.question_id, v: r.question_version, stimulusId: r.stimulus_id, section: r.section, type: r.type, q: snap.q || null, stim: snap.stim || null };
    }
    function itemToRow(it) {
      return { question_id: it.qid, question_version: it.v == null ? null : it.v, stimulus_id: it.stimulusId || null, section: it.section || null, type: it.type || null, snapshot: { q: it.q, stim: it.stim || null } };
    }
    function sessionFromRows(row, items, resps) {
      const byPos = []; (resps || []).forEach((r) => { byPos[r.position] = respFromRow(r); });
      const s = Object.assign({}, row.extra || {}, {
        id: row.id, userId: row.user_id, kind: row.kind, title: row.title, section: row.section, mode: row.mode, durationSec: row.duration_sec,
        examConfigId: row.exam_config_id, config: row.config || {}, retryOf: row.retry_of || null, mockId: row.mock_id || null, sections: row.sections || null,
        breakSec: row.break_sec || 0, retake: !!row.retake, items,
        responses: items.map((_, i) => byPos[i] || { answer: null, flagged: false, checked: false, activeSeconds: 0, seen: false, changedAt: null }),
        status: row.status, cur: row.cur || 0, createdAt: toMs(row.created_at), startedAt: toMs(row.started_at), deadline: toMs(row.deadline),
        lastActivity: toMs(row.last_activity), submittedAt: toMs(row.submitted_at), mock: row.mock || null, result: row.result || null,
      });
      if (s.result == null) delete s.result;        // local sessions only gain these on submit
      if (s.submittedAt == null) delete s.submittedAt;
      if (row.abandoned_at) s.abandonedAt = toMs(row.abandoned_at);
      if (row.source === "import") s.source = "import";
      return s;
    }
    function sessionExtra(s) { const x = {}; Object.keys(s).forEach((k) => { if (SESSION_KEYS.indexOf(k) === -1 && s[k] !== undefined) x[k] = s[k]; }); return x; }
    function answeredCount(s) {
      const M = A().marking;
      return s.items.filter((it, i) => (M ? M.isComplete(it.q, s.responses[i] && s.responses[i].answer) : s.responses[i] && s.responses[i].answer != null)).length;
    }
    function summarize(s) {
      return {
        id: s.id, kind: s.kind, title: s.title, section: s.section, mode: s.mode, status: s.status, count: s.items.length, answered: answeredCount(s),
        createdAt: s.createdAt, startedAt: s.startedAt, submittedAt: s.submittedAt, lastActivity: s.lastActivity, retryOf: s.retryOf || null,
        mockId: s.mockId || null, result: s.result ? { marks: s.result.marks, max: s.result.max, correct: s.result.correct, total: s.result.total } : null,
        activeSeconds: s.result ? s.result.activeSeconds : null, elapsedSeconds: s.result ? s.result.elapsedSeconds : null,
      };
    }
    function summaryFromRow(r) {
      const rs = r.result_summary || (r.result ? r.result : null);
      return {
        id: r.id, kind: r.kind, title: r.title, section: r.section, mode: r.mode, status: r.status, count: r.item_count, answered: r.answered,
        createdAt: toMs(r.created_at), startedAt: toMs(r.started_at), submittedAt: toMs(r.submitted_at), lastActivity: toMs(r.last_activity),
        retryOf: r.retry_of || null, mockId: r.mock_id || null,
        result: rs ? { marks: rs.marks, max: rs.max, correct: rs.correct, total: rs.total } : null,
        activeSeconds: rs ? rs.activeSeconds : null, elapsedSeconds: rs ? rs.elapsedSeconds : null,
      };
    }
    function indexSession(s) {
      if (!cache.sessions) return;
      const sum = summarize(s), i = cache.sessions.findIndex((x) => x.id === s.id);
      if (i === -1) cache.sessions.unshift(sum); else cache.sessions[i] = sum;
    }
    function rememberSaved(s) { cache.saved[s.id] = s.responses.map((r) => JSON.stringify(respToRpc(r))); }

    async function loadFull(id) {
      const u = me(); const sb = await client();
      const needItems = !cache.items[id];
      const [row, items, resps] = await Promise.all([
        run(sb.from("sessions").select("*").eq("id", id).eq("user_id", u.id).maybeSingle()),
        needItems ? fetchAll(() => sb.from("session_items").select("*").eq("session_id", id).order("position", { ascending: true })) : null,
        fetchAll(() => sb.from("responses").select("*").eq("session_id", id).order("position", { ascending: true })),
      ]);
      if (!row) throw err("not_found", "We couldn't find that session.");
      if (needItems) cache.items[id] = items.slice().sort((a, b) => a.position - b.position).map(itemFromRow);
      const s = sessionFromRows(row, cache.items[id], resps);
      rememberSaved(s);
      return s;
    }

    function markSession(s, at) {
      const M = A().marking;
      if (!M) throw err("unavailable", "Marking isn't loaded.");
      let marks = 0, max = 0, correct = 0, incorrect = 0, partial = 0, unanswered = 0, active = 0;
      const items = s.items.map((it, i) => {
        const r = s.responses[i];
        const m = M.mark(it.q, r.answer);
        marks += m.marks; max += m.max; active += r.activeSeconds || 0;
        if (m.outcome === "correct") correct++; else if (m.outcome === "partial") partial++; else if (m.outcome === "unanswered") unanswered++; else incorrect++;
        return { marks: m.marks, max: m.max, outcome: m.outcome };
      });
      const end = Math.min(at || now(), s.deadline || Infinity);
      return {
        items, marks, max, correct, partial, incorrect, unanswered, total: s.items.length,
        activeSeconds: Math.round(active), elapsedSeconds: Math.round((end - (s.startedAt || end)) / 1000),
        createdAt: now(), timeExpired: !!(s.deadline && (at || now()) >= s.deadline),
      };
    }
    const submitting = {}; // sessionId -> in-flight promise (double clicks share one call)
    const submitIds = {};  // sessionId -> client_submit_id reused across retries
    function track(id, p) {
      submitting[id] = p;
      p.then(() => { delete submitting[id]; }, () => { delete submitting[id]; });
      return p;
    }
    function doSubmit(s, at) {
      if (s.status === "submitted") return Promise.resolve(s);
      if (submitting[s.id]) return submitting[s.id];
      return track(s.id, submitNow(s, at));
    }
    function submitNow(s, at) {
      return (async () => {
        const sb = await client();
        const result = markSession(s, at);
        submitIds[s.id] = submitIds[s.id] || uid("sub");
        const row = await run(sb.rpc("submit_session", {
          p_session_id: s.id, p_responses: s.responses.map(respToRpc), p_result: result, p_client_submit_id: submitIds[s.id],
          p_state: { cur: s.cur || 0, mock: s.mock || null, answered: answeredCount(s) },
        }));
        const r = Array.isArray(row) ? row[0] : row;
        delete submitIds[s.id];
        cache.records = null;
        const done = await loadFull(r && r.id ? r.id : s.id);
        indexSession(done);
        return done;
      })();
    }

    // ------------------------------------------------------------ db
    const SESSIONS_TTL = 30000;
    const db = {
      mode: "cloud",
      async prefs() { me(); return clone(prefsCache); },
      async savePrefs(patch) {
        const u = me(); const sb = await client();
        prefsCache = Object.assign(prefsCache, clone(patch));
        await run(sb.from("preferences").upsert({ user_id: u.id, prefs: prefsCache, updated_at: toIso(now()) }, { onConflict: "user_id" }));
        return clone(prefsCache);
      },
      prefsSync() { return user ? prefsCache : defaultPrefs(); },

      async listSessions() {
        const u = me();
        if (cache.sessions && now() - cache.sessionsAt < SESSIONS_TTL) return cache.sessions.slice();
        const sb = await client();
        const rows = await fetchAll(() => sb.from("sessions")
          .select("id,kind,title,section,mode,status,item_count,answered,created_at,started_at,submitted_at,last_activity,retry_of,mock_id,result_summary")
          .eq("user_id", u.id).order("created_at", { ascending: false }));
        cache.sessions = rows.map(summaryFromRow); cache.sessionsAt = now();
        return cache.sessions.slice();
      },
      async getSession(id) {
        let s = await loadFull(id);
        // Same rule as local finaliseIfExpired: practice sessions past their deadline are submitted.
        if (s.status === "active" && s.kind !== "mock" && s.deadline && now() >= s.deadline) s = await doSubmit(s, s.deadline);
        return s;
      },
      /* config: {kind, title, section, mode, durationSec, itemIds, retryOf, mockId, sections, breakSec, retake, summary, allowUnpublished} */
      async createSession(config) {
        const u = me(); const sb = await client();
        const App = A(), ids = config.itemIds || [];
        const items = ids.map((qid) => {
          const q = App.question(qid);
          if (!q || (q.status !== "published" && !config.allowUnpublished)) throw err("unavailable", "A selected question is no longer available.");
          const st = App.stimulus(q.stimulusId);
          const qq = Object.assign({}, q); delete qq.versions;
          return { qid, v: q.v, stimulusId: q.stimulusId, section: q.section, type: q.type, q: clone(qq), stim: st ? { id: st.id, title: st.title, html: st.html } : null };
        });
        if (!items.length) throw err("empty", "No questions match these settings.");
        const id = uid("s");
        const p = {
          id, kind: config.kind || "practice", title: config.title, section: config.section, mode: config.mode, duration_sec: config.durationSec || null,
          break_sec: config.breakSec || 0, retake: !!config.retake, exam_config_id: App.examConfig ? App.examConfig.id : null, config: clone(config.summary || {}),
          sections: config.sections || null, retry_of: config.retryOf || null, mock_id: config.mockId || null,
          mock: config.kind === "mock" ? { sectionIndex: 0, phase: "instructions", phaseStartedAt: null, phaseDeadline: null, sectionDeadlines: [], done: [] } : null,
        };
        const row = await run(sb.rpc("create_session", { p_session: p, p_items: items.map(itemToRow) }));
        const r = Array.isArray(row) ? row[0] : row;
        cache.items[id] = items;
        const s = sessionFromRows(r, items, []);
        rememberSaved(s);
        indexSession(s);
        if (config.summary && config.kind === "practice" && !config.retryOf) {
          const lp = Object.assign({}, prefsCache.lastPractice, { [config.section]: config.summary.builder || null });
          await db.savePrefs({ lastPractice: lp, lastSection: config.section }).catch(() => {});
        }
        return s;
      },
      /* Atomic and idempotent on the server: the deadline is set once, by the server clock. */
      async beginSession(id) {
        me(); const sb = await client();
        await run(sb.rpc("begin_session", { p_session_id: id }));
        const s = await loadFull(id);
        indexSession(s);
        return s;
      },
      /* Save the live state: position, mock phase and any changed responses. */
      async saveSession(s) {
        const u = me();
        if (s.userId !== u.id) throw err("forbidden", "This session belongs to another account.");
        const sb = await client();
        const extra = sessionExtra(s);
        const upd = await run(sb.from("sessions").update({ cur: s.cur || 0, mock: s.mock || null, answered: answeredCount(s), extra })
          .eq("id", s.id).eq("user_id", u.id).in("status", ["ready", "active"]).select("id,status,last_activity"));
        if (!upd || !upd.length) {
          const row = await run(sb.from("sessions").select("id,status").eq("id", s.id).eq("user_id", u.id).maybeSingle());
          if (!row) throw err("not_found", "We couldn't find that session.");
          throw err("locked", "This session has already ended.");
        }
        const prev = cache.saved[s.id] || [];
        const rows = [];
        s.responses.forEach((r, i) => { if (JSON.stringify(respToRpc(r)) !== prev[i]) rows.push(respToRow(s.id, i, r)); });
        for (const part of chunks(rows, 200)) await run(sb.from("responses").upsert(part, { onConflict: "session_id,position" }));
        rememberSaved(s);
        s.lastActivity = toMs(upd[0].last_activity) || now();
        indexSession(s);
        return true;
      },
      async submitSession(id, live) {
        me();
        if (submitting[id]) return submitting[id];
        const p = (async () => {
          const s = await loadFull(id);
          if (s.status === "submitted") return s;
          if (live && s.status === "active") { s.responses = live.responses; s.cur = live.cur; if (live.mock) s.mock = live.mock; }
          return submitNow(s, now());
        })();
        return track(id, p);
      },
      async abandonSession(id) {
        const u = me(); const sb = await client();
        const s = await loadFull(id);
        if (s.status === "submitted") throw err("locked", "Completed sessions can't be discarded.");
        if (s.status !== "abandoned") {
          await run(sb.from("sessions").update({ status: "abandoned" }).eq("id", id).eq("user_id", u.id).in("status", ["ready", "active"]));
        }
        const done = await loadFull(id);
        indexSession(done);
        return done;
      },
      /* All submitted item records for analytics (first-attempt flags included). */
      async records() {
        const u = me();
        if (cache.records) return cache.records.map((r) => Object.assign({}, r));
        const sb = await client();
        const subs = await fetchAll(() => sb.from("sessions").select("id,kind,mode,retry_of,submitted_at,result")
          .eq("user_id", u.id).eq("status", "submitted").order("submitted_at", { ascending: true }));
        const ids = subs.map((x) => x.id);
        const items = {}, resps = {};
        for (const part of chunks(ids, 100)) {
          const [its, rs] = await Promise.all([
            fetchAll(() => sb.from("session_items").select("session_id,position,question_id,section,type,stimulus_id").in("session_id", part).order("session_id").order("position")),
            fetchAll(() => sb.from("responses").select("session_id,position,active_seconds,flagged").in("session_id", part).order("session_id").order("position")),
          ]);
          its.forEach((r) => { (items[r.session_id] = items[r.session_id] || [])[r.position] = r; });
          rs.forEach((r) => { (resps[r.session_id] = resps[r.session_id] || [])[r.position] = r; });
        }
        const out = [], seen = new Set();
        subs.sort((a, b) => toMs(a.submitted_at) - toMs(b.submitted_at)).forEach((s) => {
          if (!s.result || !items[s.id]) return;
          items[s.id].forEach((it, i) => {
            if (!it) return;
            const r = (s.result.items || [])[i] || { outcome: "unanswered", marks: 0, max: 1 }, resp = (resps[s.id] || [])[i] || {};
            out.push({ qid: it.question_id, section: it.section, type: it.type, stimulusId: it.stimulus_id, outcome: r.outcome, marks: r.marks, max: r.max,
              seconds: Number(resp.active_seconds) || 0, at: toMs(s.submitted_at), sessionId: s.id, kind: s.kind, mode: s.mode, retry: !!s.retry_of,
              first: !seen.has(it.question_id), flagged: !!resp.flagged, pos: i });
            seen.add(it.question_id);
          });
        });
        cache.records = out;
        return out.map((r) => Object.assign({}, r));
      },
      async seenRecently(days) {
        const u = me(); const sb = await client();
        const since = toIso(now() - days * 864e5);
        const sess = await fetchAll(() => sb.from("sessions").select("id").eq("user_id", u.id).neq("status", "ready").gte("last_activity", since));
        const ids = new Set();
        for (const part of chunks(sess.map((x) => x.id), 100)) {
          const [rs, its] = await Promise.all([
            fetchAll(() => sb.from("responses").select("session_id,position").in("session_id", part).eq("seen", true).order("session_id").order("position")),
            fetchAll(() => sb.from("session_items").select("session_id,position,question_id").in("session_id", part).order("session_id").order("position")),
          ]);
          const map = {}; its.forEach((r) => { map[r.session_id + "|" + r.position] = r.question_id; });
          rs.forEach((r) => { const q = map[r.session_id + "|" + r.position]; if (q) ids.add(q); });
        }
        return ids;
      },

      async bookmarks() {
        const u = me();
        if (!cache.bookmarks) {
          const sb = await client();
          const rows = await fetchAll(() => sb.from("bookmarks").select("question_id,created_at").eq("user_id", u.id).order("question_id"));
          cache.bookmarks = {}; rows.forEach((r) => { cache.bookmarks[r.question_id] = { at: toMs(r.created_at) }; });
        }
        return Object.assign({}, cache.bookmarks);
      },
      async setBookmark(qid, on) {
        const u = me(); const sb = await client();
        if (on) await run(sb.from("bookmarks").upsert({ user_id: u.id, question_id: qid, created_at: toIso(now()) }, { onConflict: "user_id,question_id", ignoreDuplicates: true }));
        else await run(sb.from("bookmarks").delete().eq("user_id", u.id).eq("question_id", qid));
        if (cache.bookmarks) { if (on) cache.bookmarks[qid] = cache.bookmarks[qid] || { at: now() }; else delete cache.bookmarks[qid]; }
        return !!on;
      },
      async notes() {
        const u = me();
        if (!cache.notes) {
          const sb = await client();
          const rows = await fetchAll(() => sb.from("notes").select("question_id,note,category,reviewed_at,updated_at").eq("user_id", u.id).order("question_id"));
          cache.notes = {};
          rows.forEach((r) => { cache.notes[r.question_id] = { note: r.note || "", category: r.category || null, reviewedAt: toMs(r.reviewed_at), updatedAt: toMs(r.updated_at) }; });
        }
        return clone(cache.notes);
      },
      async saveNote(qid, patch) {
        const u = me(); const sb = await client();
        const all = cache.notes || (await db.notes(), cache.notes);
        const n = Object.assign({ note: "", category: null, reviewedAt: null, updatedAt: null }, all[qid] || {}, patch, { updatedAt: now() });
        if (!n.note && !n.category && !n.reviewedAt) {
          await run(sb.from("notes").delete().eq("user_id", u.id).eq("question_id", qid));
          delete all[qid];
        } else {
          await run(sb.from("notes").upsert({ user_id: u.id, question_id: qid, note: n.note || "", category: n.category || null, reviewed_at: toIso(n.reviewedAt), updated_at: toIso(n.updatedAt) }, { onConflict: "user_id,question_id" }));
          all[qid] = Object.assign({}, n);
        }
        return n;
      },
      async lessonProgress() {
        const u = me();
        if (!cache.lessons) {
          const sb = await client();
          const rows = await fetchAll(() => sb.from("lessons").select("lesson_id,status,at").eq("user_id", u.id).order("lesson_id"));
          cache.lessons = {}; rows.forEach((r) => { cache.lessons[r.lesson_id] = { status: r.status, at: toMs(r.at) }; });
        }
        return clone(cache.lessons);
      },
      async setLesson(id, status) {
        const u = me(); const sb = await client();
        const all = cache.lessons || (await db.lessonProgress(), cache.lessons);
        if (status) {
          const v = { status, at: now() };
          await run(sb.from("lessons").upsert({ user_id: u.id, lesson_id: id, status, at: toIso(v.at) }, { onConflict: "user_id,lesson_id" }));
          all[id] = v;
        } else {
          await run(sb.from("lessons").delete().eq("user_id", u.id).eq("lesson_id", id));
          delete all[id];
        }
        return all[id] ? Object.assign({}, all[id]) : null;
      },
      async tasks() {
        const u = me();
        if (!cache.tasks) {
          const sb = await client();
          const rows = await fetchAll(() => sb.from("tasks").select("id,data,created_at").eq("user_id", u.id).order("created_at", { ascending: true }));
          cache.tasks = rows.map((r) => Object.assign({}, r.data || {}, { id: r.id, createdAt: (r.data && r.data.createdAt) || toMs(r.created_at) }));
        }
        return clone(cache.tasks);
      },
      async saveTask(t) {
        const u = me(); const sb = await client();
        if (!t.id) {
          t.id = uid("t"); t.createdAt = now();
          await run(sb.from("tasks").insert({ id: t.id, user_id: u.id, data: clone(t), created_at: toIso(t.createdAt) }));
          if (cache.tasks) cache.tasks.push(clone(t));
        } else {
          const rows = await run(sb.from("tasks").update({ data: clone(t) }).eq("user_id", u.id).eq("id", t.id).select("id"));
          if (!rows || !rows.length) throw err("not_found", "That task no longer exists.");
          if (cache.tasks) { const i = cache.tasks.findIndex((x) => x.id === t.id); if (i === -1) cache.tasks.push(clone(t)); else cache.tasks[i] = clone(t); }
        }
        return t;
      },
      async deleteTask(id) {
        const u = me(); const sb = await client();
        await run(sb.from("tasks").delete().eq("user_id", u.id).eq("id", id));
        if (cache.tasks) cache.tasks = cache.tasks.filter((x) => x.id !== id);
        return true;
      },

      async createReport(r) {
        const u = me(); const sb = await client();
        const at = now();
        const rep = Object.assign({ id: uid("r"), userId: u.id, status: "open", createdAt: at, history: [{ at, status: "open", by: u.name }] }, r);
        rep.userId = u.id; rep.status = "open";
        await run(sb.from("reports").insert({ id: rep.id, user_id: u.id, question_id: rep.questionId, version: rep.version == null ? null : rep.version,
          category: rep.category, text: rep.text || "", status: "open", history: rep.history, created_at: toIso(rep.createdAt) }));
        return rep;
      },
      async reports() {
        const u = me(); if (u.role !== "admin") throw err("forbidden", "Admins only.");
        const sb = await client();
        const rows = await fetchAll(() => sb.from("reports").select("*").order("created_at", { ascending: false }));
        return rows.map(reportFromRow);
      },
      async setReportStatus(id, status) {
        const u = me(); if (u.role !== "admin") throw err("forbidden", "Admins only.");
        const sb = await client();
        const row = await run(sb.from("reports").select("*").eq("id", id).maybeSingle());
        if (!row) throw err("not_found", "Report not found.");
        const history = (row.history || []).concat([{ at: now(), status, by: u.name }]);
        const upd = await run(sb.from("reports").update({ status, history }).eq("id", id).select("*"));
        if (!upd || !upd.length) throw err("forbidden", "Admins only.");
        return reportFromRow(upd[0]);
      },
    };
    function reportFromRow(r) {
      return { id: r.id, userId: r.user_id, questionId: r.question_id, version: r.version, category: r.category, text: r.text, status: r.status, history: r.history || [], createdAt: toMs(r.created_at) };
    }

    // ------------------------------------------------------------ import from a local account
    /* Copies a local (this-browser) account's submitted sessions, notes,
     * bookmarks, tasks and lesson progress into the signed-in cloud account.
     * Repeatable: deduplicated by session id / question id / task id / lesson id.
     * Never reads or uploads passwords; never deletes local data. */
    async function importLocal(localUserId, o) {
      o = o || {};
      const u = me(); const sb = await client();
      const get = (k, d) => { try { const v = JSON.parse(ls.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
      const blob = get("ucatData:" + localUserId, null);
      if (!blob) throw err("not_found", "No local data found for that account.");
      const localSessions = (blob.sessions || []).filter((x) => x.status === "submitted")
        .map((sum) => get("ucatSess:" + localUserId + ":" + sum.id, null))
        .filter((s) => s && s.userId === localUserId && s.status === "submitted" && s.result && Array.isArray(s.items) && s.items.length);

      const [cloudSess, cloudNotes, cloudBm, cloudTasks, cloudLessons] = await Promise.all([
        fetchAll(() => sb.from("sessions").select("id").eq("user_id", u.id).order("id")),
        db.notes(), db.bookmarks(), db.tasks(), db.lessonProgress(),
      ]);
      const have = new Set(cloudSess.map((x) => x.id));
      const sessions = localSessions.filter((s) => !have.has(s.id));
      const notes = Object.entries(blob.notes || {}).filter(([qid, n]) => n && (!cloudNotes[qid] || (n.updatedAt || 0) > (cloudNotes[qid].updatedAt || 0)));
      const bookmarks = Object.entries(blob.bookmarks || {}).filter(([qid]) => !cloudBm[qid]);
      const haveTask = new Set(cloudTasks.map((t) => t.id));
      const tasks = (blob.tasks || []).filter((t) => t && t.id && !haveTask.has(t.id));
      const rank = { complete: 2, "in-progress": 1 };
      const lessons = Object.entries(blob.lessons || {}).filter(([id, l]) => l && (!cloudLessons[id] || (rank[l.status] || 0) > (rank[cloudLessons[id].status] || 0)));
      const preview = { sessions: sessions.length, notes: notes.length, bookmarks: bookmarks.length, tasks: tasks.length, lessons: lessons.length };
      if (o.dryRun) return preview;

      const done = { sessions: 0, notes: 0, bookmarks: 0, tasks: 0, lessons: 0, skipped: 0 };
      for (const s of sessions) {
        const ok = await run(sb.rpc("import_session", {
          p_session: {
            id: s.id, kind: s.kind, title: s.title, section: s.section, mode: s.mode, duration_sec: s.durationSec || null, break_sec: s.breakSec || 0,
            retake: !!s.retake, exam_config_id: s.examConfigId || null, config: s.config || {}, sections: s.sections || null, mock: s.mock || null,
            retry_of: s.retryOf || null, mock_id: s.mockId || null, answered: answeredCount(s), cur: s.cur || 0,
            created_at: toIso(s.createdAt), started_at: toIso(s.startedAt), deadline: toIso(s.deadline), submitted_at: toIso(s.submittedAt),
            last_activity: toIso(s.lastActivity), result: s.result, extra: sessionExtra(s),
          },
          p_items: s.items.map(itemToRow),
          p_responses: s.items.map((_, i) => respToRpc(s.responses[i] || {})),
        }));
        if (ok === true || (Array.isArray(ok) && ok[0] === true)) done.sessions++; else done.skipped++;
      }
      if (notes.length) {
        await run(sb.from("notes").upsert(notes.map(([qid, n]) => ({ user_id: u.id, question_id: qid, note: n.note || "", category: n.category || null,
          reviewed_at: toIso(n.reviewedAt), updated_at: toIso(n.updatedAt || now()) })), { onConflict: "user_id,question_id" }));
        done.notes = notes.length;
      }
      if (bookmarks.length) {
        await run(sb.from("bookmarks").upsert(bookmarks.map(([qid, b]) => ({ user_id: u.id, question_id: qid, created_at: toIso((b && b.at) || now()) })), { onConflict: "user_id,question_id", ignoreDuplicates: true }));
        done.bookmarks = bookmarks.length;
      }
      if (tasks.length) {
        await run(sb.from("tasks").upsert(tasks.map((t) => ({ id: t.id, user_id: u.id, data: clone(t), created_at: toIso(t.createdAt || now()) })), { onConflict: "user_id,id", ignoreDuplicates: true }));
        done.tasks = tasks.length;
      }
      if (lessons.length) {
        await run(sb.from("lessons").upsert(lessons.map(([id, l]) => ({ user_id: u.id, lesson_id: id, status: l.status, at: toIso(l.at || now()) })), { onConflict: "user_id,lesson_id" }));
        done.lessons = lessons.length;
      }
      resetCache();
      return done;
    }

    return { auth, db, importLocal };
  }

  function jwtRole(key) {
    try { const p = String(key).split("."); if (p.length !== 3) return ""; return JSON.parse(atob(p[1].replace(/-/g, "+").replace(/_/g, "/"))).role || ""; } catch (e) { return ""; }
  }

  root.UCATCloud = { create, sdkUrl: SDK_URL };
})(typeof window !== "undefined" ? window : globalThis);
