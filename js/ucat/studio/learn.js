/* UCAT Studio: lessons (original text content) and the study planner. */
(function (root) {
  "use strict";
  const A = root.UCATApp;
  const U = A.util, { esc, plural } = U;
  const UI = A.ui, ic = UI.icon;

  // ================================================================ lesson content (original)
  const MODULES = [
    { id: "gen", section: "gen", title: "UCAT basics", blurb: "Format, scoring and the tools you get on test day.", lessons: ["ucat-overview", "ucat-tools"] },
    { id: "vr", section: "vr", title: "Verbal Reasoning", blurb: "Find the evidence fast and judge only what the passage says.", lessons: ["vr-tfc", "vr-traps", "vr-keywords", "vr-comprehension", "vr-inference", "vr-timing"] },
    { id: "dm", section: "dm", title: "Decision Making", blurb: "Logic, diagrams, probability and arguments, one method at a time.", lessons: ["dm-syllogisms", "dm-puzzles", "dm-interpreting", "dm-venn", "dm-probability", "dm-arguments", "dm-triage"] },
    { id: "qr", section: "qr", title: "Quantitative Reasoning", blurb: "Read the data first, then do the least arithmetic that answers it.", lessons: ["qr-tables", "qr-charts", "qr-estimation", "qr-percent", "qr-rates", "qr-conversions", "qr-averages"] },
    { id: "sj", section: "sj", title: "Situational Judgement", blurb: "Judge responses the way a safe, honest professional would.", lessons: ["sj-values", "sj-appropriate", "sj-importance"] },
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
      title: "Logic puzzles", section: "dm", types: ["ordering"],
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
    "ucat-overview": {
      title: "How the UCAT works", section: "gen", types: [],
      body: [
        "Four subtests, in this order: Verbal Reasoning (44 questions, 22 min), Decision Making (35, 37 min), Quantitative Reasoning (36, 26 min) and Situational Judgement (69, 26 min). Each has its own short instruction screen and timer.",
        "The three thinking subtests are each scaled to 300–900. Situational Judgement is reported separately as a band. Abstract Reasoning no longer exists.",
        "There's no negative marking, so never leave a question blank. Guess, flag it, and come back if time allows.",
      ],
      example: { problem: "You reach the last minute of Quantitative Reasoning with 5 questions unseen.", steps: ["Open the navigator or review screen and jump to the unseen ones.", "Pick an answer for each (a quick estimate beats a blank).", "Use any remaining seconds on flagged questions."], answer: "Every question answered. A blank always scores zero; a guess sometimes scores." },
      check: { q: "Is a wrong answer worth less than a blank?", options: ["Yes, wrong answers lose marks", "No, both score zero", "Only in Decision Making"], answer: 1, explanation: "There's no negative marking in any subtest, so a guess can only help." },
    },
    "ucat-tools": {
      title: "Test tools and shortcuts", section: "gen", types: [],
      body: [
        "Every subtest has Flag, Navigator and a review screen. Learn the keyboard shortcuts: Alt+N next, Alt+P previous, Alt+F flag, Alt+V navigator.",
        "A basic calculator (no scientific functions) is available in Decision Making and Quantitative Reasoning only. Alt+C opens it.",
        "You'll get a laminated notebook and pen for working. The timer turns yellow at 5 minutes, and an expiry pop-up must be dismissed quickly or it eats into the next section.",
      ],
      example: { problem: "You want to move through Verbal Reasoning faster.", steps: ["Answer with the mouse.", "Press Alt+N instead of moving to the Next button.", "Press Alt+F on any question you'd like to revisit."], answer: "Shortcuts save a second or two per question: over a minute across a subtest." },
      check: { q: "Which subtests have the on-screen calculator?", options: ["All four", "Quantitative Reasoning only", "Decision Making and Quantitative Reasoning"], answer: 2, explanation: "Both Decision Making and Quantitative Reasoning include the basic calculator." },
    },
    "vr-traps": {
      title: "Trap words and extreme language", section: "vr", types: ["tf", "mc"],
      body: [
        "Statements that use absolutes (always, never, all, only, proves) are rarely True unless the passage is equally absolute.",
        "Watch for shifts in strength: “linked to” is not “causes”, “some experts” is not “experts”, “planned” is not “happened”.",
        "Opinions reported in the passage (“critics argue…”) are not facts. A statement treating them as fact is usually Can't tell.",
      ],
      example: { problem: "Passage: “Researchers found that cities with more parks report lower stress levels.” Statement: “Parks reduce stress.”", steps: ["The passage reports a link (correlation).", "The statement claims a cause.", "Nothing in the passage rules a cause in or out."], answer: "Can't tell. A link isn't proof of cause." },
      check: { q: "Passage: “Critics claim the bridge is unsafe.” Statement: “The bridge is unsafe.”", options: ["True", "False", "Can't tell"], answer: 2, explanation: "The passage reports a claim, not a fact, and doesn't confirm or deny it." },
    },
    "vr-inference": {
      title: "Inference and the author's view", section: "vr", types: ["mc"],
      body: [
        "“Most likely”, “suggests” or “best supported” questions ask for the option the passage backs most strongly, not one it states word for word.",
        "Rank options: stated > directly implied > plausible but unsupported. Pick the highest-ranked option, even if it feels modest.",
        "For the author's view, look for loaded words (unfortunately, rightly, merely) and what the conclusion of each paragraph argues.",
      ],
      example: { problem: "The passage praises a new scheme but says take-up “has so far been disappointing”. Which is the author most likely to agree with?", steps: ["Scan for evaluative words: “praises” and “disappointing”.", "Look for an option that holds both: a good idea that's not yet working.", "Reject options that are only positive or only negative."], answer: "The option saying the scheme has merit but needs better uptake." },
      check: { q: "Which option type is safest in a “best supported” question?", options: ["A bold claim that matches your knowledge", "A modest claim the passage directly implies", "The longest option"], answer: 1, explanation: "Modest, text-backed options beat bold ones the passage doesn't support." },
    },
    "vr-keywords": {
      title: "Keyword scanning", section: "vr", types: ["tf", "mc"],
      body: [
        "Pick a rare keyword from the question: a name, number, date or unusual term. These are much quicker to find than common words.",
        "Scan the passage for that word (or a synonym), then read one sentence either side. That's usually where the answer lives.",
        "If the keyword appears more than once, check each spot before answering; the second mention often adds a qualifier.",
      ],
      example: { problem: "Statement: “The 1998 survey covered only rural schools.”", steps: ["Keyword: “1998” is rarer than “survey” or “schools”.", "Find 1998 in paragraph 3.", "Read around it: “…urban and rural schools alike.”"], answer: "False. The passage says it covered urban and rural schools." },
      check: { q: "Which is the best keyword in “Dr Okafor's trial reduced hospital stays”?", options: ["reduced", "Okafor", "hospital"], answer: 1, explanation: "A name is unique and quick to spot; “hospital” may appear many times." },
    },
    "dm-interpreting": {
      title: "Interpreting information", section: "dm", types: ["table"],
      body: [
        "These give a table, chart or short text and five statements (or one question). Treat it like Verbal Reasoning with numbers: only what's given counts.",
        "Check each statement against the exact figures. Watch totals vs. percentages and “more than” vs. “at least”.",
        "Yes/No sets score 2 marks if all five are right and 1 mark if four are, so don't rush the last statement.",
      ],
      example: { problem: "A table shows 40 of 120 clinic patients were under 18. Statement: “A third of patients were children.”", steps: ["40 ÷ 120 = 1/3.", "Check the definition: under 18 matches “children”."], answer: "Yes, it follows." },
      check: { q: "In a five-statement question you're sure of four. Is it worth checking the fifth?", options: ["No, four is enough", "Yes, all five right earns 2 marks instead of 1", "Only if time is up"], answer: 1, explanation: "Getting the fifth right doubles the marks for that question." },
    },
    "dm-triage": {
      title: "Triage: what to answer first", section: "dm", types: ["syllogism", "ordering", "venn", "probability", "table", "argument"],
      body: [
        "Decision Making gives just over a minute per question, but types differ a lot in time. Strong arguments and simple probability are fast; long logic puzzles are slow.",
        "If a puzzle needs more than about 90 seconds, guess, flag it and move on. Come back at the end.",
        "Use the notebook for grids and Venn sketches. Drawing is faster than holding it all in your head.",
      ],
      example: { problem: "Question 12 is a six-person seating puzzle with seven clues.", steps: ["Glance at the options: can one or two be ruled out with a single clue?", "If not, pick the likeliest, flag it and move on.", "Return in the last few minutes."], answer: "Banking quick marks first beats getting stuck on one slow puzzle." },
      check: { q: "A logic puzzle has taken two minutes and you're not close. Best move?", options: ["Keep going, you've invested time", "Guess, flag and move on", "Leave it blank"], answer: 1, explanation: "Time already spent is gone; protect the time for questions you can answer." },
    },
    "qr-charts": {
      title: "Graphs and charts", section: "qr", types: [],
      body: [
        "Read the axis titles, units and scale before anything else. A y-axis that doesn't start at zero exaggerates differences.",
        "For stacked bars and pie charts, check whether values are counts or percentages of a total.",
        "Read values off the chart carefully, then use options to judge how precise you need to be.",
      ],
      example: { problem: "A bar chart shows visits in thousands. One bar reads 2.4. A question asks how many visits.", steps: ["Spot the unit: thousands.", "2.4 × 1,000 = 2,400."], answer: "2,400 visits. Picking 2.4 is the trap." },
      check: { q: "A pie chart says 25% of 360 patients had a follow-up. How many?", options: ["25", "90", "135"], answer: 1, explanation: "25% of 360 = 90." },
    },
    "qr-estimation": {
      title: "Estimation and calculator speed", section: "qr", types: [],
      body: [
        "Round to friendly numbers and estimate before calculating. If only one option is near your estimate, you're done.",
        "Use the calculator for multi-step or awkward numbers, but don't use it for 10%, halving or doubling.",
        "Use the calculator's memory or your notebook for intermediate values so you never retype them.",
      ],
      example: { problem: "Cost of 19 items at $4.95. Options: $74.05, $94.05, $99.00, $104.50.", steps: ["Round: 20 × $5 = $100.", "The true answer is a bit less than $100.", "$94.05 is the only close option below $99."], answer: "$94.05 (19 × 4.95), found without a calculator." },
      check: { q: "What's 15% of 240, fastest?", options: ["Calculator: 240 × 0.15", "10% is 24, 5% is 12, total 36", "Divide 240 by 15"], answer: 1, explanation: "Splitting into 10% + 5% is quicker than typing it in." },
    },
    "qr-conversions": {
      title: "Unit conversions and multi-step problems", section: "qr", types: ["currency", "room"],
      body: [
        "Write the units next to every number. Convert everything to the units the answer needs before combining.",
        "Area scales with the square of length, volume with the cube: 1 m² = 10,000 cm², 1 m³ = 1,000 L.",
        "For currency, check which way the rate goes (1 A = x B) and whether a fee is added before or after converting.",
      ],
      example: { problem: "A room is 4 m × 3 m. Flooring costs $25 per m² plus 10% for wastage.", steps: ["Area: 4 × 3 = 12 m².", "Add wastage: 12 × 1.1 = 13.2 m².", "Cost: 13.2 × $25 = $330."], answer: "$330. Forgetting the wastage gives $300." },
      check: { q: "How many cm² in 2 m²?", options: ["200", "2,000", "20,000"], answer: 2, explanation: "1 m² = 100 × 100 = 10,000 cm², so 2 m² = 20,000 cm²." },
    },
    "qr-averages": {
      title: "Averages, ratios and weighting", section: "qr", types: ["exam", "sales"],
      body: [
        "Mean = total ÷ count. If you know a mean and a count, the total is mean × count. That's the key to most average questions.",
        "Weighted averages multiply each value by its weight before dividing by the total weight. Don't just average the averages.",
        "Ratios: add the parts to get the total. 3:2 means 3 of every 5.",
      ],
      example: { problem: "Coursework (40%) scores 70 and the exam (60%) scores 80. Final mark?", steps: ["0.4 × 70 = 28.", "0.6 × 80 = 48.", "28 + 48 = 76."], answer: "76. A simple average would wrongly give 75." },
      check: { q: "Staff to patients is 2:7 with 63 patients. How many staff?", options: ["14", "18", "21"], answer: 1, explanation: "63 ÷ 7 = 9 per part; 2 × 9 = 18 staff." },
    },
    "sj-appropriate": {
      title: "Rating appropriateness", section: "sj", types: ["appropriateness"],
      body: [
        "Rate each response on its own, not against the others. Several responses can all be appropriate, or all inappropriate.",
        "Very appropriate: addresses the issue promptly, safely and within your role. Inappropriate: ignores risk, is dishonest, or oversteps your responsibilities.",
        "Partial credit is given for answers close to the correct one, so a near-miss still earns something.",
      ],
      example: { problem: "On placement you notice a doctor hasn't washed their hands before seeing a patient. Response: mention it politely to the doctor at the time.", steps: ["Patient safety is at risk right now.", "Raising it directly and respectfully is proportionate.", "It doesn't overstep: anyone can flag hand hygiene."], answer: "Very appropriate." },
      check: { q: "A response is well-intentioned but involves doing a task you aren't trained for. Rating?", options: ["Very appropriate", "Inappropriate", "Doesn't matter"], answer: 1, explanation: "Acting outside your competence puts others at risk, however good the intention." },
    },
    "sj-importance": {
      title: "Rating importance", section: "sj", types: ["importance"],
      body: [
        "Importance questions ask how much a factor should weigh in your decision, not whether it's true or nice to have.",
        "Very important: patient safety, honesty, confidentiality, and your duty to raise concerns. Of minor or no importance: personal convenience, avoiding embarrassment, what others might think of you.",
        "Ask: would ignoring this factor risk harm or break a professional duty? If yes, it's important.",
      ],
      example: { problem: "Deciding whether to report a colleague who is repeatedly late to handover. Factor: the colleague is your friend.", steps: ["Lateness at handover can affect patient care.", "Friendship doesn't change your duty.", "It may affect how you raise it, not whether."], answer: "Of minor importance." },
      check: { q: "How important is “the risk to patient safety” when deciding whether to speak up?", options: ["Not important", "Fairly important", "Very important"], answer: 2, explanation: "Patient safety is always a top-priority factor." },
    },
    "sj-values": {
      title: "Professional values the SJT rewards", section: "sj", types: ["appropriateness", "importance"],
      body: [
        "The SJT looks at integrity, perspective-taking, teamwork, resilience and adaptability, in scenarios set in clinical or training settings.",
        "Good answers are honest, put patients first, respect colleagues, keep confidences, and escalate concerns through the right person.",
        "Avoid extremes: ignoring a problem and jumping straight to formal complaints are both usually worse than a proportionate first step.",
      ],
      example: { problem: "A fellow student keeps missing group work deadlines. Options range from doing nothing to reporting them to the dean.", steps: ["Start proportionately: talk to them privately and ask if anything is wrong.", "If it continues, involve the tutor.", "Reporting first or ignoring it are both less appropriate."], answer: "Private conversation first, then escalate if needed." },
      check: { q: "Which response is usually best as a first step?", options: ["Ignore it", "A private, supportive conversation", "A formal complaint"], answer: 1, explanation: "Proportionate, direct action respects the person and still deals with the problem." },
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
        const doneN = mod.lessons.filter((id) => (prog[id] || {}).status === "complete").length;
        return `<div class="ucat-page ucat-narrow"><a class="ucat-back" href="${A.href("/app/learn")}">${ic("collapse")} All modules</a>
          <header class="ucat-mod-head"><h2>${esc(mod.title)}</h2><p>${esc(mod.blurb)}</p>
            <div class="ucat-mod-foot"><span class="ucat-meter" aria-label="${doneN} of ${mod.lessons.length} complete"><span style="width:${U.pct(doneN, mod.lessons.length)}%"></span></span><span class="ucat-mod-count">${doneN}/${mod.lessons.length} done</span></div></header>
          <ol class="ucat-lesson-rows">${mod.lessons.map((id, k) => { const st = (prog[id] || {}).status || "not-started"; const L = LESSONS[id];
            return `<li><a class="ucat-lesson-row is-${st}" href="${A.href("/app/learn/" + id)}"><span class="ucat-lesson-num" aria-hidden="true">${st === "complete" ? ic("check") : k + 1}</span>
              <span class="ucat-lesson-txt"><strong>${esc(L.title)}</strong><small>${esc(L.body[0].split(/(?<=\.)\s/)[0])}</small></span>
              <span class="ucat-lesson-st">${st === "complete" ? "Done" : st === "in-progress" ? "In progress" : ""}</span>${ic("chevron")}</a></li>`; }).join("")}</ol></div>`;
      }
      return `<div class="ucat-page">
        <div class="ucat-tabs" role="tablist" aria-label="Section"><a role="tab" href="${A.href("/app/learn")}" aria-selected="${!tab}" class="${!tab ? "is-on" : ""}">All</a>${A.examConfig.sections.map((s) => `<a role="tab" href="${A.href("/app/learn", { section: s.id })}" aria-selected="${tab === s.id}" class="${tab === s.id ? "is-on" : ""}">${esc(s.short)}</a>`).join("")}</div>
        ${next ? `<section class="ucat-card ucat-continue-card"><div><p class="ucat-eyebrow">Continue</p><h2>${esc(LESSONS[next].title)}</h2><p class="ucat-muted">${esc(moduleOf(next).title)}</p></div><a class="ucat-btn ucat-btn-primary" href="${A.href("/app/learn/" + next)}">${(prog[next] || {}).status === "in-progress" ? "Continue" : "Start lesson"}</a></section>` : ""}
        <div class="ucat-mod-grid">${MODULES.filter((m) => !tab || m.section === tab).map((m) => { const done = m.lessons.filter((id) => (prog[id] || {}).status === "complete").length; const sec = A.section(m.section); return `<a class="ucat-card ucat-mod" href="${A.href("/app/learn", { module: m.id })}">
          <div class="ucat-mod-top"><span class="ucat-mod-ico">${ic(sec ? m.section : "info")}</span><span class="ucat-mod-tag">${esc(sec ? sec.short : "START")}</span></div>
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
        <p class="ucat-eyebrow">${esc(A.section(l.section) ? A.section(l.section).name : "UCAT basics")} · ${st === "complete" ? "Complete" : "In progress"}</p>
        ${l.body.map((p) => `<p>${esc(p)}</p>`).join("")}
        <h2>Worked example</h2><div class="ucat-example"><p><strong>Problem.</strong> ${esc(l.example.problem)}</p><ol>${l.example.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><p><strong>Answer.</strong> ${esc(l.example.answer)}</p></div>
        <h2>Quick check</h2><form class="ucat-kc" data-kc><fieldset class="ucat-kc-set"><legend>${esc(l.check.q)}</legend>${l.check.options.map((o, k) => `<label class="ucat-check"><input type="radio" name="kc" value="${k}"> ${esc(o)}</label>`).join("")}</fieldset>
          <button type="submit" class="ucat-btn ucat-btn-sm">Check</button><div class="ucat-kc-out" role="status" aria-live="polite"></div></form>
        ${A.section(l.section) ? `<h2>Related practice</h2><p>${hasQs ? `Try a short tutor session on ${esc(types.map((t) => A.typeName(l.section, t)).join(", "))}.` : "There are no sample questions for this section yet."}</p>` : ""}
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
      if (t.activity === "lesson" && t.lessonId && !t.section && A.section(LESSONS[t.lessonId].section)) t.section = LESSONS[t.lessonId].section;
      const btn = f.querySelector("[type=submit]"); A.busy(btn, true, "Saving…");
      try { await A.db.saveTask(t); d.close(); UI.toast(isNew ? "Task added." : "Task saved."); A.go("/app/planner", { date: t.date, view: A.current().ctx.query.view }); }
      catch (ex) { A.busy(btn, false); UI.toast("Couldn't save: " + ex.message); }
    });
  }
})(window);
