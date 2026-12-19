/* QA: question player lifecycle (practice sessions). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

const persisted = (p, fn, arg) => p.waitForFunction(async ([src, a]) => {
  const id = UCATApp.current().ctx.params.id; const s = await UCATApp.db.getSession(id);
  return new Function('s', 'a', 'return ' + src)(s, a);
}, [fn, arg], { timeout: 5000 });

test('P1 answer change, flag and persistence', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p1@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 0);
  await persisted(p, 's.responses[0].answer === 0');
  await L.answerCurrent(p, 1);
  await persisted(p, 's.responses[0].answer === 1');
  assert.equal(await p.locator('.ucat-opt.is-on').count(), 1, 'only one option highlighted after change');
  assert.equal(await p.locator('.ucat-opt.is-on input').getAttribute('value'), '1');
  await p.click('[data-act=p-flag]');
  await p.waitForSelector('[data-act=p-flag][aria-pressed=true]');
  await persisted(p, 's.responses[0].flagged === true');
  await p.click('[data-act=p-flag]');
  await p.waitForSelector('[data-act=p-flag][aria-pressed=false]');
  await persisted(p, 's.responses[0].flagged === false');
  assert.deepEqual(errs, []);
  await close();
});

test('P2 navigator filters All / Unanswered / Flagged and goto', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p2@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 0);                      // q1 answered
  await p.click('[data-act=p-next]');
  await L.waitCur(p, 1);
  await p.click('[data-act=p-flag]');               // q2 flagged, unanswered
  await p.waitForSelector('[data-act=p-flag][aria-pressed=true]');
  await p.click('[data-act=p-nav]');
  await p.waitForSelector('.ucat-modal .ucat-nav-grid');
  const m = L.modal(p);
  assert.match(await m.innerText(), /1 answered · 3 unanswered · 1 flagged/);
  assert.equal(await m.locator('.ucat-nav-cell[data-i]').count(), 4, 'All shows 4');
  await m.locator('[data-f=unanswered]').click();
  await p.waitForSelector('.ucat-modal [data-f=unanswered][aria-pressed=true]');
  assert.equal(await L.modal(p).locator('.ucat-nav-cell[data-i]').count(), 3, 'Unanswered shows 3');
  await L.modal(p).locator('[data-f=flagged]').click();
  await p.waitForSelector('.ucat-modal [data-f=flagged][aria-pressed=true]');
  assert.equal(await L.modal(p).locator('.ucat-nav-cell[data-i]').count(), 1, 'Flagged shows 1');
  assert.match(await L.modal(p).locator('.ucat-nav-cell[data-i]').getAttribute('aria-label'), /Question 2: unanswered, flagged/);
  await L.modal(p).locator('[data-f=all]').click();
  await p.waitForSelector('.ucat-modal [data-f=all][aria-pressed=true]');
  await L.modal(p).locator('.ucat-nav-cell[data-i="3"]').click();
  await L.waitCur(p, 3);
  assert.equal(await p.locator('.ucat-modal').count(), 0, 'navigator closed after goto');
  assert.match(await p.locator('.ucat-p-count').innerText(), /4\s*\/\s*(of\s*)?4/);
  assert.deepEqual(errs, []);
  await close();
});

test('P3 reload resumes position, answer and flag', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p3@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 2);
  await p.click('[data-act=p-next]');
  await L.waitCur(p, 1);
  await L.answerCurrent(p, 1);
  await p.click('[data-act=p-flag]');
  await persisted(p, 's.cur === 1 && s.responses[1].flagged && s.responses[1].answer === 1 && s.responses[0].answer === 2');
  await p.reload();
  await p.waitForSelector('.ucat-player .ucat-p-answers');
  assert.equal(await L.cur(p), 1, 'resumed at question 2');
  assert.equal(await p.locator('[data-act=p-flag]').getAttribute('aria-pressed'), 'true');
  assert.ok(await p.locator('.ucat-opt input[value="1"]').isChecked());
  assert.equal(await p.locator('.ucat-banner.is-warn').count(), 0, 'no read-only banner after own reload');
  await p.click('[data-act=p-prev]');
  await L.waitCur(p, 0);
  assert.ok(await p.locator('.ucat-opt input[value="2"]').isChecked());
  assert.deepEqual(errs, []);
  await close();
});

test('P4 calculator: 2 + 5 = 7, clear, Alt+C toggle', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p4@example.com');
  await L.buildPractice(p, { section: 'qr', mode: 'untimed', len: 4 });
  await p.click('[data-act=p-calc]');
  const calc = p.locator('.ucat-calc');
  await calc.waitFor({ state: 'visible' });
  for (const k of ['2', '+', '5', '=']) await calc.locator(`button[data-k="${k}"]`).click();
  assert.equal((await calc.locator('.ucat-calc-out').innerText()).trim(), '7');
  await calc.locator('button[data-k="C"]').click();
  assert.equal((await calc.locator('.ucat-calc-out').innerText()).trim(), '0');
  // typing on the keyboard while open
  await calc.locator('button[data-k="C"]').focus();
  await p.keyboard.type('12*3'); await p.keyboard.press('Enter');
  assert.equal((await calc.locator('.ucat-calc-out').innerText()).trim(), '36');
  await calc.locator('[data-k=close]').click();
  await calc.waitFor({ state: 'hidden' });
  await p.locator('#ucatPrompt').focus();
  await p.keyboard.press('Alt+KeyC');
  await calc.waitFor({ state: 'visible' });
  await p.keyboard.press('Alt+KeyC');
  await calc.waitFor({ state: 'hidden' });
  assert.deepEqual(errs, []);
  await close();
});

test('P5 keyboard: Alt+N, Alt+P, Alt+F, letter keys, ? dialog', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p5@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await p.locator('#ucatPrompt').focus();
  await p.keyboard.press('Alt+KeyN');
  await L.waitCur(p, 1);
  await p.keyboard.press('Alt+KeyF');
  await p.waitForSelector('[data-act=p-flag][aria-pressed=true]');
  await p.keyboard.press('Alt+KeyP');
  await L.waitCur(p, 0);
  await p.keyboard.press('b');
  await p.waitForSelector('.ucat-opt.is-on input[value="1"]', { state: 'attached' });
  await p.keyboard.press('Alt+KeyV');
  await p.waitForSelector('.ucat-modal .ucat-nav-grid');
  await L.modalFocused(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  await p.keyboard.press('?');
  await p.waitForSelector('.ucat-modal:has-text("Keyboard shortcuts")');
  await L.modalFocused(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  const s = await L.sessionState(p);
  assert.equal(s.responses[1].flagged, true);
  assert.deepEqual(errs, []);
  await close();
});

test('P6 finish dialog counts, Review unanswered, then submit', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p6@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 0);
  await p.click('[data-act=p-next]'); await L.waitCur(p, 1);
  await p.click('[data-act=p-flag]'); await p.waitForSelector('[data-act=p-flag][aria-pressed=true]');
  await p.click('[data-act=p-finish]');
  await p.waitForSelector('.ucat-modal .ucat-finish-counts');
  const t = (await L.modal(p).locator('.ucat-finish-counts').innerText()).replace(/\s+/g, ' ');
  assert.match(t, /1 answered/); assert.match(t, /3 unanswered/); assert.match(t, /1 flagged/);
  await L.modal(p).locator('[data-dlg=unanswered]').click();
  await L.waitCur(p, 1);
  await p.click('[data-act=p-finish]');
  await p.waitForSelector('.ucat-modal [data-dlg=submit]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  await p.waitForSelector('.ucat-res-big');
  assert.match(await p.locator('.ucat-res-sub').innerText(), /of 4 marks/);
  assert.deepEqual(errs, []);
  await close();
});

test('P7 tutor: Check answer disabled until all 5 DM statements answered', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p7@example.com');
  await p.goto(L.B + '#/app/practice?section=dm');
  await p.waitForSelector('[data-act=b-start]');
  const multiTypes = await p.evaluate(() => Array.from(new Set(UCATApp.published('dm').filter((q) => q.format === 'multi').map((q) => q.type))));
  assert.ok(multiTypes.length, 'bank has multi-statement types');
  await p.click('[data-act=b-clear]');
  await p.waitForSelector('[data-act=b-start][disabled]');
  await p.locator(`input[name=types][value=${multiTypes[0]}]`).check({ force: true });
  await p.waitForSelector('[data-act=b-start]:not([disabled])');
  await p.locator('input[name=mode][value=tutor]').check({ force: true });
  await L.setLen(p, 2);
  await p.click('[data-act=b-start]');
  await p.waitForSelector('[data-act=p-begin]'); await p.click('[data-act=p-begin]');
  await p.waitForSelector('.ucat-ms');
  const chk = p.locator('[data-act=p-check]');
  assert.ok(await chk.isDisabled(), 'disabled with nothing answered');
  for (let i = 0; i < 4; i++) await p.locator(`input[name=ms-${i}][value=Y]`).check({ force: true });
  assert.ok(await chk.isDisabled(), 'disabled with 4 of 5');
  assert.ok(await p.locator('#ucatCheckWhy').isVisible());
  await p.locator('input[name=ms-4][value=N]').check({ force: true });
  await p.waitForSelector('[data-act=p-check]:not([disabled])');
  await chk.click();
  await p.waitForSelector('#ucatFeedback');
  assert.match(await p.locator('#ucatFeedback').innerText(), /Correct answer/);
  assert.ok(await p.locator('input[name=ms-0]').first().isDisabled(), 'answers locked after check');
  assert.deepEqual(errs, []);
  await close();
});

test('P8 timed practice expires and submits automatically (page.clock)', async () => {
  const { p, errs, close } = await L.newPage();
  await p.clock.install();
  await L.signup(p, 'p8@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'timed', len: 4 });
  await p.waitForSelector('#ucatTimerVal');
  const s = await L.sessionState(p);
  assert.ok(s.durationSec > 0 && s.deadline, 'timed session has a deadline');
  await L.answerCurrent(p, 0);
  await p.clock.fastForward((s.durationSec + 2) * 1000);
  await p.waitForSelector('.ucat-modal:has-text("Time is up")', { timeout: 8000 });
  assert.match(await L.modal(p).innerText(), /submitted/);
  await p.clock.fastForward(5000);
  await L.waitHash(p, /^\/app\/results\//, 8000);
  await p.waitForSelector('.ucat-res-big');
  assert.match(await p.locator('.ucat-res-sub').innerText(), /time ran out/);
  assert.deepEqual(errs, []);
  await close();
});

test('P9 second tab is read-only; takeover flips the lock', async () => {
  const { ctx, p, errs, close } = await L.newPage();
  await L.signup(p, 'p9@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  const url = p.url();
  const p2 = await ctx.newPage(); const errs2 = []; L.attach(p2, errs2);
  await p2.goto(url);
  await p2.waitForSelector('.ucat-banner.is-warn [data-act=p-takeover]');
  assert.ok(await p2.locator('.ucat-opt input').first().isDisabled(), 'answers disabled in second tab');
  assert.ok(await p2.locator('[data-act=p-flag]').isDisabled());
  await p2.click('[data-act=p-takeover]');
  await p2.waitForSelector('.ucat-banner.is-warn', { state: 'detached' });
  await p.waitForSelector('.ucat-banner.is-warn [data-act=p-takeover]', { timeout: 5000 });
  assert.ok(await p.locator('.ucat-opt input').first().isDisabled(), 'first tab now read-only');
  assert.deepEqual(errs, []); assert.deepEqual(errs2, []);
  await close();
});

test('P10 exit dialog: Keep practising keeps place; Save and leave returns to Overview with Resume', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p10@example.com');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 0);
  await p.click('[data-act=p-exit]');
  await p.waitForSelector('.ucat-modal [data-dlg=leave]');
  await L.modalFocused(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  assert.match(L.hash(p), /session/);
  await p.click('[data-act=p-exit]');
  await L.modal(p).locator('[data-dlg=leave]').click();
  await L.waitHash(p, /^\/app\/overview/);
  await p.waitForSelector('.ucat-hero');
  assert.match(await p.locator('.ucat-hero').innerText(), /Resume/);
  assert.match(await p.locator('.ucat-hero').innerText(), /1 of 4 answered/);
  assert.deepEqual(errs, []);
  await close();
});

test('P11 unknown session id: Not found, no page error, previous session stops ticking', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'p11@example.com');
  await p.goto(L.B + '#/app/practice/session/does-not-exist');
  await p.waitForSelector('.ucat-notfound');
  await p.waitForTimeout(300);
  const fresh = errs.splice(0);
  // open a real session, then jump to an unknown id
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  const id = L.hash(p).split('/').pop();
  await p.goto(L.B + '#/app/practice/session/does-not-exist');
  await p.waitForSelector('.ucat-notfound');
  await p.waitForTimeout(3500);
  const lockAge = await p.evaluate((i) => { const l = JSON.parse(localStorage.getItem('ucatLock:' + i) || 'null'); return l ? Date.now() - l.t : Infinity; }, id);
  assert.deepEqual(fresh, [], 'no uncaught errors on a fresh unknown session URL');
  assert.ok(lockAge > 2500, `previous session's lock is no longer refreshed (age ${lockAge} ms)`);
  assert.deepEqual(errs, []);
  await close();
});
