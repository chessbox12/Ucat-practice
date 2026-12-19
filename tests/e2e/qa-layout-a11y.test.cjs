/* QA: responsive layout (no page-wide horizontal overflow), player fit, sidebar,
 * accessibility smoke and page-error sweep. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

const WIDTHS = [320, 390, 768, 1024, 1440];
const ROUTES = ['/app/overview', '/app/practice?section=vr', '/app/practice?section=dm', '/app/practice?section=qr', '/app/mocks', '/app/mocks/full-a', '/app/notebook', '/app/progress', '/app/learn', '/app/learn/vr-tfc', '/app/planner', '/app/planner?view=list', '/app/settings', '/app/help', '/app/admin', 'RESULTS', 'REVIEW'];

async function seeded(theme) {
  const t = await L.newPage({ ctx: { colorScheme: theme } });
  const { p } = t;
  await L.signup(p, `lay-${theme}@example.com`);
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await L.answerCurrent(p, 0);
  await p.click('[data-act=p-finish]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  t.results = L.hash(p).split('?')[0];
  const s = await p.evaluate(async (id) => UCATApp.db.getSession(id), t.results.split('/').pop());
  t.review = t.results + '/question/' + encodeURIComponent(s.items[0].qid);
  return t;
}

for (const theme of ['light', 'dark']) {
  test(`Y1 no page-wide horizontal overflow on main routes (${theme})`, async () => {
    const t = await seeded(theme); const { p, errs } = t;
    const bad = [];
    for (const w of WIDTHS) {
      await p.setViewportSize({ width: w, height: 800 });
      for (const r0 of ROUTES) {
        const r = r0 === 'RESULTS' ? t.results : r0 === 'REVIEW' ? t.review : r0;
        await p.goto(L.B + '#' + r);
        await p.waitForSelector('.ucat-main > *');
        await p.waitForTimeout(80);
        assert.equal(await p.locator('#ucatApp.ucat-dark').count() > 0, theme === 'dark', 'theme applied');
        const o = await L.hOverflow(p);
        if (o > 1) { bad.push(`${w}px ${r} overflow ${o}px`); await L.shot(p, `overflow-${theme}-${w}-${r0.replace(/\W+/g, '_')}`, true); }
      }
      // auth screen + splash too
      await p.goto(L.ROOT + 'practice.html#/app/overview');
    }
    assert.deepEqual(bad, [], 'routes with horizontal overflow');
    assert.deepEqual(errs, []);
    await t.close();
  });
}

test('Y2 auth screens and splash have no horizontal overflow (320-1440)', async () => {
  const { p, errs, close } = await L.newPage();
  const bad = [];
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const u of [L.ROOT, L.B + '#/login', L.B + '#/signup', L.B + '#/forgot']) {
      await p.goto(u); await p.waitForLoadState('domcontentloaded'); await p.waitForTimeout(100);
      const o = await L.hOverflow(p); if (o > 1) { bad.push(`${w}px ${u} ${o}px`); await L.shot(p, `overflow-auth-${w}`, true); }
    }
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(errs, []);
  await close();
});

test('Y3 sidebar: always expanded on desktop, labelled horizontal strip below 900px, no hamburger/collapse', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'side@example.com');
  assert.equal(await p.locator('[aria-label*="ollapse" i], [aria-label*="menu" i][aria-controls=ucatSidebar], .ucat-hamburger, .ucat-drawer').count(), 0);
  const desk = await p.locator('.ucat-sidebar').boundingBox();
  assert.ok(desk.width > 150 && desk.height > 600, 'tall expanded sidebar on desktop');
  assert.ok(await p.locator('.ucat-nav-label:has-text("Planner")').isVisible());
  await p.setViewportSize({ width: 390, height: 800 });
  await p.waitForTimeout(100);
  const m = await p.locator('.ucat-sidebar').boundingBox();
  assert.ok(m.width >= 380 && m.height < 120, `horizontal strip at 390px (got ${JSON.stringify(m)})`);
  assert.ok(await p.locator('.ucat-nav-label:has-text("Overview")').isVisible(), 'labels visible in strip');
  const nav = await p.locator('.ucat-nav').evaluate((n) => ({ sw: n.scrollWidth, cw: n.clientWidth, ox: getComputedStyle(n).overflowX }));
  assert.equal(nav.ox, 'auto'); assert.ok(nav.sw > nav.cw, 'strip scrolls horizontally');
  await p.goto(L.B + '#/app/planner');
  await p.waitForSelector('.ucat-planner');
  const act = await p.locator('.ucat-nav-item.is-active').boundingBox();
  assert.ok(act.x >= 0 && act.x + act.width <= 390 + 1, 'active item scrolled into view');
  await L.shot(p, 'sidebar-390');
  assert.deepEqual(errs, []);
  await close();
});

test('Y4 player at 1360x900 with a short question has no page scrollbars', async () => {
  const { p, errs, close } = await L.newPage({ ctx: { viewport: { width: 1360, height: 900 } } });
  await L.signup(p, 'fit@example.com');
  await L.buildPractice(p, { section: 'dm', mode: 'timed', len: 2 });
  await p.waitForTimeout(400);
  const d = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  await L.shot(p, 'player-1360');
  assert.ok(d.sh <= d.ch, `no vertical page scroll (${d.sh} > ${d.ch})`);
  assert.ok(d.sw <= d.cw, `no horizontal page scroll (${d.sw} > ${d.cw})`);
  assert.deepEqual(errs, []);
  await close();
});

test('Y5 keyboard: Tab reaches skip link, nav, profile and main controls; focus is visible', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'tab@example.com');
  await p.goto(L.B + '#/app/practice?section=vr');
  await p.waitForSelector('.ucat-builder');
  // Start sequential focus navigation from the top of the document (test-only probe element, removed at once).
  await p.evaluate(() => { const b = document.createElement('button'); document.body.prepend(b); b.focus(); b.remove(); });
  const seen = [];
  let outlineOk = false;
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press('Tab');
    const info = await p.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { cls: a.className && a.className.baseVal === undefined ? String(a.className) : '', act: a.dataset ? a.dataset.act || '' : '', text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 30), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== 'none' }; });
    seen.push(info);
    if (/ucat-nav-item/.test(info.cls) && (info.outline || info.shadow)) outlineOk = true;
  }
  assert.match(seen[0].cls, /ucat-skip/, 'first Tab is the skip link');
  assert.ok(seen.some((x) => /ucat-nav-item/.test(x.cls) && /Overview/.test(x.text)), 'reaches nav');
  assert.ok(seen.some((x) => x.act === 'profile-menu'), 'reaches profile menu');
  assert.ok(seen.some((x) => x.act === 'theme-menu'), 'reaches theme menu');
  assert.ok(seen.some((x) => x.act === 'b-section'), 'reaches subtest tiles in main');
  assert.ok(outlineOk, 'nav items show a visible focus indicator');
  // skip link moves focus to main
  await p.evaluate(() => { const b = document.createElement('button'); document.body.prepend(b); b.focus(); b.remove(); });
  await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'ucatMain');
  assert.deepEqual(errs, []);
  await close();
});

test('Y6 Escape closes dialogs/menus and returns focus to the trigger', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'esc@example.com');
  // dialog
  await p.focus('[data-act=o-date]');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.ucat-modal');
  await L.modalFocused(p);
  // focus trap: Tab many times stays inside
  for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
  assert.ok(await p.evaluate(() => document.querySelector('.ucat-modal').contains(document.activeElement)), 'focus trapped in dialog');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'o-date');
  // menu
  await p.focus('[data-act=profile-menu]');
  await p.keyboard.press('Enter');
  await p.waitForSelector('#ucatProfileMenu:not([hidden])');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#ucatProfileMenu[hidden]', { state: 'attached' });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'profile-menu');
  assert.equal(await p.getAttribute('[data-act=profile-menu]', 'aria-expanded'), 'false');
  // player navigator
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await p.focus('[data-act=p-nav]');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.ucat-modal .ucat-nav-grid');
  await L.modalFocused(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'p-nav');
  assert.deepEqual(errs, []);
  await close();
});

test('Y7 buttons, links and form controls have accessible names on main routes', async () => {
  const t = await seeded('light'); const { p, errs } = t;
  const bad = [];
  const routes = ROUTES.map((r) => (r === 'RESULTS' ? t.results : r === 'REVIEW' ? t.review : r)).concat(['/login']);
  for (const r of routes) {
    await p.goto(L.B + '#' + r);
    await p.waitForSelector('.ucat-main > *, .ucat-auth');
    const miss = await p.evaluate(() => {
      const name = (el) => {
        const lb = el.getAttribute('aria-labelledby');
        if (lb) return lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim();
        if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
        if (el.labels && el.labels.length) return Array.from(el.labels).map((l) => l.textContent).join(' ').trim();
        if (el.closest('label')) return el.closest('label').textContent.trim();
        return (el.textContent || el.getAttribute('title') || el.value || '').trim();
      };
      const out = [];
      document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=menuitem]').forEach((el) => {
        if (!el.getClientRects().length && el.type !== 'radio' && el.type !== 'checkbox') return;
        if (!name(el)) out.push(el.outerHTML.slice(0, 120));
      });
      return out;
    });
    miss.forEach((m) => bad.push(r + ' :: ' + m));
  }
  assert.deepEqual(bad, [], 'controls without an accessible name');
  assert.deepEqual(errs, []);
  await t.close();
});

test('Y8 page error sweep: every route, signed out, guest and student', async () => {
  const { p, errs, close } = await L.newPage();
  const all = ['/login', '/signup', '/forgot', '/reset', '/nope'];
  for (const r of all.concat(['/app/overview', '/app/practice/session/x'])) { await p.goto(L.B + '#' + r); await p.waitForSelector('.ucat-auth, .ucat-main, .ucat-notfound'); }
  await p.goto(L.B + '#/preview'); await p.waitForSelector('.ucat-guest-bar');
  for (const r of ROUTES.filter((x) => x[0] === '/')) { await p.goto(L.B + '#' + r); await p.waitForSelector('.ucat-main > *'); }
  await L.signup(p, 'sweep@example.com');
  for (const r of ROUTES.filter((x) => x[0] === '/').concat(['/app/results/nope', '/app/practice/session/nope', '/app/mocks/nope', '/app/unknown'])) {
    await p.goto(L.B + '#' + r); await p.waitForSelector('.ucat-main > *, .ucat-notfound');
  }
  assert.match(await L.txt(p), /Not found|doesn't exist/);
  assert.deepEqual(errs, []);
  await close();
});
