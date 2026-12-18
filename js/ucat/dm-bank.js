/* UCAT Decision Making questions.
 *
 * All ORIGINAL. Most types are generated and solved by code, so every answer
 * is checked by the generator itself (syllogisms by enumerating every possible
 * arrangement of the sets, ordering puzzles by brute force over every order,
 * Venn and probability answers computed exactly). "Strong argument" items are
 * hand-written.
 *
 * Unlike QR/VR, DM questions stand alone: each set holds one question.
 * Two answer kinds:
 *   single: { prompt, options: [4], answer, explanation }            1 mark
 *   multi:  { kind: "multi", prompt, statements: [5], answers: [bool], explanation }
 *           Yes/No per statement. 2 marks if all correct, 1 if one is wrong.
 */
(function (root) {
  "use strict";

  let rand = Math.random;
  const ri = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* 4-option single answer. `wrong` may contain duplicates/invalid values;
   * extra candidates come from `more`. */
  function single(prompt, correct, wrong, explanation, more) {
    const seen = new Set([correct]), w = [];
    wrong.concat(more || []).forEach((x) => { if (w.length < 3 && x != null && !seen.has(x)) { seen.add(x); w.push(x); } });
    if (w.length < 3) return null; // caller retries
    const options = shuffle([correct].concat(w));
    return { prompt, options, answer: options.indexOf(correct), explanation };
  }

  // ======================================================== 1. Syllogisms
  // Three terms; regions are bitmasks over {A=1,B=2,C=4}. A "model" is the set
  // of non-empty regions. Every named group is assumed to have members.
  const TERMS = ["teachers", "cyclists", "musicians", "gardeners", "volunteers", "swimmers", "painters", "nurses", "chess players", "runners", "students", "photographers", "bakers", "climbers"];
  const FORMS = ["all", "no", "some", "someNot"];
  function holds(model, f, x, y) {
    const regs = model; // array of region masks that are non-empty
    switch (f) {
      case "all": return !regs.some((r) => (r & x) && !(r & y));
      case "no": return !regs.some((r) => (r & x) && (r & y));
      case "some": return regs.some((r) => (r & x) && (r & y));
      case "someNot": return regs.some((r) => (r & x) && !(r & y));
    }
  }
  const MODELS = (() => {
    const out = [];
    for (let m = 1; m < 128; m++) {
      const regs = []; for (let r = 1; r <= 7; r++) if (m & (1 << (r - 1))) regs.push(r);
      if ([1, 2, 4].every((t) => regs.some((r) => r & t))) out.push(regs);
    }
    return out;
  })();
  function sentence(f, X, Y) {
    return { all: `All ${X} are ${Y}.`, no: `No ${X} are ${Y}.`, some: `Some ${X} are ${Y}.`, someNot: `Some ${X} are not ${Y}.` }[f];
  }
  function whyNot(f, X, Y) {
    return { all: `the information allows some ${X} who are not ${Y}`, no: `the information allows some ${X} who are also ${Y}`, some: `the information allows none of the ${X} to be ${Y}`, someNot: `the information allows every one of the ${X} to be ${Y}` }[f];
  }
  function makeSyllogism() {
    for (let tries = 0; tries < 200; tries++) {
      const names = shuffle(TERMS).slice(0, 3);
      const masks = [1, 2, 4];
      const nP = pick([2, 2, 3]);
      const pairs = shuffle([[0, 1], [1, 2], [0, 2]]).slice(0, nP).map((p) => (rand() < 0.5 ? p : [p[1], p[0]]));
      const premises = pairs.map((p) => ({ f: pick(["all", "all", "no", "some", "someNot"]), x: p[0], y: p[1] }));
      const models = MODELS.filter((m) => premises.every((p) => holds(m, p.f, masks[p.x], masks[p.y])));
      if (models.length === 0 || models.length > 40) continue;
      const key = (c) => c.f + c.x + c.y;
      const used = new Set(premises.map(key));
      const pool = shuffle([0, 1, 2].flatMap((x) => [0, 1, 2].filter((y) => y !== x).flatMap((y) => FORMS.map((f) => ({ f, x, y }))))).filter((c) => !used.has(key(c)));
      const concl = [];
      for (const c of pool) {
        if (concl.length === 5) break;
        const ok = models.every((m) => holds(m, c.f, masks[c.x], masks[c.y]));
        // Skip conclusions that are just the converse of a premise for "some"/"no" (too trivial), keep variety.
        concl.push({ ...c, ok });
      }
      const yes = concl.filter((c) => c.ok).length;
      if (yes < 1 || yes > 3) continue;
      const stim = "<p>Assume the following statements are true. Every group mentioned has at least one member.</p><ul class=\"ucat-premises\">" +
        premises.map((p) => `<li>${esc(sentence(p.f, names[p.x], names[p.y]))}</li>`).join("") + "</ul>";
      const statements = concl.map((c) => cap(sentence(c.f, names[c.x], names[c.y])));
      const explanation = concl.map((c, i) => `${i + 1}. ${c.ok ? "Yes: this must be true whatever else is the case." : "No: " + whyNot(c.f, names[c.x], names[c.y]) + "."}`).join(" ");
      return {
        title: "Syllogism", stimulusHtml: stim,
        q: { kind: "multi", prompt: "Decide whether each conclusion follows from the statements. Answer Yes if it must be true, No if it does not necessarily follow.", statements, answers: concl.map((c) => c.ok), explanation },
      };
    }
    throw new Error("syllogism generator failed");
  }

  // ======================================================== 2. Venn diagrams
  function vennSvg(labels, n, neither) {
    // n: {a,b,c,ab,ac,bc,abc} counts in each exclusive region
    const t = (x, y, v) => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" class="ucat-venn-n">${v}</text>`;
    return `<svg class="ucat-venn" viewBox="0 0 330 290" role="img" aria-label="Venn diagram of ${esc(labels.join(", "))}">
      <rect x="2" y="2" width="326" height="286" rx="8" class="ucat-venn-box"/>
      <circle cx="125" cy="115" r="78" class="ucat-venn-c1"/><circle cx="205" cy="115" r="78" class="ucat-venn-c2"/><circle cx="165" cy="180" r="78" class="ucat-venn-c3"/>
      <text x="62" y="26" class="ucat-venn-label">${esc(labels[0])}</text><text x="268" y="26" text-anchor="end" class="ucat-venn-label">${esc(labels[1])}</text><text x="165" y="280" text-anchor="middle" class="ucat-venn-label">${esc(labels[2])}</text>
      ${t(95, 95, n.a)}${t(235, 95, n.b)}${t(165, 215, n.c)}${t(165, 78, n.ab)}${t(118, 162, n.ac)}${t(212, 162, n.bc)}${t(165, 135, n.abc)}
      <text x="14" y="270" class="ucat-venn-label">Neither: ${neither}</text>
    </svg>`;
  }
  function makeVenn() {
    const themes = [
      { who: "members of a sports centre", labels: ["Swimming", "Gym", "Yoga"], verb: "use" },
      { who: "Year 12 students", labels: ["Biology", "Chemistry", "Physics"], verb: "study" },
      { who: "hospital volunteers", labels: ["Reception", "Ward visits", "Fundraising"], verb: "help with" },
      { who: "people surveyed about streaming services", labels: ["Service X", "Service Y", "Service Z"], verb: "subscribe to" },
    ];
    for (let tries = 0; tries < 50; tries++) {
      const th = pick(themes), L = th.labels;
      const n = { a: ri(4, 25), b: ri(4, 25), c: ri(4, 25), ab: ri(1, 12), ac: ri(1, 12), bc: ri(1, 12), abc: ri(1, 9) };
      const neither = ri(2, 20);
      const total = n.a + n.b + n.c + n.ab + n.ac + n.bc + n.abc + neither;
      const qs = [
        () => single(`How many of the ${th.who} ${th.verb} exactly two of the three?`, n.ab + n.ac + n.bc,
          [n.ab + n.ac + n.bc + n.abc, n.ab + n.ac + n.bc + 3 * n.abc, n.ab + n.bc], `Exactly two = ${n.ab} + ${n.ac} + ${n.bc} = ${n.ab + n.ac + n.bc} (the centre, ${n.abc}, is all three, so it is excluded).`, [n.abc, n.ab + n.ac]),
        () => single(`How many ${th.verb} ${L[0]} and ${L[1]} (whether or not they also ${th.verb} ${L[2]})?`, n.ab + n.abc,
          [n.ab, n.ab + n.abc + n.ac + n.bc, n.a + n.b + n.ab + n.abc], `${L[0]} and ${L[1]} = the overlap only (${n.ab}) + the centre (${n.abc}) = ${n.ab + n.abc}.`, [n.abc]),
        () => single(`How many ${th.verb} ${L[2]} only?`, n.c, [n.c + n.ac + n.bc + n.abc, n.c + n.abc, n.ac + n.bc], `${L[2]} only is the part of that circle outside the other two: ${n.c}.`, [n.c + n.ac]),
        () => single(`How many people are in the group altogether?`, total, [total - neither, total + n.abc, total - n.abc], `Add every region including the ${neither} outside all circles: ${total}.`, [total + neither]),
        () => {
          const notA = n.b + n.c + n.bc + neither;
          return single(`How many do NOT ${th.verb} ${L[0]}?`, notA, [n.b + n.c + n.bc, notA + n.ab + n.ac + n.abc - n.abc, n.b + n.c + neither], `Everything outside the ${L[0]} circle: ${n.b} + ${n.c} + ${n.bc} + ${neither} (neither) = ${notA}.`, [total - n.a]);
        },
        () => {
          const atLeast = total - neither;
          const pct = Math.round((atLeast / total) * 100);
          return single(`To the nearest whole number, what percentage ${th.verb} at least one of the three?`, pct + "%",
            [Math.round((neither / total) * 100) + "%", Math.round(((n.a + n.b + n.c) / total) * 100) + "%", Math.round((atLeast / (total + neither)) * 100) + "%"],
            `At least one = ${total} − ${neither} = ${atLeast}. ${atLeast} ÷ ${total} = ${pct}%.`, [pct + 2 + "%", pct - 3 + "%"]);
        },
      ];
      const q = pick(qs)();
      if (!q) continue;
      return { title: "Venn diagram", stimulusHtml: `<p>The diagram shows how many of a group of ${th.who} ${th.verb} each option. Each person appears once.</p>` + vennSvg(L, n, neither), q };
    }
    throw new Error("venn generator failed");
  }

  // ======================================================== 3. Probability
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function frac(n, d) { if (n === 0) return "0"; const g = gcd(n, d); return (n / g) + "/" + (d / g); }
  function makeProbability() {
    for (let tries = 0; tries < 50; tries++) {
      const r = ri(2, 7), b = ri(2, 7), g = ri(1, 5), T = r + b + g;
      const ctx = pick([
        { intro: `A box of practice vials contains ${r} red, ${b} blue and ${g} green caps. Two vials are taken at random, one after the other, without replacement.`, R: "red", B: "blue", G: "green" },
        { intro: `A bag holds ${r} red, ${b} blue and ${g} green counters. Two counters are drawn at random, one after the other, without being replaced.`, R: "red", B: "blue", G: "green" },
      ]);
      const kinds = [
        () => single(`What is the probability that both are ${ctx.R}?`, frac(r * (r - 1), T * (T - 1)),
          [frac(r * r, T * T), frac(r * (r - 1), T * T), frac(r, T)], `P = ${r}/${T} × ${r - 1}/${T - 1} = ${frac(r * (r - 1), T * (T - 1))}. The second draw has one fewer ${ctx.R} and one fewer item in total.`, [frac(2 * r, T)]),
        () => single(`What is the probability that the first is ${ctx.R} and the second is ${ctx.B}?`, frac(r * b, T * (T - 1)),
          [frac(r * b, T * T), frac(2 * r * b, T * (T - 1)), frac(r + b, T)], `P = ${r}/${T} × ${b}/${T - 1} = ${frac(r * b, T * (T - 1))}. Order is fixed here, so do not double it.`, [frac(r * b, T * (T + 1))]),
        () => single(`What is the probability that one is ${ctx.R} and the other is ${ctx.B}, in either order?`, frac(2 * r * b, T * (T - 1)),
          [frac(r * b, T * (T - 1)), frac(2 * r * b, T * T), frac(r * b, T * T)], `Red then blue: ${r}/${T} × ${b}/${T - 1}; blue then red: ${b}/${T} × ${r}/${T - 1}. Total = ${frac(2 * r * b, T * (T - 1))}.`, [frac(r + b, 2 * T)]),
        () => {
          const none = (T - g) * (T - g - 1);
          return single(`What is the probability that at least one is ${ctx.G}?`, frac(T * (T - 1) - none, T * (T - 1)),
            [frac(g, T), frac(2 * g, T), frac(none, T * (T - 1))], `P(no ${ctx.G}) = ${T - g}/${T} × ${T - g - 1}/${T - 1} = ${frac(none, T * (T - 1))}. So P(at least one) = 1 − that = ${frac(T * (T - 1) - none, T * (T - 1))}.`, [frac(g * (g - 1), T * (T - 1))]);
        },
      ];
      const q = pick(kinds)();
      if (!q) continue;
      return { title: "Probability", stimulusHtml: `<p>${esc(ctx.intro)}</p>`, q };
    }
    throw new Error("probability generator failed");
  }

  // ======================================================== 4. Ordering puzzles
  const PEOPLE = ["Ava", "Ben", "Chen", "Dina", "Eli", "Farah", "Gus", "Hana", "Ivo", "Jess"];
  function perms(a) { if (a.length <= 1) return [a]; return a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map((p) => [x].concat(p))); }
  const P5 = perms([0, 1, 2, 3, 4]); // P5[k][person] = position (0-based)
  const ORD = ["first", "second", "third", "fourth", "fifth"];
  function makeOrdering() {
    const scene = pick([
      { intro: "Five students gave presentations one after another.", pos: (k) => `presented ${ORD[k]}`, before: "presented before", imm: "presented immediately before", q: (k) => `Who presented ${ORD[k]}?` },
      { intro: "Five runners finished a race. There were no ties.", pos: (k) => `finished ${ORD[k]}`, before: "finished ahead of", imm: "finished immediately ahead of", q: (k) => `Who finished ${ORD[k]}?` },
      { intro: "Five patients are seen one at a time at a clinic.", pos: (k) => `was seen ${ORD[k]}`, before: "was seen before", imm: "was seen immediately before", q: (k) => `Who was seen ${ORD[k]}?` },
    ]);
    for (let tries = 0; tries < 200; tries++) {
      const names = shuffle(PEOPLE).slice(0, 5);
      const sol = shuffle([0, 1, 2, 3, 4]); // sol[person] = position
      const clueGen = () => {
        const x = ri(0, 4); let y = ri(0, 4); while (y === x) y = ri(0, 4);
        const t = pick(["before", "before", "imm", "gap", "notEnds", "pos"]);
        if (t === "before") return sol[x] < sol[y] ? { t, x, y } : { t, x: y, y: x };
        if (t === "imm") { const a = sol.indexOf(sol[x] + 1); return a >= 0 ? { t, x, y: a } : null; }
        if (t === "gap") return Math.abs(sol[x] - sol[y]) === 2 ? { t, x, y } : null;
        if (t === "notEnds") return sol[x] !== 0 && sol[x] !== 4 ? { t, x } : null;
        return { t, x };
      };
      const test = (c, p) => c.t === "before" ? p[c.x] < p[c.y] : c.t === "imm" ? p[c.y] === p[c.x] + 1 : c.t === "gap" ? Math.abs(p[c.x] - p[c.y]) === 2 : c.t === "notEnds" ? p[c.x] !== 0 && p[c.x] !== 4 : p[c.x] === sol[c.x];
      const clues = []; let cands = P5;
      for (let k = 0; k < 40 && cands.length > 1 && clues.length < 7; k++) {
        const c = clueGen(); if (!c) continue;
        if (c.t === "pos" && clues.some((d) => d.t === "pos")) continue; // at most one direct position clue
        const next = cands.filter((p) => test(c, p));
        if (next.length < cands.length) { clues.push(c); cands = next; }
      }
      if (cands.length !== 1 || clues.length < 4) continue;
      const text = (c) => c.t === "before" ? `${names[c.x]} ${scene.before} ${names[c.y]}.`
        : c.t === "imm" ? `${names[c.x]} ${scene.imm} ${names[c.y]}.`
        : c.t === "gap" ? `Exactly one person came between ${names[c.x]} and ${names[c.y]}.`
        : c.t === "notEnds" ? `${names[c.x]} was neither first nor last.`
        : `${names[c.x]} ${scene.pos(sol[c.x])}.`;
      // Ask about a position not given directly by a clue.
      const given = new Set(clues.filter((c) => c.t === "pos").map((c) => sol[c.x]));
      const k = shuffle([0, 1, 2, 3, 4]).find((p) => !given.has(p));
      const who = sol.indexOf(k);
      const order = [0, 1, 2, 3, 4].map((p) => names[sol.indexOf(p)]).join(", ");
      const q = single(scene.q(k), names[who], shuffle(names.filter((_, i) => i !== who)), `The only order that fits every clue is: ${order}.`);
      return { title: "Logic puzzle", stimulusHtml: `<p>${esc(scene.intro)}</p><ul class="ucat-premises">${clues.map((c) => `<li>${esc(text(c))}</li>`).join("")}</ul>`, q };
    }
    throw new Error("ordering generator failed");
  }

  // ======================================================== 5. Interpreting information
  function makeTableInference() {
    const clinics = shuffle(["Northside", "Riverside", "Hillcrest", "Eastgate", "Parkview"]).slice(0, 4);
    const months = ["January", "February", "March"];
    const d = clinics.map(() => months.map(() => ri(6, 30) * 5));
    const tot = (c) => d[c].reduce((s, v) => s + v, 0);
    const mTot = (m) => d.reduce((s, r) => s + r[m], 0);
    const pool = [];
    for (let c = 0; c < 4; c++) {
      pool.push({ s: `${clinics[c]} gave more vaccinations in March than in January.`, v: d[c][2] > d[c][0], why: `${clinics[c]}: January ${d[c][0]}, March ${d[c][2]}.` });
      const avg = tot(c) / 3, th = pick([80, 90, 100, 110]);
      pool.push({ s: `${clinics[c]}'s average monthly number of vaccinations was above ${th}.`, v: avg > th, why: `${clinics[c]} average = ${tot(c)} ÷ 3 = ${Math.round(avg * 10) / 10}.` });
    }
    const best = [0, 1, 2, 3].reduce((a, c) => (tot(c) > tot(a) ? c : a), 0);
    const claimed = pick([0, 1, 2, 3]);
    pool.push({ s: `${clinics[claimed]} gave the most vaccinations over the three months.`, v: claimed === best && [0, 1, 2, 3].every((c) => c === best || tot(c) < tot(best)), why: `Totals: ${clinics.map((n, c) => n + " " + tot(c)).join(", ")}.` });
    const rose = mTot(1) > mTot(0) && mTot(2) > mTot(1);
    pool.push({ s: "The total number of vaccinations across all four clinics rose every month.", v: rose, why: `Monthly totals: ${months.map((m, i) => m + " " + mTot(i)).join(", ")}.` });
    const cb = pick([0, 1, 2, 3]);
    pool.push({ s: `More than a quarter of all February vaccinations were given at ${clinics[cb]}.`, v: d[cb][1] * 4 > mTot(1), why: `${clinics[cb]} gave ${d[cb][1]} of ${mTot(1)} in February (a quarter is ${mTot(1) / 4}).` });
    for (let tries = 0; tries < 50; tries++) {
      const chosen = shuffle(pool).slice(0, 5);
      const yes = chosen.filter((x) => x.v).length;
      if (yes < 1 || yes > 4) continue;
      const tbl = '<table class="ucat-table"><thead><tr><th>Clinic</th>' + months.map((m) => `<th>${m}</th>`).join("") + "</tr></thead><tbody>" +
        clinics.map((n, c) => `<tr><td>${n}</td>${d[c].map((v) => `<td>${v}</td>`).join("")}</tr>`).join("") + "</tbody></table>";
      return {
        title: "Interpreting information",
        stimulusHtml: "<p>The table shows the number of flu vaccinations given at four community clinics (fictional) in the first three months of a year.</p>" + tbl,
        q: { kind: "multi", prompt: "Decide whether each statement follows from the table. Answer Yes if it does, No if it does not.", statements: chosen.map((x) => x.s), answers: chosen.map((x) => x.v), explanation: chosen.map((x, i) => `${i + 1}. ${x.v ? "Yes" : "No"}: ${x.why}`).join(" ") },
      };
    }
    return makeTableInference();
  }

  // ======================================================== 6. Strong arguments (hand-written)
  const ARGUMENTS = [
    ["Should medical schools interview every applicant before offering a place?",
      "Yes, interviews can assess communication and interpersonal skills that written tests do not measure, and these skills matter in medicine.",
      ["Yes, most applicants would enjoy the chance to visit the university.", "No, interviews take place on weekdays.", "No, some applicants live a long way from the university."]],
    ["Should supermarkets be required to give unsold but edible food to charities?",
      "Yes, it would reduce food waste while helping people who cannot afford enough to eat.",
      ["Yes, charities are popular with the public.", "No, some supermarkets are quite small.", "No, not every recipient will like every item donated."]],
    ["Should secondary schools start the school day later?",
      "Yes, teenagers' sleep patterns tend to shift later, so a later start could improve their alertness in lessons.",
      ["Yes, teachers would also be able to sleep in.", "No, school buses already run to a fixed timetable.", "No, some teenagers wake up early anyway."]],
    ["Should hospitals ban visitors from using mobile phones on wards?",
      "No, phones help patients stay in touch with family, which supports their wellbeing, and modern phones rarely interfere with medical equipment.",
      ["Yes, phone ringtones can be annoying.", "Yes, phones are expensive to replace if lost.", "No, most visitors already own a phone."]],
    ["Should public libraries stay open until 10 pm?",
      "Yes, it would give students and shift workers who cannot visit during the day access to study space and resources.",
      ["Yes, libraries are quieter at night.", "No, some librarians prefer to work during the day.", "No, some books are also available online."]],
    ["Should advertising for junk food be banned during children's television programmes?",
      "Yes, children are strongly influenced by advertising, so limiting their exposure could help reduce unhealthy eating.",
      ["Yes, adverts interrupt the programmes.", "No, some parents also watch children's programmes.", "No, advertising agencies employ many people."]],
    ["Should medical students be paid during their final-year hospital placements?",
      "Yes, long placement hours leave little time for paid work, and the resulting financial hardship can affect students' studies.",
      ["Yes, doctors are well paid once they qualify.", "No, some students have savings.", "No, placements take place in hospitals rather than universities."]],
    ["Should cities make public transport free to use?",
      "Yes, it would encourage people to travel by bus and train instead of by car, reducing congestion and pollution.",
      ["Yes, buying tickets takes time.", "No, some people prefer to walk.", "No, buses are sometimes late."]],
    ["Should every secondary school student be taught basic first aid?",
      "Yes, the more people who are trained, the more likely it is that a bystander can help in an emergency, which can save lives.",
      ["Yes, first aid kits are cheap to buy.", "No, students already study many subjects.", "No, some students may find the topic unpleasant."]],
    ["Should GP surgeries charge a fee for missed appointments?",
      "Yes, a fee could discourage missed appointments, freeing up slots for other patients who need them.",
      ["Yes, surgeries could spend the money on new furniture.", "No, some patients forget appointments.", "No, appointment reminders are sent by text message."]],
  ];
  let argBag = [];
  function makeArgument() {
    if (!argBag.length) argBag = shuffle(ARGUMENTS);
    const [question, strong, weak] = argBag.pop();
    const q = single(question + " Select the strongest argument.", strong, weak,
      `The strongest argument is relevant to the question, important, and directly explains why. "${strong}" does this; the others are trivial, irrelevant or do not address the main issue.`);
    return { title: "Strong arguments", stimulusHtml: `<p class="ucat-dm-question">${esc(question)}</p><p>A strong argument is important and directly related to the question. A weak one may be true but is trivial, not directly relevant, or doesn't address the main issue.</p>`, q };
  }

  // ======================================================== sets
  const TYPES = [
    { id: "syllogism", make: makeSyllogism, weight: 5 },
    { id: "table", make: makeTableInference, weight: 5 },
    { id: "venn", make: makeVenn, weight: 6 },
    { id: "probability", make: makeProbability, weight: 6 },
    { id: "ordering", make: makeOrdering, weight: 7 },
    { id: "argument", make: makeArgument, weight: 6 },
  ];
  let seq = 0;
  function generateSet(typeId) {
    const t = TYPES.find((x) => x.id === typeId);
    const g = t.make();
    return { id: "dm-" + Date.now().toString(36) + "-" + (seq++), templateId: t.id, title: g.title, stimulusHtml: g.stimulusHtml, questions: [g.q] };
  }
  function generateSets(count) {
    // Proportional mix (35 questions = the weights above), in shuffled order.
    const bag = [];
    while (bag.length < count) {
      const round = shuffle(TYPES.flatMap((t) => Array(t.weight).fill(t.id)));
      bag.push(...round);
    }
    // For short sets keep variety: take one of each type first.
    const head = count < 35 ? shuffle(TYPES.map((t) => t.id)) : [];
    const ids = head.concat(bag).slice(0, count);
    return shuffle(ids).map(generateSet);
  }

  const api = {
    section: "dm",
    name: "Decision Making",
    timedQuestions: 35,
    timedSeconds: 37 * 60,
    questionsPerSet: 1,
    calculator: true,
    setupBlurb: "Standalone questions: syllogisms, logic puzzles, Venn diagrams, probability, interpreting data and choosing the strongest argument. Yes/No questions with 5 statements are worth 2 marks (1 mark if you get 4 right).",
    types: TYPES.map((t) => t.id),
    categories: [
      { id: "syllogism", label: "Syllogisms" }, { id: "ordering", label: "Logic puzzles" },
      { id: "venn", label: "Venn diagrams" }, { id: "probability", label: "Probability" },
      { id: "table", label: "Interpreting information" }, { id: "argument", label: "Strong arguments" },
    ],
    generateSet, generateSets,
    _setRandom(fn) { rand = fn || Math.random; },
  };
  root.UCAT_DM = api;
})(typeof window !== "undefined" ? window : globalThis);
