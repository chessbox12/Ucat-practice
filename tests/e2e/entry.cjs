/* Entry, accounts and navigation (Week 1, journey 2). Runs at the deployed base path:
   PORT=3111 node server.js &  node tests/e2e/entry.cjs [chromium|firefox|webkit]
   Synthetic accounts only (*.example.test), all stored in the test browser.           */
const pw = require('playwright');
const { check, eq, done, realErrors } = require('./assert.cjs');
const HOME = process.env.UCAT_HOME || 'http://localhost:3111/Ucat-practice/';
const APP = HOME + 'practice.html';
const browserName = process.argv[2] || process.env.UCAT_BROWSER || 'chromium';

async function newPage(b, vp = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await b.newContext(Object.assign({ viewport: vp }, extra));
  const p = await ctx.newPage(); p.errs = []; p.bad = [];
  await p.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.outside = []; p.on('request', (r) => { const u = r.url(); if (u.startsWith('http://localhost') && !u.startsWith(HOME)) p.outside.push(u); });
  p.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith('http://localhost')) p.bad.push(r.status() + ' ' + r.url()); });
  p.on('dialog', (d) => { p.errs.push('native dialog ' + d.message()); d.dismiss(); });
  return p;
}
const w = (p, ms = 350) => p.waitForTimeout(ms);
async function fillSignup(p, email) {
  await p.fill('#su-name', 'Synthetic Student'); await p.fill('#su-email', email);
  await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
  await p.locator('form button[type=submit]').click(); await w(p, 500);
}
async function finishOnboarding(p) {
  for (let i = 0; i < 4 && p.url().includes('onboarding'); i++) {
    if (i === 0) await p.check('input[name=notBooked]').catch(() => {});
    await p.locator('form button[type=submit]').click(); await w(p, 400);
  }
}
const route = (p) => decodeURIComponent(p.url().split('#')[1] || '');
const sessions = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ucatSess:')).length);

