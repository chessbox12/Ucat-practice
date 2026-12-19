/* Entry, auth and navigation contracts: splash links, section kept through
 * every auth screen, preview, next validation, sign-out, branding, no collapse. */
const test = require('node:test');
const assert = require('node:assert');
const { ROOT, B, newPage, closeBrowser, signup, login, hash, waitHash } = require('./qa-lib.cjs');
const H1 = { login: 'Welcome back', signup: 'Create your account', forgot: 'Reset your password' };
/* Click a link, then wait for both the URL and the rendered screen (rendering is async). */
async function nav(p, link, page, re) {
  await p.locator('.ucat-auth-card a', { hasText: link }).first().click();
  await waitHash(p, re);
  await p.waitForFunction((t) => (document.querySelector('.ucat-auth-card h1') || {}).textContent === t, H1[page]);
}
test.after(closeBrowser);

test('splash links: Log in, Get started, Preview, section cards, SJT unavailable', async () => {
  const P = await newPage(); const { p } = P;
  try {
    await p.goto(ROOT);
    assert.match(await p.title(), /UCAT Mentor/);
    assert.match(await p.getAttribute('header a:has-text("Log in")', 'href'), /practice\.html#\/login$/);
    assert.match(await p.getAttribute('a:has-text("Get started") >> nth=0', 'href'), /practice\.html#\/login$/);
    for (const s of ['vr', 'dm', 'qr']) assert.ok((await p.locator(`a.lp-sub-card[href*="section%3D${s}"]`).count()) === 1);
    assert.strictEqual(await p.locator('.lp-sub-card.is-soon a, a.lp-sub-card:has-text("Situational")').count(), 0);
    assert.ok(await p.locator('#subtests').count() && await p.locator('#how').count(), 'section anchors kept');
    await p.click('a:has-text("Preview without signing up")');
    await waitHash(p, /^\/app\/overview$/);
    await p.waitForSelector('.ucat-guest-bar');
    assert.match((await p.locator('.ucat-guest-bar').innerText()).replace(/\s+/g, ' '), /Preview mode · Progress stays in this tab/);
  } finally { await P.close(); }
});

for (const sec of ['vr', 'dm', 'qr']) {
  test(`${sec.toUpperCase()} card keeps the section through sign-up and onboarding, no timer`, async () => {
    const P = await newPage(); const { p } = P;
    try {
      await p.goto(ROOT); await p.click(`a.lp-sub-card[href*="section%3D${sec}"]`);
      await waitHash(p, new RegExp(`^/login\\?next=/app/practice\\?section=${sec}$`));
      await p.waitForSelector('#li-email');
      await nav(p, 'Forgot password?', 'forgot', new RegExp(`^/forgot\\?next=/app/practice\\?section=${sec}$`));
      await nav(p, 'Back to sign in', 'login', new RegExp(`^/login\\?next=/app/practice\\?section=${sec}$`));
      await nav(p, 'Create an account', 'signup', new RegExp(`^/signup\\?next=/app/practice\\?section=${sec}$`));
      await nav(p, 'Sign in', 'login', /^\/login\?next=/);
      await nav(p, 'Create an account', 'signup', /^\/signup\?next=/);
      await p.fill('#su-name', 'S'); await p.fill('#su-email', sec + '@example.com'); await p.fill('#su-pw', 'Password123'); await p.fill('#su-pw2', 'Password123');
      await p.click('form button[type=submit]'); await waitHash(p, /^\/onboarding\?next=/);
      for (const step of ['Exam', 'Study', 'Start']) {
        await p.waitForFunction((t) => /\b/.test(t) && (document.querySelector('.ucat-steps [aria-current=step]') || {}).textContent?.includes(t), step);
        if (step === 'Exam') await p.check('input[name=notBooked]');
        await p.click('form button[type=submit]');
      }
      await waitHash(p, new RegExp(`^/app/practice\\?section=${sec}$`));
      await p.waitForSelector('[data-act=b-start]');
      assert.strictEqual(await p.locator('.ucat-sec-tile.is-on').getAttribute('data-section'), sec);
      const sessions = await p.evaluate(() => UCATApp.db.listSessions());
      assert.strictEqual(sessions.length, 0, 'no session or timer started');
      // Back must not return to the auth screens.
      await p.goBack(); await p.waitForTimeout(300); assert.ok(!/^\/(login|signup|onboarding)/.test(hash(p)), 'back went to ' + hash(p));
    } finally { await P.close(); }
  });
}

test('preview from a section card opens that section in guest mode', async () => {
  const P = await newPage(); const { p } = P;
  try {
    await p.goto(B + '#/login?next=%2Fapp%2Fpractice%3Fsection%3Ddm');
    await p.click('a:has-text("Preview without signing up")');
    await waitHash(p, /^\/app\/practice\?section=dm$/); await p.waitForSelector('.ucat-guest-bar');
    assert.strictEqual(await p.locator('.ucat-sec-tile.is-on').getAttribute('data-section'), 'dm');
  } finally { await P.close(); }
});

test('next is validated: external, protocol-relative and player routes are ignored', async () => {
  const P = await newPage(); const { p } = P;
  try {
    await signup(p, 'nx@example.com');
    const r = await p.evaluate(() => ['https://evil.test', '//evil.test/x', '/app/practice/session/abc', 'javascript:alert(1)', '/app/progress', '/app/practice?section=qr', '/nope'].map((n) => UCATApp.safeNext(n)));
    assert.deepStrictEqual(r, [null, null, null, null, '/app/progress', '/app/practice?section=qr', null]);
    await p.evaluate(() => UCATApp.auth.signOut());
    await login(p, 'nx@example.com', 'Password123!', 'https://evil.test');
    await waitHash(p, /^\/app\/overview$/);
  } finally { await P.close(); }
});

test('auth screens say UCAT Mentor, have no splash link, Show sits inside the field', async () => {
  const P = await newPage(); const { p } = P;
  try {
    for (const r of ['/login', '/signup', '/forgot']) {
      await p.goto(B + '#' + r); await p.waitForSelector('.ucat-auth-card');
      const t = await p.locator('.ucat-auth-card').innerText();
      assert.match(t, /UCAT Mentor/); assert.doesNotMatch(t, /Studio|Back to home/);
      assert.match(await p.title(), /UCAT Mentor$/); assert.doesNotMatch(await p.title(), /Studio/);
      assert.match(await p.locator('.ucat-auth-note').innerText(), /stored in this browser only/);
    }
    await p.goto(B + '#/login'); await p.waitForSelector('#li-pw');
    const g = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const i = r('#li-pw'), b = r('.ucat-pw-toggle'), h = [...document.querySelectorAll('.ucat-auth-head > *')].map((e) => { const x = e.getBoundingClientRect(); return x.left + x.width / 2; }), card = r('.ucat-auth-card');
      const sub = r('.ucat-btn-primary'), alt = r('.ucat-auth-alt');
      return { inside: b.left >= i.left && b.right <= i.right && b.top >= i.top && b.bottom <= i.bottom, vc: Math.abs((b.top + b.bottom) / 2 - (i.top + i.bottom) / 2), centres: h.map((c) => Math.abs(c - (card.left + card.width / 2))), gap: alt.top - sub.bottom };
    });
    assert.ok(g.inside, 'Show is inside the input'); assert.ok(g.vc <= 2, 'Show vertically centred');
    assert.ok(g.centres.every((d) => d <= 2), 'title group centred: ' + g.centres); assert.ok(g.gap >= 14, 'space above account link: ' + g.gap);
    await p.click('.ucat-pw-toggle'); assert.strictEqual(await p.getAttribute('#li-pw', 'type'), 'text');
    await p.click('.ucat-pw-toggle'); assert.strictEqual(await p.getAttribute('#li-pw', 'type'), 'password');
  } finally { await P.close(); }
});

