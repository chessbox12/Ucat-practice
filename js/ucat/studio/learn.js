/* UCAT Studio: lessons (original text content) and the study planner. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon;

  // ================================================================ lesson content (original)
  const MODULES = [
    { id: "vr", section: "vr", title: "Verbal Reasoning essentials", blurb: "Read for evidence, not impressions, and stay inside the passage.", lessons: ["vr-tfc", "vr-comprehension", "vr-timing"] },
    { id: "dm", section: "dm", title: "Decision Making toolkit", blurb: "Logic, diagrams, probability and arguments, one method at a time.", lessons: ["dm-syllogisms", "dm-puzzles", "dm-venn", "dm-probability", "dm-arguments"] },
    { id: "qr", section: "qr", title: "Quantitative Reasoning methods", blurb: "Read the data first, then do the least arithmetic that answers the question.", lessons: ["qr-tables", "qr-percent", "qr-rates"] },
    { id: "sj", section: "sj", title: "Situational Judgement principles", blurb: "How to judge appropriateness and importance in professional scenarios.", lessons: ["sj-ratings"] },
  ];
  const LESSONS = {
    "vr-tfc": {
      title: "True, False or Can't tell", section: "vr", types: ["tf"],
      body: [
        "Each statement is judged only against the passage. Your own knowledge, however accurate, doesn't count.",
        "True means the passage states it or it follows directly. False means the passage contradicts it. Can't tell means the passage doesn't settle it either way, even if it seems likely.",
        "Most errors come from small words. Compare quantifiers (all, some, most), certainty (may, will, is thought to) and time (has, will, used to) between the statement and the text.",
      ],
      example: { problem: "Passage: “Most of the town's bakeries open before seven, and two stay open past midnight.” Statement: “Every bakery in the town opens before seven.”", steps: ["Find the matching sentence: it's about when bakeries open.", "Compare the quantifier: the passage says “most”, the statement says “every”.", "“Most” allows some that open later, so “every” is contradicted only if we know some open later. We don't: “most” doesn't say the rest open later or earlier."], answer: "Can't tell. “Most” doesn't rule out “every”, and it doesn't confirm it either." },
      check: { q: "A passage says a drug “may reduce” symptoms. The statement says the drug “reduces symptoms”. What's the best answer?", options: ["True", "False", "Can't tell"], answer: 2, explanation: "“May reduce” is a possibility, not a fact, so the passage doesn't settle whether it does." },
    },
    "vr-comprehension": {
      title: "Reading comprehension questions", section: "vr", types: ["mc"],
      body: [
        "Four-option questions ask what the passage says, implies or suggests. Read the question first so you know what you're hunting for.",
        "Scan for a keyword from the question, then read the two or three sentences around it closely. The answer is usually a paraphrase, not a copy.",
        "Eliminate options that go further than the text, that mix up who said what, or that are true in general but not stated.",
      ],
      example: { problem: "Question: “Which reason is given for delaying the vote?” The passage mentions cost, a pending survey and public opposition, but only links the survey to the delay.", steps: ["Scan for “delay” or “postpone”.", "Read that sentence and the one before it: the delay is tied to waiting for survey results.", "Cost and opposition are mentioned elsewhere but not as reasons for the delay."], answer: "The pending survey. The other options are in the passage but answer a different question." },
      check: { q: "An option is a true fact you know from outside the passage but isn't mentioned. Should you pick it?", options: ["Yes, if it's clearly true", "No, only the passage counts", "Only if no other option fits"], answer: 1, explanation: "Comprehension questions test the passage. An unstated fact can't be supported by it." },
    },
    "vr-timing": {
      title: "Pacing Verbal Reasoning", section: "vr", types: ["tf", "mc"],
      body: [
        "Verbal Reasoning is the tightest subtest for time: about 30 seconds per question including reading.",
        "Don't read the whole passage first. Read the question, scan for its keywords, and read only what you need.",
        "If a question is taking more than a minute, choose your best answer, flag it, and move on. There's no negative marking.",
      ],
      example: { problem: "You have 4 questions on one long passage and about 2 minutes.", steps: ["Spend 10 seconds skimming the first lines of each paragraph to map the passage.", "For each question, jump to the paragraph that matches its keyword.", "Answer, flag anything uncertain, and keep moving."], answer: "Roughly 30 seconds per question, with flagged ones revisited if time allows." },
      check: { q: "You're stuck on a question with 3 minutes left and 6 questions to go. What's best?", options: ["Keep working until it's solved", "Guess, flag it and move on", "Leave it blank"], answer: 1, explanation: "A guess can still score, a blank can't, and moving on protects time for questions you can answer." },
    },
    "dm-syllogisms": {
      title: "Syllogisms with sets", section: "dm", types: ["syllogism"],
      body: [
        "A syllogism gives premises about groups (all, some, no) and asks which conclusions must follow.",
        "Draw each group as a circle. “All A are B” puts A inside B. “No A are B” keeps them apart. “Some A are B” means at least one overlap.",
        "A conclusion only follows if it's true in every drawing that fits the premises. If you can draw one counter-example, answer No.",
      ],
      example: { problem: "All nurses are staff. Some staff work nights. Conclusion: some nurses work nights.", steps: ["Draw nurses inside staff.", "Draw a night-workers circle overlapping staff.", "Can the night-workers overlap staff but miss nurses entirely? Yes."], answer: "No, it doesn't follow. The overlap might not include any nurses." },
      check: { q: "No cats are dogs. All puppies are dogs. Must it be true that no puppies are cats?", options: ["Yes", "No"], answer: 0, explanation: "Puppies sit inside dogs, and dogs share nothing with cats, so puppies share nothing with cats." },
    },
    "dm-puzzles": {
      title: "Logic puzzles and interpreting information", section: "dm", types: ["ordering", "table"],
      body: [
        "Ordering puzzles give clues about positions. Write slots (1 to 5) and place the firmest clues first: fixed positions, then “immediately before/after”.",
        "Test answer options against your grid instead of solving everything; often you only need to rule options out.",
        "For data interpretation, check each statement against the exact figures. Watch for “more than” versus “at least” and totals versus rates.",
      ],
      example: { problem: "Five runners. Ana finished third. Ben finished immediately after Cara. Dev beat Ana. Who could be first?", steps: ["Place Ana in slot 3.", "Dev beat Ana, so Dev is 1 or 2.", "Cara-Ben must be a consecutive pair: slots 1-2 or 4-5. If 1-2, Dev has nowhere before Ana. So Cara-Ben are 4-5 and Dev and Eve share 1-2."], answer: "Dev or the fifth runner (Eve) could be first; Cara and Ben can't." },
      check: { q: "A table shows clinic A gave 120 vaccinations and clinic B gave 90. Statement: “Clinic A gave a third more than B.” True?", options: ["Yes", "No"], answer: 0, explanation: "The difference is 30, and 30 is a third of B's 90." },
    },
    "dm-venn": {
      title: "Reading Venn diagrams", section: "dm", types: ["venn"],
      body: [
        "Each region of a Venn diagram is a separate group of people. Numbers in overlaps are counted once, in that overlap only.",
        "“In A” means every region inside circle A. “Only A” means the part of A outside every other circle.",
        "Questions about “not in A” include everything outside A, including the “neither” count outside all circles.",
      ],
      example: { problem: "Circle A only: 12. B only: 9. A and B: 4. Neither: 5. How many are not in A?", steps: ["Not in A = B only + neither.", "9 + 5 = 14."], answer: "14. The overlap belongs to A, so it's excluded." },
      check: { q: "A only 10, B only 6, both 3. How many are in B?", options: ["6", "9", "19"], answer: 1, explanation: "B includes B only (6) and the overlap (3)." },
    },
    "dm-probability": {
      title: "Probability without panic", section: "dm", types: ["probability"],
      body: [
        "Probability = favourable outcomes ÷ all equally likely outcomes. Write it as a fraction first and simplify at the end.",
        "For two events one after the other, multiply. If the first pick isn't replaced, the second fraction's numbers drop by one.",
        "“At least one” is often easiest as 1 minus “none”.",
      ],
      example: { problem: "A bag has 3 red and 2 blue counters. Two are drawn without replacement. Probability both are red?", steps: ["First red: 3/5.", "Second red, one red gone: 2/4.", "Multiply: 3/5 × 2/4 = 6/20 = 3/10."], answer: "3/10" },
      check: { q: "A fair coin is flipped twice. Probability of at least one head?", options: ["1/2", "3/4", "1/4"], answer: 1, explanation: "No heads = 1/2 × 1/2 = 1/4, so at least one head = 1 − 1/4 = 3/4." },
    },
    "dm-arguments": {
      title: "Choosing the strongest argument", section: "dm", types: ["argument"],
      body: [
        "A strong argument is relevant to the exact question, important, and gives a direct reason for its yes or no.",
        "Weak arguments are true but trivial, focus on a side issue, rely on emotion or assume facts not in evidence.",
        "Ignore whether you agree. Judge how directly the argument answers the question.",
      ],
      example: { problem: "Should hospitals offer free parking to night-shift staff? Options include “Parking is expensive” and “Staff leaving after midnight face fewer public-transport options, so free parking supports safe travel to work.”", steps: ["Both are relevant, but the first is general.", "The second ties a specific, important reason to the night-shift group in the question."], answer: "The second argument is stronger: it's directly about night-shift staff and gives a concrete reason." },
      check: { q: "Which makes an argument weak?", options: ["It answers the question directly", "It's about a side issue", "It gives a concrete reason"], answer: 1, explanation: "An argument about a side issue doesn't answer the question asked." },
    },
    "qr-tables": {
      title: "Reading tables and charts first", section: "qr", types: [],
      body: [
        "Before calculating, read the units, the headings and any notes under the table. Many wrong answers come from using the wrong row or unit.",
        "Estimate first. If the options are far apart, rounding can confirm the answer without exact arithmetic.",
        "Use the calculator for multi-step work, but write down intermediate values so you don't retype them.",
      ],
      example: { problem: "A table lists prices in dollars per 100 g. A question asks the cost of 350 g.", steps: ["Check the unit: per 100 g.", "350 g is 3.5 units of 100 g.", "Multiply the price by 3.5."], answer: "Price × 3.5. Using the price as per gram would be 100 times too big." },
      check: { q: "Options are 12, 48, 120 and 480. Your rough estimate is about 50. What next?", options: ["Pick 48 and move on", "Calculate exactly anyway", "Pick 120"], answer: 0, explanation: "With options this far apart, a sound estimate is enough. Save the time." },
    },
    "qr-percent": {
      title: "Percentages and interest", section: "qr", types: ["survey", "sales", "savings"],
      body: [
        "A percentage change is (new − old) ÷ old. The base is always the starting value.",
        "To increase by x%, multiply by (1 + x/100). To decrease, multiply by (1 − x/100). Successive changes multiply; they don't add.",
        "Compound interest repeats the multiplier each period: amount × (1 + r)ⁿ.",
      ],
      example: { problem: "A price rises 20% then falls 20%. What's the overall change?", steps: ["1.2 × 0.8 = 0.96.", "That's 4% below the start."], answer: "A 4% fall, not zero." },
      check: { q: "Sales went from 80 to 100. Percentage increase?", options: ["20%", "25%", "80%"], answer: 1, explanation: "The increase is 20 on a base of 80: 20 ÷ 80 = 25%." },
    },
    "qr-rates": {
      title: "Rates, speed and unit costs", section: "qr", types: ["train", "fuel", "dosing"],
      body: [
        "Speed = distance ÷ time. Convert minutes to hours by dividing by 60 before using km/h.",
        "Unit cost questions compare price per one unit. Divide each price by its quantity, in the same units.",
        "Dosing questions often chain rates: dose per kg × weight, then divide by the concentration.",
      ],
      example: { problem: "A train travels 150 km in 1 hour 15 minutes. Average speed?", steps: ["1 hour 15 minutes = 1.25 hours.", "150 ÷ 1.25 = 120."], answer: "120 km/h. Dividing by 1.15 is a common mistake." },
      check: { q: "A 2 L bottle costs $3 and a 500 mL bottle costs $1. Which is cheaper per litre?", options: ["2 L bottle", "500 mL bottle", "Same"], answer: 0, explanation: "2 L: $1.50 per litre. 500 mL: $2 per litre." },
    },
    "sj-ratings": {
      title: "Appropriateness and importance ratings", section: "sj", types: ["appropriateness", "importance"],
      body: [
        "Appropriateness questions ask how suitable a response is, from a very appropriate thing to do to a very inappropriate one.",
        "Importance questions ask how much a factor should matter when deciding what to do.",
        "Think about patient safety first, then honesty, teamwork and acting within your role. A response can be well-meant but still inappropriate if it oversteps your responsibilities.",
      ],
      example: { problem: "A student sees a classmate copy notes into an assignment. Response: tell the classmate privately that it looks like plagiarism and suggest they fix it.", steps: ["It addresses the problem early and directly.", "It's respectful and gives the classmate a chance to correct it.", "It doesn't ignore the issue or escalate before it's needed."], answer: "Appropriate, though not necessarily the only reasonable step." },
      check: { q: "Which matters most when deciding how to respond to a safety concern on placement?", options: ["Avoiding awkwardness", "Patient safety", "Your marks"], answer: 1, explanation: "Patient safety outranks personal comfort or grades." },
    },
  };
  A.lessons = LESSONS; A.modules = MODULES;
  const allLessonIds = () => MODULES.flatMap((m) => m.lessons);
  const moduleOf = (id) => MODULES.find((m) => m.lessons.includes(id));

  A.pages.learn = {
    title: "Learn",
    async render(ctx) {
      const prog = await A.db.lessonProgress();
      const tab = ctx.query.section || "";
      const mod = ctx.query.module ? MODULES.find((m) => m.id === ctx.query.module) : null;
      const next = allLessonIds().find((id) => (prog[id] || {}).status !== "complete" && (!tab || LESSONS[id].section === tab));
      if (mod) {
        return `<div class="ucat-page"><p><a class="ucat-linkbtn" href="${A.href("/app/learn")}">‹ All modules</a></p><section class="ucat-card"><h2>${esc(mod.title)}</h2><p>${esc(mod.blurb)}</p>
          <ol class="ucat-lesson-list">${mod.lessons.map((id) => { const st = (prog[id] || {}).status || "not-started"; return `<li><a href="${A.href("/app/learn/" + id)}">${esc(LESSONS[id].title)}</a> ${st === "complete" ? UI.badge("Complete", "good") : st === "in-progress" ? UI.badge("In progress", "warn") : UI.badge("Not started")}</li>`; }).join("")}</ol></section></div>`;
      }
      return `<div class="ucat-page">
        <div class="ucat-tabs" role="tablist" aria-label="Section"><a role="tab" href="${A.href("/app/learn")}" aria-selected="${!tab}" class="${!tab ? "is-on" : ""}">All</a>${A.examConfig.sections.map((s) => `<a role="tab" href="${A.href("/app/learn", { section: s.id })}" aria-selected="${tab === s.id}" class="${tab === s.id ? "is-on" : ""}">${esc(s.short)}</a>`).join("")}</div>
        ${next ? `<section class="ucat-card ucat-continue-card"><div><p class="ucat-eyebrow">Continue</p><h2>${esc(LESSONS[next].title)}</h2><p class="ucat-muted">${esc(moduleOf(next).title)}</p></div><a class="ucat-btn ucat-btn-primary" href="${A.href("/app/learn/" + next)}">${(prog[next] || {}).status === "in-progress" ? "Continue" : "Start lesson"}</a></section>` : ""}
        <div class="ucat-mod-grid">${MODULES.filter((m) => !tab || m.section === tab).map((m) => { const done = m.lessons.filter((id) => (prog[id] || {}).status === "complete").length; const sec = A.section(m.section); return `<a class="ucat-card ucat-mod" href="${A.href("/app/learn", { module: m.id })}">
          <div class="ucat-mod-top"><span class="ucat-mod-ico">${ic(m.section)}</span><span class="ucat-mod-tag">${esc(sec ? sec.short : "")}</span></div>
          <h2>${esc(m.title)}</h2><p class="ucat-mod-blurb">${esc(m.blurb)}</p>
          <div class="ucat-mod-foot"><span class="ucat-meter" aria-label="${done} of ${m.lessons.length} complete"><span style="width:${U.pct(done, m.lessons.length)}%"></span></span><span class="ucat-mod-count">${done}/${m.lessons.length}</span>${ic("chevron")}</div></a>`; }).join("")}</div></div>`;
    },
  };

  A.pages.lesson = {
    title: (ctx) => (LESSONS[ctx.params.lessonId] ? LESSONS[ctx.params.lessonId].title : "Lesson"),
    crumbs: (ctx) => { const l = LESSONS[ctx.params.lessonId], m = l && moduleOf(ctx.params.lessonId); return [{ label: "Learn", href: A.href("/app/learn") }, m ? { label: m.title, href: A.href("/app/learn", { module: m.id }) } : { label: "Lesson" }, { label: l ? l.title : "Not found" }]; },
    async render(ctx) {
      const id = ctx.params.lessonId, l = LESSONS[id];
      if (!l) throw Object.assign(new Error("That lesson doesn't exist."), { code: "not_found" });
      const prog = await A.db.lessonProgress();
      if (!prog[id]) await A.db.setLesson(id, "in-progress");
      const st = (prog[id] || {}).status || "in-progress";
      const ids = allLessonIds(), i = ids.indexOf(id), prev = ids[i - 1], next = ids[i + 1];
      const types = l.types.length ? l.types : (A.types[l.section] || []).map((t) => t.id);
      const hasQs = A.published(l.section).length > 0;
      return `<div class="ucat-page ucat-lesson"><article class="ucat-card ucat-prose">
        <p class="ucat-eyebrow">${esc(A.section(l.section).name)} · ${st === "complete" ? "Complete" : "In progress"}</p>
        ${l.body.map((p) => `<p>${esc(p)}</p>`).join("")}
        <h2>Worked example</h2><div class="ucat-example"><p><strong>Problem.</strong> ${esc(l.example.problem)}</p><ol>${l.example.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><p><strong>Answer.</strong> ${esc(l.example.answer)}</p></div>
        <h2>Quick check</h2><form class="ucat-kc" data-kc><fieldset class="ucat-kc-set"><legend>${esc(l.check.q)}</legend>${l.check.options.map((o, k) => `<label class="ucat-check"><input type="radio" name="kc" value="${k}"> ${esc(o)}</label>`).join("")}</fieldset>
          <button type="submit" class="ucat-btn ucat-btn-sm">Check</button><div class="ucat-kc-out" role="status" aria-live="polite"></div></form>
        <h2>Related practice</h2><p>${hasQs ? `Try a short tutor session on ${esc(types.map((t) => A.typeName(l.section, t)).join(", "))}.` : "There are no sample questions for this section yet."}</p>
      </article>
      <nav class="ucat-lesson-nav" aria-label="Lesson">
        ${prev ? `<a class="ucat-btn" href="${A.href("/app/learn/" + prev)}">‹ Previous lesson</a>` : `<span class="ucat-btn is-disabled" aria-disabled="true">‹ Previous lesson</span>`}
        <span class="ucat-lesson-mid"><button type="button" class="ucat-btn ${st === "complete" ? "" : "ucat-btn-primary"}" data-act="l-complete" data-on="${st === "complete" ? "" : 1}">${st === "complete" ? "Mark incomplete" : "Mark complete"}</button>
        ${hasQs ? `<a class="ucat-btn" href="${A.href("/app/practice", { section: l.section, types: types.join(","), mode: "tutor", len: "10" })}">Practise this skill</a>` : ""}</span>
        ${next ? `<a class="ucat-btn" href="${A.href("/app/learn/" + next)}">Next lesson ›</a>` : `<span class="ucat-btn is-disabled" aria-disabled="true">Next lesson ›</span>`}
      </nav></div>`;
    },
    after(root, ctx) {
      const f = root.querySelector("[data-kc]"); if (!f) return;
      f.addEventListener("submit", (e) => {
        e.preventDefault(); const l = LESSONS[ctx.params.lessonId], v = f.kc.value, out = f.querySelector(".ucat-kc-out");
        if (v === "") { out.innerHTML = `<p class="ucat-err">${ic("warn")} Choose an answer first.</p>`; return; }
        const ok = Number(v) === l.check.answer;
        out.innerHTML = `<p class="ucat-note ${ok ? "is-good" : "is-warn"}">${ok ? ic("check") + " Correct." : ic("x") + " Not quite. The answer is “" + esc(l.check.options[l.check.answer]) + "”."} ${esc(l.check.explanation)}</p>`;
      });
    },
    actions: {
      "l-complete": async (b, e, ctx) => { const on = !!b.dataset.on; await A.db.setLesson(ctx.params.lessonId, on ? "complete" : "in-progress"); UI.toast(on ? "Lesson marked complete." : "Lesson marked incomplete."); A.rerender(); },
    },
  };

  // ================================================================ planner
  const ACT = { practice: "Practice", mock: "Mock exam", lesson: "Lesson", review: "Notebook review", other: "Other" };
  function activityHref(t) {
    if (t.activity === "lesson" && t.lessonId && LESSONS[t.lessonId]) return A.href("/app/learn/" + t.lessonId);
    if (t.activity === "mock" && t.mockId) return A.href("/app/mocks/" + t.mockId);
    if (t.activity === "practice") return A.href("/app/practice", t.section ? { section: t.section } : null);
    if (t.activity === "review") return A.href("/app/notebook", { tab: "mistakes" });
    return null;
  }
  A.taskLink = (t) => { const h = activityHref(t); return h ? `<a class="ucat-btn ucat-btn-sm" href="${h}">Start<span class="ucat-sr"> ${esc(t.title)}</span></a>` : ""; };
  const mondayOf = (k) => { const d = U.parseDay(k); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return U.dayKey(d); };

  A.pages.planner = {
    title: "Planner",
    primary: () => `<button type="button" class="ucat-btn ucat-btn-primary" data-act="pl-add">${ic("plus")} Add task</button>`,
    async render(ctx) {
      const tasks = await A.db.tasks(); ctx.state.tasks = tasks;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date || "") ? ctx.query.date : U.today();
      const view = ctx.query.view === "list" ? "list" : "week";
      const mon = mondayOf(date), days = Array.from({ length: 7 }, (_, i) => U.addDays(mon, i)), today = U.today();
      const card = (t) => `<button type="button" class="ucat-task ${t.done ? "is-done" : ""} ${!t.done && t.date < today ? "is-overdue" : ""}" draggable="true" data-act="pl-open" data-id="${t.id}">
        <span class="ucat-task-title">${t.done ? ic("check") : ""}<span>${esc(t.title)}</span></span><span class="ucat-task-meta">${t.time ? esc(t.time) + " · " : ""}${t.minutes} min${t.section ? " · " + esc(A.section(t.section).short) : ""}${!t.done && t.date < today ? " · Overdue" : ""}</span></button>`;
      const head = `<div class="ucat-planner-head"><div class="ucat-row"><a class="ucat-btn ucat-btn-sm" href="${A.href("/app/planner", { date: U.addDays(mon, -7), view })}" aria-label="Previous week">‹</a><a class="ucat-btn ucat-btn-sm" href="${A.href("/app/planner", { date: today, view })}">Today</a><a class="ucat-btn ucat-btn-sm" href="${A.href("/app/planner", { date: U.addDays(mon, 7), view })}" aria-label="Next week">›</a>
          <h2 class="ucat-planner-range">${U.fmtDay(days[0], { day: "numeric", month: "short" })} – ${U.fmtDay(days[6], { day: "numeric", month: "short", year: "numeric" })}</h2></div>
        <div class="ucat-seg ucat-seg-sm" role="group" aria-label="View"><a href="${A.href("/app/planner", { date, view: "week" })}" class="${view === "week" ? "is-on" : ""}" aria-current="${view === "week" ? "page" : "false"}">Week</a><a href="${A.href("/app/planner", { date, view: "list" })}" class="${view === "list" ? "is-on" : ""}" aria-current="${view === "list" ? "page" : "false"}">List</a></div></div>`;
      if (view === "list") {
        const upcoming = tasks.filter((t) => t.date >= days[0] || (!t.done && t.date < today)).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
        return `<div class="ucat-page ucat-planner">${head}<section class="ucat-card">${upcoming.length ? `<ul class="ucat-plan-list">${upcoming.map((t) => `<li><span class="ucat-plan-date">${U.fmtDay(t.date)}</span>${card(t)}</li>`).join("")}</ul>` : UI.empty("No tasks from this week on", "Add a task to plan your study.", '<button type="button" class="ucat-btn ucat-btn-primary" data-act="pl-add">Add task</button>')}</section></div>`;
      }
      return `<div class="ucat-page ucat-planner">${head}
        <div class="ucat-week" role="list">${days.map((d) => { const list = tasks.filter((t) => t.date === d).sort((a, b) => (a.time || "").localeCompare(b.time || "")); return `<section class="ucat-day ${d === today ? "is-today" : ""}" data-day="${d}" role="listitem" aria-label="${esc(U.fmtDay(d, { weekday: "long", day: "numeric", month: "long" }))}">
          <h3>${esc(U.fmtDay(d, { weekday: "short" }))} <span>${U.parseDay(d).getDate()}</span>${d === today ? ' <span class="ucat-sr">(today)</span>' : ""}</h3>
          <div class="ucat-day-tasks">${list.map(card).join("")}</div><button type="button" class="ucat-linkbtn ucat-day-add" data-act="pl-add" data-date="${d}">${ic("plus")}<span class="ucat-sr">Add task on ${esc(U.fmtDay(d))}</span></button></section>`; }).join("")}</div>
        <p class="ucat-muted ucat-small">Tip: drag tasks between days.</p></div>`;
    },
    after(root, ctx) {
      root.querySelectorAll(".ucat-task[draggable]").forEach((t) => t.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", t.dataset.id); e.dataTransfer.effectAllowed = "move"; }));
      root.querySelectorAll(".ucat-day").forEach((d) => {
        d.addEventListener("dragover", (e) => { e.preventDefault(); d.classList.add("is-drop"); });
        d.addEventListener("dragleave", () => d.classList.remove("is-drop"));
        d.addEventListener("drop", async (e) => { e.preventDefault(); d.classList.remove("is-drop"); const id = e.dataTransfer.getData("text/plain"); moveTask(ctx, id, d.dataset.day); });
      });
    },
    actions: {
      "pl-add": (b) => taskForm(null, b.dataset.date),
      "pl-open": (b, e, ctx) => taskDetails(ctx.state.tasks.find((t) => t.id === b.dataset.id)),
    },
  };
  async function moveTask(ctx, id, day) {
    const t = ctx.state.tasks.find((x) => x.id === id); if (!t || t.date === day) return;
    const old = t.date; t.date = day;
    try { await A.db.saveTask(t); } catch (ex) { UI.toast("Couldn't move the task: " + ex.message); return; }
    A.rerender();
    UI.toast(`Moved to ${U.fmtDay(day)}.`, { undo: async () => { t.date = old; await A.db.saveTask(t); A.rerender(); UI.toast("Move undone."); } });
  }
  function taskDetails(t) {
    if (!t) return;
    const href = activityHref(t), today = U.today();
    UI.dialog(`<h2 id="ucatDlgTitle">${esc(t.title)}</h2>
      <dl class="ucat-dl"><dt>Date</dt><dd>${U.fmtDay(t.date, { weekday: "long", day: "numeric", month: "long" })}${t.time ? " at " + esc(t.time) : ""}${!t.done && t.date < today ? " " + UI.badge("Overdue", "bad") : ""}</dd><dt>Activity</dt><dd>${esc(ACT[t.activity])}${t.lessonId && LESSONS[t.lessonId] ? ": " + esc(LESSONS[t.lessonId].title) : ""}${t.mockId ? ": " + esc((A.mocks.find((m) => m.id === t.mockId) || {}).title || "") : ""}</dd>
        ${t.section ? `<dt>Section</dt><dd>${esc(A.section(t.section).name)}</dd>` : ""}<dt>Estimated</dt><dd>${t.minutes} min</dd><dt>Status</dt><dd>${t.done ? "Complete" : "Not done"}</dd>${t.notes ? `<dt>Notes</dt><dd>${esc(t.notes)}</dd>` : ""}</dl>
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn ucat-btn-ghost" data-dlg="delete">Delete</button><span class="ucat-spacer"></span><button type="button" class="ucat-btn" data-dlg="edit">Edit</button><button type="button" class="ucat-btn" data-dlg="toggle">${t.done ? "Mark incomplete" : "Mark complete"}</button>${href ? `<a class="ucat-btn ucat-btn-primary" href="${href}" data-dlg="start">Start activity</a>` : ""}</div>`,
    { onAction: async (a, b, d) => {
      if (a === "start") { d.close(); return; }
      if (a === "edit") { d.close(); taskForm(t); }
      if (a === "toggle") { t.done = !t.done; t.doneAt = t.done ? Date.now() : null; await A.db.saveTask(t); d.close(); UI.toast(t.done ? "Task completed." : "Task marked as not done."); A.rerender(); }
      if (a === "delete") { d.close(); const ok = await UI.confirm({ title: `Delete “${t.title}”?`, danger: true, confirm: "Delete task", body: "<p>This removes the task from your planner. Any practice or results linked to it are kept.</p>" }); if (ok) { await A.db.deleteTask(t.id); UI.toast("Task deleted."); A.rerender(); } }
    } });
  }
  function taskForm(t, date) {
    const isNew = !t;
    t = t ? U.clone(t) : { title: "", activity: "practice", section: "", date: date || U.today(), time: "", minutes: 30, notes: "", lessonId: "", mockId: "", done: false };
    const opt = (arr, v) => arr.map(([val, label]) => `<option value="${esc(val)}" ${String(v) === String(val) ? "selected" : ""}>${esc(label)}</option>`).join("");
    const d = UI.dialog(`<h2 id="ucatDlgTitle">${isNew ? "Add task" : "Edit task"}</h2><form class="ucat-form" novalidate>
      ${UI.field({ id: "tk-title", label: "Title", value: t.title, attrs: 'name="title" required data-autofocus maxlength="80"', required: true })}
      <div class="ucat-grid2"><div class="ucat-field"><label for="tk-act">Activity type</label><select id="tk-act" name="activity">${opt(Object.entries(ACT), t.activity)}</select></div>
        <div class="ucat-field"><label for="tk-sec">Section</label><select id="tk-sec" name="section">${opt([["", "None"]].concat(A.examConfig.sections.map((s) => [s.id, s.name])), t.section)}</select></div></div>
      <div class="ucat-grid2">${UI.field({ id: "tk-date", label: "Date", type: "date", value: t.date, attrs: 'name="date" required', required: true })}${UI.field({ id: "tk-time", label: "Time (optional)", type: "time", value: t.time, attrs: 'name="time"' })}</div>
      ${UI.field({ id: "tk-min", label: "Estimated minutes", type: "number", value: t.minutes, attrs: 'name="minutes" min="5" max="600" step="5" inputmode="numeric" required', required: true })}
      <div class="ucat-field" data-link="lesson"><label for="tk-lesson">Linked lesson (optional)</label><select id="tk-lesson" name="lessonId">${opt([["", "None"]].concat(allLessonIds().map((id) => [id, LESSONS[id].title])), t.lessonId)}</select></div>
      <div class="ucat-field" data-link="mock"><label for="tk-mock">Linked mock (optional)</label><select id="tk-mock" name="mockId">${opt([["", "None"]].concat(A.mocks.map((m) => [m.id, m.title])), t.mockId)}</select></div>
      <p class="ucat-help" data-link="practice">Practice tasks open the builder for the chosen section. Nothing starts until you press Start session.</p>
      ${UI.field({ id: "tk-notes", label: "Notes (optional)", type: "textarea", value: t.notes, attrs: 'name="notes" rows="3"' })}
      <div class="ucat-dlg-actions"><button type="button" class="ucat-btn" data-dlg="cancel">Cancel</button><button type="submit" class="ucat-btn ucat-btn-primary">${isNew ? "Add task" : "Save task"}</button></div></form>`,
    { dismissible: false, onAction: async (a, b, dlg) => {
      if (a !== "cancel") return;
      if (snap() !== initial) { const ok = await UI.confirm({ title: "Discard changes?", danger: true, confirm: "Discard changes", cancel: "Keep editing", body: "<p>Your edits to this task won't be saved.</p>" }); if (!ok) return; }
      dlg.close();
    } });
    const f = d.el.querySelector("form");
    const snap = () => JSON.stringify(Array.from(new FormData(f).entries()));
    const initial = snap();
    const sync = () => { const v = f.activity.value; f.querySelectorAll("[data-link]").forEach((x) => { x.hidden = x.dataset.link !== v; }); };
    f.activity.addEventListener("change", sync); sync();
    d.el.addEventListener("keydown", async (e) => { if (e.key === "Escape") { e.stopPropagation(); d.el.querySelector("[data-dlg=cancel]").click(); } });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = UI.formData(f); let bad = null;
      const err = (n, m) => { A.setFieldError(f, n, m); if (m && !bad) bad = n; };
      err("title", fd.title.trim() ? null : "Give the task a title.");
      err("date", /^\d{4}-\d{2}-\d{2}$/.test(fd.date) ? null : "Choose a date.");
      const mins = Number(fd.minutes);
      err("minutes", Number.isInteger(mins) && mins >= 5 && mins <= 600 ? null : "Enter whole minutes between 5 and 600.");
      if (bad) { f.querySelector(`[name=${bad}]`).focus(); return; }
      Object.assign(t, { title: fd.title.trim(), activity: fd.activity, section: fd.section, date: fd.date, time: fd.time, minutes: mins, notes: fd.notes, lessonId: fd.activity === "lesson" ? fd.lessonId : "", mockId: fd.activity === "mock" ? fd.mockId : "" });
      if (t.activity === "lesson" && t.lessonId && !t.section) t.section = LESSONS[t.lessonId].section;
      const btn = f.querySelector("[type=submit]"); A.busy(btn, true, "Saving…");
      try { await A.db.saveTask(t); d.close(); UI.toast(isNew ? "Task added." : "Task saved."); A.go("/app/planner", { date: t.date, view: A.current().ctx.query.view }); }
      catch (ex) { A.busy(btn, false); UI.toast("Couldn't save: " + ex.message); }
    });
  }
})(window);
