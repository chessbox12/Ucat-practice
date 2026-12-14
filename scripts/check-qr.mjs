// Fuzz-test every QR template: run each many times and check the invariants
// the UI relies on. Usage: node scripts/check-qr.mjs [iterations]
import { readFileSync } from "fs";
import vm from "vm";
// The bank is a browser script (package is "type": "module"), so load it in a
// sandbox and read the global it defines.
const ctx = { console };
vm.runInNewContext(readFileSync(new URL("../js/ucat/qr-bank.js", import.meta.url), "utf8"), ctx);
const QR = ctx.UCAT_QR;
const N = Number(process.argv[2] || 2000);
let fails = 0;
for (const t of QR.templates) {
  for (let i = 0; i < N; i++) {
    const s = QR.generateSet(t.id);
    if (s.questions.length !== 4) { fails++; console.log(t.id, "set has", s.questions.length, "questions"); }
    s.questions.forEach((q, qi) => {
      const bad = (m) => { fails++; if (fails < 40) console.log(`${t.id} q${qi + 1}: ${m}\n  ${q.prompt}\n  ${JSON.stringify(q.options)} ans=${q.answer}`); };
      if (q.options.length !== 5) bad("needs 5 options, has " + q.options.length);
      if (new Set(q.options).size !== q.options.length) bad("duplicate options");
      if (!(q.answer >= 0 && q.answer < q.options.length)) bad("answer index invalid");
      if (q.options.some((o) => /NaN|Infinity|undefined/.test(o))) bad("bad number");
      if (!q.explanation || /NaN|undefined/.test(q.explanation)) bad("bad explanation");
    });
  }
}
console.log(fails ? `${fails} failures` : `OK: ${QR.templates.length} templates × ${N} runs`);
process.exit(fails ? 1 : 0);
