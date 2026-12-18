const { setup, signupOnboard, B, txt } = require('./lib.cjs');
const { answerAll } = require('./practice.cjs');
(async () => {
  const { b, p, errs } = await setup(); const T0 = Date.now(); const lg = console.log; console.log = (...a) => lg(((Date.now()-T0)/1000).toFixed(1)+'s', ...a);
  await p.clock.install();
  await signupOnboard(p, 'm@example.com', 'overview');
  await p.goto(B + '#/app/mocks/diagnostic'); await p.waitForTimeout(400);
  await p.screenshot({ path: '/tmp/uct/m1-detail.png', fullPage: true });
  await p.click('[data-act=m-start]'); await p.waitForTimeout(500);
  console.log('ready:', p.url().split('#')[1], (await txt(p)).slice(0, 200));
  await p.click('[data-act=p-begin]'); await p.waitForTimeout(400);
  console.log('instr:', (await txt(p)).slice(0, 200));
  await p.screenshot({ path: '/tmp/uct/m2-instr.png' });
  // let instructions expire -> questions start automatically
  await p.clock.fastForward(95000); await p.waitForTimeout(1500);
  console.log('after instr expiry:', (await txt(p)).slice(0, 120));
  await answerAll(p, 3, false);
  await p.click('[data-act=p-nav]'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/uct/m3-nav.png' });
  console.log('nav:', (await p.locator('.ucat-modal').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  await p.keyboard.press('Escape');
  // end subtest via finish dialog
  await p.click('[data-act=p-finish]'); await p.waitForTimeout(300);
  console.log('finish:', (await p.locator('.ucat-modal').innerText()).replace(/\s+/g, ' '));
  await p.locator('.ucat-modal .ucat-btn-primary, .ucat-modal .ucat-btn-danger').last().click(); await p.waitForTimeout(600);
  console.log('after end VR:', (await txt(p)).slice(0, 200));
  // DM: start, then time expires
  const st = p.locator('[data-act=p-start-section]'); if (await st.count()) { await st.click(); await p.waitForTimeout(400); }
  console.log('DM:', (await txt(p)).slice(0, 120));
  await p.clock.fastForward(6.5 * 60 * 1000); await p.waitForTimeout(1500); await p.screenshot({ path: '/tmp/uct/m3b-timeup.png' }); const c = p.locator('.ucat-modal [data-dlg=close]'); if (await c.count()) await c.click(); await p.waitForTimeout(300);
  console.log('after DM expiry:', (await txt(p)).slice(0, 200)); console.log('ERRS so far', errs.join('\n')); console.log(await p.evaluate(() => { const s = UCATApp.current(); return JSON.stringify({ path: location.hash, now: Date.now() }); }));
  const st2 = p.locator('[data-act=p-start-section]'); if (await st2.count()) { await st2.click(); await p.waitForTimeout(400); }
  // reload mid-QR to test resume
  await answerAll(p, 2, false);
  await p.reload(); await p.waitForTimeout(800);
  console.log('after reload:', (await txt(p)).slice(0, 160));
  await p.clock.fastForward(10 * 60 * 1000); await p.waitForTimeout(2500); console.log('final dlg:', (await p.locator('.ucat-modal').innerText().catch(()=>'none')).replace(/\s+/g,' ')); await p.clock.fastForward(5000);
  for (let i = 0; i < 6; i++) { await p.clock.fastForward(1000); await p.waitForTimeout(800); }
  console.log('end:', p.url().split('#')[1], (await txt(p)).slice(0, 400));
  await p.screenshot({ path: '/tmp/uct/m4-results.png', fullPage: true });
  await p.goto(B + '#/app/mocks'); await p.waitForTimeout(500); await p.screenshot({ path: '/tmp/uct/m5-list.png', fullPage: true });
  console.log(errs.join('\n')); await b.close();
})();
