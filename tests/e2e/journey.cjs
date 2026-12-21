/* Player and results (Week 1, journey 3). Synthetic accounts and fixture sessions only.
   PORT=3111 node server.js &  node tests/e2e/journey.cjs [chromium|firefox|webkit]          */
const { setup, signupOnboard, B } = require('./lib.cjs');
const { check, eq, done, realErrors } = require('./assert.cjs');
const w = (p, ms = 300) => p.waitForTimeout(ms);
const sid = (p) => (p.url().match(/session\/([^?#]+)/) || p.url().match(/results\/([^?#/]+)/) || [])[1];
const sess = (p, id) => p.evaluate((id) => { const k = Object.keys(localStorage).find((x) => x.startsWith('ucatSess:') && x.endsWith(':' + id)); return k && JSON.parse(localStorage.getItem(k)); }, id);
/* Fixture: a session built from explicit question ids, through the app's own data layer. */
const createFixture = (p, cfg) => p.evaluate(async (cfg) => {
  const A = UCATApp; const pick = (sec, n, multi) => A.published(sec).filter((q) => (multi ? q.format === 'multi' : q.format !== 'multi')).slice(0, n).map((q) => q.id);
  const ids = [].concat(...cfg.parts.map(([sec, n, multi]) => pick(sec, n, multi)));
  const s = await A.db.createSession({ kind: 'practice', section: cfg.section, mode: cfg.mode, durationSec: cfg.durationSec || null, title: cfg.title, itemIds: ids, summary: {} });
  return s.id; }, cfg);
const pickOpt = async (p, k) => { await p.locator(`.ucat-opt:has(input[value="${k}"])`).click(); await w(p, 120); };
const yn = async (p, k, yes) => { await p.locator(`.ucat-ms tbody tr:nth-child(${k + 1}) label.ucat-yn`).nth(yes ? 0 : 1).click(); await w(p, 80); };
const resText = (p, k) => p.locator(`[data-res="${k}"]`).innerText().catch(() => '(missing)');

(async () => {
  const { b, ctx, p, errs } = await setup({ browser: process.argv[2] });
  await signupOnboard(p, 'journey@example.test', 'overview');

  // ---- QR: four-item untimed set, revise, flag, reload, calculator, filters, submit, review, notebook, retry
  await p.goto(B + '#/app/practice?section=qr'); await w(p, 400);
  await p.locator('[data-fk=mode-untimed]').check({ force: true }); await w(p);
  await p.locator('[data-fk=len]').fill('4'); await w(p);
  eq('qr: summary says 4 questions', (await p.innerText('#ucatSumN')).trim(), '4 questions');
  await p.click('[data-act=b-start]'); await w(p, 500);
  check('qr: readiness shows 4 questions, no countdown', /Questions\s*4/.test(await p.innerText('.ucat-dl')) && /No countdown/.test(await p.innerText('.ucat-dl')));
  await p.click('[data-act=p-begin]'); await w(p, 400);
  const id1 = sid(p);
  await pickOpt(p, 0); await pickOpt(p, 1); // revise Q1
  await p.click('[data-act=p-flag]'); await w(p);
  await p.click('[data-act=p-next]'); await w(p);
  await pickOpt(p, 2); await w(p, 300);
  await p.reload(); await w(p, 700);
  let s1 = await sess(p, id1);
  eq('qr reload: still on Q2', s1.cur, 1);
  eq('qr reload: Q1 revised answer kept', s1.responses[0].answer, 1);
  check('qr reload: Q1 flag kept', s1.responses[0].flagged === true);
  eq('qr reload: Q2 answer kept', s1.responses[1].answer, 2);
  check('qr reload: player shows Q2 selected', await p.locator('.ucat-opt.is-on input[value="2"]').count() === 1);
  // calculator 2 + 5
  await p.click('[data-act=p-calc]'); await w(p);
  for (const k of ['2', '+', '5', '=']) await p.click(`.ucat-calc [data-k="${k}"]`);
  check('calculator: 2 + 5 = 7', (await p.innerText('.ucat-calc-out')).trim().startsWith('7'), await p.innerText('.ucat-calc-out'));
  await p.click('.ucat-calc-close');
  // navigator filters
  await p.click('[data-act=p-nav]'); await w(p);
  await p.click('[data-dlg=filter][data-f=flagged]'); await w(p);
  eq('navigator: flagged filter shows Q1 only', await p.$$eval('.ucat-nav-grid .ucat-nav-cell', (xs) => xs.map((x) => x.textContent.trim())), ['1']);
  await p.click('[data-dlg=filter][data-f=unanswered]'); await w(p);
  eq('navigator: unanswered filter shows Q3, Q4', await p.$$eval('.ucat-nav-grid .ucat-nav-cell', (xs) => xs.map((x) => x.textContent.trim())), ['3', '4']);
  await p.click('.ucat-nav-grid [data-i="2"]'); await w(p);
  // answer Q3 correctly, leave Q4 blank; make Q1 right and Q2 wrong for a known result
  s1 = await sess(p, id1);
  await pickOpt(p, s1.items[2].q.answer);
  await p.click('[data-act=p-prev]'); await w(p); await pickOpt(p, (s1.items[1].q.answer + 1) % s1.items[1].q.options.length);
  await p.click('[data-act=p-prev]'); await w(p); await pickOpt(p, s1.items[0].q.answer);
  await p.click('[data-act=p-finish]'); await w(p);
  const fin = (await p.innerText('.ucat-finish-counts')).replace(/\s+/g, ' ');
  check('submit confirmation: 3 answered, 1 unanswered, 1 flagged', /3 answered/.test(fin) && /1 unanswered/.test(fin) && /1 flagged/.test(fin), fin);
  await p.locator('[data-dlg=submit]').dblclick().catch(() => {}); await w(p, 800);
  check('qr: results page after submit', p.url().includes('/app/results/' + id1), p.url());
  const subCount = await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('ucatData:')); return JSON.parse(localStorage.getItem(k)).sessions.filter((s) => s.status === 'submitted').length; });
  eq('double submit: one submitted session', subCount, 1);
  eq('qr results: marks 2 of 4', (await resText(p, 'marks')).trim(), '2 of 4 marks');
  const firstResult = JSON.stringify((await sess(p, id1)).result.items);
  // review mistakes -> notebook bookmark
  await p.click('text=Review mistakes'); await w(p, 500);
  check('review mistakes opens the first mistake', p.url().includes('/question/') && p.url().includes('filter=mistakes'), p.url());
  await p.click('[data-act=rv-bookmark]'); await w(p);
  await p.goto(B + '#/app/notebook'); await w(p, 500);
  check('notebook lists the bookmarked mistake', (await p.innerText('.ucat-view')).match(/bookmark/i) && await p.locator('.ucat-view a[href*="/question/"], .ucat-view [data-qid]').count() > 0);
  // retry keeps the first attempt
  await p.goto(B + `#/app/results/${id1}`); await w(p, 400);
  await p.click('[data-act=r-retry]'); await w(p); await p.click('.ucat-modal .ucat-btn-primary'); await w(p, 600);
  const retryId = sid(p); const rs = await sess(p, retryId);
  check('retry: new session marked as retry of the first', rs && rs.retryOf === id1 && rs.items.length === 2, rs && [rs.retryOf, rs.items.length]);
  eq('retry: first attempt result unchanged', JSON.stringify((await sess(p, id1)).result.items), firstResult);

  // ---- DM partial credit: five rows right, then change one -> 1/2 marks, 50%, 0 fully correct
  const dmId = await createFixture(p, { section: 'dm', mode: 'untimed', title: 'DM partial-credit fixture', parts: [['dm', 1, true]] });
  await p.goto(B + `#/app/practice/session/${dmId}`); await w(p, 400); await p.click('[data-act=p-begin]'); await w(p, 400);
  const dm = await sess(p, dmId); const key = dm.items[0].q.answers;
  for (let k = 0; k < 5; k++) await yn(p, k, key[k]);
  await yn(p, 4, !key[4]); // change only one row
  await p.click('[data-act=p-finish]'); await w(p); await p.click('[data-dlg=submit]'); await w(p, 700);
  eq('dm: marks 1 of 2', (await resText(p, 'marks')).trim(), '1 of 2 marks');
  eq('dm: 50% marks', (await resText(p, 'mark-pct')).trim(), '50%');
  eq('dm: 0 fully correct', (await resText(p, 'full')).trim(), '0 / 1');
  eq('dm: 1 partly right', (await resText(p, 'partial')).trim(), '1 partly');

  // ---- Combined: QR 2 right, 1 wrong, 1 blank + the DM item above
  const mixId = await createFixture(p, { section: 'qr', mode: 'untimed', title: 'Mixed marking fixture', parts: [['qr', 4], ['dm', 1, true]] });
  await p.goto(B + `#/app/practice/session/${mixId}`); await w(p, 400); await p.click('[data-act=p-begin]'); await w(p, 400);
  const mx = await sess(p, mixId);
  await pickOpt(p, mx.items[0].q.answer); await p.click('[data-act=p-next]'); await w(p);
  await pickOpt(p, mx.items[1].q.answer); await p.click('[data-act=p-next]'); await w(p);
  await pickOpt(p, (mx.items[2].q.answer + 1) % mx.items[2].q.options.length); await p.click('[data-act=p-next]'); await w(p);
  await p.click('[data-act=p-next]'); await w(p); // Q4 blank
  const k2 = mx.items[4].q.answers; for (let k = 0; k < 5; k++) await yn(p, k, k === 0 ? !k2[k] : k2[k]);
  await p.click('[data-act=p-finish]'); await w(p); await p.click('[data-dlg=submit]'); await w(p, 700);
  eq('mixed: 5 presented, 4 answered, 1 skipped', (await resText(p, 'counts')).trim(), '5 questions · 4 answered · 1 skipped');
  eq('mixed: marks 3 of 6', (await resText(p, 'marks')).trim(), '3 of 6 marks');
  eq('mixed: 50% marks', (await resText(p, 'mark-pct')).trim(), '50%');
  eq('mixed: fully correct 2 / 5', (await resText(p, 'full')).trim(), '2 / 5');
  eq('mixed: fully correct 40%', (await resText(p, 'full-pct')).trim(), '40%');
  eq('mixed: 1 partial', (await resText(p, 'partial')).trim(), '1 partly');
  eq('mixed: 1 incorrect', (await resText(p, 'incorrect')).trim(), '1 wrong');
  const mixRow = await p.$$eval('.ucat-qtable tbody tr', (rs) => rs.map((r) => r.children[2].innerText.replace(/\s+/g, ' ').trim()));
  eq('mixed: per-question outcomes', mixRow, ['Correct', 'Correct', 'Incorrect', 'Unanswered', 'Partly correct 1/2']);
  await p.goto(B + '#/app/overview'); await w(p, 500);
  const recent = await p.$$eval('.ucat-recent-row', (rs) => rs.map((r) => r.innerText.replace(/\s+/g, ' ')));
  check('overview Recent shows marks % for the mixed set (50%)', recent.some((t) => /Mixed marking fixture.*50%/.test(t)), recent);
  check('overview KPI is labelled fully correct', /fully correct/i.test(await p.innerText('.ucat-kpis')));
  await p.goto(B + '#/app/progress'); await w(p, 500);
  check('progress page renders with data', await p.locator('.ucat-progress').count() === 1);

  // ---- Timeout: a 2-second timed fixture expires and submits once
  const tId = await createFixture(p, { section: 'qr', mode: 'timed', durationSec: 2, title: 'Timeout fixture', parts: [['qr', 2]] });
  await p.goto(B + `#/app/practice/session/${tId}`); await w(p, 400); await p.click('[data-act=p-begin]'); await w(p, 300);
  await pickOpt(p, 0); await w(p, 3200);
  check('timeout: time-up dialog shows', /Time is up/.test(await p.innerText('body')));
  const ts = await sess(p, tId);
  check('timeout: session submitted with the answer kept', ts.status === 'submitted' && ts.responses[0].answer === 0 && ts.result.timeExpired, [ts.status, ts.responses[0].answer]);

  // ---- Background tab: hiding persists and stops the active clock
  const bgId = await createFixture(p, { section: 'qr', mode: 'untimed', title: 'Background fixture', parts: [['qr', 2]] });
  await p.goto(B + `#/app/practice/session/${bgId}`); await w(p, 400); await p.click('[data-act=p-begin]'); await w(p, 300);
  await pickOpt(p, 1);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  const a0 = (await sess(p, bgId)).responses[0].activeSeconds; await w(p, 2200);
  const bg = await sess(p, bgId);
  check('background: answer persisted on hide', bg.responses[0].answer === 1);
  check('background: active time does not grow while hidden', bg.responses[0].activeSeconds === a0, [a0, bg.responses[0].activeSeconds]);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });

  // ---- Offline recovery: saves fail, reload restores the unsaved answer
  await p.evaluate(() => { UCATApp.db._save = UCATApp.db.saveSession; UCATApp.db.saveSession = () => Promise.reject(Object.assign(new Error('offline'), { code: 'offline' })); });
  await p.click('[data-act=p-next]'); await w(p); await pickOpt(p, 3); await w(p, 300);
  check('offline: save failure is shown', /Save failed/.test(await p.innerText('#ucatSave')));
  await p.reload(); await w(p, 800);
  const off = await sess(p, bgId);
  check('offline: reload restores the unsaved answer', off.responses[1].answer === 3 && off.cur === 1, [off.responses[1].answer, off.cur]);

  // ---- Account switching: another account can't see or open this one's sessions
  await p.evaluate(() => localStorage.removeItem('ucatAuth'));
  await signupOnboard(p, 'journey-b@example.test', 'overview');
  await p.goto(B + `#/app/results/${mixId}`); await w(p, 500);
  check('account switch: other account cannot open the results', /not found|couldn't find/i.test(await p.innerText('.ucat-view')));
  await p.goto(B + '#/app/overview'); await w(p, 400);
  check('account switch: no sessions from the first account', await p.locator('.ucat-recent-row').count() === 0);

  check('no page errors', realErrors(errs).length === 0, realErrors(errs));
  await b.close(); done();
})();