(async () => {
  const b = await pw[browserName].launch();
  // 1. Landing at the deployed base path
  { const p = await newPage(b); await p.goto(HOME); await w(p);
    check('landing: title keeps UCAT Mentor brand', /UCAT Mentor/.test(await p.title()), await p.title());
    check('landing: every local asset loads at /Ucat-practice/', p.bad.length === 0, p.bad);
    check('landing: no asset requested outside the base path', p.outside.length === 0, p.outside);
    await p.click('.lp-login'); await w(p, 500);
    check('app: no asset requested outside the base path', p.outside.length === 0, p.outside);
    check('landing: Log in opens sign in', route(p).startsWith('/login') && await p.locator('#li-email').count() === 1, p.url());
    check('auth: brand is UCAT Mentor', (await p.innerText('.ucat-logo-auth')).includes('UCAT Mentor'));
    check('auth: browser title is UCAT Mentor', /· UCAT Mentor$/.test(await p.title()), await p.title());
    const home = await p.getAttribute('.ucat-auth-note a', 'href');
    await p.click('.ucat-auth-note a'); await w(p);
    check('auth: Back to home returns to the landing at the base path', p.url() === HOME + 'index.html' || p.url() === HOME, home + ' -> ' + p.url());
    await p.click('.lp-actions .lp-btn-primary'); await w(p, 500);
    check('landing: Start practising opens sign up', route(p).startsWith('/signup'));
    check('landing+auth: no page errors', realErrors(p.errs).length === 0, p.errs);
    await p.context().close(); }

  // 2. Section deep links survive sign-up -> onboarding, without starting a session or timer
  for (const sec of ['qr', 'vr', 'dm']) {
    const p = await newPage(b); await p.goto(`${APP}#/app/practice?section=${sec}`); await w(p, 500);
    check(`${sec} link: signed-out visitor is asked to sign in, destination kept`, route(p).startsWith('/login') && route(p).includes(`section=${sec}`), route(p));
    await p.click('.ucat-auth-alt a'); await w(p);
    check(`${sec} link: Create an account keeps destination`, route(p).startsWith('/signup') && route(p).includes(`section=${sec}`), route(p));
    // cancellation: go back to sign in and then to sign up again
    await p.click('.ucat-auth-alt a'); await w(p);
    check(`${sec} link: Sign in (cancel sign up) keeps destination`, route(p).startsWith('/login') && route(p).includes(`section=${sec}`), route(p));
    await p.click('.ucat-auth-alt a'); await w(p);
    await fillSignup(p, `entry-${sec}@example.test`);
    check(`${sec} link: onboarding keeps destination`, route(p).startsWith('/onboarding') && route(p).includes(`section=${sec}`), route(p));
    await finishOnboarding(p);
    check(`${sec} link: lands on ${sec.toUpperCase()} setup`, route(p).startsWith('/app/practice') && await p.locator(`.ucat-sec-tile.is-on[data-section=${sec}]`).count() === 1, route(p));
    check(`${sec} link: no session or timer started`, (await sessions(p)) === 0 && await p.locator('.ucat-timer, [data-act=p-finish]').count() === 0);
    check(`${sec} link: signed-in title is UCAT Mentor`, /· UCAT Mentor$/.test(await p.title()) && (await p.innerText('.ucat-sidebar .ucat-logo')).includes('UCAT Mentor'), await p.title());
    // sign out, follow the link again, sign in: returns to the same setup
    await p.evaluate(() => localStorage.removeItem('ucatAuth'));
    await p.goto(`${APP}#/app/practice?section=${sec}`); await w(p, 400);
    await p.fill('#li-email', `entry-${sec}@example.test`); await p.fill('#li-pw', 'Password123!'); await p.locator('form button[type=submit]').click(); await w(p, 500);
    check(`${sec} link: sign in returns to ${sec.toUpperCase()} setup`, route(p).startsWith('/app/practice') && await p.locator(`.ucat-sec-tile.is-on[data-section=${sec}]`).count() === 1, route(p));
    check(`${sec} link: no page errors`, realErrors(p.errs).length === 0, p.errs);
    await p.context().close();
  }

  // 3. Unsafe next is ignored, wrong password, recovery does not send
  { const p = await newPage(b); await p.goto(`${APP}#/login?next=${encodeURIComponent('//evil.example/x')}`); await w(p);
    await p.fill('#li-email', 'nobody@example.test'); await p.fill('#li-pw', 'Wrong123'); await p.locator('form button[type=submit]').click(); await w(p, 400);
    check('sign in: wrong details show an error', (await p.innerText('.ucat-form-error')).length > 0);
    await p.click('.ucat-auth-link'); await w(p);
    await p.fill('#fp-email', 'nobody@example.test'); await p.locator('form button[type=submit]').click(); await w(p, 400);
    check('recovery: says no email was sent (local accounts)', /no email was sent/i.test(await p.innerText('.ucat-form-result')));
    await p.click('.ucat-auth-alt a'); await w(p);
    check('recovery: back to sign in', route(p).startsWith('/login'));
    await p.evaluate(() => localStorage.clear());
    await p.goto(`${APP}#/signup?next=${encodeURIComponent('//evil.example/x')}`); await w(p);
    await fillSignup(p, 'entry-next@example.test'); await finishOnboarding(p);
    check('unsafe next is ignored', !route(p).includes('evil'), route(p));
    await p.context().close(); }

  // 4. Mobile menu, focus, dark theme, fixed desktop nav
  { const p = await newPage(b, { width: 390, height: 844 }); await p.goto(`${APP}#/signup`); await w(p);
    await fillSignup(p, 'entry-mobile@example.test'); await finishOnboarding(p);
    await p.goto(`${APP}#/app/practice?section=qr`); await w(p, 500);
    await p.click('[data-act=drawer-open]'); await w(p, 300);
    check('mobile: menu opens and focuses first item', await p.evaluate(() => document.activeElement.classList.contains('ucat-nav-item')));
    await p.keyboard.press('Escape'); await w(p, 200);
    check('mobile: Esc closes menu and returns focus', await p.evaluate(() => !document.querySelector('.ucat-app.drawer-open') && document.activeElement.matches('[data-act=drawer-open]')));
    const sticky = await p.evaluate(() => getComputedStyle(document.querySelector('.ucat-startbar')).position);
    check('mobile: Start bar is sticky', sticky === 'sticky' || sticky === 'fixed', sticky);
    await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('ucatData:')); const d = JSON.parse(localStorage.getItem(k)); d.prefs.theme = 'dark'; localStorage.setItem(k, JSON.stringify(d)); });
    await p.reload(); await w(p, 500);
    check('dark theme applies', await p.evaluate(() => document.querySelector('#ucatApp').classList.contains('ucat-dark')));
    check('mobile: no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.context().close(); }
  { const p = await newPage(b); await p.goto(`${APP}#/signup`); await w(p);
    await fillSignup(p, 'entry-desk@example.test'); await finishOnboarding(p);
    await p.goto(`${APP}#/app/learn`); await w(p, 400);
    const y0 = await p.evaluate(() => document.querySelector('.ucat-sidebar').getBoundingClientRect().top);
    await p.mouse.wheel(0, 1500); await w(p, 300);
    const y1 = await p.evaluate(() => document.querySelector('.ucat-sidebar').getBoundingClientRect().top);
    check('desktop: sidebar stays fixed while scrolling', y0 === y1, [y0, y1]);
    check('desktop: no link back to the splash inside the app nav', await p.locator('.ucat-sidebar a[href*="index.html"]').count() === 0);
    check('desktop: skip link is the first focusable element', await p.evaluate(() => document.querySelector('#ucatApp a[href], #ucatApp button').classList.contains('ucat-skip')));
    await p.focus('.ucat-skip'); await p.keyboard.press('Enter'); await w(p, 200);
    check('desktop: skip link moves focus to the main content', await p.evaluate(() => document.activeElement.id === 'ucatMain'));
    await p.context().close(); }
  await b.close(); done();
})();
