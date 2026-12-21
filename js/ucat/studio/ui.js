/* UCAT Studio UI helpers: icons, dialogs (focus trap + focus restore),
 * toasts, tooltips and small form helpers. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const { esc } = A.util;
  const UI = (A.ui = {});

  const P = {
    overview: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 8h6V4h-6z"/>',
    practice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    mocks: '<path d="M7 3h10v4l-3 3 3 3v4H7v-4l3-3-3-3z"/><path d="M5 21h14M5 3h14"/>',
    notebook: '<path d="M6 3h11a2 2 0 0 1 2 2v16l-4-2-4 2-4-2-3 2V5a2 2 0 0 1 2-2z"/><path d="M9 8h6M9 12h6"/>',
    progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    learn: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 10v5c2 2 8 2 10 0v-5"/>',
    planner: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    pause: '<path d="M7 9a3 3 0 1 0 0 6c2 0 3-1.5 5-3s3-3 5-3a3 3 0 1 1 0 6c-2 0-3-1.5-5-3S9 9 7 9z"/>',
    filter: '<path d="M4 5h16l-6 8v5l-4 2v-7z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    admin: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    collapse: '<path d="M15 6l-6 6 6 6"/>', expand: '<path d="M9 6l6 6-6 6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>', list: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', logout: '<path d="M15 4h4v16h-4M10 16l4-4-4-4M14 12H4"/>',
    vr: '<path d="M4 5.5C6.5 4 9.5 4 12 6c2.5-2 5.5-2 8-.5V19c-2.5-1.5-5.5-1.5-8 .5-2.5-2-5.5-2-8-.5z"/><path d="M12 6v13.5"/>',
    dm: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="18" r="2.2"/><path d="M7.5 7.6 11 16M16.5 7.6 13 16"/>',
    qr: '<path d="M7 4v6M4 7h6M14.5 5.5l5 5M19.5 5.5l-5 5M4 17h6M14 15h6M14 19h6"/>',
    sj: '<path d="M12 4v16M7 20h10M5 8h14"/><path d="M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17h.01"/>', wifi: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8.5 15.5a6 6 0 0 1 7 0M12 19h.01"/>',
    report: '<path d="M5 21V4h10l1 2h4v9h-7l-1-2H5"/>', note: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4"/>',
  };
  UI.icon = (name, cls) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="ucat-i ${cls || ""}">${P[name] || ""}</svg>`;

  /* Tooltip trigger: a button with an info icon; text revealed on hover/focus. */
  UI.tip = (text, label) => `<span class="ucat-tip"><button type="button" class="ucat-tip-btn" aria-label="${esc(label || "How this is calculated")}">${UI.icon("info")}</button><span role="tooltip" class="ucat-tip-text">${esc(text)}</span></span>`;

  // ---------------------------------------------------------------- dialogs
  let host = null;
  UI.setHost = (el) => { host = el; };
  const stack = [];
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  /* Opens a modal. html = inner markup. Returns {el, close}. onClose(result) called once.
   * options: { label, dismissible (Escape/backdrop, default true), wide, onAction(action, btn, dlg) } */
  UI.dialog = (html, o) => {
    o = o || {};
    const trigger = document.activeElement;
    const wrap = document.createElement("div");
    wrap.className = "ucat-modal-wrap";
    wrap.innerHTML = `<div class="ucat-modal ${o.wide ? "is-wide" : ""} ${o.side ? "is-side" : ""}" role="${o.alert ? "alertdialog" : "dialog"}" aria-modal="true" ${o.label ? `aria-label="${esc(o.label)}"` : 'aria-labelledby="ucatDlgTitle' + stack.length + '"'}>${html.replace('id="ucatDlgTitle"', 'id="ucatDlgTitle' + stack.length + '"')}</div>`;
    (host || document.body).appendChild(wrap);
    let closed = false;
    const dlg = {
      el: wrap.querySelector(".ucat-modal"),
      close(result) {
        if (closed) return; closed = true;
        wrap.remove(); stack.splice(stack.indexOf(dlg), 1);
        if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
        if (o.onClose) o.onClose(result);
      },
    };
    stack.push(dlg);
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap && o.dismissible !== false) dlg.close(null); });
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && o.dismissible !== false) { e.stopPropagation(); dlg.close(null); return; }
      if (e.key === "Tab") {
        const f = Array.from(dlg.el.querySelectorAll(FOCUSABLE)).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    wrap.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dlg]");
      if (!b || !wrap.contains(b)) return;
      if (b.dataset.dlg === "close") { dlg.close(null); return; }
      if (o.onAction) o.onAction(b.dataset.dlg, b, dlg);
    });
    setTimeout(() => { const f = dlg.el.querySelector("[data-autofocus]") || dlg.el.querySelector(FOCUSABLE); if (f) f.focus(); }, 0);
    return dlg;
  };
  UI.openDialogs = () => stack.length;
  /* Drop every open dialog without callbacks (used when the page re-renders). */
  UI.reset = () => { stack.splice(0).forEach((d) => { const w = d.el.parentNode; if (w) w.remove(); }); };

  /* Confirmation dialog -> Promise<boolean>. Labels name the consequence. */
  UI.confirm = ({ title, body, confirm, cancel, danger }) => new Promise((resolve) => {
    UI.dialog(`<h2 id="ucatDlgTitle">${esc(title)}</h2><div class="ucat-dlg-body">${body}</div>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="close" data-autofocus>${esc(cancel || "Cancel")}</button>
      <button type="button" class="ucat-btn ${danger ? "ucat-btn-danger" : "ucat-btn-primary"}" data-dlg="ok">${esc(confirm)}</button></div>`,
    { alert: true, onAction: (a, b, d) => { if (a === "ok") d.close(true); }, onClose: (r) => resolve(r === true) });
  });

  // ---------------------------------------------------------------- toasts
  let toastBox = null;
  UI.toast = (text, o) => {
    o = o || {};
    if (!toastBox || !document.contains(toastBox)) {
      toastBox = document.createElement("div");
      toastBox.className = "ucat-toasts"; toastBox.setAttribute("role", "status"); toastBox.setAttribute("aria-live", "polite");
      (host || document.body).appendChild(toastBox);
    }
    const t = document.createElement("div");
    t.className = "ucat-toast";
    t.innerHTML = `<span>${esc(text)}</span>${o.undo ? '<button type="button" class="ucat-linkbtn">Undo</button>' : ""}`;
    toastBox.appendChild(t);
    const kill = () => t.remove();
    if (o.undo) t.querySelector("button").addEventListener("click", () => { kill(); o.undo(); });
    setTimeout(kill, o.ms || (o.undo ? 7000 : 3500));
  };

  // ---------------------------------------------------------------- forms
  UI.field = ({ id, label, type, value, help, error, attrs, options, required }) => {
    const describedBy = [help ? id + "-help" : "", error ? id + "-err" : ""].filter(Boolean).join(" ");
    const nm = /\bname=/.test(attrs || "") ? "" : `name="${id}"`;
    let control;
    if (type === "select") control = `<select id="${id}" ${nm} ${attrs || ""} ${describedBy ? `aria-describedby="${describedBy}"` : ""}>${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
    else if (type === "textarea") control = `<textarea id="${id}" ${nm} ${attrs || ""} ${describedBy ? `aria-describedby="${describedBy}"` : ""}>${esc(value || "")}</textarea>`;
    else control = `<input id="${id}" ${nm} type="${type || "text"}" value="${esc(value == null ? "" : value)}" ${attrs || ""} ${error ? 'aria-invalid="true"' : ""} ${describedBy ? `aria-describedby="${describedBy}"` : ""}>`;
    return `<div class="ucat-field ${error ? "has-error" : ""}"><label for="${id}">${esc(label)}${required ? ' <span class="ucat-req" aria-hidden="true">*</span>' : ""}</label>${control}
      ${help ? `<p class="ucat-help" id="${id}-help">${help}</p>` : ""}${error ? `<p class="ucat-err" id="${id}-err">${UI.icon("warn")} ${esc(error)}</p>` : ""}</div>`;
  };
  UI.formData = (form) => { const o = {}; new FormData(form).forEach((v, k) => { if (k in o) { o[k] = [].concat(o[k], v); } else o[k] = v; }); return o; };
  UI.isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());

  UI.empty = (title, text, action) => `<div class="ucat-empty"><p class="ucat-empty-title">${esc(title)}</p>${text ? `<p>${text}</p>` : ""}${action || ""}</div>`;
  UI.badge = (text, tone) => `<span class="ucat-badge ${tone ? "is-" + tone : ""}">${esc(text)}</span>`;
  UI.outcome = (o) => {
    const map = { correct: ["check", "good", "Correct"], partial: ["check", "warn", "Partly correct"], incorrect: ["x", "bad", "Incorrect"], unanswered: ["info", "muted", "Unanswered"] };
    const [ic, tone, label] = map[o] || map.unanswered;
    return `<span class="ucat-outcome is-${tone}">${UI.icon(ic)}${label}</span>`;
  };
})(window);
