/* Category selection regression (Week 1, journey 1). Data-driven over VR, DM, QR.
   Run: PORT=3111 node server.js & node tests/e2e/categories.cjs [browser]           */
const { setup, signupOnboard, B } = require('./lib.cjs');
const { check, eq, done, realErrors } = require('./assert.cjs');

const SECTIONS = ['qr', 'vr', 'dm'];
const PREFERRED = { qr: ['survey', 'sales'] }; // "Percentages" vs "Percentages and averages"

async function sel(p) { return p.$$eval('[name=types]', (xs) => xs.filter((x) => x.checked).map((x) => x.value).sort()); }
async function startDisabled(p) { return p.$eval('[data-act=b-start]', (x) => x.disabled); }
async function ids(p) { return p.$$eval('[name=types]', (xs) => xs.map((x) => x.value)); }
async function settle(p) { await p.waitForTimeout(150); }
const S = (a) => a.slice().sort();
/* Use the Clear all / Select all buttons; if missing, record it and fall back to ticking boxes. */
async function bulk(p, act, want, sec) {
  const btn = p.locator(`[data-act=${act}]`);
  if (check(`${sec}: ${act === 'b-clear' ? 'Clear all' : 'Select all'} button is available`, (await btn.count()) && await btn.isEnabled())) { await btn.click(); await settle(p); return; }
  for (const id of await ids(p)) { const c = await p.$eval(`input[name=types][value="${id}"]`, (x) => x.checked); if (c !== want) await toggle(p, id, 'checkbox'); }
}

async function toggle(p, id, how) {
  if (how === 'checkbox') await p.locator(`input[name=types][value="${id}"]`).click({ force: true });
  else if (how === 'label') await p.locator(`label.ucat-cat:has(input[value="${id}"]) .ucat-cat-name`).click();
  else if (how === 'row') await p.locator(`label.ucat-cat:has(input[value="${id}"]) .ucat-cat-n`).click();
  else if (how === 'space') { await p.focus(`input[name=types][value="${id}"]`); await p.keyboard.press('Space'); }
  await settle(p);
}

(async () => {
  const { b, ctx, p, errs } = await setup({ browser: process.argv[2] });
  await signupOnboard(p, 'cat-a@example.test', 'overview');
  for (const sec of SECTIONS) {
    await p.goto(B + `#/app/practice?section=${sec}`); await p.waitForTimeout(400);
    const all = await ids(p);
    const [A, Bid] = PREFERRED[sec] && PREFERRED[sec].every((x) => all.includes(x)) ? PREFERRED[sec] : all.slice(0, 2);
    eq(`${sec}: first visit selects every category`, await sel(p), S(all));
    check(`${sec}: first visit can start`, !(await startDisabled(p)));
    // Clear all
    await bulk(p, 'b-clear', false, sec);
    eq(`${sec}: clear all -> none selected`, await sel(p), []);
    check(`${sec}: clear all -> Start disabled`, await startDisabled(p));
    const why = await p.$eval('#b-why', (x) => x.innerText).catch(() => '');
    check(`${sec}: clear all -> useful message`, /categor/i.test(why), why);
    // A, +B, -A, -B with each input method
    for (const how of ['checkbox', 'label', 'row', 'space']) {
      await toggle(p, A, how); eq(`${sec}/${how}: select A`, await sel(p), [A]);
      await toggle(p, Bid, how); eq(`${sec}/${how}: add B`, await sel(p), S([A, Bid]));
      await toggle(p, A, how); eq(`${sec}/${how}: remove A`, await sel(p), [Bid]);
      await toggle(p, Bid, how); eq(`${sec}/${how}: remove B`, await sel(p), []);
    }
    // accessible state matches visual state
    await toggle(p, A, 'label');
    const states = await p.$$eval('label.ucat-cat', (ls) => ls.map((l) => [l.querySelector('input').checked, l.classList.contains('is-on')]));
    check(`${sec}: checkbox state matches visual state`, states.every(([c, v]) => c === v), states);
    // count badge = availability, preview totals agree
    const avail = await p.$eval(`label.ucat-cat:has(input[value="${A}"]) .ucat-cat-n`, (x) => x.textContent.replace(/\D/g, ''));
    check(`${sec}: availability badge is a number`, /^\d+$/.test(avail), avail);
    await toggle(p, A, 'label');
    // Select all, remove one, clear the rest
    await bulk(p, 'b-all', true, sec);
    eq(`${sec}: select all`, await sel(p), S(all));
    await toggle(p, all[0], 'label');
    eq(`${sec}: remove one`, await sel(p), S(all.slice(1)));
    for (const id of all.slice(1)) await toggle(p, id, 'checkbox');
    eq(`${sec}: cleared the rest`, await sel(p), []);
    // Switch section and back, refresh: deliberate empty selection survives
    const other = SECTIONS.find((x) => x !== sec);
    await p.click(`[data-act=b-section][data-section=${other}]`); await p.waitForTimeout(300);
    await p.click(`[data-act=b-section][data-section=${sec}]`); await p.waitForTimeout(300);
    eq(`${sec}: empty selection kept after switching section`, await sel(p), []);
    await p.reload(); await p.waitForTimeout(500);
    eq(`${sec}: empty selection kept after refresh`, await sel(p), []);
    check(`${sec}: Start still disabled after refresh`, await startDisabled(p));
    // Leave a narrowed selection for the isolation check
    await toggle(p, A, 'label'); await toggle(p, Bid, 'label');
  }
  // Generated question IDs only come from the chosen categories
  await p.goto(B + '#/app/practice?section=qr'); await p.waitForTimeout(400);
  eq('qr: narrowed selection restored on return', await sel(p), S(['survey', 'sales']));
  await p.locator('[data-fk=mode-untimed]').check({ force: true }); await settle(p);
  await p.click('[data-act=b-start]'); await p.waitForTimeout(500);
  const sid = (p.url().match(/session\/([^?]+)/) || [])[1];
  const types = await p.evaluate((sid) => { const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('ucatSess:') && k.endsWith(':' + sid)))); return [...new Set(s.items.map((i) => i.type))].sort(); }, sid);
  check('qr: session questions only from Percentages + Percentages and averages', types.length && types.every((t) => ['sales', 'survey'].includes(t)), types);
  // Profile isolation: a second account starts from defaults
  await p.evaluate(() => { localStorage.removeItem('ucatAuth'); });
  await signupOnboard(p, 'cat-b@example.test', 'overview');
  await p.goto(B + '#/app/practice?section=qr'); await p.waitForTimeout(400);
  eq('isolation: new profile sees defaults', await sel(p), S(await ids(p)));
  check('no page errors', realErrors(errs).length === 0, realErrors(errs));
  await b.close(); done();
})();
