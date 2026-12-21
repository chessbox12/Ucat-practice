/* UCAT Studio: router, app shell, authentication, onboarding, settings and help.
 *
 *   UCATApp.mount(document.getElementById("ucatApp"), { homeHref });
 *
 * Routes are hash-based (#/app/practice?section=vr) so the app runs on static
 * hosting and every link survives a refresh. Pages register themselves in
 * UCATApp.pages; each has render(ctx) -> html, plus optional after(), actions
 * (data-act click handlers), change and submit handlers.
 */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const { esc, plural } = A.util;
  const UI = A.ui;
  const ic = UI.icon;
  A.pages = A.pages || {};

  let el = null, view = null, layer = null, opts = {}, current = null, renderSeq = 0, lastPageKey = "";

  // ================================================================ routing
  const ROUTES = [
    ["/login", "login"], ["/signup", "signup"], ["/forgot", "forgot"], ["/onboarding", "onboarding"],
    ["/app/overview", "overview"], ["/app/practice", "practice"], ["/app/practice/session/:id", "player"],
    ["/app/results/:id", "results"], ["/app/results/:id/question/:qid", "review"],
    ["/app/mocks", "mocks"], ["/app/mocks/:id", "mock"], ["/app/notebook", "notebook"], ["/app/progress", "progress"],
    ["/app/learn", "learn"], ["/app/learn/:lessonId", "lesson"], ["/app/planner", "planner"],
    ["/app/settings", "settings"], ["/app/help", "help"], ["/app/admin", "admin"],
  ];
  function parse() {
    const raw = (location.hash || "").replace(/^#/, "") || "/app/overview";
    const [path, qs] = raw.split("?");
    const query = Object.fromEntries(new URLSearchParams(qs || ""));
    for (const [pat, name] of ROUTES) {
      const pp = pat.split("/"), ap = path.split("/");
      if (pp.length !== ap.length) continue;
      const params = {};
      if (pp.every((seg, i) => (seg[0] === ":" ? ((params[seg.slice(1)] = decodeURIComponent(ap[i])), true) : seg === ap[i]))) return { name, params, query, path, raw };
    }
    return { name: "notfound", params: {}, query, path, raw };
  }
  A.href = (path, query) => {
    const q = query ? Object.entries(query).filter(([, v]) => v != null && v !== "" && v !== false).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&") : "";
    return "#" + path + (q ? "?" + q : "");
  };
  /* Only in-app destinations survive sign-in (no open redirects through ?next=). */
  function safeNext(raw) { return typeof raw === "string" && /^\/app\/[\w\-/?=&%.,:]*$/.test(raw) && raw !== "/app/overview" ? raw : null; }
  A.safeNext = safeNext;
  A.goNext = (next, fallback) => { const n = safeNext(next); if (n) location.hash = "#" + n; else A.go(fallback || "/app/overview"); };
  A.go = (path, query, o) => {
    const h = A.href(path, query);
    if (o && o.replace) { history.replaceState(null, "", h); render(); }
    else if (location.hash === h) render();
    else location.hash = h;
  };
  /* Update query string without adding history entries for every keystroke. */
  A.setQuery = (query, o) => {
    const r = parse();
    const q = Object.assign({}, r.query, query);
    const h = A.href(r.path, q);
    if (o && o.push) history.pushState(null, "", h); else history.replaceState(null, "", h);
    current.ctx.query = Object.fromEntries(new URLSearchParams(h.split("?")[1] || ""));
  };
  A.rerender = () => render({ keepScroll: true });

  // ================================================================ theme + preferences
  const mq = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyAppearance() {
    if (!el) return;
    const p = A.auth.current() ? A.db.prefsSync() : { theme: A.ls.get("ucatTheme", "system") };
    const theme = p.theme || A.ls.get("ucatTheme", "system");
    const dark = theme === "dark" || (theme === "system" && mq && mq.matches);
    el.classList.toggle("ucat-dark", !!dark);
    el.classList.toggle("ucat-text-large", p.textSize === "large");
    el.classList.toggle("ucat-text-xl", p.textSize === "xl");
    el.classList.toggle("ucat-reduce-motion", !!p.reducedMotion);
    el.dataset.theme = theme;
  }
  A.applyAppearance = applyAppearance;
  async function setTheme(theme) {
    A.ls.set("ucatTheme", theme);
    if (A.auth.current()) await A.db.savePrefs({ theme });
    applyAppearance();
  }

  // ================================================================ shell
  const NAV = [
    ["overview", "Overview", "/app/overview", ["overview"]],
    ["practice", "Practice", "/app/practice", ["practice", "player", "results", "review"]],
    ["mocks", "Mocks", "/app/mocks", ["mocks", "mock"]],
    ["notebook", "Notebook", "/app/notebook", ["notebook"]],
    ["progress", "Progress", "/app/progress", ["progress"]],
    ["learn", "Learn", "/app/learn", ["learn", "lesson"]],
    ["planner", "Planner", "/app/planner", ["planner"]],
  ];
  function navActive(route) {
    // Results/review opened from a mock stay under Mock Exams.
    if ((route.name === "results" || route.name === "review") && route.query.from === "mocks") return "mocks";
    if ((route.name === "results" || route.name === "review") && route.query.from === "notebook") return "notebook";
    const n = NAV.find((x) => x[3].includes(route.name));
    return n ? n[0] : route.name;
  }

  function shellHtml(route, page, body, user, prefs) {
    const active = navActive(route);
    const collapsed = prefs.sidebarCollapsed;
    const item = (id, label, path, extraCls) => `<a href="${A.href(path)}" class="ucat-nav-item ${active === id ? "is-active" : ""} ${extraCls || ""}" ${active === id ? 'aria-current="page"' : ""} data-nav>
      ${ic(id)}<span class="ucat-nav-label">${esc(label)}</span><span class="ucat-nav-tip" role="tooltip">${esc(label)}</span></a>`;
    const initials = (user.name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
    const title = page.title ? (typeof page.title === "function" ? page.title(current.ctx) : page.title) : "";
    const crumbs = page.crumbs ? page.crumbs(current.ctx) : null;
    return `<div class="ucat-app ${collapsed ? "is-collapsed" : ""}">
      <a class="ucat-skip" href="#ucatMain" data-act="skip">Skip to content</a>
      <div class="ucat-drawer-backdrop" data-act="drawer-close" hidden></div>
      <aside class="ucat-sidebar" id="ucatSidebar" aria-label="Main navigation">
        <div class="ucat-side-top">
          <a class="ucat-logo" href="${A.href("/app/overview")}" data-nav><span class="ucat-logo-mark" aria-hidden="true">U</span><span class="ucat-nav-label">UCAT Mentor</span></a>
          <button type="button" class="ucat-iconbtn ucat-collapse-btn" data-act="collapse" aria-label="${collapsed ? "Expand navigation" : "Collapse navigation"}" aria-expanded="${!collapsed}">${ic(collapsed ? "expand" : "collapse")}</button>
          <button type="button" class="ucat-iconbtn ucat-drawer-close" data-act="drawer-close" aria-label="Close navigation">${ic("close")}</button>
        </div>
        <nav class="ucat-nav">${NAV.map((n) => item(n[0], n[1], n[2])).join("")}</nav>
        <div class="ucat-side-foot">
          <div class="ucat-profile">
            <button type="button" class="ucat-nav-item ucat-profile-btn ${["settings","help","admin"].includes(active) ? "is-active" : ""}" data-act="profile-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="ucatProfileMenu">
              <span class="ucat-avatar" aria-hidden="true">${esc(initials)}</span><span class="ucat-nav-label">${esc(user.name)}</span><span class="ucat-nav-tip" role="tooltip">Profile</span></button>
            <div class="ucat-menu ucat-menu-up" id="ucatProfileMenu" role="menu" hidden>
              <a role="menuitem" href="${A.href("/app/settings")}" data-nav>${ic("settings")} Settings</a>
              <a role="menuitem" href="${A.href("/app/help")}" data-nav>${ic("help")} Help</a>
              ${user.role === "admin" ? `<a role="menuitem" href="${A.href("/app/admin")}" data-nav>${ic("admin")} Content admin</a>` : ""}
              <button role="menuitem" type="button" data-act="sign-out">${ic("logout")} Sign out</button>
            </div>
          </div>
        </div>
      </aside>
      <div class="ucat-workspace">
        <header class="ucat-topbar">
          <button type="button" class="ucat-iconbtn ucat-menu-btn" data-act="drawer-open" aria-label="Open navigation" aria-controls="ucatSidebar" aria-expanded="false">${ic("menu")}</button>
          <div class="ucat-topbar-title">${crumbs ? `<nav aria-label="Breadcrumbs" class="ucat-crumbs"><ol>${crumbs.map((c, i) => `<li>${c.href && i < crumbs.length - 1 ? `<a href="${c.href}">${esc(c.label)}</a>` : `<span ${i === crumbs.length - 1 ? 'aria-current="page"' : ""}>${esc(c.label)}</span>`}</li>`).join("")}</ol></nav>` : ""}<h1>${esc(title)}</h1></div>
          <div class="ucat-topbar-actions">
            ${page.primary ? page.primary(current.ctx) || "" : ""}
            <div class="ucat-theme">
              <button type="button" class="ucat-iconbtn" data-act="theme-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="ucatThemeMenu" aria-label="Theme: ${esc(prefs.theme || "system")}">${ic(prefs.theme === "dark" ? "moon" : prefs.theme === "light" ? "sun" : "system")}</button>
              <div class="ucat-menu" id="ucatThemeMenu" role="menu" hidden>
                ${[["light", "Light", "sun"], ["dark", "Dark", "moon"], ["system", "System", "system"]].map(([v, l, i]) => `<button type="button" role="menuitemradio" aria-checked="${(prefs.theme || "system") === v}" data-act="set-theme" data-theme="${v}">${ic(i)} ${l}${(prefs.theme || "system") === v ? ic("check", "ucat-i-end") : ""}</button>`).join("")}
              </div>
            </div>
          </div>
        </header>
        ${A.db.mode === "local" ? "" : ""}
        <div class="ucat-offline" id="ucatOffline" role="status" ${navigator.onLine === false ? "" : "hidden"}>${ic("wifi")} You're offline. Everything you do is still saved on this device.</div>
        <main class="ucat-main" id="ucatMain" tabindex="-1">${body}</main>
      </div>
    </div>`;
  }

  function closeMenus(except) {
    el.querySelectorAll(".ucat-menu").forEach((m) => {
      if (m === except) return;
      m.hidden = true;
      const b = el.querySelector(`[aria-controls="${m.id}"]`); if (b) b.setAttribute("aria-expanded", "false");
    });
  }
  function toggleMenu(btn) {
    const m = el.querySelector("#" + btn.getAttribute("aria-controls"));
    const open = m.hidden;
    closeMenus(m);
    m.hidden = !open; btn.setAttribute("aria-expanded", String(open));
    if (open) { const f = m.querySelector("[role^=menuitem]"); if (f) f.focus(); }
  }
  function drawer(open) {
    const app = el.querySelector(".ucat-app"); if (!app) return;
    app.classList.toggle("drawer-open", open);
    const bd = el.querySelector(".ucat-drawer-backdrop"); if (bd) bd.hidden = !open;
    const b = el.querySelector(".ucat-menu-btn"); if (b) b.setAttribute("aria-expanded", String(open));
    if (open) { const f = el.querySelector(".ucat-sidebar .ucat-nav-item"); if (f) f.focus(); }
    else if (b && el.querySelector(".ucat-sidebar").contains(document.activeElement)) b.focus();
  }

  // ================================================================ render
  const prefs0 = () => A.db.prefsSync();
  async function render(o) {
    if (!el) return;
    const seq = ++renderSeq;
    const route = parse();
    const user = A.auth.current();
    const publicPages = ["login", "signup", "forgot"];
    // Guards
    if (!user && !publicPages.includes(route.name)) { A.go("/login", { next: safeNext(route.raw) }, { replace: true }); return; }
    if (user && publicPages.includes(route.name)) { if (safeNext(route.query.next) && prefs0().onboarded) A.goNext(route.query.next); else A.go("/app/overview", null, { replace: true }); return; }
    const prefs = user ? A.db.prefsSync() : {};
    if (user && !prefs.onboarded && route.name !== "onboarding") { A.go("/onboarding", { next: safeNext(route.raw) }, { replace: true }); return; }
    if (route.name === "admin" && user && user.role !== "admin") route.name = "forbidden";

    const page = A.pages[route.name] || A.pages.notfound;
    if (current && current.page && current.page.leave) current.page.leave();
    const ctx = { route, params: route.params, query: route.query, user, prefs, state: {} };
    current = { page, ctx };
    applyAppearance();
    let body;
    try { body = await page.render(ctx); }
    catch (err) { body = errorHtml(err); }
    if (seq !== renderSeq) return; // a newer navigation won
    const scrollY = o && o.keepScroll ? window.scrollY : 0;
    const focusId = o && o.keepScroll && document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
    UI.reset();
    view.innerHTML = page.bare || !user ? body : shellHtml(route, page, body, user, prefs);
    document.title = (typeof page.title === "function" ? page.title(ctx) : page.title || "UCAT Mentor") + " · UCAT Mentor";
    // Soft slide-in when the page itself changes (not on filter/query re-renders), like MMI Mentor.
    const pageKey = route.name + "|" + JSON.stringify(route.params || {});
    if (pageKey !== lastPageKey) { const m = view.querySelector(".ucat-main") || view.firstElementChild; if (m) m.classList.add("ucat-enter"); }
    lastPageKey = pageKey;
    if (page.after) page.after(el, ctx);
    if (o && o.keepScroll) { window.scrollTo(0, scrollY); if (focusId) { const f = el.querySelector("#" + CSS.escape(focusId)); if (f) f.focus(); } }
    else {
      window.scrollTo(0, 0);
      if (!(o && o.noFocus)) { const m = el.querySelector("[data-autofocus]") || el.querySelector("#ucatMain") || el.querySelector("h1"); if (m && m.focus && !page.noAutoFocus) m.focus({ preventScroll: true }); }
    }
  }
  function errorHtml(err) {
    if (err && err.code === "not_found") return notFoundHtml(err.message);
    if (err && err.code === "forbidden") return notFoundHtml("You don't have access to that.");
    if (err && err.code === "auth") { setTimeout(() => A.go("/login", null, { replace: true }), 0); return ""; }
    console.error(err);
    return `<div class="ucat-page">${UI.empty("Something went wrong", esc(err && err.message ? err.message : "Please try again."), `<a class="ucat-btn" href="${A.href("/app/overview")}">Back to overview</a>`)}</div>`;
  }
  function notFoundHtml(msg) {
    return `<div class="ucat-page"><div class="ucat-card ucat-notfound">${UI.empty("Not found", esc(msg || "That page doesn't exist."), `<a class="ucat-btn ucat-btn-primary" href="${A.href("/app/overview")}">Go to overview</a>`)}</div></div>`;
  }
  A.pages.notfound = { title: "Not found", render: () => notFoundHtml() };
  A.pages.forbidden = { title: "Admins only", render: () => notFoundHtml("The content admin is only available to admin accounts.") };

  // ================================================================ events
  function onClick(e) {
    const t = e.target;
    if (!t.closest(".ucat-menu") && !t.closest("[aria-haspopup=menu]")) closeMenus();
    if (t.closest("[data-nav]") && el.querySelector(".ucat-app.drawer-open")) drawer(false);
    const b = t.closest("[data-act]");
    if (!b || !el.contains(b) || b.disabled || b.getAttribute("aria-disabled") === "true") return;
    const act = b.dataset.act;
    switch (act) {
      case "skip": e.preventDefault(); el.querySelector("#ucatMain").focus(); return;
      case "collapse": A.db.savePrefs({ sidebarCollapsed: !A.db.prefsSync().sidebarCollapsed }).then(() => { el.querySelector(".ucat-app").classList.toggle("is-collapsed"); const c = A.db.prefsSync().sidebarCollapsed; b.setAttribute("aria-label", c ? "Expand navigation" : "Collapse navigation"); b.setAttribute("aria-expanded", String(!c)); b.innerHTML = ic(c ? "expand" : "collapse"); }); return;
      case "drawer-open": drawer(true); return;
      case "drawer-close": drawer(false); return;
      case "profile-menu": case "theme-menu": toggleMenu(b); return;
      case "set-theme": setTheme(b.dataset.theme).then(() => A.rerender()); return;
      case "sign-out": signOut(); return;
    }
    const page = current && current.page;
    if (page && page.actions && page.actions[act]) { e.preventDefault(); page.actions[act](b, e, current.ctx); }
  }
  function onKey(e) {
    if (e.key === "Escape") {
      if (UI.openDialogs()) return;
      const openMenu = el.querySelector(".ucat-menu:not([hidden])");
      if (openMenu) { const b = el.querySelector(`[aria-controls="${openMenu.id}"]`); closeMenus(); if (b) b.focus(); return; }
      if (el.querySelector(".ucat-app.drawer-open")) { drawer(false); return; }
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.closest(".ucat-menu")) {
      const items = Array.from(e.target.closest(".ucat-menu").querySelectorAll("[role^=menuitem]"));
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus(); e.preventDefault();
    }
    const page = current && current.page;
    if (page && page.key) page.key(e, current.ctx);
  }
  async function signOut() {
    const sessions = await A.db.listSessions().catch(() => []);
    const live = sessions.filter((s) => s.status === "active");
    const ok = await UI.confirm({ title: "Sign out?", danger: false, confirm: "Sign out",
      body: `<p>Your work is saved on this device and will be here when you sign back in.</p>${live.length ? `<p>${plural(live.length, "session is", "sessions are")} still in progress. Timed sessions keep counting down while you're signed out.</p>` : ""}` });
    if (!ok) return;
    if (current.page.leave) current.page.leave();
    await A.auth.signOut();
    A.go("/login");
  }

  // ================================================================ auth pages
  function authFrame(inner) {
    return `<div class="ucat-auth"><div class="ucat-auth-card">
      <div class="ucat-logo ucat-logo-auth"><span class="ucat-logo-mark" aria-hidden="true">U</span><span>UCAT Mentor</span></div>
      ${inner}
      <p class="ucat-auth-note">${ic("info")} Saved on this device. ${opts.homeHref ? `<a href="${esc(opts.homeHref)}">Back to home</a>` : ""}</p>
    </div></div>`;
  }
  function pwRules(pw) {
    return `<ul class="ucat-pwrules" id="su-pw-rules" aria-live="polite">${A.auth.passwordRules.map((r) => `<li class="${r.test(pw || "") ? "is-ok" : ""}">${ic(r.test(pw || "") ? "check" : "info")} ${esc(r.text)}</li>`).join("")}</ul>`;
  }
  function setFieldError(form, name, msg) {
    const input = form.querySelector(`[name="${name}"]`); if (!input) return;
    const wrap = input.closest(".ucat-field");
    let p = wrap.querySelector(".ucat-err");
    if (!msg) { if (p) p.remove(); wrap.classList.remove("has-error"); input.removeAttribute("aria-invalid"); return; }
    if (!p) { p = document.createElement("p"); p.className = "ucat-err"; p.id = input.id + "-err"; wrap.appendChild(p); }
    p.innerHTML = ic("warn") + " " + esc(msg);
    wrap.classList.add("has-error"); input.setAttribute("aria-invalid", "true");
    const d = new Set((input.getAttribute("aria-describedby") || "").split(" ").filter(Boolean)); d.add(p.id); input.setAttribute("aria-describedby", Array.from(d).join(" "));
  }
  A.setFieldError = setFieldError;
  function busy(btn, on, label) {
    if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.innerHTML = `<span class="ucat-spinner" aria-hidden="true"></span> ${esc(label || "Working…")}`; }
    else { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = btn.dataset.label || btn.textContent; }
  }
  A.busy = busy;

  A.pages.signup = {
    title: "Create account", bare: true,
    render: (ctx) => authFrame(`<h1>Create your account</h1><p class="ucat-muted">Free UCAT practice with original questions.</p>
      <form class="ucat-form" data-form="signup" novalidate>
        ${UI.field({ id: "su-name", label: "Name", attrs: 'name="name" autocomplete="name" required', required: true })}
        ${UI.field({ id: "su-email", label: "Email", type: "email", attrs: 'name="email" autocomplete="email" required', required: true })}
        ${UI.field({ id: "su-pw", label: "Password", type: "password", attrs: 'name="password" autocomplete="new-password" required', required: true, help: "Your password needs:" })}
        ${pwRules("")}
        ${UI.field({ id: "su-pw2", label: "Confirm password", type: "password", attrs: 'name="password2" autocomplete="new-password" required', required: true })}
        <button type="submit" class="ucat-btn ucat-btn-primary ucat-btn-block">Create account</button>
      </form>
      <p class="ucat-auth-alt">Already have an account? <a href="${A.href("/login", { next: safeNext(ctx.query.next) })}">Sign in</a></p>`),
    after(root, ctx) {
      const f = root.querySelector("form");
      f.querySelector("[name=password]").addEventListener("input", (e) => { root.querySelector("#su-pw-rules").outerHTML = pwRules(e.target.value); });
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = f.querySelector("[type=submit]"); if (btn.disabled) return;
        const d = UI.formData(f); let first = null;
        const err = (n, m) => { setFieldError(f, n, m); if (m && !first) first = n; };
        err("name", d.name.trim() ? null : "Enter your name.");
        err("email", !d.email.trim() ? "Enter your email." : UI.isEmail(d.email) ? null : "Enter a valid email, like name@example.com.");
        const bad = A.auth.passwordRules.filter((r) => !r.test(d.password));
        err("password", !d.password ? "Choose a password." : bad.length ? "Password needs: " + bad.map((r) => r.text.toLowerCase()).join(", ") + "." : null);
        err("password2", !d.password2 ? "Confirm your password." : d.password2 !== d.password ? "Passwords don't match." : null);
        if (first) { f.querySelector(`[name=${first}]`).focus(); return; }
        busy(btn, true, "Creating account…");
        try { await A.auth.signUp(d); A.go("/onboarding", { next: safeNext(ctx.query.next) }); }
        catch (ex) { busy(btn, false); err(ex.code === "email_taken" ? "email" : "password", ex.message); f.querySelector(`[name=${first}]`).focus(); }
      });
    },
  };

  A.pages.login = {
    title: "Sign in", bare: true,
    render: (ctx) => authFrame(`<h1>Welcome back</h1><p class="ucat-muted">Sign in to keep practising.</p>
      <form class="ucat-form" data-form="login" novalidate>
        ${UI.field({ id: "li-email", label: "Email", type: "email", attrs: 'name="email" autocomplete="email" required' })}
        <div class="ucat-field"><div class="ucat-label-row"><label for="li-pw">Password</label><a class="ucat-auth-link" href="${A.href("/forgot")}">Forgot password?</a></div><div class="ucat-pw"><input id="li-pw" name="password" type="password" autocomplete="current-password" required>
          <button type="button" class="ucat-pw-toggle" data-act="toggle-pw" aria-controls="li-pw" aria-pressed="false">Show</button></div></div>
        <button type="submit" class="ucat-btn ucat-btn-primary ucat-btn-block">Sign in</button>
        <p class="ucat-form-error" role="alert" hidden></p>
      </form>
      <p class="ucat-auth-alt">New here? <a href="${A.href("/signup", { next: safeNext(ctx.query.next) })}">Create an account</a></p>`),
    actions: {
      "toggle-pw": (b) => { const i = el.querySelector("#li-pw"); const show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-pressed", String(show)); },
    },
    after(root, ctx) {
      const f = root.querySelector("form");
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = f.querySelector("[type=submit]"); if (btn.disabled) return;
        const d = UI.formData(f), alert = f.querySelector(".ucat-form-error"); alert.hidden = true;
        setFieldError(f, "email", !d.email.trim() ? "Enter your email." : UI.isEmail(d.email) ? null : "Enter a valid email.");
        setFieldError(f, "password", d.password ? null : "Enter your password.");
        const bad = f.querySelector("[aria-invalid=true]"); if (bad) { bad.focus(); return; }
        busy(btn, true, "Signing in…");
        try { await A.auth.signIn(d); A.goNext(ctx.query.next); }
        catch (ex) { busy(btn, false); alert.textContent = ex.message; alert.hidden = false; f.querySelector("[name=password]").focus(); }
      });
    },
  };

  A.pages.forgot = {
    title: "Reset password", bare: true,
    render: () => authFrame(`<h1>Reset your password</h1><p class="ucat-muted">Enter the email you signed up with.</p>
      <form class="ucat-form" novalidate>
        ${UI.field({ id: "fp-email", label: "Email", type: "email", attrs: 'name="email" autocomplete="email" required' })}
        <button type="submit" class="ucat-btn ucat-btn-primary ucat-btn-block">Send reset link</button>
        <div class="ucat-form-result" role="status"></div>
      </form>
      <p class="ucat-auth-alt"><a href="${A.href("/login")}">Back to sign in</a></p>`),
    after(root) {
      const f = root.querySelector("form");
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = f.querySelector("[type=submit]"); if (btn.disabled) return;
        const d = UI.formData(f);
        setFieldError(f, "email", UI.isEmail(d.email) ? null : "Enter a valid email.");
        if (!UI.isEmail(d.email)) { f.querySelector("[name=email]").focus(); return; }
        busy(btn, true, "Sending…");
        const out = f.querySelector(".ucat-form-result");
        try { await A.auth.requestReset(d.email); out.innerHTML = `<p class="ucat-note">If an account exists for that email, a reset link is on its way.</p>`; }
        catch (ex) { out.innerHTML = `<p class="ucat-note is-warn">${ic("warn")} ${esc(ex.message)} Accounts currently live on this device only; email reset will work once accounts move online.</p>`; }
        busy(btn, false);
      });
    },
  };

  // ================================================================ onboarding
  const OB_KEY = "ucatOnboardingDraft";
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  A.DAYS = DAYS;
  A.pages.onboarding = {
    title: "Get started", bare: true,
    render(ctx) {
      const p = ctx.prefs;
      const d = Object.assign({ step: 1, region: p.region, examYear: p.examYear, examDate: p.examDate || "", notBooked: p.notBooked, accommodation: p.accommodation, studyDays: p.studyDays, weeklyMinutes: p.weeklyMinutes, weakSections: p.weakSections, start: "diagnostic" }, A.ls.get(OB_KEY, {}));
      ctx.state.d = d;
      const steps = ["Exam", "Study", "Start"];
      let body = "";
      if (d.step === 1) body = `<h2 id="ob-h">Your exam</h2>
        <div class="ucat-grid2">
        ${UI.field({ id: "ob-region", label: "Region", type: "select", value: d.region, attrs: 'name="region"', options: [{ value: "ANZ", label: "Australia and New Zealand (UCAT ANZ)" }] })}
        ${UI.field({ id: "ob-year", label: "Exam format", type: "select", value: d.examYear, attrs: 'name="examYear"', options: [{ value: 2026, label: A.examConfig.label + ", verified " + A.examConfig.verifiedOn }] })}
        </div>
        ${UI.field({ id: "ob-date", label: "Exam date (optional)", type: "date", value: d.examDate, attrs: `name="examDate" ${d.notBooked ? "disabled" : ""}` })}
        <label class="ucat-check"><input type="checkbox" name="notBooked" ${d.notBooked ? "checked" : ""}> I haven't booked yet</label>
        ${UI.field({ id: "ob-acc", label: "Timing arrangement", type: "select", value: d.accommodation, attrs: 'name="accommodation"', options: A.examConfig.accommodations.map((a) => ({ value: a.id, label: a.name })), help: `Only if UCAT approved extra time. <a href="${A.examConfig.sources.extended}" target="_blank" rel="noopener">Details</a>` })}`;
      else if (d.step === 2) body = `<h2 id="ob-h">Your study plan <span class="ucat-muted ucat-small">(optional)</span></h2>
        <fieldset class="ucat-fieldset"><legend>Study days</legend><div class="ucat-chips">${DAYS.map((n, i) => `<label class="ucat-chip"><input type="checkbox" name="studyDays" value="${i}" ${d.studyDays.includes(i) ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>
        ${UI.field({ id: "ob-goal", label: "Weekly goal", type: "select", value: d.weeklyMinutes, attrs: 'name="weeklyMinutes"', options: [60, 120, 180, 300, 420, 600].map((m) => ({ value: m, label: `${m / 60} hour${m === 60 ? "" : "s"} a week` })) })}
        <fieldset class="ucat-fieldset"><legend>Focus on</legend><div class="ucat-chips">${A.examConfig.sections.map((s) => `<label class="ucat-chip"><input type="checkbox" name="weakSections" value="${s.id}" ${d.weakSections.includes(s.id) ? "checked" : ""}><span>${esc(s.name)}</span></label>`).join("")}</div></fieldset>`;
      else body = `<h2 id="ob-h">How do you want to start?</h2>
        <div class="ucat-choice-list" role="radiogroup" aria-labelledby="ob-h">
          <label class="ucat-choice"><input type="radio" name="start" value="diagnostic" ${d.start === "diagnostic" ? "checked" : ""}><span><strong>Take the introductory diagnostic</strong><small>VR, DM and QR · about 20 min</small></span></label>
          <label class="ucat-choice"><input type="radio" name="start" value="dashboard" ${d.start === "dashboard" ? "checked" : ""}><span><strong>Explore the dashboard</strong><small>Look around first</small></span></label>
        </div>`;
      return `<div class="ucat-auth ucat-onboard"><div class="ucat-auth-card is-wide">
        <div class="ucat-logo ucat-logo-auth"><span class="ucat-logo-mark" aria-hidden="true">U</span><span>Welcome, ${esc((ctx.user.name || "").split(" ")[0])}</span></div>
        <ol class="ucat-steps" aria-label="Setup steps">${steps.map((s, i) => `<li class="${d.step === i + 1 ? "is-current" : d.step > i + 1 ? "is-done" : ""}" ${d.step === i + 1 ? 'aria-current="step"' : ""}><span>${d.step > i + 1 ? ic("check") : i + 1}</span>${s}</li>`).join("")}</ol>
        <form class="ucat-form" novalidate>${body}
          <p class="ucat-form-error" role="alert" hidden></p>
          <div class="ucat-form-actions">${d.step > 1 ? '<button type="button" class="ucat-btn" data-act="ob-back">Back</button>' : "<span></span>"}
            <button type="submit" class="ucat-btn ucat-btn-primary">${d.step < 3 ? "Continue" : "Finish"}</button></div>
        </form></div></div>`;
    },
    after(root, ctx) {
      const f = root.querySelector("form");
      const nb = f.querySelector("[name=notBooked]");
      if (nb) nb.addEventListener("change", () => { const dt = f.querySelector("[name=examDate]"); dt.disabled = nb.checked; if (nb.checked) dt.value = ""; });
      root.querySelector("h2").setAttribute("tabindex", "-1"); root.querySelector("h2").focus();
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const d = collect(f, ctx.state.d);
        if (d.step === 1 && d.examDate && !d.notBooked) {
          if (d.examDate < A.util.today()) { setFieldError(f, "examDate", "Choose a date from today onwards, or tick “I haven't booked yet”."); f.querySelector("[name=examDate]").focus(); return; }
        }
        if (d.step < 3) { d.step++; A.ls.set(OB_KEY, d); A.rerender(); return; }
        const btn = f.querySelector("[type=submit]"); busy(btn, true, "Saving…");
        try {
          await A.db.savePrefs({ onboarded: true, region: d.region, examYear: Number(d.examYear), examDate: d.notBooked ? null : d.examDate || null, notBooked: !!d.notBooked, accommodation: d.accommodation, studyDays: d.studyDays, weeklyMinutes: Number(d.weeklyMinutes), weakSections: d.weakSections });
          A.ls.del(OB_KEY);
          // A deep link the student followed (e.g. QR setup) wins over the start choice.
          if (safeNext(ctx.query.next)) A.goNext(ctx.query.next);
          else if (d.start === "diagnostic") A.go("/app/mocks/diagnostic"); else A.go("/app/overview");
        } catch (ex) { busy(btn, false); const a = f.querySelector(".ucat-form-error"); a.textContent = "Couldn't save: " + ex.message; a.hidden = false; }
      });
    },
    actions: { "ob-back": () => { const f = el.querySelector("form"); const d = collect(f, current.ctx.state.d); d.step--; A.ls.set(OB_KEY, d); A.rerender(); } },
  };
  function collect(f, d) {
    d = Object.assign({}, d);
    const fd = new FormData(f);
    if (d.step === 1) { d.region = fd.get("region"); d.examYear = fd.get("examYear"); d.notBooked = fd.get("notBooked") === "on"; d.examDate = d.notBooked ? "" : fd.get("examDate") || ""; d.accommodation = fd.get("accommodation"); }
    if (d.step === 2) { d.studyDays = fd.getAll("studyDays").map(Number); d.weeklyMinutes = Number(fd.get("weeklyMinutes")); d.weakSections = fd.getAll("weakSections"); }
    if (d.step === 3) d.start = fd.get("start") || "dashboard";
    return d;
  }

  // ================================================================ settings
  const TABS = [["profile", "Profile"], ["exam", "Exam preferences"], ["study", "Study preferences"], ["appearance", "Appearance"], ["accessibility", "Accessibility"]];
  A.pages.settings = {
    title: "Settings",
    render(ctx) {
      const tab = TABS.some((t) => t[0] === ctx.query.tab) ? ctx.query.tab : "profile";
      const p = ctx.prefs, u = ctx.user;
      let form = "";
      if (tab === "profile") form = `${UI.field({ id: "st-name", label: "Name", value: u.name, attrs: 'name="name" autocomplete="name" required' })}
        ${UI.field({ id: "st-email", label: "Email", value: u.email, attrs: 'name="email" readonly', help: "Your email is your sign-in. It's managed by your account and can't be changed here yet." })}`;
      if (tab === "exam") form = `${UI.field({ id: "st-region", label: "Region", type: "select", value: p.region, attrs: 'name="region"', options: [{ value: "ANZ", label: "Australia and New Zealand (UCAT ANZ)" }] })}
        ${UI.field({ id: "st-year", label: "Exam format", type: "select", value: p.examYear, attrs: 'name="examYear"', options: [{ value: 2026, label: A.examConfig.label }] })}
        ${UI.field({ id: "st-date", label: "Exam date", type: "date", value: p.examDate || "", attrs: 'name="examDate"', help: "Leave empty if you haven't booked." })}
        ${UI.field({ id: "st-acc", label: "Timing arrangement", type: "select", value: p.accommodation, attrs: 'name="accommodation"', options: A.examConfig.accommodations.map((a) => ({ value: a.id, label: a.name })) })}
        <p class="ucat-note">${ic("info")} Changes apply to sessions and mocks you start from now on. Past results and any mock in progress keep the settings they started with.</p>`;
      if (tab === "study") form = `<fieldset class="ucat-fieldset"><legend>Study days</legend><div class="ucat-chips">${DAYS.map((n, i) => `<label class="ucat-chip"><input type="checkbox" name="studyDays" value="${i}" ${p.studyDays.includes(i) ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>
        ${UI.field({ id: "st-goal", label: "Weekly goal", type: "select", value: p.weeklyMinutes, attrs: 'name="weeklyMinutes"', options: [60, 120, 180, 300, 420, 600].map((m) => ({ value: m, label: `${m / 60} hour${m === 60 ? "" : "s"} a week` })) })}`;
      if (tab === "appearance") form = `<fieldset class="ucat-fieldset"><legend>Theme</legend><div class="ucat-chips">${[["light", "Light"], ["dark", "Dark"], ["system", "System"]].map(([v, l]) => `<label class="ucat-chip"><input type="radio" name="theme" value="${v}" ${p.theme === v ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></fieldset>
        <label class="ucat-check"><input type="checkbox" name="sidebarCollapsed" ${p.sidebarCollapsed ? "checked" : ""}> Start with the sidebar collapsed (icons only)</label>`;
      if (tab === "accessibility") form = `${UI.field({ id: "st-text", label: "Text size in practice and lessons", type: "select", value: p.textSize, attrs: 'name="textSize"', options: [{ value: "normal", label: "Standard" }, { value: "large", label: "Large" }, { value: "xl", label: "Extra large" }] })}
        <label class="ucat-check"><input type="checkbox" name="reducedMotion" ${p.reducedMotion ? "checked" : ""}> Reduce motion</label>
        <p class="ucat-note">${ic("info")} Text size applies to practice sessions, lessons and mocks. Mocks otherwise follow the official format: timings come from your timing arrangement, not from these settings.</p>`;
      return `<div class="ucat-page ucat-settings"><div class="ucat-tabs" role="tablist" aria-label="Settings sections">${TABS.map(([id, l]) => `<a role="tab" href="${A.href("/app/settings", { tab: id })}" aria-selected="${tab === id}" class="${tab === id ? "is-on" : ""}">${l}</a>`).join("")}</div>
        <form class="ucat-card ucat-form" data-tab="${tab}" novalidate><h2>${esc(TABS.find((t) => t[0] === tab)[1])}</h2>${form}
          <div class="ucat-form-actions"><span class="ucat-save-state" role="status" aria-live="polite"></span><button type="submit" class="ucat-btn ucat-btn-primary" disabled>Save changes</button></div></form>
        ${tab === "profile" ? `<div class="ucat-card"><h2>Your data</h2><p>Everything is stored in this browser under your account. Clearing your browser data removes it.</p></div>` : ""}</div>`;
    },
    after(root, ctx) {
      const f = root.querySelector("form.ucat-form"); if (!f) return;
      const btn = f.querySelector("[type=submit]"), state = f.querySelector(".ucat-save-state");
      const snap = () => JSON.stringify(Array.from(new FormData(f).entries()).concat(Array.from(f.querySelectorAll("input[type=checkbox]")).map((c) => [c.name + c.value, c.checked])));
      let initial = snap();
      const dirty = () => { btn.disabled = snap() === initial; state.textContent = btn.disabled ? "" : "Unsaved changes"; };
      f.addEventListener("input", dirty); f.addEventListener("change", dirty);
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); if (btn.disabled) return;
        const fd = new FormData(f), tab = f.dataset.tab;
        busy(btn, true, "Saving…"); state.textContent = "Saving…";
        try {
          if (tab === "profile") { const n = (fd.get("name") || "").trim(); if (!n) { busy(btn, false); setFieldError(f, "name", "Enter your name."); f.querySelector("[name=name]").focus(); state.textContent = ""; return; } setFieldError(f, "name", null); await A.auth.updateName(n); }
          if (tab === "exam") await A.db.savePrefs({ region: fd.get("region"), examYear: Number(fd.get("examYear")), examDate: fd.get("examDate") || null, notBooked: !fd.get("examDate"), accommodation: fd.get("accommodation") });
          if (tab === "study") await A.db.savePrefs({ studyDays: fd.getAll("studyDays").map(Number), weeklyMinutes: Number(fd.get("weeklyMinutes")) });
          if (tab === "appearance") { await A.db.savePrefs({ theme: fd.get("theme"), sidebarCollapsed: fd.get("sidebarCollapsed") === "on" }); A.ls.set("ucatTheme", fd.get("theme")); }
          if (tab === "accessibility") await A.db.savePrefs({ textSize: fd.get("textSize"), reducedMotion: fd.get("reducedMotion") === "on" });
          busy(btn, false); btn.disabled = true;
          await A.rerender(); const s2 = el.querySelector(".ucat-save-state"); if (s2) s2.innerHTML = ic("check") + " Saved";
        } catch (ex) { busy(btn, false); state.innerHTML = ic("warn") + " Couldn't save: " + esc(ex.message) + ". Your changes are still here; try again."; }
      });
    },
  };

  // ================================================================ help
  A.pages.help = {
    title: "Help",
    render() {
      const c = A.examConfig;
      return `<div class="ucat-page ucat-prose-page">
        <section class="ucat-card"><h2>About the exam format</h2><p>Timings and question counts follow the <strong>${esc(c.label)}</strong>, checked against the official UCAT ANZ website on ${A.util.fmtDate(A.util.parseDay(c.verifiedOn))}.</p>
          <div class="ucat-table-wrap"><table class="ucat-tbl"><thead><tr><th scope="col">Subtest</th><th scope="col">Questions</th><th scope="col">Instructions</th><th scope="col">Time</th><th scope="col">Calculator</th></tr></thead><tbody>
          ${c.sections.map((s) => `<tr><th scope="row">${esc(s.name)}</th><td>${s.questions}</td><td>${A.util.dur(s.instructionSec)}</td><td>${A.util.dur(s.seconds)}</td><td>${s.calculator ? "Yes" : "No"}</td></tr>`).join("")}</tbody></table></div>
          <ul>${c.notes.map((n) => `<li>${esc(n)}</li>`).join("")}<li>${esc(c.navigation)}</li></ul>
          <p class="ucat-muted">Sources: <a href="${c.sources.format}" target="_blank" rel="noopener">test format</a>, <a href="${c.sources.extended}" target="_blank" rel="noopener">extended tests</a>, <a href="${c.sources.tools}" target="_blank" rel="noopener">test tools</a>, <a href="${c.sources.marking}" target="_blank" rel="noopener">marking (UCAT UK page)</a>.</p></section>
        <section class="ucat-card" id="shortcuts"><h2>Keyboard shortcuts</h2><h3>Official test shortcuts</h3><dl class="ucat-dl ucat-keys-dl">${c.shortcuts.map((s) => `<dt><kbd>${esc(s.keys)}</kbd></dt><dd>${esc(s.action)}</dd>`).join("")}</dl>
          <h3>UCAT Mentor extras</h3><dl class="ucat-dl ucat-keys-dl"><dt><kbd>Esc</kbd></dt><dd>Close a dialog, menu or the navigation drawer</dd><dt><kbd>?</kbd></dt><dd>Show shortcuts during a session</dd></dl>
          <p class="ucat-muted">Shortcuts are switched off while you type in a note or use the calculator.</p></section>
        <section class="ucat-card"><h2>How marks and stats work</h2><ul>
          <li><strong>Raw marks</strong> add up marks earned, including partial credit (Decision Making Yes/No sets, Situational Judgement).</li>
          <li><strong>Accuracy</strong> is the share of questions answered fully correctly. Unanswered questions count as not correct.</li>
          <li><strong>First-attempt accuracy</strong> only counts the first time you submitted each question, not retries.</li>
          <li><strong>Active time</strong> counts time a question was on screen while the tab was visible. It's shown separately from total elapsed time.</li>
          <li>Abandoned sessions never count towards stats. No scaled scores or percentiles are shown.</li></ul></section>
        <section class="ucat-card"><h2>Current limits</h2><ul>
          <li>Accounts and progress are stored in this browser only. Clearing site data removes them; another device won't see them.</li>
          <li>Password reset by email isn't connected yet.</li>
          <li>Answers are marked in your browser, so the timer uses your device's clock. Treat timed results as practice, not strict exam conditions.</li>
          <li>Questions are original sample content, labelled as samples. Situational Judgement has no sample questions yet.</li></ul></section>
      </div>`;
    },
  };

  // ================================================================ mount
  function mount(target, options) {
    opts = options || {};
    el = target;
    el.classList.add("ucat-root");
    el.innerHTML = '<div class="ucat-view"></div><div class="ucat-layer"></div>';
    view = el.firstChild; layer = el.lastChild;
    UI.setHost(layer);
    A.boot();
    A.mountOptions = opts;
    A.calc = root.UCATCalc ? root.UCATCalc.create() : null;
    if (A.calc && A.calc.el) layer.appendChild(A.calc.el);
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", (e) => { e.ucatHandled = true; onKey(e); });
    // Keys pressed outside the app root (e.g. focus on <body>). Skip events the root already handled:
    // a handler may re-render and detach the original target before the event reaches document.
    document.addEventListener("keydown", (e) => { if (!e.ucatHandled && !el.contains(e.target) && current && current.page && current.page.key) current.page.key(e, current.ctx); });
    window.addEventListener("hashchange", () => render());
    window.addEventListener("popstate", () => render());
    if (mq) mq.addEventListener("change", applyAppearance);
    window.addEventListener("online", () => { const b = el.querySelector("#ucatOffline"); if (b) b.hidden = true; A.ui.toast("Back online."); });
    window.addEventListener("offline", () => { const b = el.querySelector("#ucatOffline"); if (b) b.hidden = false; });
    render();
  }
  A.mount = mount;
  A.current = () => current;
  A.root = () => el;
  A.view = () => view;
})(window);
