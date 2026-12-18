/* UCAT Quantitative Reasoning question generators.
 *
 * Every question here is ORIGINAL: each template is a hand-written scenario
 * whose numbers are randomised, so answers are computed (never typed by hand)
 * and there are effectively unlimited variations. Nothing is copied or
 * paraphrased from the official UCAT practice material or commercial banks.
 *
 * Shape (matches the real QR subtest): a "set" is one data stimulus (table or
 * short passage) followed by 4 questions, each with 5 options (A–E).
 *
 *   set      = { id, templateId, title, stimulusHtml, questions: [q, q, q, q] }
 *   question = { prompt, options: [5 strings], answer: index 0–4, explanation }
 *
 * Works in the browser (window.UCAT_QR) and in Node (module.exports) so
 * scripts/check-qr.mjs can fuzz-test every template.
 */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------- helpers
  let rand = Math.random;
  function ri(a, b) { return a + Math.floor(rand() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function round(x, dp) { const f = Math.pow(10, dp || 0); return Math.round(x * f) / f; }
  function num(x, dp) {
    const s = Number(x).toLocaleString("en-AU", { minimumFractionDigits: dp || 0, maximumFractionDigits: dp || 0 });
    return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s.replace(/^-/, "\u2212"); // typographic minus, no "-0"
  }
  const money = (x) => (x < 0 ? "\u2212$" + num(-x, 2) : "$" + num(x, 2));
  const money0 = (x) => "$" + num(x, 0);
  const pct = (dp) => (x) => num(x, dp) + "%";
  const fixed = (dp, unit) => (x) => num(x, dp) + (unit || "");
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function hhmm(totalMin) {
    const m = ((Math.round(totalMin) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  }
  function table(headers, rows, caption) {
    let h = '<table class="ucat-table">';
    if (caption) h += "<caption>" + esc(caption) + "</caption>";
    h += "<thead><tr>" + headers.map((x) => "<th>" + esc(x) + "</th>").join("") + "</tr></thead><tbody>";
    rows.forEach((r) => { h += "<tr>" + r.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>"; });
    return h + "</tbody></table>";
  }

  /* Build a 5-option numeric MCQ. `wrong` are plausible-mistake values; any
   * that collide with the correct answer (after formatting) are dropped and
   * the list is topped up with nearby values. `opts.integer` makes the top-up
   * values whole numbers; `opts.min` floors them. */
  function mcq(correct, wrong, fmt, explanation, prompt, opts) {
    opts = opts || {};
    const min = opts.min == null ? 0 : opts.min;
    const shown = new Set([fmt(correct)]);
    const out = [];
    function tryAdd(v) {
      if (out.length >= 4 || !isFinite(v) || v < min) return;
      const s = fmt(v);
      if (shown.has(s)) return;
      shown.add(s); out.push(s);
    }
    wrong.forEach(tryAdd);
    const steps = opts.integer
      ? [1, -1, 2, -2, 3, -3, 5, -5, 10, -10]
      : [0.1, -0.1, 0.2, -0.2, 0.05, -0.05, 0.3, -0.3, 0.5, -0.5];
    for (let i = 0; out.length < 4 && i < steps.length; i++) {
      tryAdd(opts.integer ? correct + steps[i] * Math.max(1, Math.round(Math.abs(correct) * 0.02)) : correct * (1 + steps[i]));
    }
    for (let k = 1; out.length < 4 && k < 50; k++) tryAdd(correct + k);
    const options = shuffle([fmt(correct)].concat(out));
    return { prompt, options, answer: options.indexOf(fmt(correct)), explanation };
  }
  function mcqText(correct, wrong, explanation, prompt) {
    const options = shuffle([correct].concat(wrong.slice(0, 4)));
    return { prompt, options, answer: options.indexOf(correct), explanation };
  }

  // ---------------------------------------------------------------- templates
  const T = [];

  // 1. Mobile phone plans ---------------------------------------------------
  T.push({
    id: "phone-plans", topic: "Costs and tariffs",
    make() {
      const fA = ri(15, 25), pA = pick([10, 12, 15, 20, 25]), mA = pick([100, 150, 200]);
      const k = pick([40, 50, 60, 80, 100]);
      const fB = fA + (k * pA) / 100;
      const mB = mA + k + pick([100, 150, 200]);
      const pB = pick([8, 10, 12]);
      const fC = fB + ri(10, 20), pC = pick([5, 6, 8]);
      const plans = [["Lite", fA, mA, pA, pick([5, 8, 10])], ["Plus", fB, mB, pB, pick([20, 25, 30])], ["Max", fC, "Unlimited", pC, pick([60, 80, 100])]];
      const stim = "<p>A phone company offers three monthly plans. Calls beyond the included minutes are charged per minute.</p>" +
        table(["Plan", "Monthly fee", "Included minutes", "Extra minutes (cents/min)", "Data (GB)"],
          plans.map((p) => [p[0], money(p[1]), String(p[2]), String(p[3]), String(p[4])]));
      const qs = [];
      // Q1 bill on Lite
      const U = mA + ri(3, 12) * 10;
      const bill = fA + ((U - mA) * pA) / 100;
      qs.push(mcq(bill, [fA + (U * pA) / 100, ((U - mA) * pA) / 100, fA + (U - mA) * pA / 10, fA + ((U - mA) * pB) / 100], money,
        `Extra minutes = ${U} − ${mA} = ${U - mA}. Cost = ${U - mA} × ${pA}c = ${money(((U - mA) * pA) / 100)}. Bill = ${money(fA)} + ${money(((U - mA) * pA) / 100)} = ${money(bill)}.`,
        `A customer on the Lite plan uses ${U} minutes of calls in one month. What is their bill for that month?`));
      // Q2 yearly difference
      const diff = (fC - fA) * 12;
      qs.push(mcq(diff, [fC - fA, (fC - fA) * 10, (fC + fA) * 12, (fC - fB) * 12], money,
        `Monthly difference = ${money(fC)} − ${money(fA)} = ${money(fC - fA)}. Over a year: × 12 = ${money(diff)}.`,
        "A customer never goes over their included minutes. Over 12 months, how much more would they pay on Max than on Lite?"));
      // Q3 price rise
      const r = pick([4, 5, 6, 8, 12, 15]);
      const nf = fB * (1 + r / 100);
      qs.push(mcq(nf, [fB * (r / 100), fB * (1 - r / 100), fB + r, fB / (1 - r / 100)], money,
        `New fee = ${money(fB)} × 1.${String(r).padStart(2, "0")} = ${money(nf)}.`,
        `The Plus monthly fee rises by ${r}%. What is the new monthly fee?`));
      // Q4 break-even
      const be = mA + k;
      qs.push(mcq(be, [k, mA + k * 2, mA - k + 100, be + 20], fixed(0, " minutes"),
        `Plus costs ${money(fB - fA)} more per month than Lite. On Lite, that buys ${money(fB - fA)} ÷ ${pA}c = ${k} extra minutes. So the plans cost the same at ${mA} + ${k} = ${be} minutes (still within Plus's ${mB} included minutes).`,
        "At how many minutes of calls in a month would the Lite and Plus plans cost exactly the same?", { integer: true }));
      return { title: "Phone plans", stimulusHtml: stim, questions: qs };
    }
  });

  // 2. Currency exchange ----------------------------------------------------
  T.push({
    id: "currency", topic: "Conversions",
    make() {
      const eur = pick([0.58, 0.6, 0.61, 0.62, 0.64]), usd = pick([0.64, 0.65, 0.66, 0.68]), gbp = pick([0.5, 0.51, 0.52, 0.54]);
      const jpy = ri(92, 104), nzd = pick([1.08, 1.09, 1.1, 1.12]);
      const c = pick([1.5, 2, 2.5, 3]);
      const stim = `<p>A currency exchange kiosk at an Australian airport displays the rates below. A commission of ${c}% is deducted from the Australian dollar amount on every transaction before it is converted.</p>` +
        table(["Currency", "Units per 1 AUD"], [["Euro (EUR)", eur.toFixed(2)], ["US dollar (USD)", usd.toFixed(2)], ["British pound (GBP)", gbp.toFixed(2)], ["Japanese yen (JPY)", String(jpy)], ["NZ dollar (NZD)", nzd.toFixed(2)]]);
      const qs = [];
      const X = pick([400, 500, 600, 750, 800, 1200]);
      const e1 = X * (1 - c / 100) * eur;
      qs.push(mcq(e1, [X * eur, X * (1 + c / 100) * eur, X * eur - c, X * (1 - c / 100) / eur], fixed(2, " EUR"),
        `After commission: ${money(X)} × (1 − ${c / 100}) = ${money(X * (1 - c / 100))}. × ${eur} = ${num(e1, 2)} EUR.`,
        `How many euros would a traveller receive for ${money0(X)} AUD?`));
      const Y = pick([150, 200, 250, 300, 450]);
      const a2 = Y / usd;
      qs.push(mcq(a2, [Y * usd, Y / usd * (1 - c / 100), Y * (1 + usd), Y / eur], money,
        `AUD = USD ÷ rate = ${Y} ÷ ${usd} = ${money(a2)}.`,
        `Ignoring commission, how many Australian dollars are ${Y} US dollars worth?`));
      const cross = jpy / eur;
      qs.push(mcq(cross, [eur / jpy * 100, jpy * eur, jpy - eur, jpy / usd], fixed(1, " JPY"),
        `1 AUD = ${eur} EUR = ${jpy} JPY, so 1 EUR = ${jpy} ÷ ${eur} = ${num(cross, 1)} JPY.`,
        "Using these rates, approximately how many yen is 1 euro worth?"));
      const X4 = pick([1000, 1500, 2000]), S = pick([600, 800, 900, 1000]);
      const nzRecv = X4 * (1 - c / 100) * nzd;
      const back = ((nzRecv - S) / nzd) * (1 - c / 100);
      qs.push(mcq(back, [(nzRecv - S) / nzd, X4 - S / nzd, (X4 - S) * (1 - c / 100), (nzRecv - S) * nzd * (1 - c / 100)], money,
        `Receives ${money(X4)} × ${1 - c / 100} × ${nzd} = ${num(nzRecv, 2)} NZD. Left after spending: ${num(nzRecv - S, 2)} NZD = ${money((nzRecv - S) / nzd)} AUD before commission. After ${c}% commission: ${money(back)}.`,
        `A traveller changes ${money0(X4)} AUD into NZ dollars, spends ${S} NZD, then changes the remainder back to AUD at the same kiosk. How many AUD do they get back?`));
      return { title: "Currency exchange", stimulusHtml: stim, questions: qs };
    }
  });

  // 3. Train timetable ------------------------------------------------------
  T.push({
    id: "train", topic: "Speed, distance, time",
    make() {
      // Distinct segment speeds so "fastest" is unambiguous.
      const speeds = shuffle([60, 72, 90, 96, 120]).slice(0, 3);
      const mins = [pick([20, 25, 30, 40]), pick([15, 20, 25, 30]), pick([30, 35, 40, 45])];
      const dists = mins.map((m, i) => (speeds[i] * m) / 60);
      const stop = 2;
      const dep = ri(6, 8) * 60 + pick([0, 10, 15, 20, 30, 45]);
      const names = ["Ashford", "Bellmont", "Carrow", "Dunmore"];
      let t = dep, cum = 0;
      const rows = [[names[0], "0", "—", hhmm(dep)]];
      const arr = [];
      for (let i = 0; i < 3; i++) {
        t += mins[i]; cum += dists[i]; arr.push(t);
        rows.push([names[i + 1], num(cum, 0), hhmm(t), i < 2 ? hhmm(t + stop) : "—"]);
        if (i < 2) t += stop;
      }
      const total = cum, totalMin = arr[2] - dep;
      const stim = "<p>The timetable below is for a regional train service. The train waits 2 minutes at each intermediate station.</p>" +
        table(["Station", "Distance from Ashford (km)", "Arrives", "Departs"], rows);
      const qs = [];
      const avg = total / (totalMin / 60);
      const noStops = total / ((totalMin - 2 * stop) / 60);
      qs.push(mcq(avg, [noStops, total / totalMin, (speeds[0] + speeds[1] + speeds[2]) / 3, total / (totalMin / 100)], fixed(1, " km/h"),
        `Journey time ${hhmm(dep)} → ${hhmm(arr[2])} = ${totalMin} min (including stops). Average speed = ${num(total, 0)} km ÷ ${num(totalMin / 60, 3)} h = ${num(avg, 1)} km/h.`,
        "What is the average speed of the train for the whole journey from Ashford to Dunmore, including time spent at stations?"));
      const seg = ["Ashford–Bellmont", "Bellmont–Carrow", "Carrow–Dunmore"];
      const fastIdx = speeds.indexOf(Math.max.apply(null, speeds));
      qs.push(mcqText(seg[fastIdx], seg.filter((_, i) => i !== fastIdx).concat(["All three are equal", "Cannot be determined"]).slice(0, 4),
        `Speeds: ${seg.map((s, i) => `${s} ${num(dists[i], 0)} km in ${mins[i]} min = ${speeds[i]} km/h`).join("; ")}. Fastest: ${seg[fastIdx]}.`,
        "Between which two consecutive stations is the train's average speed highest?"));
      const delay = pick([10, 15, 20]), cut = pick([20, 40]);
      const newArr = arr[2] + delay - (mins[2] * cut) / 100;
      qs.push(mcq(newArr, [arr[2] + delay, arr[2] + delay + (mins[2] * cut) / 100, arr[2] - (mins[2] * cut) / 100, newArr + 2], hhmm,
        `Late by ${delay} min, then Carrow–Dunmore takes ${cut}% less: ${mins[2]} × ${cut / 100} = ${(mins[2] * cut) / 100} min saved. Arrival = ${hhmm(arr[2])} + ${delay} − ${(mins[2] * cut) / 100} = ${hhmm(newArr)}.`,
        `One day the train leaves Ashford ${delay} minutes late. The Carrow–Dunmore section then takes ${cut}% less time than usual; everything else runs to the normal durations. At what time does it arrive at Dunmore?`, { integer: true, min: -1e9 }));
      const share = (dists[1] / total) * 100;
      qs.push(mcq(share, [(dists[1] / (dists[0] + dists[1])) * 100, (mins[1] / totalMin) * 100, 100 / 3, (dists[2] / total) * 100], pct(1),
        `Bellmont–Carrow = ${num(dists[1], 0)} km of ${num(total, 0)} km = ${num(share, 1)}%.`,
        "What percentage of the total route distance lies between Bellmont and Carrow?"));
      return { title: "Train timetable", stimulusHtml: stim, questions: qs };
    }
  });

  // 4. Paediatric dosing ----------------------------------------------------
  T.push({
    id: "dosing", topic: "Rates and ratios",
    make() {
      const dose = pick([15, 20, 30, 40]);               // mg/kg/day
      const n = pick([2, 3, 4]);                          // doses per day
      const conc = pick([120, 125, 200, 250]);            // mg per 5 mL
      const maxDaily = pick([1000, 1200, 1500]);
      const w = ri(10, 26);
      const V = pick([100, 150, 200]);
      const drug = pick(["Medication X", "Suspension Q", "Antibiotic R"]);
      const stim = `<p>A ward guideline for <strong>${drug}</strong> oral suspension in children:</p>` +
        table(["Item", "Value"], [["Daily dose", `${dose} mg per kg of body weight per day`], ["Doses per day", `${n}, equally divided`], ["Concentration", `${conc} mg per 5 mL`], ["Maximum daily dose", `${num(maxDaily)} mg (any weight)`], ["Bottle size", `${V} mL`]]);
      const qs = [];
      const daily = Math.min(dose * w, maxDaily), single = daily / n;
      qs.push(mcq(single, [dose * w, dose * w * n, dose / n, (dose * w) / (n + 1)], fixed(1, " mg"),
        `Daily = ${dose} × ${w} = ${num(dose * w)} mg${dose * w > maxDaily ? `, capped at ${maxDaily} mg` : ""}. Per dose = ${num(daily)} ÷ ${n} = ${num(single, 1)} mg.`,
        `A child weighs ${w} kg. How much ${drug} should each single dose contain?`));
      const ml = single / (conc / 5);
      qs.push(mcq(ml, [single / conc, (single * conc) / 5, single / (conc / 5) * n, (single / conc) * 10], fixed(1, " mL"),
        `${conc} mg per 5 mL = ${conc / 5} mg/mL. Volume = ${num(single, 1)} ÷ ${conc / 5} = ${num(ml, 1)} mL.`,
        "What volume of suspension is that single dose?"));
      const days = Math.floor(V / (ml * n));
      qs.push(mcq(days, [Math.ceil(V / (ml * n)) === days ? days + 1 : Math.ceil(V / (ml * n)), Math.floor(V / ml), days - 1, days * 2], fixed(0, " days"),
        `Daily volume = ${num(ml, 1)} × ${n} = ${num(ml * n, 1)} mL. ${V} ÷ ${num(ml * n, 1)} = ${num(V / (ml * n), 2)}, so ${days} full days.`,
        "How many full days of treatment does one bottle provide for this child?", { integer: true }));
      const heavy = maxDaily / dose;
      qs.push(mcq(heavy, [maxDaily / dose / n, maxDaily / n, (maxDaily * n) / dose, heavy + 10], fixed(1, " kg"),
        `The weight-based dose reaches the cap when ${dose} × weight = ${maxDaily}, so weight = ${num(heavy, 1)} kg.`,
        "Above what body weight does the maximum daily dose, rather than the weight-based dose, apply?"));
      return { title: "Medication dosing", stimulusHtml: stim, questions: qs };
    }
  });

  // 5. Quarterly sales ------------------------------------------------------
  T.push({
    id: "sales", topic: "Percentages and averages",
    make() {
      const products = ["Saline kits", "Bandage packs", "Thermometers"];
      const data = products.map(() => [0, 1, 2, 3].map(() => ri(12, 60) * 10));
      const stim = "<p>Quarterly sales (units) for a medical supplies wholesaler last year:</p>" +
        table(["Product", "Q1", "Q2", "Q3", "Q4"], products.map((p, i) => [p].concat(data[i].map((v) => num(v)))));
      const qs = [];
      const i1 = ri(0, 2), a = data[i1][0], b = data[i1][3];
      const ch = ((b - a) / a) * 100;
      qs.push(mcq(ch, [((b - a) / b) * 100, b - a, (b / a) * 100, -ch], (x) => (x > 0 ? "+" : "") + num(x, 1) + "%",
        `Change = (${b} − ${a}) ÷ ${a} × 100 = ${num(ch, 1)}%.`,
        `What was the percentage change in sales of ${products[i1].toLowerCase()} from Q1 to Q4?`, { min: -1e9 }));
      const i2 = (i1 + 1) % 3, q3tot = data[0][2] + data[1][2] + data[2][2];
      const share = (data[i2][2] / q3tot) * 100;
      const yr = data[i2].reduce((s, v) => s + v, 0);
      qs.push(mcq(share, [(data[i2][2] / yr) * 100, 100 / 3, (data[i2][2] / (q3tot - data[i2][2])) * 100, (data[(i2 + 1) % 3][2] / q3tot) * 100], pct(1),
        `Q3 total = ${num(q3tot)}. ${products[i2]} = ${num(data[i2][2])} ÷ ${num(q3tot)} = ${num(share, 1)}%.`,
        `What percentage of all units sold in Q3 were ${products[i2].toLowerCase()}?`));
      const i3 = (i1 + 2) % 3, mean = data[i3].reduce((s, v) => s + v, 0) / 4;
      const sorted = data[i3].slice().sort((x, y) => x - y);
      qs.push(mcq(mean, [(sorted[1] + sorted[2]) / 2, data[i3].reduce((s, v) => s + v, 0) / 3, (sorted[0] + sorted[3]) / 2, mean * 1.1], fixed(1, " units"),
        `(${data[i3].join(" + ")}) ÷ 4 = ${num(mean, 1)}.`,
        `What was the mean quarterly number of ${products[i3].toLowerCase()} sold?`));
      const r = pick([5, 8, 10, 12, 15]);
      const q4tot = data[0][3] + data[1][3] + data[2][3];
      const nxt = q4tot * (1 - r / 100);
      qs.push(mcq(nxt, [q4tot - r, q4tot * (r / 100), q4tot * (1 + r / 100), q4tot / (1 + r / 100)], fixed(0, " units"),
        `Q4 total = ${num(q4tot)}. Next quarter = ${num(q4tot)} × ${1 - r / 100} = ${num(nxt, 0)}.`,
        `If sales of every product fall by ${r}% from Q4 to the next quarter, how many units in total will be sold next quarter?`));
      return { title: "Quarterly sales", stimulusHtml: stim, questions: qs };
    }
  });

  // 6. Study-hours survey ---------------------------------------------------
  T.push({
    id: "survey", topic: "Percentages",
    make() {
      const N = pick([240, 320, 360, 400, 480, 600]);
      // Four percentages (multiples of 5) that sum to 100.
      let p;
      do { p = [ri(2, 8) * 5, ri(3, 8) * 5, ri(2, 6) * 5]; } while (p[0] + p[1] + p[2] >= 95 || p[0] + p[1] === 50);
      p.push(100 - p[0] - p[1] - p[2]);
      const bands = ["Under 1 hour", "1–2 hours", "2–3 hours", "Over 3 hours"];
      const mids = [0.5, 1.5, 2.5, 3.5];
      const stim = `<p>${num(N)} first-year students were asked how long they study on a typical weekday.</p>` +
        table(["Daily study time", "Percentage of students"], bands.map((b, i) => [b, p[i] + "%"]));
      const qs = [];
      const c3 = (N * p[2]) / 100;
      qs.push(mcq(c3, [p[2], (N * p[3]) / 100, (N * (p[2] + p[3])) / 100, N / p[2]], fixed(0, " students"),
        `${p[2]}% of ${N} = ${num(c3)}.`, "How many students study for 2–3 hours a day?", { integer: true }));
      const more2 = (N * (p[2] + p[3])) / 100, less2 = N - more2;
      const diff = more2 - less2;
      qs.push(mcq(Math.abs(diff), [more2, less2, Math.abs(p[2] + p[3] - p[0] - p[1]), Math.abs(diff) / 2], fixed(0, " students"),
        `Over 2 h: ${p[2] + p[3]}% = ${num(more2)}. Under 2 h: ${p[0] + p[1]}% = ${num(less2)}. Difference = ${num(Math.abs(diff))}.`,
        "What is the difference between the number of students who study more than 2 hours a day and the number who study less than 2 hours?", { integer: true }));
      const est = p.reduce((s, v, i) => s + (v / 100) * mids[i], 0);
      qs.push(mcq(est, [(0.5 + 1.5 + 2.5 + 3.5) / 4, est + 0.5, est - 0.5, p.reduce((s, v, i) => s + (v / 100) * (i + 1), 0)], fixed(2, " hours"),
        `Using band midpoints (0.5, 1.5, 2.5, 3.5): ${p.map((v, i) => `${v / 100} × ${mids[i]}`).join(" + ")} = ${num(est, 2)} hours.`,
        "Using the midpoint of each band (take 3.5 hours for 'Over 3 hours'), estimate the mean daily study time."));
      const f = pick([25, 40, 60, 75]);
      const sub = (N * p[3] / 100) * (f / 100);
      qs.push(mcq(sub, [(N * f) / 100, (p[3] * f) / 100, N * p[3] / 100 - f, (N * p[3] / 100) * (1 - f / 100)], fixed(0, " students"),
        `Over 3 h = ${p[3]}% of ${N} = ${num((N * p[3]) / 100)}. ${f}% of those = ${num(sub, 0)}.`,
        `${f}% of the students who study over 3 hours a day also have a part-time job. How many students is that?`));
      return { title: "Study survey", stimulusHtml: stim, questions: qs };
    }
  });

  // 7. Clinic room refit ----------------------------------------------------
  T.push({
    id: "room", topic: "Area and volume",
    make() {
      const L = ri(8, 14) / 2, W = ri(6, 10) / 2, H = pick([2.4, 2.5, 2.7, 3]);
      const door = 2, win = pick([1.5, 2, 2.5, 3]);
      const cover = pick([10, 12, 14]), tin = 4, tinCost = pick([42, 48, 55, 62]);
      const tile = 0.5, tileCost = pick([6.5, 8, 9.5]);
      const stim = `<p>A clinic consulting room is being refitted. The room is a rectangle <strong>${L} m × ${W} m</strong> with a ceiling height of <strong>${H} m</strong>. It has one door (${door} m²) and one window (${win} m²), which are not painted.</p>` +
        table(["Material", "Details"], [["Wall paint", `Covers ${cover} m² per litre per coat; sold in ${tin} L tins at ${money(tinCost)} each`], ["Floor tiles", `${tile} m × ${tile} m, ${money(tileCost)} per tile`]]);
      const qs = [];
      const tiles = (L * W) / (tile * tile);
      qs.push(mcq(tiles, [L * W, (L * W) / tile, 2 * (L + W) / tile, tiles * 1.1], fixed(0, " tiles"),
        `Floor area = ${L} × ${W} = ${num(L * W, 2)} m². Each tile = 0.25 m². ${num(L * W, 2)} ÷ 0.25 = ${num(tiles)} tiles.`,
        "How many floor tiles are needed to cover the floor exactly, assuming no waste?", { integer: true }));
      const wall = 2 * (L + W) * H - door - win;
      qs.push(mcq(wall, [2 * (L + W) * H, (L + W) * H - door - win, L * W * H, 2 * (L + W) * H - door], fixed(2, " m²"),
        `Wall area = 2 × (${L} + ${W}) × ${H} = ${num(2 * (L + W) * H, 2)} m². Minus door and window: − ${door} − ${win} = ${num(wall, 2)} m².`,
        "What is the total wall area to be painted?"));
      const litres = (wall * 2) / cover, tins = Math.ceil(litres / tin), cost = tins * tinCost;
      qs.push(mcq(cost, [Math.ceil(wall / cover / tin) * tinCost, (litres / tin) * tinCost, (tins + 1) * tinCost, litres * tinCost / 2], money,
        `Two coats: ${num(wall, 2)} × 2 ÷ ${cover} = ${num(litres, 2)} L → ${tins} tins (whole tins only) × ${money(tinCost)} = ${money(cost)}.`,
        "Two coats of paint are applied to the walls. What is the cheapest cost of the paint, buying whole tins only?"));
      const disc = pick([10, 15, 20]);
      const tcost = tiles * tileCost * (1 - disc / 100);
      qs.push(mcq(tcost, [tiles * tileCost, tiles * tileCost * (disc / 100), tiles * tileCost - disc, tiles * tileCost / (1 + disc / 100)], money,
        `${num(tiles)} tiles × ${money(tileCost)} = ${money(tiles * tileCost)}. Less ${disc}%: × ${1 - disc / 100} = ${money(tcost)}.`,
        `The supplier gives ${disc}% off the total tile order. What is the cost of the tiles?`));
      return { title: "Room refit", stimulusHtml: stim, questions: qs };
    }
  });

  // 8. Savings accounts -----------------------------------------------------
  T.push({
    id: "savings", topic: "Interest",
    make() {
      const P = pick([2000, 2500, 4000, 5000, 8000]);
      const s = pick([2.5, 3, 3.5, 4]), c = pick([5, 5.5, 6]);
      const stim = `<p>A student has ${money0(P)} to save and compares two accounts. Interest is paid at the end of each year.</p>` +
        table(["Account", "Interest type", "Rate per year"], [["Steady Saver", "Simple (on the original amount only)", s + "%"], ["Growth Plus", "Compound (on the balance, including earlier interest)", c + "%"]]);
      const qs = [];
      const n1 = pick([3, 4, 5, 6]);
      const si = P * (s / 100) * n1;
      qs.push(mcq(si, [P * (s / 100), P * (Math.pow(1 + s / 100, n1) - 1), P + si, P * (s / 100) * (n1 - 1)], money,
        `Simple interest = ${money0(P)} × ${s / 100} × ${n1} = ${money(si)}.`,
        `How much interest in total does Steady Saver pay over ${n1} years?`));
      const b3 = P * Math.pow(1 + c / 100, 3);
      qs.push(mcq(b3, [P * (1 + (3 * c) / 100), P * Math.pow(1 + c / 100, 2), b3 - P, P * Math.pow(1 + c / 100, 4)], money,
        `${money0(P)} × ${1 + c / 100}³ = ${money(b3)}.`,
        "What is the balance in Growth Plus after 3 years?"));
      const d2 = P * Math.pow(1 + c / 100, 2) - P * (1 + (2 * s) / 100);
      qs.push(mcq(d2, [P * ((2 * c) / 100 - (2 * s) / 100), P * Math.pow(1 + c / 100, 2) - P, P * ((c - s) / 100), Math.abs(d2) * 2], money,
        `Growth Plus: ${money0(P)} × ${1 + c / 100}² = ${money(P * Math.pow(1 + c / 100, 2))}. Steady Saver: ${money0(P)} × (1 + 2 × ${s / 100}) = ${money(P * (1 + (2 * s) / 100))}. Difference = ${money(d2)}.`,
        "After 2 years, how much more is in Growth Plus than in Steady Saver?"));
      const target = pick([1.25, 1.3, 1.5]);
      let yrs = 0, bal = P;
      while (bal < P * target) { bal *= 1 + c / 100; yrs++; }
      qs.push(mcq(yrs, [yrs - 1, yrs + 1, yrs + 2, Math.ceil((target - 1) * 100 / c)], fixed(0, " years"),
        `Multiply by ${1 + c / 100} each year until the balance reaches ${money(P * target)}: after ${yrs - 1} years it is ${money(P * Math.pow(1 + c / 100, yrs - 1))}, after ${yrs} it is ${money(bal)}.`,
        `After how many whole years will the Growth Plus balance first reach at least ${money0(P * target)}?`, { integer: true }));
      return { title: "Savings accounts", stimulusHtml: stim, questions: qs };
    }
  });

  // 9. Car vs electric car --------------------------------------------------
  T.push({
    id: "fuel", topic: "Rates and unit costs",
    make() {
      const f = pick([6.5, 7, 7.5, 8, 9]), price = pick([1.85, 1.95, 2.05, 2.15]);
      const e = pick([15, 16, 17, 18]), kwh = pick([0.28, 0.32, 0.35]);
      const tank = pick([45, 50, 55, 60]);
      const stim = "<p>A rural GP compares two cars for home visits.</p>" +
        table(["", "Petrol car", "Electric car"], [["Energy use", `${f} L per 100 km`, `${e} kWh per 100 km`], ["Energy price", `${money(price)} per litre`, `${money(kwh)} per kWh`], ["Tank / battery", `${tank} L`, "—"]]);
      const qs = [];
      const d = pick([180, 240, 320, 360, 450]);
      const cost = (d / 100) * f * price;
      qs.push(mcq(cost, [d * f * price / 10, (d / 100) * f, (d / f) * price, (d / 100) * e * kwh], money,
        `Fuel = ${d} ÷ 100 × ${f} = ${num((d / 100) * f, 2)} L. × ${money(price)} = ${money(cost)}.`,
        `What is the fuel cost of a ${d} km trip in the petrol car?`));
      const range = (tank / f) * 100;
      qs.push(mcq(range, [tank * f, (tank / f) * 10, tank * 100 / (f + 1), range * 0.9], fixed(0, " km"),
        `Range = ${tank} ÷ ${f} × 100 = ${num(range, 0)} km.`, "How far can the petrol car travel on a full tank?"));
      const yearKm = pick([12000, 15000, 18000, 20000]);
      const save = (yearKm / 100) * (f * price - e * kwh);
      qs.push(mcq(save, [(yearKm / 100) * f * price, (yearKm / 100) * e * kwh, yearKm * (f * price - e * kwh) / 1000, save / 12], money0,
        `Per 100 km: petrol ${money(f * price)}, electric ${money(e * kwh)}, difference ${money(f * price - e * kwh)}. × ${num(yearKm / 100)} = ${money0(save)}.`,
        `Over a year of ${num(yearKm)} km, how much less would the energy cost for the electric car?`));
      const v = pick([60, 72, 80, 90]), dd = pick([150, 180, 210, 260]);
      const tmin = (dd / v) * 60;
      const fmtT = (x) => { const m = Math.round(x); return Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min"; };
      qs.push(mcq(tmin, [(dd / v) * 100, (v / dd) * 60, tmin + 15, tmin - 10], fmtT,
        `${dd} ÷ ${v} = ${num(dd / v, 3)} h = ${fmtT(tmin)}.`,
        `The GP drives ${dd} km at an average speed of ${v} km/h. How long does the drive take?`, { integer: true }));
      return { title: "Car running costs", stimulusHtml: stim, questions: qs };
    }
  });

  // 10. Exam marks ----------------------------------------------------------
  T.push({
    id: "exam", topic: "Averages and weighting",
    make() {
      const names = shuffle(["Amira", "Ben", "Chloe", "Dev", "Elena", "Finn", "Grace", "Hiro"]).slice(0, 5);
      const marks = names.map(() => [ri(45, 95), ri(45, 95), ri(45, 95)]);
      const w = pick([[20, 30, 50], [25, 25, 50], [30, 30, 40], [20, 40, 40]]);
      const stim = `<p>Marks (out of 100) for five students in three anatomy tests. The final grade is a weighted average: Test 1 ${w[0]}%, Test 2 ${w[1]}%, Test 3 ${w[2]}%.</p>` +
        table(["Student", "Test 1", "Test 2", "Test 3"], names.map((n, i) => [n].concat(marks[i].map(String))));
      const qs = [];
      const s1 = ri(0, 4), m = marks[s1];
      const wavg = (m[0] * w[0] + m[1] * w[1] + m[2] * w[2]) / 100;
      qs.push(mcq(wavg, [(m[0] + m[1] + m[2]) / 3, (m[0] * w[2] + m[1] * w[1] + m[2] * w[0]) / 100, m[2], wavg + 3], fixed(1, ""),
        `${m[0]} × ${w[0] / 100} + ${m[1]} × ${w[1] / 100} + ${m[2]} × ${w[2] / 100} = ${num(wavg, 1)}.`,
        `What is ${names[s1]}'s final weighted grade?`));
      const t2 = marks.map((r) => r[1]).sort((a, b) => a - b);
      const mean2 = t2.reduce((s, v) => s + v, 0) / 5;
      qs.push(mcq(t2[2], [mean2, (t2[0] + t2[4]) / 2, t2[1], t2[3]], fixed(1, ""),
        `Test 2 marks in order: ${t2.join(", ")}. The middle value is ${t2[2]}.`,
        "What is the median Test 2 mark?", { integer: true }));
      const t1mean = marks.reduce((s, r) => s + r[0], 0) / 5;
      const t3mean = marks.reduce((s, r) => s + r[2], 0) / 5;
      const dm = t3mean - t1mean;
      qs.push(mcq(dm, [Math.abs(dm) * 5, -dm, t3mean, (dm / t1mean) * 100], (x) => (x > 0 ? "+" : "") + num(x, 1),
        `Test 1 mean = ${num(t1mean, 1)}; Test 3 mean = ${num(t3mean, 1)}. Change = ${num(dm, 1)} marks.`,
        "By how many marks did the class mean change from Test 1 to Test 3?", { min: -1e9 }));
      const s2 = (s1 + 1) % 5, mm = marks[s2];
      const target = pick([70, 75, 80]);
      const need = (target * 100 - mm[0] * w[0] - mm[1] * w[1]) / w[2];
      qs.push(mcq(need, [target * 3 - mm[0] - mm[1], (target * 100 - mm[0] * w[0] - mm[1] * w[1]) / 100, target, need + 5], fixed(1, ""),
        `Need ${mm[0]} × ${w[0] / 100} + ${mm[1]} × ${w[1] / 100} + T × ${w[2] / 100} = ${target}. T = (${target} − ${num((mm[0] * w[0] + mm[1] * w[1]) / 100, 1)}) ÷ ${w[2] / 100} = ${num(need, 1)}.`,
        `If ${names[s2]} could resit Test 3, what mark would they need for a final weighted grade of exactly ${target}? (Answers above 100 are possible here.)`, { min: -1e9 }));
      return { title: "Exam results", stimulusHtml: stim, questions: qs };
    }
  });

  // ---------------------------------------------------------------- public API
  let seq = 0;
  function generateSet(templateId) {
    const tpl = templateId ? T.find((t) => t.id === templateId) : pick(T);
    const s = tpl.make();
    return { id: "qr-" + Date.now().toString(36) + "-" + (seq++), templateId: tpl.id, topic: tpl.topic, title: s.title, stimulusHtml: s.stimulusHtml, questions: s.questions };
  }
  /* A list of sets with no repeated template until all have been used. */
  function generateSets(count) {
    const out = [];
    let bag = [];
    while (out.length < count) {
      if (!bag.length) bag = shuffle(T.map((t) => t.id));
      out.push(generateSet(bag.pop()));
    }
    return out;
  }

  const api = {
    section: "qr",
    name: "Quantitative Reasoning",
    timedQuestions: 36,          // real subtest: 36 questions
    timedSeconds: 26 * 60,       // real subtest: 26 minutes (UCAT 2025+ timings)
    questionsPerSet: 4,
    calculator: true,
    setupBlurb: "Each set is a table or short passage of data followed by 4 questions, each with 5 options.",
    templates: T.map((t) => ({ id: t.id, topic: t.topic })),
    // Practice categories: one per scenario template (label = the set title).
    categories: T.map((t) => ({ id: t.id, label: t.make().title })),
    generateSet, generateSets,
    _setRandom(fn) { rand = fn || Math.random; }, // for tests
  };
  root.UCAT_QR = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
