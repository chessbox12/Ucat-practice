/* QA: guest preview journey end to end (splash -> preview -> practice -> results -> refresh -> new tab -> exit / sign up). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

const storage = (p) => p.evaluate(() => ({ ss: Object.keys(sessionStorage), ls: Object.keys(localStorage) }));

test('Q1 splash "Preview without signing up" opens the guest dashboard with the banner', async () => {
  const { p, errs, close } = await L.newPage();
  await p.goto(L.ROOT);
  await p.click('text=Preview without signing up');
  await L.waitHash(p, /^\/app\/overview/);
  await p.waitForSelector('.ucat-guest-bar');
  const bar = (await p.locator('.ucat-guest-bar').innerText()).replace(/\s+/g, ' ');
  assert.match(bar, /Preview mode · Progress stays in this tab/);
  for (const l of ['Create account', 'Sign in', 'Exit preview']) assert.match(bar, new RegExp(l));
  assert.equal(await p.locator('form').count(), 0, 'no sign-in form on the guest dashboard');
  const st = await storage(p);
  assert.ok(st.ss.includes('ucatGuest'), 'ucatGuest in sessionStorage');
  assert.ok(!st.ls.some((k) => /guest/.test(k)), 'no guest keys in localStorage: ' + st.ls.join(','));
  const counts = await p.evaluate(() => Object.fromEntries(['vr', 'dm', 'qr'].map((s) => [s, UCATApp.published(s).length])));
  assert.deepEqual(counts, { vr: 16, dm: 12, qr: 40 });
  assert.match(await p.title(), /UCAT Mentor/);
  assert.deepEqual(errs, []);
  await close();
});

test('Q2 guest: mocks locked, settings limited, admin forbidden', async () => {
  const { p, errs, close } = await L.newPage();
  await p.goto(L.B + '#/preview');
  await p.waitForSelector('.ucat-guest-bar');
  for (const r of ['/app/mocks', '/app/mocks/diagnostic', '/app/mocks/full-a']) {
    await p.goto(L.B + '#' + r);
    await p.waitForSelector('.ucat-notfound:has-text("Full mocks need an account")');
  }
  await p.goto(L.B + '#/app/settings');
  await p.waitForSelector('.ucat-settings');
  const tabs = await p.locator('.ucat-settings [role=tab]').allInnerTexts();
  assert.deepEqual(tabs, ['Appearance', 'Accessibility']);
  await p.goto(L.B + '#/app/admin');
  await p.waitForSelector('.ucat-notfound');
  await p.goto(L.B + '#/onboarding');
  await p.waitForSelector('.ucat-notfound, .ucat-main');
  assert.equal(await p.locator('.ucat-onboard').count(), 0, 'guest never sees the onboarding form');
  // Observed (low): /onboarding for a guest renders the mocks lock copy ("Full mocks need an account").
  assert.deepEqual(errs, []);
  await close();
});

test('Q3 guest practice -> results -> refresh keeps data; new tab has none', async () => {
  const { ctx, p, errs, close } = await L.newPage();
  await p.goto(L.B + '#/preview');
  await p.waitForSelector('.ucat-guest-bar');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  assert.match(await L.txt(p), /./);
  await L.answerCurrent(p, 0);
  await p.click('[data-act=p-finish]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  await p.waitForSelector('.ucat-res-big');
  const st = await storage(p);
  assert.ok(st.ss.some((k) => /^ucatSess:guest/.test(k)), 'session stored in sessionStorage');
  assert.ok(!st.ls.some((k) => /^ucat(Data|Sess|Draft):guest/.test(k)), 'nothing guest-owned in localStorage');
  await p.reload();
  await p.waitForSelector('.ucat-res-big');
  await p.goto(L.B + '#/app/overview');
  await p.waitForSelector('.ucat-recent-row');
  // new tab: no guest, sent to login
  const p2 = await ctx.newPage(); const e2 = []; L.attach(p2, e2);
  await p2.goto(L.B + '#/app/overview');
  await L.waitHash(p2, /^\/login/);
  await p2.waitForSelector('#li-email');
  assert.deepEqual(errs, []); assert.deepEqual(e2, []);
  await close();
});

test('Q4 Exit preview warns about unfinished sets, clears guest data and goes to login', async () => {
  const { p, errs, close } = await L.newPage();
  await p.goto(L.B + '#/preview');
  await p.waitForSelector('.ucat-guest-bar');
  await L.buildPractice(p, { section: 'dm', mode: 'untimed', len: 2 });
  await p.click('[data-act=p-exit]');
  await L.modal(p).locator('[data-dlg=leave]').click();
  await L.waitHash(p, /^\/app\/overview/);
  await p.click('.ucat-guest-bar [data-act=sign-out]');
  await p.waitForSelector('.ucat-modal:has-text("Exit preview?")');
  assert.match(await L.modal(p).innerText(), /1 unfinished set/);
  // cancel keeps everything
  await L.modal(p).locator('[data-dlg=close]').click();
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  assert.ok((await storage(p)).ss.includes('ucatGuest'));
  await p.click('.ucat-guest-bar [data-act=sign-out]');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await L.waitHash(p, /^\/login/);
  const st = await storage(p);
  assert.ok(!st.ss.some((k) => /guest/i.test(k)), 'guest keys removed: ' + st.ss.join(','));
  await p.goto(L.B + '#/app/overview');
  await L.waitHash(p, /^\/login/);
  assert.deepEqual(errs, []);
  await close();
});

test('Q5 guest -> Create account from banner: account starts clean and lands on onboarding', async () => {
  const { p, errs, close } = await L.newPage();
  await p.goto(L.B + '#/preview');
  await p.waitForSelector('.ucat-guest-bar');
  await p.click('.ucat-guest-bar a:has-text("Create account")');
  await L.waitHash(p, /^\/signup/);
  await p.waitForSelector('#su-name');
  assert.equal(await p.locator('text=Back to home').count(), 0, 'no "Back to home" on auth screens');
  await p.fill('#su-name', 'From Guest'); await p.fill('#su-email', 'q5@example.com');
  await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
  await p.click('form button[type=submit]');
  await L.waitHash(p, /^\/onboarding/);
  const st = await storage(p);
  assert.ok(!st.ss.includes('ucatGuest'), 'guest ended on sign-up');
  assert.deepEqual(errs, []);
  await close();
});

test('Q6 splash section card carries next= through Create account and onboarding to that setup, no session started', async () => {
  const { p, errs, close } = await L.newPage();
  await p.goto(L.ROOT);
  await p.click('.lp-sub-card:has-text("Decision Making")');
  await L.waitHash(p, /^\/login\?next=/);
  await p.click('a:has-text("Create an account")');
  await L.waitHash(p, /^\/signup\?next=/);
  await p.fill('#su-name', 'Next User'); await p.fill('#su-email', 'q6@example.com');
  await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
  await p.click('form button[type=submit]');
  await L.waitHash(p, /^\/onboarding\?next=/);
  for (let i = 0; i < 3; i++) {
    if (i === 0) await p.check('input[name=notBooked]');
    await p.click('.ucat-onboard form button[type=submit]');
    if (i < 2) await p.waitForSelector(`.ucat-steps li:nth-child(${i + 2})[aria-current=step]`);
  }
  await L.waitHash(p, /^\/app\/practice\?section=dm/);
  await p.waitForSelector('.ucat-builder');
  assert.equal(await p.locator('.ucat-sec-tile.is-on').getAttribute('data-section'), 'dm');
  const n = await p.evaluate(async () => (await UCATApp.db.listSessions()).length);
  assert.equal(n, 0, 'no session created');
  assert.deepEqual(errs, []);
  await close();
});
