// Validate the Verbal Reasoning bank: structure, answer keys, passage length.
// Usage: node scripts/check-vr.mjs
import { readFileSync } from "fs";
import vm from "vm";
const store = {};
const ctx = { console, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } };
ctx.window = ctx;
vm.runInNewContext(readFileSync(new URL("../js/ucat/vr-bank.js", import.meta.url), "utf8"), ctx);
const VR = ctx.UCAT_VR;
let fails = 0;
const bad = (id, m) => { fails++; console.log(`${id}: ${m}`); };
const ids = new Set(), tally = { T: 0, F: 0, C: 0, mc: 0 };
for (const p of VR.passages) {
  if (ids.has(p.id)) bad(p.id, "duplicate id"); ids.add(p.id);
  const words = p.text.join(" ").split(/\s+/).length;
  if (words < 150 || words > 380) bad(p.id, `passage is ${words} words (want 150–380)`);
  if (p.questions.length !== 4) bad(p.id, `has ${p.questions.length} questions`);
  p.questions.forEach((q, i) => {
    if (!q.explanation) bad(p.id, `q${i + 1} missing explanation`);
    if (q.type === "tf") { if (!["T", "F", "C"].includes(q.a)) bad(p.id, `q${i + 1} bad answer`); else tally[q.a]++; }
    else if (q.type === "mc") { tally.mc++; if (q.options.length !== 4 || new Set(q.options).size !== 4) bad(p.id, `q${i + 1} needs 4 distinct options`); }
    else bad(p.id, `q${i + 1} unknown type`);
  });
}
// Built sets must carry a valid answer index, and a full test must not repeat passages.
for (let r = 0; r < 200; r++) {
  const sets = VR.generateSets(11);
  if (new Set(sets.map((s) => s.templateId)).size !== Math.min(11, VR.passages.length)) bad("generateSets", "repeated passage in a test");
  sets.forEach((s) => s.questions.forEach((q) => { if (!(q.answer >= 0 && q.answer < q.options.length)) bad(s.templateId, "answer index invalid"); }));
}
console.log(`answers: True ${tally.T}, False ${tally.F}, Can't tell ${tally.C}, 4-option ${tally.mc}`);
console.log(fails ? `${fails} failures` : `OK: ${VR.passages.length} passages, ${VR.passages.length * 4} questions`);
process.exit(fails ? 1 : 0);
