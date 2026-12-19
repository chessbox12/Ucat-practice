/* QA: progress, learn, planner, settings, help, admin and overview interactions. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

async function quickSession(p, section = 'vr', answer = true) {
  await L.buildPractice(p, { section, mode: 'untimed', len: 4 });
  if (answer) await L.answerCurrent(p, 0);
  await p.click('[data-act=p-finish]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  await p.waitForSelector('.ucat-res-big');
}

test('G1 progress: empty state, then charts, table alternatives and filters', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g1@example.com');
  await p.goto(L.B + '#/app/progress');
  await p.waitForSelector('.ucat-empty:has-text("No progress yet")');
  await quickSession(p, 'vr');
  await quickSession(p, 'dm');
  await p.goto(L.B + '#/app/progress');
  await p.waitForSelector('.ucat-progress');
  assert.equal(await p.locator('.ucat-chart-grid > section').count(), 4);
  assert.ok(await p.locator('.ucat-chart-grid details.ucat-datatable').count() >= 1, 'charts offer "Show as table"');
  const tbl = await p.locator('section:has-text("By question type") table').innerText();
  assert.match(tbl, /VR ·/); assert.match(tbl, /DM ·/);
  assert.match(tbl, /Marks/i, 'type table has a marks column');
  // legend toggle hides a series
  const leg = p.locator('[data-act=pg-series]').first();
  await leg.click();
  await p.waitForFunction(() => /hide=/.test(location.hash));
  await p.waitForSelector('[data-act=pg-series][aria-pressed=false]');
  // section filter
  await p.selectOption('select[data-pf=section]', 'vr');
  await p.waitForFunction(() => /section=vr/.test(location.hash));
  await p.waitForSelector('.ucat-progress');
  assert.doesNotMatch(await p.locator('section:has-text("By question type") table').innerText(), /DM ·/);
  // custom range with from > to shows a message
  await p.selectOption('select[data-pf=range]', 'custom');
  await p.waitForSelector('input[data-pf=from]');
  await p.fill('input[data-pf=from]', '2026-12-31'); await p.locator('input[data-pf=from]').dispatchEvent('change');
  await p.waitForSelector('input[data-pf=to]');
  await p.fill('input[data-pf=to]', '2026-01-01'); await p.locator('input[data-pf=to]').dispatchEvent('change');
  await p.waitForSelector('.ucat-err:has-text("start date must be on or before")');
  assert.deepEqual(errs, []);
  await close();
});

test('G2 learn: modules, lesson quick check, mark complete, next lesson', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g2@example.com');
  await p.goto(L.B + '#/app/learn');
  await p.waitForSelector('.ucat-continue');
  const nMods = await p.locator('.ucat-mock-grid article').count();
  assert.ok(nMods >= 4, 'modules listed');
  const total = await p.evaluate(() => document.querySelectorAll('.ucat-mock-grid article').length);
  await p.click('.ucat-tabs a:has-text("DM")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("DM")');
  assert.ok(await p.locator('.ucat-mock-grid article').count() < total);
  await p.click('.ucat-continue a');
  await p.waitForSelector('.ucat-lesson');
  // quick check: no answer, then an answer
  await p.click('[data-kc] button[type=submit]');
  await p.waitForSelector('.ucat-kc-out:has-text("Choose an answer first")');
  await p.locator('[data-kc] input[name=kc]').first().check();
  await p.click('[data-kc] button[type=submit]');
  await p.waitForSelector('.ucat-kc-out .ucat-note');
  await p.click('[data-act=l-complete]');
  await p.waitForSelector('[data-act=l-complete]:has-text("Mark incomplete")');
  assert.match(await p.locator('.ucat-lesson .ucat-eyebrow').innerText(), /complete/i);
  const h1 = await p.locator('.ucat-topbar h1').innerText();
  await p.click('a:has-text("Next lesson")');
  await p.waitForFunction((t) => document.querySelector('.ucat-topbar h1').innerText !== t, h1);
  await p.goto(L.B + '#/app/learn');
  await p.waitForSelector('.ucat-mock-grid');
  assert.match(await p.locator('.ucat-mock-grid').innerText(), /1 complete/);
  await p.goto(L.B + '#/app/learn/does-not-exist');
  await p.waitForSelector('.ucat-notfound');
  assert.deepEqual(errs, []);
  await close();
});

test('G3 planner: add, edit, complete, drag-move with undo, delete', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g3@example.com');
  await p.goto(L.B + '#/app/planner');
  await p.waitForSelector('.ucat-week');
  await p.click('.ucat-topbar [data-act=pl-add]');
  await p.waitForSelector('.ucat-modal #tk-title');
  // validation
  await L.modal(p).locator('button[type=submit]').click();
  await p.waitForSelector('.ucat-modal .ucat-err:has-text("Give the task a title")');
  await p.fill('#tk-title', 'QA DM drill');
  await p.selectOption('#tk-sec', 'dm');
  await L.modal(p).locator('button[type=submit]').click();
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  await p.waitForSelector('.ucat-task:has-text("QA DM drill")');
  // edit
  await p.click('.ucat-task:has-text("QA DM drill")');
  await p.waitForSelector('.ucat-modal [data-dlg=edit]');
  await L.modal(p).locator('[data-dlg=edit]').click();
  await p.waitForSelector('.ucat-modal #tk-title');
  await p.fill('#tk-title', 'QA DM drill v2');
  await L.modal(p).locator('button[type=submit]').click();
  await p.waitForSelector('.ucat-task:has-text("QA DM drill v2")');
  // cancel with unsaved changes asks to discard
  await p.click('.ucat-topbar [data-act=pl-add]');
  await p.waitForSelector('.ucat-modal #tk-title');
  await p.fill('#tk-title', 'unsaved');
  await L.modal(p).locator('[data-dlg=cancel]').click();
  await p.waitForSelector('.ucat-modal:has-text("Discard changes?")');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForFunction(() => document.querySelectorAll('.ucat-modal').length === 0);
  // complete
  await p.click('.ucat-task:has-text("QA DM drill v2")');
  await L.modal(p).locator('[data-dlg=toggle]').click();
  await p.waitForSelector('.ucat-task.is-done:has-text("QA DM drill v2")');
  // drag to another day, then undo
  const from = await p.locator('.ucat-task:has-text("QA DM drill v2")').evaluate((t) => t.closest('.ucat-day').dataset.day);
  const target = p.locator(`.ucat-day:not([data-day="${from}"])`).first();
  const to = await target.getAttribute('data-day');
  await p.locator('.ucat-task:has-text("QA DM drill v2")').dragTo(target);
  await p.waitForSelector(`.ucat-day[data-day="${to}"] .ucat-task:has-text("QA DM drill v2")`);
  await p.click('.ucat-toast button:has-text("Undo")');
  await p.waitForSelector(`.ucat-day[data-day="${from}"] .ucat-task:has-text("QA DM drill v2")`);
  // list view
  await p.click('.ucat-seg a:has-text("List")');
  await p.waitForSelector('.ucat-plan-list .ucat-task:has-text("QA DM drill v2")');
  // delete
  await p.click('.ucat-task:has-text("QA DM drill v2")');
  await L.modal(p).locator('[data-dlg=delete]').click();
  await p.waitForSelector('.ucat-modal:has-text("Delete")');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForSelector('.ucat-toast:has-text("Task deleted")');
  assert.equal(await p.locator('.ucat-task:has-text("QA DM drill v2")').count(), 0);
  assert.deepEqual(errs, []);
  await close();
});

test('G4 settings: theme persists across reload and sign-in; save state; profile name', async () => {
  const { p, errs, close } = await L.newPage({ ctx: { colorScheme: 'light' } });
  await L.signup(p, 'g4@example.com');
  await p.goto(L.B + '#/app/settings?tab=appearance');
  await p.waitForSelector('input[name=theme]');
  assert.ok(await p.locator('form.ucat-form [type=submit]').isDisabled(), 'Save disabled until a change');
  await p.locator('input[name=theme][value=dark]').check({ force: true });
  await p.waitForSelector('.ucat-save-state:has-text("Unsaved changes")');
  await p.click('form.ucat-form [type=submit]');
  await p.waitForSelector('.ucat-save-state:has-text("Saved")');
  assert.ok(await p.locator('#ucatApp.ucat-dark').count(), 'dark applied');
  await p.reload();
  await p.waitForSelector('.ucat-settings');
  assert.ok(await p.locator('#ucatApp.ucat-dark').count(), 'dark after reload');
  // topbar theme menu switches back to light
  await p.click('[data-act=theme-menu]');
  await p.waitForSelector('#ucatThemeMenu:not([hidden])');
  await p.click('[data-act=set-theme][data-theme=light]');
  await p.waitForFunction(() => !document.querySelector('#ucatApp').classList.contains('ucat-dark'));
  await p.click('[data-act=theme-menu]');
  await p.click('[data-act=set-theme][data-theme=dark]');
  await p.waitForSelector('#ucatApp.ucat-dark');
  // sign out and back in: preference kept
  await p.click('[data-act=profile-menu]');
  await p.click('#ucatProfileMenu [data-act=sign-out]');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await L.waitHash(p, /^\/login/);
  await L.login(p, 'g4@example.com');
  await p.waitForSelector('.ucat-main');
  assert.ok(await p.locator('#ucatApp.ucat-dark').count(), 'dark after sign-in');
  // profile name change
  await p.goto(L.B + '#/app/settings?tab=profile');
  await p.waitForSelector('#st-name');
  await p.fill('#st-name', '');
  await p.click('form.ucat-form [type=submit]');
  await p.waitForSelector('.ucat-err:has-text("Enter your name")');
  await p.fill('#st-name', 'Renamed Person');
  await p.click('form.ucat-form [type=submit]');
  await p.waitForSelector('.ucat-save-state:has-text("Saved")');
  assert.match(await p.locator('.ucat-profile-btn').innerText(), /Renamed Person/);
  // accessibility: text size
  await p.goto(L.B + '#/app/settings?tab=accessibility');
  await p.selectOption('#st-text', 'large');
  await p.click('form.ucat-form [type=submit]');
  await p.waitForSelector('#ucatApp.ucat-text-large');
  assert.deepEqual(errs, []);
  await close();
});

test('G5 help page: exam table, shortcuts, marks explanation', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g5@example.com');
  await p.click('[data-act=profile-menu]');
  await p.waitForSelector('#ucatProfileMenu:not([hidden])');
  await p.click('#ucatProfileMenu a:has-text("Help")');
  await L.waitHash(p, /^\/app\/help/);
  await p.waitForSelector('#shortcuts');
  const t = await L.txt(p);
  assert.match(t, /Verbal Reasoning 44/); assert.match(t, /Decision Making 35/); assert.match(t, /Quantitative Reasoning 36/);
  assert.match(t, /Alt \+ N/); assert.match(t, /Fully correct/);
  assert.match(t, /UCAT Mentor extras/);
  assert.doesNotMatch(t, /Abstract Reasoning/);
  assert.deepEqual(errs, []);
  await close();
});

test('G6 admin: first account is admin (list, search, preview, archive/restore, editor validation, reports); second account is not', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'admin@example.com', { name: 'Ada Admin' });
  await p.click('[data-act=profile-menu]');
  await p.waitForSelector('#ucatProfileMenu a:has-text("Content admin")');
  await p.click('#ucatProfileMenu a:has-text("Content admin")');
  await p.waitForSelector('.ucat-tabs a:has-text("Questions")');
  const firstId = await p.locator('[data-act=a-preview]').first().getAttribute('data-id');
  await p.fill('#adm-search', firstId);
  await p.waitForFunction(() => /q=/.test(location.hash));
  await p.waitForSelector(`[data-act=a-preview][data-id="${firstId}"]`);
  await p.click(`[data-act=a-preview][data-id="${firstId}"]`);
  await p.waitForSelector('.ucat-modal:has-text("Preview")');
  await L.modalFocused(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
  await p.click(`[data-act=a-archive][data-id="${firstId}"]`);
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForSelector(`[data-act=a-restore][data-id="${firstId}"]`);
  await p.click(`[data-act=a-restore][data-id="${firstId}"]`);
  await p.waitForSelector(`[data-act=a-archive][data-id="${firstId}"]`);
  // editor: publish without approval is refused
  await p.click('.ucat-tabs a:has-text("New question")');
  await p.waitForSelector('[data-ed=preview]');
  await p.click('[data-ed=preview]');
  await p.waitForSelector('text=Preview needs');
  // import tab and reports tab render
  await p.click('.ucat-tabs a:has-text("Bulk import")');
  await p.waitForSelector('[data-imp=validate]');
  await p.click('[data-imp=validate]');
  await p.click('.ucat-tabs a:has-text("Reports")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("Reports")');
  // a second account is a student
  await p.click('[data-act=profile-menu]');
  await p.click('#ucatProfileMenu [data-act=sign-out]');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await L.waitHash(p, /^\/login/);
  await L.signup(p, 'student@example.com');
  await p.click('[data-act=profile-menu]');
  await p.waitForSelector('#ucatProfileMenu:not([hidden])');
  assert.equal(await p.locator('#ucatProfileMenu a:has-text("Content admin")').count(), 0);
  await p.goto(L.B + '#/app/admin');
  await p.waitForSelector('.ucat-notfound');
  assert.match(await L.txt(p), /only available to admin accounts/);
  assert.deepEqual(errs.filter((e) => !/Admins only/.test(e)), []);
  await close();
});

test('G7 report a problem from review shows up in admin Reports', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g7@example.com');
  await quickSession(p, 'vr');
  await p.click('a:has-text("Review all")');
  await p.waitForSelector('[data-act=rv-report]');
  await p.click('[data-act=rv-report]');
  await p.waitForSelector('.ucat-modal #rp-text');
  await p.fill('#rp-text', 'QA: typo in option B');
  await L.modal(p).locator('button[type=submit]').click();
  await p.waitForSelector('.ucat-toast:has-text("report was saved")');
  await p.goto(L.B + '#/app/admin?view=reports');
  await p.waitForSelector('text=QA: typo in option B');
  await p.selectOption('select[data-rep]', 'resolved');
  await p.waitForSelector('.ucat-toast:has-text("Report marked resolved")');
  assert.deepEqual(errs, []);
  await close();
});

test('G8 overview: exam date dialog, discard in-progress session, KPIs use marks', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g8@example.com');
  await p.click('[data-act=o-date]');
  await p.waitForSelector('.ucat-modal input[type=date]');
  await p.fill('.ucat-modal input[type=date]', '2027-07-15');
  await L.modal(p).locator('button[type=submit]').click();
  await p.waitForSelector('[data-act=o-date]:has-text("to go")');
  await quickSession(p, 'vr', true);
  await p.goto(L.B + '#/app/overview');
  await p.waitForSelector('.ucat-kpis');
  assert.match(await p.locator('.ucat-kpis').innerText(), /of marks/);
  assert.ok(await p.locator('.ucat-recent-row').count() >= 1, 'recent row listed');
  // start and leave a session, then discard it from overview
  await L.buildPractice(p, { section: 'dm', mode: 'untimed', len: 2 });
  await p.click('[data-act=p-exit]');
  await L.modal(p).locator('[data-dlg=leave]').click();
  await L.waitHash(p, /^\/app\/overview/);
  await p.waitForSelector('[data-act=o-discard]');
  await p.click('[data-act=o-discard]');
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForFunction(() => !document.querySelector('[data-act=o-discard]'));
  assert.doesNotMatch(await p.locator('.ucat-hero').innerText(), /Resume/);
  assert.deepEqual(errs, []);
  await close();
});

test('G9 onboarding "diagnostic" start, sign-out warns about live sessions, password toggle, bad login', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'g9@example.com', { start: 'diagnostic' });
  await L.waitHash(p, /^\/app\/mocks\/diagnostic/);
  await p.waitForSelector('[data-act=m-start]');
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  await p.click('[data-act=p-exit]');
  await L.modal(p).locator('[data-dlg=leave]').click();
  await L.waitHash(p, /^\/app\/overview/);
  await p.click('[data-act=profile-menu]');
  await p.click('#ucatProfileMenu [data-act=sign-out]');
  await p.waitForSelector('.ucat-modal:has-text("Sign out?")');
  assert.match(await L.modal(p).innerText(), /1 session is still in progress/);
  await L.modal(p).locator('[data-dlg=ok]').click();
  await L.waitHash(p, /^\/login/);
  await p.fill('#li-pw', 'secret1');
  await p.click('[data-act=toggle-pw]');
  assert.equal(await p.getAttribute('#li-pw', 'type'), 'text');
  assert.equal(await p.getAttribute('[data-act=toggle-pw]', 'aria-pressed'), 'true');
  await p.click('[data-act=toggle-pw]');
  assert.equal(await p.getAttribute('#li-pw', 'type'), 'password');
  await p.fill('#li-email', 'g9@example.com'); await p.fill('#li-pw', 'WrongPass1');
  await p.click('form button[type=submit]');
  await p.waitForSelector('.ucat-form-error:not([hidden])');
  assert.match(await p.locator('.ucat-form-error').innerText(), /don't match/);
  await L.login(p, 'g9@example.com');
  await p.waitForSelector('.ucat-hero:has-text("Resume")');
  assert.deepEqual(errs, []);
  await close();
});
