// Leaderboard: local backend (two accounts, live update across tabs, rename/hide),
// then the Supabase code path against a stubbed client.
const { setup, signupOnboard, B, txt } = require('./lib.cjs');
const { answerAll } = require('./practice.cjs');
const fs = require('fs'); fs.mkdirSync('/tmp/uct', { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function practise(p, n) {
  await p.goto(B + '#/app/practice?section=qr'); await p.waitForTimeout(400);
  await p.locator('[data-fk=len]').fill(String(n));
  await p.locator('[data-fk=mode-untimed]').check({ force: true }).catch(() => {});
  await p.click('[data-act=b-start]'); await p.waitForTimeout(400);
  await p.locator('button:has-text("Begin")').first().click(); await p.waitForTimeout(300);
  await answerAll(p, n, false);
  await p.click('[data-act=p-finish]'); await p.waitForTimeout(300);
  await p.locator('.ucat-modal button.ucat-btn-primary').click(); await p.waitForTimeout(600);
}
async function signOut(p) { await p.evaluate(() => { localStorage.removeItem('ucatAuth'); }); }

(async () => {
  const { b, ctx, p, errs } = await setup();
  // Account 1
  await signupOnboard(p, 'a@example.com', 'overview');
  await practise(p, 4);
  await p.goto(B + '#/app/overview'); await p.waitForTimeout(400);
  ok((await p.locator('.ucat-hero a.ucat-chipbtn').innerText()).includes('1 day'), 'overview streak chip');
  await p.setViewportSize({ width: 390, height: 844 }); await p.screenshot({ path: '/tmp/uct/lb0-overview-phone.png' }); await p.setViewportSize({ width: 1360, height: 900 });
  await p.click('.ucat-hero a.ucat-chipbtn'); await p.waitForTimeout(400);
  ok(/by=streak/.test(p.url()), 'chip opens streak tab');
  await p.goto(B + '#/app/leaderboard'); await p.waitForTimeout(500);
  let t = await txt(p);
  ok(/This device/.test(t), 'local status badge');
  ok(await p.locator('.ucat-lb-row.is-me').count() === 1, 'my row shown');
  ok(/Test U/.test(t), 'default name is first name + initial');
  ok(/#1 of 1/.test(t), 'rank line');
  ok(await p.locator('.ucat-nav-item.is-active:has-text("Leaderboard")').count() === 1, 'nav active');

  // Account 2 on the same device
  await signOut(p);
  await signupOnboard(p, 'b@example.com', 'overview');
  await practise(p, 8);
  await p.goto(B + '#/app/leaderboard'); await p.waitForTimeout(500);
  ok(await p.locator('.ucat-lb-row').count() === 2, 'two accounts ranked');
  ok((await p.locator('.ucat-lb-row').first().getAttribute('class')).includes('is-me'), 'account with more answers is #1');

  // Live update: another tab writes a row, this tab updates without reload
  const p2 = await ctx.newPage(); await p2.route(/^(?!http:\/\/localhost)/, r => r.abort());
  await p2.goto(B + '#/app/overview'); await p2.waitForTimeout(300);
  const today = await p.evaluate(() => UCATApp.util.today()), wk = await p.evaluate(() => UCATApp.leaderboard.weekKey(Date.now()));
  await p2.evaluate(([today, wk]) => { const all = JSON.parse(localStorage.getItem('ucatBoard')); all.zz = { user_id: 'zz', display_name: 'Quick Q', answered: 500, first_answered: 400, first_correct: 300, week_key: wk, week_answered: 120, streak: 9, best_streak: 12, last_day: today }; localStorage.setItem('ucatBoard', JSON.stringify(all)); }, [today, wk]);
  await p.waitForTimeout(900);
  t = await txt(p);
  ok(/Quick Q/.test(t) && (await p.locator('.ucat-lb-row').first().innerText()).includes('Quick Q'), 'live row appears at #1');
  ok(await p.locator('.ucat-lb-podium li').count() === 3, 'podium with 3');
  ok(await p.locator('.ucat-lb-row.is-bump').count() >= 1, 'changed row flashes');
  await p.screenshot({ path: '/tmp/uct/lb1-board.png', fullPage: true });

  // Tabs
  await p.click('.ucat-seg a:has-text("Accuracy")'); await p.waitForTimeout(400);
  ok(await p.locator('.ucat-lb-row').count() === 1, 'accuracy needs 50+ questions');
  ok(/more questions to rank/.test(await txt(p)), 'accuracy hint for me');
  await p.click('.ucat-seg a:has-text("Streak")'); await p.waitForTimeout(400);
  ok((await p.locator('.ucat-lb-row').first().innerText()).includes('9 days'), 'streak tab');
  ok(await p.locator('.ucat-lb-row.is-me').count() === 1 && /1 day/.test(await p.locator('.ucat-lb-row.is-me').innerText()), 'my streak is 1 day');
  await p.click('.ucat-seg a:has-text("This week")'); await p.waitForTimeout(400);
  ok((await p.locator('.ucat-lb-row').first().innerText()).includes('120'), 'week tab');
  // Stale rows decay
  await p.evaluate(() => { const all = JSON.parse(localStorage.getItem('ucatBoard')); all.zz.last_day = '2026-01-01'; all.zz.week_key = '2026-01-05'; localStorage.setItem('ucatBoard', JSON.stringify(all)); });
  await p.reload(); await p.waitForTimeout(500);
  ok(!(await txt(p)).includes('Quick Q'), 'old week count not ranked this week');
  await p.click('.ucat-seg a:has-text("Streak")'); await p.waitForTimeout(400);
  ok(!(await txt(p)).includes('Quick Q'), 'broken streak not ranked');

  // Rename + hide
  await p.click('[data-act=lb-me]'); await p.waitForTimeout(200);
  await p.fill('#lb-name', 'Bee'); await p.locator('.ucat-modal button[type=submit]').click(); await p.waitForTimeout(500);
  ok((await p.locator('.ucat-lb-row.is-me').innerText()).includes('Bee'), 'rename shows');
  await p.click('[data-act=lb-me]'); await p.waitForTimeout(200);
  await p.locator('.ucat-modal input[name=show]').uncheck(); await p.locator('.ucat-modal button[type=submit]').click(); await p.waitForTimeout(500);
  ok(await p.locator('.ucat-lb-row.is-me').count() === 0 && /hidden/.test(await txt(p)), 'hide removes my row');
  const stored = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('ucatBoard'))).map((r) => r.display_name));
  ok(!stored.includes('Bee'), 'hidden row deleted from store');

  // Dark + phone screenshots
  await p.click('[data-act=lb-me]'); await p.waitForTimeout(200);
  await p.locator('.ucat-modal input[name=show]').check(); await p.locator('.ucat-modal button[type=submit]').click(); await p.waitForTimeout(500);
  await p.click('.ucat-seg a:has-text("Questions")'); await p.waitForTimeout(300);
  await p.evaluate(() => UCATApp.db.savePrefs({ theme: 'dark' })); await p.reload(); await p.waitForTimeout(500);
  await p.screenshot({ path: '/tmp/uct/lb2-dark.png', fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/uct/lb3-phone.png', fullPage: true });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!overflow, 'no horizontal overflow on phone');
  await p2.close();

  // Supabase path with a stub client
  const { b: b2, p: q, errs: errs2 } = await setup();
  const calls = [];
  await q.exposeFunction('logCall', (c) => calls.push(c));
  await q.addInitScript(() => {
    window.UCAT_CONFIG = { supabaseUrl: 'https://stub.supabase.co', supabaseKey: 'sb_publishable_stub' };
    const rows = {}; let onChange = null;
    window.__sbPush = (r) => { rows[r.user_id] = r; onChange && onChange(); };
    window.supabase = { createClient: (url, key, o) => { window.logCall('create ' + o.auth.storageKey.split(':')[0]); return {
      auth: { getSession: async () => ({ data: { session: null } }), signInAnonymously: async () => { window.logCall('anon'); return { data: { session: { user: { id: 'anon-1' } } } }; } },
      from: (tbl) => ({
        select: () => ({ order: () => ({ limit: async () => ({ data: Object.values(rows), error: null }) }) }),
        upsert: async (r) => { window.logCall('upsert ' + tbl + ' ' + r.user_id + ' ' + r.answered); rows[r.user_id] = r; return { error: null }; },
        delete: () => ({ eq: async (k, v) => { delete rows[v]; return { error: null }; } }),
      }),
      channel: (name) => { const ch = { on: (ev, f, cb) => { onChange = cb; return ch; }, subscribe: (st) => { setTimeout(() => st('SUBSCRIBED'), 50); return ch; } }; return ch; },
      removeChannel: () => window.logCall('removeChannel'),
    }; } };
  });
  await signupOnboard(q, 's@example.com', 'overview');
  await practise(q, 4);
  await q.goto(B + '#/app/leaderboard'); await q.waitForTimeout(600);
  ok(calls.includes('anon') && calls.some((c) => c === 'create ucatSb'), 'anonymous sign-in with ucat storage key');
  ok(calls.some((c) => /^upsert ucat_leaderboard anon-1 4$/.test(c)), 'row upserted after session');
  ok(/Live/.test(await txt(q)), 'live badge');
  await q.evaluate(() => window.__sbPush({ user_id: 'x', display_name: 'Remote R', answered: 99, first_answered: 0, first_correct: 0, streak: 0, best_streak: 0 }));
  await q.waitForTimeout(800);
  ok((await q.locator('.ucat-lb-row').first().innerText()).includes('Remote R'), 'realtime change re-renders');
  await q.goto(B + '#/app/overview'); await q.waitForTimeout(300);
  ok(calls.includes('removeChannel'), 'channel removed on leave');
  console.log(errs.concat(errs2).join('\n') || 'no console errors');
  await b.close(); await b2.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
