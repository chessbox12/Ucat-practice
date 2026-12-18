const { setup, signupOnboard, B, txt } = require('./lib.cjs');
(async () => {
  const dark = process.argv[2] === 'dark'; const { b, p, errs } = await setup({ ctx: { colorScheme: dark ? 'dark' : 'light' } });
  await signupOnboard(p, 't@example.com', 'overview');
  console.log('after onboarding', p.url());
  const routes = ['/app/overview', '/app/practice', '/app/mocks', '/app/mocks/diagnostic', '/app/notebook', '/app/progress', '/app/learn', '/app/learn/vr-tfc', '/app/planner', '/app/settings', '/app/help', '/app/admin', '/app/admin?view=edit', '/app/admin?view=import', '/app/admin?view=reports', '/app/nope'];
  for (const r of routes) {
    await p.goto(B + '#' + r); await p.waitForTimeout(400);
    const t = await txt(p);
    console.log('==', r, '->', p.url().split('#')[1], '|', t.slice(0, 160));
    await p.screenshot({ path: '/tmp/uct/' + (dark ? 'd' : 'r') + r.replace(/[\/?=]/g, '_') + '.png', fullPage: false });
  }
  console.log(errs.join('\n')); await b.close();
})();
