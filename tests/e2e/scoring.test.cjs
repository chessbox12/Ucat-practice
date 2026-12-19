/* Partial credit is shown the same way everywhere: marks % headline,
 * "x of y marks", fully/partly correct counts, explicit denominators. */
const test = require('node:test');
const assert = require('node:assert');
const { B, newPage, closeBrowser, signup, setLen, answerCurrent, sessionState } = require('./qa-lib.cjs');
const T = async (p, sel) => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim();

let P;
test.before(async () => { P = await newPage(); await signup(P.p, 'score@example.com'); });
test.after(async () => { await P.close(); await closeBrowser(); });

test('DM tutor syllogism, 4 of 5 statements right: 50% · 1 of 2 marks · 0 fully correct · 1 partly correct', async () => {
  const { p } = P;
  await p.goto(B + '#/app/practice?section=dm'); await p.waitForSelector('[data-act=b-start]');
  await p.click('[data-fk=b-clear]'); await p.locator('[data-fk=t-syllogism]').click({ force: true });
  await p.locator('input[name=mode][value=tutor]').check({ force: true }); await setLen(p, 1);
  await p.click('[data-act=b-start]'); await p.click('[data-act=p-begin]'); await p.waitForSelector('.ucat-ms');
  const key = (await sessionState(p)).items[0].q.answers;
  assert.ok(await p.locator('[data-act=p-check]').isDisabled(), 'Check disabled before all five answered');
  const yn = key.slice(); yn[4] = !yn[4];
  await answerCurrent(p, 0, yn);
  await p.click('[data-act=p-check]');
  await p.waitForSelector('.ucat-feedback-head');
  assert.match(await T(p, '.ucat-feedback-head'), /Partly correct 1 of 2 marks/);
  await p.click('[data-act=p-finish]'); await p.locator('.ucat-modal button.ucat-btn-primary').click();
  await p.waitForSelector('.ucat-results');
  assert.strictEqual(await T(p, '.ucat-res-big'), '50%');
  assert.strictEqual(await T(p, '.ucat-res-sub'), '1 of 2 marks');
  assert.strictEqual(await T(p, '.ucat-res-detail'), '0 fully correct · 1 partly correct');
  assert.match(await T(p, '.ucat-stats'), /Fully correct 0 \/ 1 0% of questions/i);
});

test('combined fixture: Overview, Recent and Progress agree (3/6 marks = 50%, 2/5 fully correct)', async () => {
  const { p } = P;
  // Fresh account so only the fixture counts.
  await p.evaluate(() => UCATApp.auth.signOut()); await signup(p, 'fixture@example.com');
  await p.evaluate(async () => {
    const A = UCATApp;
    const qr = A.published('qr').filter((q) => q.stimulusId === 'qr-phone-plans-1');
    let s = await A.db.createSession({ kind: 'practice', section: 'qr', mode: 'untimed', title: 'Session A', itemIds: qr.map((q) => q.id) });
    s = await A.db.beginSession(s.id);
    s.responses[0].answer = qr[0].answer; s.responses[1].answer = qr[1].answer; s.responses[2].answer = (qr[2].answer + 1) % qr[2].options.length; s.responses[3].answer = null;
    await A.db.submitSession(s.id, s);
    const dm = A.published('dm').find((q) => q.format === 'multi');
    let t = await A.db.createSession({ kind: 'practice', section: 'dm', mode: 'untimed', title: 'Session B', itemIds: [dm.id] });
    t = await A.db.beginSession(t.id);
    const a = dm.answers.slice(); a[0] = !a[0]; t.responses[0].answer = a;
    await A.db.submitSession(t.id, t);
    return (await A.db.records()).length;
  }).then((n) => assert.strictEqual(n, 5, 'fixture records'));
  await p.goto(B + '#/app/overview'); await p.reload(); await p.waitForSelector('.ucat-kpis');
  const kpis = await T(p, '.ucat-kpis');
  assert.match(kpis, /4 answered/); assert.match(kpis, /50% of marks/);
  const tip = await p.locator('.ucat-kpis > div:nth-child(2) [role=tooltip], .ucat-kpis > div:nth-child(2) .ucat-tip').first().evaluate((e) => e.textContent || e.getAttribute('aria-label') || e.dataset.tip || '');
  assert.match(tip, /3 of 6 marks/); assert.match(tip, /2 fully correct · 1 partly correct · 1 incorrect · 1 skipped/); assert.match(tip, /5 presented/);
  const recent = await T(p, '.ucat-recent');
  assert.match(recent, /Session A.*50%.*2\/4 marks/); assert.match(recent, /Session B.*50%.*1\/2 marks/);
  await p.goto(B + '#/app/progress?range=all&attempts=all'); await p.waitForSelector('.ucat-progress');
  const tbl = await T(p, '.ucat-progress section.ucat-card:has(h2:has-text("By question type")) table');
  assert.match(tbl, /Fully correct.*Marks/i);
  assert.match(tbl, /0% \(0\/1\) 50% \(1\/2\)/, 'DM row shows 0 fully correct of 1 and 1 of 2 marks');
});
