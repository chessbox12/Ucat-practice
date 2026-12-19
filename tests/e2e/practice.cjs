const { setup, signupOnboard, B, txt } = require('./lib.cjs');
async function answerAll(p, n, tutor) {
  for (let i = 0; i < n; i++) {
    const ms = p.locator('.ucat-ms');
    if (await ms.count()) { const rows = await p.locator('.ucat-ms tbody tr').count(); for (let k = 0; k < rows; k++) await p.locator(`.ucat-ms tbody tr:nth-child(${k + 1}) label.ucat-yn`).nth(k % 2).click(); }
    else await p.locator('.ucat-opt').nth(i % 3).click();
    if (tutor) { await p.click('[data-act=p-check]'); await p.waitForTimeout(150); }
    const next = p.locator('[data-act=p-next]'); if (await next.count()) { await next.click(); await p.waitForTimeout(150); } else break;
  }
}
module.exports = { answerAll };
if (require.main === module) (async () => {
  const { b, p, errs } = await setup(); const T0 = Date.now(); const lg = console.log; console.log = (...a) => lg(((Date.now()-T0)/1000).toFixed(1)+'s', ...a);
  await signupOnboard(p, 'p@example.com', 'overview');
  await p.goto(B + '#/app/practice?section=dm'); await p.waitForTimeout(400);
  await p.locator('[data-fk=len-10]').check({ force: true }).catch(e => console.log('len', e.message));
  await p.locator('[data-fk=mode-tutor]').check({ force: true }).catch(e => console.log('mode', e.message));
  await p.waitForTimeout(300);
  console.log('summary:', (await p.locator('[data-act=b-start]').innerText()).replace(/\s+/g, ' '));
  await p.screenshot({ path: '/tmp/uct/p1-builder.png', fullPage: true });
  await p.click('[data-act=b-start]'); await p.waitForTimeout(500);
  console.log('ready:', p.url(), (await txt(p)).slice(0, 300));
  await p.screenshot({ path: '/tmp/uct/p2-ready.png' });
  await p.locator('button:has-text("Begin")').first().click(); await p.waitForTimeout(400);
  await p.screenshot({ path: '/tmp/uct/p3-player.png' });
  await answerAll(p, 12, true);
  await p.screenshot({ path: '/tmp/uct/p4-feedback.png' });
  await p.click('[data-act=p-finish]'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/uct/p5-finish.png' });
  console.log('finish dlg:', (await p.locator('.ucat-modal').innerText()).replace(/\s+/g, ' '));
  await p.locator('.ucat-modal button.ucat-btn-primary').click(); await p.waitForTimeout(800);
  console.log('results:', p.url(), (await txt(p)).slice(0, 500));
  await p.screenshot({ path: '/tmp/uct/p6-results.png', fullPage: true });
  const rv = p.locator('a[href*="/review/"]').first(); if (await rv.count()) { await rv.click(); await p.waitForTimeout(500); console.log('review', p.url()); await p.screenshot({ path: '/tmp/uct/p7-review.png', fullPage: true }); }
  await p.goto(B + '#/app/overview'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/uct/p8-overview.png', fullPage: true });
  await p.goto(B + '#/app/progress'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/uct/p9-progress.png', fullPage: true });
  console.log(errs.join('\n')); await b.close();
})();
