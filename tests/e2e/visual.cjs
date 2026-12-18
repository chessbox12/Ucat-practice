const { setup, signupOnboard, B, txt } = require('./lib.cjs');
(async () => {
  // mobile
  let { b, p, errs } = await setup({ ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
  await signupOnboard(p, 'mob@example.com', 'overview');
  for (const r of ['/app/overview', '/app/practice', '/app/planner']) { await p.goto(B + '#' + r); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/uct/mob' + r.replace(/\//g, '_') + '.png' }); }
  await p.click('[data-act=drawer-open]'); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/uct/mob-drawer.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  console.log('drawer closed:', !(await p.locator('.ucat-app.drawer-open').count()));
  await p.goto(B + '#/app/practice?section=vr'); await p.waitForTimeout(400); await p.click('[data-act=b-start]'); await p.waitForTimeout(400); await p.click('[data-act=p-begin]'); await p.waitForTimeout(400);
  await p.screenshot({ path: '/tmp/uct/mob-player.png' });
  const w = await p.evaluate(() => document.documentElement.scrollWidth); console.log('mobile scrollWidth', w);
  console.log('mobile errs', errs.join('\n')); await b.close();
  // dark + admin
  ({ b, p, errs } = await setup({ ctx: { colorScheme: 'dark' } }));
  await signupOnboard(p, 'adm@example.com', 'overview');
  await p.goto(B + '#/app/overview'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/uct/dark-overview.png' });
  await p.goto(B + '#/app/admin?view=edit'); await p.waitForTimeout(400);
  await p.selectOption('select[name=section]', 'vr'); await p.waitForTimeout(100);
  await p.selectOption('select[name=stimulusId]', '__new');
  await p.fill('input[name=stimTitle]', 'Test passage (fictional)'); await p.fill('textarea[name=stimText]', 'A short passage about a fictional town.');
  await p.selectOption('select[name=format]', 'single');
  await p.fill('textarea[name=prompt]', 'The town is fictional.');
  await p.fill('textarea[name=options]', 'True\nFalse\nCan\'t tell');
  await p.selectOption('select[name=answer]', '0');
  await p.fill('textarea[name=explanation]', 'The passage says so.');
  await p.click('[data-ed=publish]'); await p.waitForTimeout(300);
  console.log('publish w/o approval:', await p.locator('.ucat-form-error').innerText());
  await p.check('input[name=approved]'); await p.click('[data-ed=publish]'); await p.waitForTimeout(500);
  console.log('after publish url', p.url().split('#')[1]);
  await p.screenshot({ path: '/tmp/uct/dark-admin-edit.png', fullPage: true });
  await p.click('[data-ed=preview]'); await p.waitForTimeout(300); await p.locator('.ucat-modal .ucat-opt').first().click(); await p.click('[data-dlg=reveal]'); await p.waitForTimeout(200);
  console.log('preview:', (await p.locator('.ucat-modal').innerText()).replace(/\s+/g, ' ').slice(0, 200));
  await p.screenshot({ path: '/tmp/uct/dark-preview.png' }); await p.keyboard.press('Escape');
  await p.goto(B + '#/app/admin?view=import'); await p.waitForTimeout(300);
  await p.fill('textarea[name=json]', JSON.stringify([{ section: 'sj', type: 'appropriateness', prompt: 'x', format: 'rating', options: ['a','b','c','d'], answer: 1, explanation: 'e', stimulus: { title: 't', text: 'tt' } }, { section: 'vr', type: 'bogus', prompt: '' }]));
  await p.click('[data-imp=validate]'); await p.waitForTimeout(200);
  console.log('import preview:', (await p.locator('#impOut').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  await p.click('[data-imp=confirm]'); await p.waitForTimeout(200); await p.locator('.ucat-modal .ucat-btn-primary').click(); await p.waitForTimeout(300);
  console.log('import result:', (await p.locator('#impOut').innerText()).replace(/\s+/g, ' '));
  await p.goto(B + '#/app/admin?status=review'); await p.waitForTimeout(300); console.log('review list:', (await p.locator('.ucat-main').innerText()).replace(/\s+/g, ' ').slice(0, 400));
  // second account is not admin
  await p.click('[data-act=profile-menu]'); await p.click('[data-act=sign-out]'); await p.waitForTimeout(200); await p.locator('.ucat-modal [data-dlg=ok]').click(); await p.waitForTimeout(500); console.log('after sign-out', p.url().split('#')[1]);
  await signupOnboard(p, 'stu@example.com', 'overview');
  await p.goto(B + '#/app/admin'); await p.waitForTimeout(300); console.log('student admin:', (await txt(p)).slice(-200));
  console.log('dark errs', errs.join('\n')); await b.close();
})();
