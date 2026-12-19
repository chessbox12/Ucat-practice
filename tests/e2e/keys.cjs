const { setup, signupOnboard, B } = require('./lib.cjs');
(async () => {
  const { b, p, errs } = await setup();
  await signupOnboard(p, 'k@example.com', 'overview');
  await p.goto(B + '#/app/practice?section=qr'); await p.waitForTimeout(300);
  await p.locator('[data-fk=mode-untimed]').check({ force: true }); await p.waitForTimeout(200);
  await p.click('[data-act=b-start]'); await p.waitForTimeout(300); await p.click('[data-act=p-begin]'); await p.waitForTimeout(300);
  console.log('active:', await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
  await p.keyboard.press('Alt+f'); await p.waitForTimeout(200); console.log('flag 1:', await p.locator('[data-act=p-flag]').getAttribute('aria-pressed'));
  await p.keyboard.press('b'); await p.waitForTimeout(100); console.log('active:', await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
  await p.keyboard.press('Alt+f'); await p.waitForTimeout(200); console.log('flag 2:', await p.locator('[data-act=p-flag]').getAttribute('aria-pressed'));
  await p.keyboard.press('Alt+n'); await p.waitForTimeout(200); console.log('count:', await p.locator('.ucat-p-count').innerText());
  await b.close();
})();
