const { chromium } = require('playwright');
const ROOT = process.env.UCAT_BASE || 'http://localhost:3111/Ucat-practice/';
const B = ROOT + 'practice.html';
async function setup(opts = {}) {
  const b = await chromium.launch(); const ctx = await b.newContext(Object.assign({ viewport: { width: 1360, height: 900 } }, opts.ctx || {}));
  const p = await ctx.newPage(); const errs = [];
  await p.route(/^(?!http:\/\/localhost)/, r => r.abort());
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource: net::ERR_FAILED/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  p.on('requestfailed', r => { if (/^http:\/\/localhost/.test(r.url())) errs.push('REQFAIL ' + r.url()); });
  p.on('dialog', d => { errs.push('NATIVE DIALOG ' + d.message()); d.dismiss(); });
  return { b, ctx, p, errs };
}
async function signupOnboard(p, email = 't@example.com', start) {
  await p.goto(B + '#/signup'); await p.waitForTimeout(300);
  await p.fill('#su-name', 'Test User'); await p.fill('#su-email', email); await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
  const chk = p.locator('form input[type=checkbox]'); for (let i = 0; i < await chk.count(); i++) await chk.nth(i).check();
  await p.locator('form button[type=submit]').click(); await p.waitForTimeout(500);
  for (let i = 0; i < 4 && p.url().includes('onboarding'); i++) {
    if (i === 0) await p.check('input[name=notBooked]').catch(() => {});
    if (start && await p.locator('input[name=start]').count()) await p.check(`input[name=start][value=${start === 'overview' ? 'dashboard' : start}]`);
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(400);
    const e = p.locator('.ucat-form-error:visible'); if (await e.count()) console.log('OB error:', await e.innerText());
  }
}
const txt = async (p) => (await p.locator('.ucat-view').innerText()).replace(/\s+/g, ' ');
module.exports = { setup, signupOnboard, B, ROOT, txt };
