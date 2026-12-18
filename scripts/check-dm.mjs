// Fuzz-test the Decision Making generators. Usage: node scripts/check-dm.mjs [runs]
import { readFileSync } from "fs";
import vm from "vm";
const ctx = { console };
vm.runInNewContext(readFileSync(new URL("../js/ucat/dm-bank.js", import.meta.url), "utf8"), ctx);
const DM = ctx.UCAT_DM;
const N = Number(process.argv[2] || 1000);
let fails = 0;
const bad = (id, m, q) => { fails++; if (fails < 30) console.log(`${id}: ${m}\n  ${JSON.stringify(q).slice(0, 400)}`); };
const tally = {};
for (const id of DM.types) {
  for (let i = 0; i < N; i++) {
    let s;
    try { s = DM.generateSet(id); } catch (e) { bad(id, "threw " + e.message); continue; }
    const q = s.questions[0];
    if (s.questions.length !== 1) bad(id, "set must hold 1 question", s);
    if (/NaN|undefined|Infinity/.test(JSON.stringify(q) + s.stimulusHtml)) bad(id, "bad value", q);
    if (!q.explanation) bad(id, "no explanation", q);
    if (q.kind === "multi") {
      if (q.statements.length !== 5 || q.answers.length !== 5) bad(id, "multi needs 5 statements", q);
      if (new Set(q.statements).size !== 5) bad(id, "duplicate statements", q);
      const y = q.answers.filter(Boolean).length;
      if (y === 0 || y === 5) bad(id, "all-same answers", q);
      tally[id + " yes"] = (tally[id + " yes"] || 0) + y;
    } else {
      if (q.options.length !== 4 || new Set(q.options).size !== 4) bad(id, "needs 4 distinct options", q);
      if (!(q.answer >= 0 && q.answer < 4)) bad(id, "answer index", q);
      tally[id + " pos" + q.answer] = (tally[id + " pos" + q.answer] || 0) + 1;
    }
  }
}
const full = DM.generateSets(35);
const mix = {}; full.forEach((s) => (mix[s.templateId] = (mix[s.templateId] || 0) + 1));
console.log("35-q mix:", JSON.stringify(mix));
console.log(fails ? `${fails} failures` : `OK: ${DM.types.length} types × ${N} runs`);
process.exit(fails ? 1 : 0);
