/* Basic on-screen calculator for UCAT practice (the real test only allows a
 * simple calculator, so this deliberately has no brackets or precedence:
 * each operator applies to the running total, like a desk calculator).
 *
 *   const calc = UCATCalc.create(); calc.toggle(); calc.isOpen();
 *
 * Keyboard (while open): digits, . + - * / Enter/= Backspace Escape(C).
 */
(function (root) {
  "use strict";

  function create() {
    let display = "0", acc = null, op = null, fresh = true, mem = 0, err = false;
    const el = document.createElement("div");
    el.className = "ucat-calc hidden";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Calculator");
    const keys = [
      ["MC", "MR", "M−", "M+"],
      ["C", "CE", "√", "÷"],
      ["7", "8", "9", "×"],
      ["4", "5", "6", "−"],
      ["1", "2", "3", "+"],
      ["±", "0", ".", "="],
    ];
    el.innerHTML =
      '<div class="ucat-calc-head" data-drag><span>Calculator</span><button type="button" class="ucat-calc-close" data-k="close" aria-label="Close calculator">×</button></div>' +
      '<div class="ucat-calc-screen"><span class="ucat-calc-mem" aria-hidden="true"></span><output class="ucat-calc-out" aria-live="polite">0</output></div>' +
      '<div class="ucat-calc-keys">' + keys.flat().map((k) =>
        `<button type="button" data-k="${k}" class="${/[0-9.]/.test(k) ? "num" : k === "=" ? "eq" : "fn"}">${k}</button>`).join("") + "</div>";
    document.body.appendChild(el);
    const out = el.querySelector(".ucat-calc-out"), memEl = el.querySelector(".ucat-calc-mem");

    function fmt(n) {
      if (!isFinite(n)) { err = true; return "Error"; }
      let s = String(parseFloat(n.toPrecision(12)));
      if (s.length > 14) s = n.toExponential(6);
      return s;
    }
    function render() { out.textContent = display; memEl.textContent = mem !== 0 ? "M" : ""; }
    function cur() { return parseFloat(display) || 0; }
    function apply(a, b, o) {
      switch (o) { case "+": return a + b; case "−": return a - b; case "×": return a * b; case "÷": return b === 0 ? NaN : a / b; }
      return b;
    }
    function press(k) {
      if (err && k !== "C") return;
      if (/^[0-9]$/.test(k)) {
        if (fresh) { display = k; fresh = false; } else if (display.replace(/[-.]/g, "").length < 12) display = display === "0" ? k : display + k;
      } else if (k === ".") {
        if (fresh) { display = "0."; fresh = false; } else if (display.indexOf(".") === -1) display += ".";
      } else if (["+", "−", "×", "÷"].indexOf(k) !== -1) {
        if (op && !fresh) { acc = apply(acc, cur(), op); display = fmt(acc); } else if (acc === null || !op) acc = cur();
        op = k; fresh = true;
      } else if (k === "=") {
        if (op) { acc = apply(acc, cur(), op); display = fmt(acc); op = null; acc = null; fresh = true; }
      } else if (k === "C") { display = "0"; acc = null; op = null; fresh = true; err = false; }
      else if (k === "CE") { display = "0"; fresh = true; }
      else if (k === "√") { const v = cur(); display = v < 0 ? "Error" : fmt(Math.sqrt(v)); err = v < 0; fresh = true; }
      else if (k === "±") { if (display !== "0") display = display[0] === "-" ? display.slice(1) : "-" + display; }
      else if (k === "MC") mem = 0;
      else if (k === "MR") { display = fmt(mem); fresh = true; }
      else if (k === "M+") { mem += cur(); fresh = true; }
      else if (k === "M−") { mem -= cur(); fresh = true; }
      else if (k === "back") { if (!fresh) display = display.length > 1 ? display.slice(0, -1) : "0"; }
      render();
    }
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-k]");
      if (!b) return;
      if (b.dataset.k === "close") { close(); return; }
      press(b.dataset.k);
    });
    function onKey(e) {
      if (!isOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
      const map = { "*": "×", "/": "÷", "-": "−", "+": "+", Enter: "=", "=": "=", Backspace: "back", Escape: "C", Delete: "CE" };
      let k = /^[0-9.]$/.test(e.key) ? e.key : map[e.key];
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      press(k);
    }
    document.addEventListener("keydown", onKey, true);

    // Drag by the header (pointer events cover mouse + touch).
    const head = el.querySelector("[data-drag]");
    head.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      head.setPointerCapture(e.pointerId);
      function move(ev) {
        el.style.left = Math.max(0, Math.min(window.innerWidth - r.width, ev.clientX - dx)) + "px";
        el.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + "px";
        el.style.right = "auto"; el.style.bottom = "auto";
      }
      function up() { head.removeEventListener("pointermove", move); head.removeEventListener("pointerup", up); }
      head.addEventListener("pointermove", move); head.addEventListener("pointerup", up);
    });

    function isOpen() { return !el.classList.contains("hidden"); }
    function open() { el.classList.remove("hidden"); }
    function close() { el.classList.add("hidden"); }
    function reset() { mem = 0; press("C"); }
    render();
    return { open, close, toggle() { isOpen() ? close() : open(); }, isOpen, reset, press, el };
  }

  root.UCATCalc = { create };
})(window);
