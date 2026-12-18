// Validate the Situational Judgement bank. Usage: node scripts/check-sj.mjs
import { readFileSync } from "fs";
import vm from "vm";
const store = {};
const ctx = { console, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } } };
ctx.window = ctx;
vm.runInNewContext(readFileSync(new URL("../js/ucat/sj-bank.js", import.meta.url), "utf8"), ctx);
const SJ = ctx.UCAT_SJ;
let fails = 0;
const bad = (id, m) => { fails++; console.log(`${id}: ${m}`); };
const ids = new Set(), tally = { A: [0, 0, 0, 0], I: [0, 0, 0, 0] };
for (const s of SJ.scenarios) {
  if (ids.has(s.id)) bad(s.id, "duplicate id"); ids.add(s.id);
  if (!["A", "I"].includes(s.type)) bad(s.id, "type must be A or I");
  if (!s.who || !s.text.includes(s.who)) bad(s.id, "scenario must name `who`");
  if (s.qs.length !== 4) bad(s.id, `has ${s.qs.length} questions`);
  if (new Set(s.qs.map((x) => x.text)).size !== s.qs.length) bad(s.id, "duplicate question text");
  s.qs.forEach((x, i) => {
    if (![0, 1, 2, 3].includes(x.a)) bad(s.id, `q${i + 1} bad rating`); else tally[s.type][x.a]++;
    if (!x.why) bad(s.id, `q${i + 1} missing reason`);
  });
}
const total = SJ.scenarios.length * 4;
if (total < SJ.timedQuestions) bad("bank", `only ${total} questions, a full test needs ${SJ.timedQuestions}`);
for (let r = 0; r < 100; r++) {
  const sets = SJ.generateSets(Math.ceil(SJ.timedQuestions / SJ.questionsPerSet));
  if (new Set(sets.map((s) => s.templateId)).size !== sets.length) bad("generateSets", "repeated scenario in one test");
}
console.log(`appropriateness key ${JSON.stringify(tally.A)}, importance key ${JSON.stringify(tally.I)}`);
console.log(fails ? `${fails} failures` : `OK: ${SJ.scenarios.length} scenarios, ${total} questions`);
process.exit(fails ? 1 : 0);
