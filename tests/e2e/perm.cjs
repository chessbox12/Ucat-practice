const { setup, signupOnboard, B, txt } = require('./lib.cjs');
(async () => {
  const { b, p, errs } = await setup();
  await signupOnboard(p, 'a1@example.com', 'overview');
  await p.click('[data-act=profile-menu]'); await p.click('[data-act=sign-out]'); await p.waitForTimeout(200);
  await p.locator('.ucat-modal [data-dlg=ok]').click(); await p.waitForTimeout(500);
  console.log('after sign-out', p.url().split('#')[1]);
  await signupOnboard(p, 'stu@example.com', 'overview');
  console.log('student at', p.url().split('#')[1], 'admin link visible:', await p.locator('a[href*="/app/admin"]').count());
  await p.goto(B + '#/app/admin'); await p.waitForTimeout(300); console.log('student admin:', (await p.locator('.ucat-main').innerText()).replace(/\s+/g, ' ').slice(0, 200));
  console.log('write attempt:', await p.evaluate(() => { try { UCATApp.contentStore && null; return UCATApp.db.reports().then(() => 'allowed', e => 'rejected: ' + e.message); } catch (e) { return 'threw ' + e.message; } }));
  await p.goto(B + '#/app/review/doesnotexist/0'); await p.waitForTimeout(300); console.log('bad review:', (await p.locator('.ucat-view').innerText()).replace(/\s+/g, ' ').slice(-160));
  await p.goto(B + '#/app/results/someone-elses'); await p.waitForTimeout(300); console.log('bad results:', (await p.locator('.ucat-view').innerText()).replace(/\s+/g, ' ').slice(-160));
  console.log(errs.filter(e => !/Failed to load/.test(e)).join('\n')); await b.close();
})();
