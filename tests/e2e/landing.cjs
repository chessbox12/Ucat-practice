// Landing page checks: node tests/e2e/landing.cjs  (server on :3111)
const { chromium } = require('playwright');
const B = 'http://localhost:3111/';
const out = (n) => `/tmp/uct/lp-${n}.png`;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function page(b, w, h = 900, extra = {}) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, extra));
  const p = await ctx.newPage(); p.errs = [];
  await p.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
  p.on('pageerror', (e) => p.errs.push(e.message));
  return p;
}
const noHScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
(async () => {
  const b = await chromium.launch();
  // Public page: no stories, no contact config.
  for (const w of [375, 768, 1024, 1440]) {
    const p = await page(b, w, w < 800 ? 800 : 900); await p.goto(B); await p.waitForTimeout(400);
    ok(await p.locator('#stories').isHidden() && await p.locator('#reviews').isHidden(), `${w}: empty stories + reviews hidden`);
    ok(await p.locator('#notes').isVisible(), `${w}: build notes shown`);
    ok(await p.locator('#notes [data-needs=contact-live]').isHidden() && await p.locator('#notes [data-needs=no-contact]').isVisible(), `${w}: no Share button without contact route`);
    ok(await p.locator('a[href="#stories"]:visible').count() === 0, `${w}: no stories links`);
    ok(await p.locator('#contact').isHidden() && await p.locator('a[href="#contact"]:visible').count() === 0, `${w}: unconfigured contact hidden`);
    ok(await noHScroll(p), `${w}: no horizontal scroll`);
    ok(await p.locator('.lp-login').isVisible(), `${w}: login visible`);
    const html = await p.content(); ok(!/Example (student|review)|fixture-/i.test(html), `${w}: no fixture text`);
    await p.screenshot({ path: out(`pub-${w}`), fullPage: true }); ok(!p.errs.length, `${w}: no errors ${p.errs}`); await p.context().close();
  }
  // Sample question.
  { const p = await page(b, 1440); await p.goto(B); await p.waitForTimeout(300);
    await p.click('#lp-check'); ok((await p.innerText('#lp-feedback')).includes('Pick an answer'), 'sample: asks to pick');
    await p.locator('.lp-opt').nth(1).click(); await p.click('#lp-check');
    const t = await p.innerText('#lp-feedback'); ok(t.includes('Correct') && t.includes('7 × $6.25 = $43.75'), 'sample: correct + working');
    await p.click('#lp-another'); ok((await p.innerText('#lp-q-prompt')).includes('1,250 gloves'), 'sample: try another');
    await p.locator('.lp-opt').nth(1).click(); await p.click('#lp-check'); ok((await p.innerText('#lp-feedback')).includes('$109.20'), 'sample: wrong shows answer');
    ok(/on this one/.test(await p.innerText('#lp-feedback')) && /^\d+:\d\d$/.test(await p.innerText('#lp-timer')), 'sample: time shown');
    await p.click('#lp-flag'); ok(await p.getAttribute('#lp-flag', 'aria-pressed') === 'true', 'sample: flag toggles');
    await p.click('#lp-prev'); ok((await p.innerText('#lp-q-prompt')).includes('350 masks') && (await p.innerText('#lp-feedback')).includes('Correct') && await p.getAttribute('#lp-flag', 'aria-pressed') === 'false', 'sample: previous keeps earlier answer');
    ok(await p.locator('#lp-prev').isDisabled() && (await p.innerText('#lp-q-count')) === '1 of 3', 'sample: counter + prev disabled on Q1');
    await p.click('#lp-another'); ok(await p.getAttribute('#lp-flag', 'aria-pressed') === 'true', 'sample: flag remembered');
    await p.click('#lp-calc'); ok(await p.locator('.ucat-calc').isVisible(), 'calculator opens');
    for (const k of ['7', '×', '6', '.', '2', '5', '=']) await p.click(`.ucat-calc [data-k="${k}"]`);
    ok((await p.innerText('.ucat-calc-out')).startsWith('43.75'), 'calculator works: ' + await p.innerText('.ucat-calc-out'));
    await p.click('.ucat-calc-close'); ok(await p.locator('.ucat-calc').isHidden() && await p.getAttribute('#lp-calc', 'aria-pressed') === 'false', 'calculator closes');
    ok(await p.evaluate(() => Object.keys(localStorage).length === 0), 'sample: nothing stored');
    await p.goto(B); ok(await p.getAttribute('.lp-actions .lp-btn-primary', 'href') === '/practice#/signup' && (await p.innerText('.lp-actions .lp-btn-primary')) === 'Start practising', 'hero: Start practising -> sign up');
    ok(await p.getAttribute('.lp-actions .lp-textlink', 'href') === '/practice#/login', 'hero: I already have an account -> sign in');
    await p.click('.lp-actions .lp-btn-primary'); await p.waitForTimeout(500); ok(p.url().includes('#/signup') && await p.locator('#su-email').count() === 1, 'sign up page opens'); await p.goto(B);
    // How tabs
    await p.click('[data-how=review]'); ok((await p.getAttribute('#lp-how-img', 'src')).includes('review'), 'how: tab switches image');
    await p.focus('[data-how=review]'); await p.keyboard.press('ArrowRight'); ok(await p.evaluate(() => document.activeElement.dataset.how === 'choose'), 'how: arrow keys');
    // Links
    ok(await p.getAttribute('.lp-login', 'href') === '/practice#/login', 'login link');
    await p.click('.lp-how-subs a >> nth=2'); await p.waitForTimeout(600); ok(p.url().includes('#/login') && p.url().includes('next='), 'subtest link -> login with next: ' + p.url());
    await p.context().close(); }

  // Build notes
  for (const w of [1440, 375]) {
    const p = await page(b, w, 900, w === 375 ? { hasTouch: true, isMobile: true } : {}); await p.goto(B); await p.waitForTimeout(600);
    const N = await p.evaluate(() => { const W = UCATLanding.walls.notes; return { mode: W.mode, labels: [...document.querySelectorAll('#notes .lp-row-label')].map((x) => x.textContent), rows: W.rows.map((r) => [...r.ul.children].filter((c) => !c.classList.contains('is-clone')).map((c) => c.dataset.id)), moving: W.rows.map((r) => r.moving), topics: [...document.querySelectorAll('#notes .lp-card:not(.is-clone) .lp-topic')].map((t) => t.textContent) }; });
    const flat = N.rows.flat();
    ok(!flat.includes('build-nearly') && !flat.includes('build-passage'), `notes ${w}: counting notes kept off the wall`);
    ok(new Set(flat).size === flat.length && flat.length === 18, `notes ${w}: 18 wall cards, no duplicates`);
    if (w === 1440) {
      ok(N.mode === 'two' && N.labels.join('|') === 'Using the site|From the build|On UCAT forums (our summary)', 'notes: three labelled rows ' + N.labels);
      ok(N.rows[1].slice(0, 3).join() === 'build-refresh,build-minus,build-survey', 'notes: row two leads with refresh, Notebook, survey');
      ok(await p.locator('#notes .lp-by, #notes blockquote, #notes .lp-av').count() === 0, 'notes: no bylines, quotes or avatars');
      await p.locator('#notes').scrollIntoViewIfNeeded(); await p.mouse.move(5, 5); await p.waitForTimeout(300); await p.screenshot({ path: out('notes-1440') });
      await p.click('#notes [data-w=all]'); await p.waitForTimeout(200);
      ok(await p.locator('#lp-list > li').count() === 20 && (await p.innerText('#lp-count')) === '20 notes', 'read all notes: 20, incl. the two counting notes');
      ok((await p.innerText('#lp-list')).includes('big 0%'), 'full list has the 0% note');
      await p.locator('.lp-chip:has-text("From the build")').click(); ok((await p.innerText('#lp-count')) === '6 notes', 'notes filter');
      await p.screenshot({ path: out('notes-all') }); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
      ok(await p.evaluate(() => document.activeElement.closest('#notes') && document.activeElement.dataset.w === 'all'), 'focus back on Read all notes');
      await p.focus('#notes [data-w=all]'); await p.keyboard.press('Tab'); ok(await p.evaluate(() => !!document.activeElement.closest('#notes .lp-wall')), 'notes: keyboard reaches cards');
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); ok(await p.evaluate(() => UCATLanding.walls.notes.paused), 'notes: arrow key = manual nav pauses');
      const long = await p.locator('#notes .lp-card:not(.is-clone)').evaluateAll((cs) => cs.every((c) => c.scrollHeight <= c.clientHeight + 1)); ok(long, 'notes: long cards not clipped');
    } else {
      ok(N.mode === 'swipe' && !N.moving.some(Boolean), 'notes phone: swipe row, no motion');
      ok(N.topics.slice(0, 4).join('|') === 'Using the site|From the build|On UCAT forums (our summary)|Using the site', 'notes phone: interleaved, label on each card');
      const t = p.locator('#notes .lp-track'); const box = await t.boundingBox();
      await p.touchscreen.tap(box.x + 50, box.y + 50); await t.evaluate((e) => e.scrollBy({ left: 300 })); await p.waitForTimeout(400);
      ok(await t.evaluate((e) => e.scrollLeft > 0), 'notes phone: swipe scrolls');
      ok(await noHScroll(p), 'notes phone: no page h-scroll');
      await p.locator('#notes').scrollIntoViewIfNeeded(); await p.screenshot({ path: out('notes-375') });
    }
    ok(!p.errs.length, `notes ${w}: no errors ${p.errs}`); await p.context().close();
  }
  { const p = await page(b, 1440, 900, { reducedMotion: 'reduce' }); await p.goto(B); await p.waitForTimeout(400);
    ok(await p.evaluate(() => UCATLanding.walls.notes.rows.every((r) => !r.moving)) && await p.locator('#notes [data-w=toggle]').isHidden(), 'notes reduced motion: stationary'); await p.context().close(); }
  // Stories with fixtures.
  for (const [n, w] of [[1, 1440], [2, 1440], [8, 1440], [20, 1440], [20, 1024], [20, 768], [20, 375], [8, 375]]) {
    const p = await page(b, w); await p.goto(`${B}?dev=1&fixtures=${n}`); await p.waitForTimeout(700);
    const st = await p.evaluate(() => ({ mode: UCATLanding.state.mode, rows: UCATLanding.state.rows.length, moving: UCATLanding.state.rows.map((r) => r.moving), ids: [...document.querySelectorAll('#stories .lp-card:not(.is-clone)')].map((c) => c.dataset.id) }));
    ok(st.ids.length === n && new Set(st.ids).size === n, `${n}@${w}: each story once (${st.mode}, rows ${st.rows}, moving ${st.moving})`);
    ok(await p.locator('#stories [data-w=devnote]').isVisible(), `${n}@${w}: fixture label shown`);
    ok(await noHScroll(p), `${n}@${w}: no horizontal page scroll`);
    if (n === 20 && w === 1440) {
      ok(st.mode === 'two' && st.moving.every(Boolean), 'two moving rows');
      ok(await p.locator('.is-clone a, .is-clone button').evaluateAll((a) => a.every((x) => x.closest('[inert]'))), 'clones inert');
      await p.locator('#stories').scrollIntoViewIfNeeded(); await p.mouse.move(5, 5);
      const s0 = await p.evaluate(() => UCATLanding.state.rows.map((r) => r.vp.scrollLeft)); await p.waitForTimeout(1000);
      const s1 = await p.evaluate(() => UCATLanding.state.rows.map((r) => r.vp.scrollLeft));
      ok(s1[0] > s0[0] && s1[1] < s0[1], `rows move opposite ways ${s0} -> ${s1}`);
      await p.screenshot({ path: out('wall-1440') });
      await p.click('#stories [data-w=toggle]'); const a = await p.evaluate(() => UCATLanding.state.rows[0].vp.scrollLeft); await p.mouse.move(5, 5); await p.waitForTimeout(800);
      ok(a === await p.evaluate(() => UCATLanding.state.rows[0].vp.scrollLeft), 'pause stops motion');
      ok(await p.getAttribute('#stories [data-w=toggle]', 'aria-label') === 'Play', 'toggle label');
      await p.click('#stories [data-w=toggle]'); await p.click('#stories [data-w=next]'); await p.waitForTimeout(600);
      ok(await p.evaluate(() => UCATLanding.state.paused), 'next pauses (manual nav)');
      // hover pause
      await p.click('#stories [data-w=toggle]'); { const bb = await p.locator('#stories .lp-wall').boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + 60); } const h0 = await p.evaluate(() => UCATLanding.state.rows[0].vp.scrollLeft); await p.waitForTimeout(600);
      { const h1 = await p.evaluate(() => [UCATLanding.state.rows[0].vp.scrollLeft, [...UCATLanding.state.hold], UCATLanding.state.paused]); ok(h0 === h1[0], 'hover pauses ' + h0 + ' ' + JSON.stringify(h1)); }
      // read all
      await p.click('#stories [data-w=all]'); await p.waitForTimeout(200);
      ok(await p.locator('#lp-list > li').count() === 20, 'all stories: 20, no duplicates');
      ok((await p.innerText('#lp-count')) === '20 stories', 'count text');
      await p.locator('.lp-chip:has-text("Decision Making")').click(); const c = await p.locator('#lp-list > li').count();
      ok((await p.innerText('#lp-count')) === `${c} ${c === 1 ? 'story' : 'stories'}` && c > 0 && c < 20, 'filter: ' + c);
      await p.screenshot({ path: out('all') });
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      ok(await p.evaluate(() => document.activeElement.dataset.w === 'all'), 'focus returns to Read all');
      // read full response
      await p.locator('#stories .lp-card:not(.is-clone) .lp-more').first().click(); await p.waitForTimeout(200);
      ok((await p.innerText('#lp-one-body')).includes('weekly mocks earlier'), 'full response dialog');
      await p.screenshot({ path: out('one') }); await p.keyboard.press('Escape');
      // Keyboard: Tab into wall
      await p.focus('#stories [data-w=all]'); await p.keyboard.press('Tab'); 
      const inWall = await p.evaluate(() => !!document.activeElement.closest('#stories .lp-wall'));
      ok(inWall && await p.evaluate(() => document.querySelector('#stories .lp-wall').classList.contains('has-focus')), 'keyboard reaches cards; fade removed');
    }
    if (n === 20 && w === 375) { ok(st.mode === 'swipe' && !st.moving.some(Boolean), 'phone: swipe, no motion');
      const cw = await p.locator('#stories .lp-card').first().evaluate((c) => c.getBoundingClientRect().width); ok(Math.abs(cw - 375 * .85) < 3, 'phone card 85vw: ' + cw);
      await p.locator('#stories').scrollIntoViewIfNeeded(); await p.screenshot({ path: out('wall-375') }); }
    if (n === 20 && w === 1024) { await p.locator('#stories').scrollIntoViewIfNeeded(); await p.screenshot({ path: out('wall-1024') }); }
    if (n === 2) { ok(st.mode === 'still' && await p.locator('#stories .lp-wall-ctrls').isHidden(), '2: still layout, no controls'); await p.locator('#stories').scrollIntoViewIfNeeded(); await p.screenshot({ path: out('wall-2') }); }
    ok(!p.errs.length, `${n}@${w}: no errors ${p.errs}`); await p.context().close();
  }
  // Reduced motion
  { const p = await page(b, 1440, 900, { reducedMotion: 'reduce' }); await p.goto(`${B}?dev=1&fixtures=20`); await p.waitForTimeout(500);
    ok(await p.evaluate(() => UCATLanding.state.rows.every((r) => !r.moving)) && await p.locator('#stories [data-w=toggle]').isHidden(), 'reduced motion: stationary');
    const s0 = await p.evaluate(() => UCATLanding.state.rows[0].vp.scrollLeft); await p.click('#stories [data-w=next]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => UCATLanding.state.rows[0].vp.scrollLeft) > s0, 'reduced motion: next still works'); await p.context().close(); }
  // 200% zoom ≈ 720px wide viewport
  { const p = await page(b, 720, 450); await p.goto(`${B}?dev=1&fixtures=20`); await p.waitForTimeout(500);
    await p.locator('#stories').scrollIntoViewIfNeeded(); ok(await p.locator('#stories [data-w=next]').isVisible() && await p.locator('#stories [data-w=all]').isVisible(), '200% zoom: controls visible'); ok(await noHScroll(p), '200%: no h-scroll'); await p.context().close(); }
  // Contact form: dev (unconfigured), success and failure.
  for (const mode of ['dev', 'ok', 'fail']) {
    const p = await page(b, 1440);
    if (mode !== 'dev') {
      await p.addInitScript(() => { Object.defineProperty(window, 'UCAT_LANDING', { configurable: true, get: () => ({ contactEndpoint: 'http://localhost:3111/__contact' }), set() {} }); });
      let hits = 0; p.hits = () => hits;
      await p.route('**/__contact', async (r) => { hits++; await new Promise((s) => setTimeout(s, 300)); r.fulfill({ status: mode === 'ok' ? 200 : 500, body: '{}' }); });
    }
    await p.goto(mode === 'dev' ? `${B}?dev=1` : B); await p.waitForTimeout(300);
    ok(await p.locator('#contact').isVisible(), `contact ${mode}: shown`);
    if (mode !== 'dev') ok(await p.locator('#notes [data-needs=contact-live]').isVisible() && await p.locator('#notes [data-needs=no-contact]').isHidden(), `contact ${mode}: Share your experience shown`);
    await p.click('#lp-send'); ok((await p.innerText('#lp-name-err')).length > 0 && (await p.innerText('#lp-email-err')).length > 0, `contact ${mode}: validation`);
    await p.fill('#lp-name', 'Sam'); await p.fill('#lp-email', 'bad'); await p.fill('#lp-msg', 'Q12 answer looks off'); await p.click('#lp-send');
    ok((await p.innerText('#lp-email-err')).includes('valid'), `contact ${mode}: bad email`);
    await p.fill('#lp-email', 'sam@example.com');
    if (mode === 'dev') { await p.click('#lp-send'); ok((await p.innerText('#lp-form-status')).includes("isn't connected"), 'contact dev: honest not-sent'); await p.screenshot({ path: out('contact'), fullPage: false, clip: await p.locator('#contact').boundingBox() }); }
    else {
      await p.click('#lp-send'); await p.click('#lp-send', { force: true }).catch(() => {}); await p.waitForTimeout(700);
      ok(p.hits() === 1, `contact ${mode}: one request (${p.hits()})`);
      const s = await p.innerText('#lp-form-status');
      if (mode === 'ok') ok(s.includes('sent') && (await p.inputValue('#lp-msg')) === '', 'contact ok: success + cleared');
      else ok(s.includes("didn't send") && (await p.inputValue('#lp-msg')) === 'Q12 answer looks off', 'contact fail: message kept');
    }
    await p.context().close();
  }
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
