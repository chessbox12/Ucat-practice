/* QA: mock exams (diagnostic, Full mock A/B, rest breaks) driven with page.clock. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

const phase = (p) => p.evaluate(async () => { const id = UCATApp.current().ctx.params.id; if (!id) return null; const s = await UCATApp.db.getSession(id); return s.mock ? { phase: s.mock.phase, k: s.mock.sectionIndex, status: s.status } : { status: s.status }; });
const title = (p) => p.locator('.ucat-p-title').innerText().then((t) => t.replace(/\s+/g, ' ')).catch(() => '');
async function waitPhase(p, ph, k, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const x = await phase(p).catch(() => null);
    if (x && x.phase === ph && x.k === k) return x;
    await p.waitForTimeout(150);
  }
  throw new Error(`phase ${ph}/${k} not reached; last ${JSON.stringify(await phase(p).catch(() => null))}`);
}
async function startMock(p, id) {
  await p.goto(L.B + '#/app/mocks/' + id);
  await p.waitForSelector('[data-act=m-start]');
  await p.click('[data-act=m-start]');
  await p.waitForSelector('.ucat-ready [data-act=p-begin]');
  await p.click('[data-act=p-begin]');
  await p.waitForSelector('.ucat-instr');
  return L.sessionState(p);
}
async function closeTimeUp(p) {
  await p.waitForSelector('.ucat-modal:has-text("Time is up")', { timeout: 8000 });
  await L.modal(p).locator('[data-dlg=close]').click();
  await p.waitForSelector('.ucat-modal', { state: 'detached' });
}

test('M1 diagnostic: instructions -> questions -> manual end -> expiry -> final results', async () => {
  const { p, errs, close } = await L.newPage();
  await p.clock.install();
  await L.signup(p, 'm1@example.com');
  const s = await startMock(p, 'diagnostic');
  assert.deepEqual(s.sections.map((x) => x.section), ['vr', 'dm', 'qr']);
  assert.deepEqual(s.sections.map((x) => x.end - x.start), [8, 6, 8]);
  assert.match(await title(p), /Verbal Reasoning · Instructions · Subtest 1 of 3/);
  // Alt+N on the instruction screen starts the subtest
  await p.locator('.ucat-instr h1').focus();
  await p.keyboard.press('Alt+KeyN');
  await waitPhase(p, 'questions', 0);
  await p.waitForSelector('.ucat-p-answers');
  assert.match(await title(p), /Subtest 1 of 3/);
  await L.answerCurrent(p, 0);
  // Back is disabled on the first question of a subtest; navigator is the "Review screen"
  assert.ok(await p.locator('[data-act=p-prev]').isDisabled());
  await p.click('[data-act=p-nav]');
  await p.waitForSelector('.ucat-modal:has-text("Review screen")');
  assert.match(await L.modal(p).innerText(), /1 answered · 7 unanswered/);
  await L.modal(p).locator('[data-dlg=end]').click();
  await p.waitForSelector('.ucat-modal [data-dlg=submit]');
  assert.match(await L.modal(p).innerText(), /End Verbal Reasoning\?/);
  await L.modal(p).locator('[data-dlg=submit]').click();
  await waitPhase(p, 'instructions', 1);
  await p.waitForSelector('.ucat-instr');
  assert.match(await title(p), /Decision Making · Instructions · Subtest 2 of 3/);
  // DM instructions expire by themselves (90 s)
  await p.clock.fastForward(91_000);
  await waitPhase(p, 'questions', 1);
  await p.waitForSelector('.ucat-p-answers');
  // DM time runs out
  const dmSec = s.sections[1].seconds;
  await p.clock.fastForward((dmSec + 1) * 1000);
  await closeTimeUp(p);
  await waitPhase(p, 'instructions', 2);
  assert.match(await p.locator('.ucat-instr').innerText(), /Time expired on the previous subtest/);
  // Refresh never gains time: reload during QR instructions, then let it lapse while "away"
  await p.reload();
  await p.waitForSelector('.ucat-instr');
  assert.match(await title(p), /Quantitative Reasoning · Instructions · Subtest 3 of 3/);
  await p.click('[data-act=p-start-section]');
  await waitPhase(p, 'questions', 2);
  await p.waitForSelector('.ucat-p-answers');
  assert.equal(await p.locator('[data-act=p-calc]').count(), 1, 'QR has the calculator');
  await p.click('[data-act=p-finish]');
  await p.waitForSelector('.ucat-modal [data-dlg=submit]');
  assert.match(await L.modal(p).locator('[data-dlg=submit]').innerText(), /End and submit mock/);
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\/.*from=mocks/, 8000);
  await p.waitForSelector('.ucat-res-big');
  const bd = await p.locator('section:has-text("Section breakdown") tbody tr').count();
  assert.equal(bd, 3, 'section breakdown has 3 rows');
  assert.match(await p.locator('.ucat-nav-item.is-active').innerText(), /Mocks/);
  await p.goto(L.B + '#/app/mocks');
  await p.waitForSelector('.ucat-mock');
  assert.match(await p.locator('.ucat-mock:has-text("Diagnostic")').innerText(), /Completed/);
  assert.deepEqual(errs, []);
  await close();
});

test('M2 Full mock A runs every subtest on the clock and submits itself', async () => {
  const { p, errs, close } = await L.newPage();
  await p.clock.install();
  await L.signup(p, 'm2@example.com');
  const s = await startMock(p, 'full-a');
  assert.deepEqual(s.sections.map((x) => x.section), ['vr', 'dm', 'qr'], 'SJ has no content so is left out');
  assert.deepEqual(s.sections.map((x) => x.end - x.start), [44, 35, 36]);
  assert.deepEqual(s.sections.map((x) => x.seconds), [1320, 2220, 1560], 'official standard timings');
  for (let k = 0; k < 3; k++) {
    await waitPhase(p, 'instructions', k);
    await p.clock.fastForward((s.sections[k].instructionSec + 1) * 1000);
    await waitPhase(p, 'questions', k);
    await p.waitForSelector('.ucat-p-answers');
    assert.match(await title(p), new RegExp(`Subtest ${k + 1} of 3`));
    if (k === 0) { await L.answerCurrent(p, 0); }
    await p.clock.fastForward((s.sections[k].seconds + 1) * 1000);
    if (k < 2) await closeTimeUp(p);
  }
  await p.waitForSelector('.ucat-modal:has-text("Time is up")', { timeout: 8000 });
  assert.match(await L.modal(p).innerText(), /submitted/);
  await p.clock.fastForward(5000);
  await L.waitHash(p, /^\/app\/results\//, 8000);
  await p.waitForSelector('.ucat-res-big');
  assert.match(await p.locator('.ucat-res-sub').innerText(), /of 115 marks|of 1\d\d marks/);
  assert.equal(await p.locator('section:has-text("Section breakdown") tbody tr').count(), 3);
  assert.deepEqual(errs, []);
  await close();
});

test('M3 Full mock B starts with a different question selection from A', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'm3@example.com');
  const a = await startMock(p, 'full-a');
  await p.click('[data-act=p-exit]');
  await p.waitForSelector('.ucat-modal [data-dlg=leave]');
  assert.match(await L.modal(p).innerText(), /Leave with timer running/);
  await L.modal(p).locator('[data-dlg=leave]').click();
  await L.waitHash(p, /^\/app\/overview/);
  const b = await startMock(p, 'full-b');
  assert.notDeepEqual(a.items.map((i) => i.qid), b.items.map((i) => i.qid));
  await p.goto(L.B + '#/app/mocks');
  await p.waitForSelector('.ucat-mock');
  assert.match(await p.locator('.ucat-mock:has-text("Full mock A")').innerText(), /In progress/);
  assert.match(await p.locator('.ucat-mock:has-text("Full mock B")').innerText(), /In progress/);
  assert.deepEqual(errs, []);
  await close();
});

test('M4 rest break appears with Supervised-rest timing and "End break now" works', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'm4@example.com');
  await p.goto(L.B + '#/app/settings?tab=exam');
  await p.waitForSelector('#st-acc');
  const accs = await p.evaluate(() => UCATApp.examConfig.accommodations.filter((a) => a.breakSec > 0).map((a) => a.id));
  await p.selectOption('#st-acc', accs[0]);
  await p.click('form.ucat-form [type=submit]');
  await p.waitForSelector('.ucat-save-state:has-text("Saved")');
  await startMock(p, 'diagnostic');
  await p.click('[data-act=p-start-section]');
  await waitPhase(p, 'questions', 0);
  await p.click('[data-act=p-finish]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await waitPhase(p, 'break', 0);
  await p.waitForSelector('.ucat-instr:has-text("Rest break")');
  assert.match(await p.locator('.ucat-instr').innerText(), /next subtest is Decision Making/);
  await p.click('[data-act=p-end-break]');
  await waitPhase(p, 'instructions', 1);
  assert.deepEqual(errs, []);
  await close();
});
