/* Route sweep: every app route at 390x844 and 1440x900, light and dark, at the deployed base path.
   Asserts no page errors, no horizontal overflow, a heading, the UCAT Mentor title. Screenshots go to
   $UCAT_SHOTS (default /tmp/ucat-w1/sweep). node tests/e2e/sweep.cjs [chromium|firefox|webkit]   */
const fs = require('fs');
const { setup, signupOnboard } = require('./lib.cjs');
const { check, done, realErrors } = require('./assert.cjs');
const B = process.env.UCAT_BASE || 'http://localhost:3111/Ucat-practice/practice.html';
const OUT = process.env.UCAT_SHOTS || '/tmp/ucat-w1/sweep'; fs.mkdirSync(OUT, { recursive: true });
const ROUTES = ['/app/overview', '/app/practice?section=vr', '/app/practice?section=dm', '/app/practice?section=qr', '/app/mocks', '/app/mocks/diagnostic',
  '/app/notebook', '/app/progress', '/app/learn', '/app/learn/vr-tfc', '/app/planner', '/app/settings', '/app/help', '/app/admin', '/app/nope'];
// Known placeholders (marked separately, not failures): SJ has no questions ("Soon"), admin is admin-only, unknown route = Not found.
const PLACEHOLDER = { '/app/nope': 'Not found page' };
(async () => {
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const scheme of ['light', 'dark']) {
    const { b, p, errs } = await setup({ browser: process.argv[2], ctx: { viewport: { width: w, height: h }, colorScheme: scheme } });
    const BASE = B; require('./lib.cjs'); // signup at the base path
    await p.goto(BASE + '#/signup'); await p.waitForTimeout(300);
    await p.fill('#su-name', 'Sweep Student'); await p.fill('#su-email', `sweep-${w}-${scheme}@example.test`); await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(500);
    for (let i = 0; i < 4 && p.url().includes('onboarding'); i++) { if (i === 0) await p.check('input[name=notBooked]').catch(() => {}); if (await p.locator('input[name=start]').count()) await p.check('input[name=start][value=dashboard]'); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(400); }
    for (const r of ROUTES) {
      const before = realErrors(errs).length;
      await p.goto(BASE + '#' + r); await p.waitForTimeout(450);
      const tag = `${w}-${scheme}`;
      const info = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: !!document.querySelector('#ucatApp h1, #ucatApp h2'), dark: document.querySelector('#ucatApp').classList.contains('ucat-dark'), title: document.title }));
      check(`${tag} ${r}: no page errors`, realErrors(errs).length === before, realErrors(errs).slice(before));
      check(`${tag} ${r}: no horizontal overflow`, info.over <= 0, info.over);
      check(`${tag} ${r}: has a heading`, info.h);
      check(`${tag} ${r}: UCAT Mentor title`, /UCAT Mentor$/.test(info.title), info.title);
      check(`${tag} ${r}: ${scheme} theme applied`, info.dark === (scheme === 'dark'));
      if (PLACEHOLDER[r]) console.log(`NOTE placeholder ${r}: ${PLACEHOLDER[r]}`);
      await p.screenshot({ path: `${OUT}/${tag}${r.replace(/[\/?=]/g, '_')}.png` });
    }
    await b.close();
  }
  done();
})();