test('signed-in student: root and login go to Overview; logo goes Home; sign out hides data', async () => {
  const P = await newPage(); const { p } = P;
  try {
    await signup(p, 'ret@example.com');
    await p.goto(ROOT); await waitHash(p, /^\/app\/overview$/);
    await p.goto(B + '#/login'); await waitHash(p, /^\/app\/overview$/);
    await p.goto(B + '#/app/progress'); await p.waitForSelector('.ucat-main');
    await p.click('.ucat-logo'); await waitHash(p, /^\/app\/overview$/);
    assert.strictEqual(await p.locator('.ucat-collapse-btn, .ucat-menu-btn, [data-act=collapse], [data-act=drawer-open]').count(), 0, 'no collapse or hamburger');
    assert.strictEqual(await p.locator('.ucat-nav .ucat-nav-label:visible').count(), 7, 'all labels visible');
    await p.goto(B + '#/app/results/x'); await p.waitForSelector('.ucat-main');
    assert.strictEqual(await p.locator('.ucat-nav .is-active').innerText(), 'Practice', 'parent stays active on nested route');
    await p.click('.ucat-profile-btn'); await p.click('#ucatProfileMenu [data-act=sign-out]');
    await p.locator('.ucat-modal button.ucat-btn-primary').click(); await waitHash(p, /^\/login/);
    await p.goBack(); await p.waitForTimeout(300); assert.match(hash(p), /^\/login/); assert.strictEqual(await p.locator('.ucat-sidebar').count(), 0);
    await p.reload(); await p.waitForSelector('.ucat-auth-card');
  } finally { await P.close(); }
});

test('two profiles in one browser keep their own data', async () => {
  const P = await newPage(); const { p } = P;
  try {
    await signup(p, 'a@example.com', { name: 'Alpha' });
    await p.evaluate(() => UCATApp.db.setBookmark('qr-phone-plans-1-q1', true));
    await p.evaluate(() => UCATApp.auth.signOut());
    await signup(p, 'b@example.com', { name: 'Beta' });
    assert.deepStrictEqual(await p.evaluate(() => UCATApp.db.bookmarks()), {});
    await p.evaluate(() => UCATApp.auth.signOut());
    await login(p, 'a@example.com');
    assert.ok((await p.evaluate(() => UCATApp.db.bookmarks()))['qr-phone-plans-1-q1']);
  } finally { await P.close(); }
});
