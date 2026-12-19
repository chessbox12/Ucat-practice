/* QA: results page, question review, notebook and retry. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const L = require('./qa-lib.cjs');

after(L.closeBrowser);

/* Runs a 4-question VR untimed session answering only question index `right` correctly; returns session id. */
async function sessionWithMistakes(p, right = 1) {
  await L.buildPractice(p, { section: 'vr', mode: 'untimed', len: 4 });
  const s = await L.sessionState(p);
  for (let i = 0; i < 4; i++) {
    const q = s.items[i].q;
    if (i === right) await L.answerCurrent(p, q.answer);
    else if (i === 0) await L.answerCurrent(p, (q.answer + 1) % q.options.length); // wrong
    // others left blank
    if (i < 3) { await p.click('[data-act=p-next]'); await L.waitCur(p, i + 1); }
  }
  await p.click('[data-act=p-review]');
  await p.waitForSelector('.ucat-modal [data-dlg=submit]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  await p.waitForSelector('.ucat-res-big');
  return { id: s.id, items: s.items };
}

test('R1 results headline uses marks and Review mistakes walks mistakes in order', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r1@example.com');
  const { id, items } = await sessionWithMistakes(p, 1);
  assert.equal((await p.locator('.ucat-res-big').innerText()).trim(), '25%');
  assert.match(await p.locator('.ucat-res-sub').innerText(), /1 of 4 marks/);
  assert.match(await p.locator('.ucat-res-detail').innerText(), /1 fully correct · 1 incorrect · 2 skipped/);
  await p.click('a:has-text("Review mistakes")');
  await L.waitHash(p, new RegExp(`/app/results/${id}/question/`));
  const seen = [];
  for (let k = 0; k < 3; k++) {
    await p.waitForSelector('.ucat-review-main');
    seen.push(decodeURIComponent(L.hash(p).split('/question/')[1].split('?')[0]));
    assert.match(await p.locator('.ucat-review-bar').innerText(), new RegExp(`${k + 1} of 3 in mistakes`));
    if (k < 2) { await p.click('[data-rv-next]'); await p.waitForSelector(`.ucat-review-bar:has-text("${k + 2} of 3 in mistakes")`); }
  }
  assert.deepEqual(seen, [items[0].qid, items[2].qid, items[3].qid], 'mistakes in question order, skipping the correct one');
  assert.equal(await p.locator('[data-rv-next]').count(), 0, 'Next disabled on last mistake');
  // Alt+P goes back
  await p.locator('.ucat-review-main h2').click();
  await p.keyboard.press('Alt+KeyP');
  await p.waitForFunction((q) => decodeURIComponent(location.hash).includes('/question/' + q), items[2].qid);
  assert.deepEqual(errs, []);
  await close();
});

test('R2 bookmark, note and mistake category appear in the Notebook', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r2@example.com');
  const { id, items } = await sessionWithMistakes(p, 1);
  await p.goto(L.B + `#/app/results/${id}/question/${encodeURIComponent(items[0].qid)}?filter=mistakes`);
  await p.waitForSelector('#rv-note');
  await p.click('[data-act=rv-bookmark]');
  await p.waitForSelector('[data-act=rv-bookmark][aria-pressed=true]');
  await p.fill('#rv-note', 'Read the last sentence first.');
  await p.waitForFunction(() => /Saved/.test(document.querySelector('#rv-note-state').textContent), null, { timeout: 5000 });
  await p.selectOption('#rv-cat', { index: 1 });
  await p.waitForSelector('.ucat-toast:has-text("Mistake category saved")');
  await p.goto(L.B + '#/app/notebook');
  await p.waitForSelector('.ucat-notebook');
  assert.match(await p.locator('.ucat-tabs').innerText(), /Bookmarked\s*1/);
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 1);
  assert.match(await p.locator('.ucat-nb-table').innerText(), /Read the last sentence first/);
  await p.click('.ucat-tabs a:has-text("Notes")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("Notes")');
  assert.match(await p.locator('.ucat-nb-table').innerText(), /Read the last sentence first/);
  await p.click('.ucat-tabs a:has-text("Mistakes")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("Mistakes")');
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 3, '3 mistakes');
  // Open review returns to the review workspace
  await p.click('.ucat-tabs a:has-text("Notes")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("Notes")');
  await p.click('.ucat-nb-table a:has-text("Open review")');
  await p.waitForSelector('#rv-note');
  assert.equal(await p.inputValue('#rv-note'), 'Read the last sentence first.');
  assert.deepEqual(errs, []);
  await close();
});

test('R3 retry missed questions does not change the first attempt', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r3@example.com');
  const { id } = await sessionWithMistakes(p, 1);
  const before = await p.evaluate(async (i) => JSON.stringify((await UCATApp.db.getSession(i)).result), id);
  await p.click('[data-act=r-retry]');
  await p.waitForSelector('.ucat-modal [data-dlg=ok]');
  assert.match(await L.modal(p).innerText(), /3 questions/);
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForSelector('.ucat-ready [data-act=p-begin]');
  assert.match(await p.locator('.ucat-ready').innerText(), /retry session/i);
  await p.click('[data-act=p-begin]');
  await p.waitForSelector('.ucat-p-answers');
  const rs = await L.sessionState(p);
  assert.equal(rs.items.length, 3); assert.equal(rs.retryOf, id); assert.equal(rs.mode, 'tutor');
  for (let i = 0; i < 3; i++) {
    await L.answerCurrent(p, rs.items[i].q.answer);
    await p.click('[data-act=p-check]'); await p.waitForSelector('#ucatFeedback');
    if (i < 2) { await p.click('[data-act=p-next]'); await L.waitCur(p, i + 1); }
  }
  await p.click('[data-act=p-review]');
  await L.modal(p).locator('[data-dlg=submit]').click();
  await L.waitHash(p, /^\/app\/results\//);
  await p.waitForSelector('.ucat-res-big');
  assert.equal((await p.locator('.ucat-res-big').innerText()).trim(), '100%');
  const afterRes = await p.evaluate(async (i) => JSON.stringify((await UCATApp.db.getSession(i)).result), id);
  assert.equal(afterRes, before, 'original result unchanged');
  await p.goto(L.B + '#/app/results/' + id);
  await p.waitForSelector('.ucat-res-big');
  assert.equal((await p.locator('.ucat-res-big').innerText()).trim(), '25%');
  assert.deepEqual(errs, []);
  await close();
});

test('R4 results table filters (Mistakes / Bookmarked / All) and time sort', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r4@example.com');
  await sessionWithMistakes(p, 1);
  const rows = () => p.locator('.ucat-qtable tbody tr').count();
  assert.equal(await rows(), 4);
  await p.click('[data-act=r-filt]:has-text("Mistakes")');
  await p.waitForSelector('[data-act=r-filt][aria-pressed=true]:has-text("Mistakes")');
  assert.equal(await rows(), 3);
  await p.click('[data-act=r-filt]:has-text("Bookmarked")');
  await p.waitForSelector('[data-act=r-filt][aria-pressed=true]:has-text("Bookmarked")');
  assert.match(await p.locator('.ucat-results').innerText(), /No questions match/);
  await p.click('[data-act=r-clear]');
  await p.waitForSelector('.ucat-qtable');
  await p.locator('[data-act=r-bookmark]').first().click();
  await p.waitForSelector('[data-act=r-bookmark][aria-pressed=true]');
  await p.click('[data-act=r-filt]:has-text("Bookmarked")');
  await p.waitForSelector('[data-act=r-filt][aria-pressed=true]:has-text("Bookmarked")');
  assert.equal(await rows(), 1);
  await p.click('[data-act=r-filt]:has-text("All")');
  await p.waitForSelector('[data-act=r-filt][aria-pressed=true]:has-text("All")');
  await p.click('[data-act=r-sort][data-sort=time-desc]');
  await p.waitForFunction(() => /sort=time-desc/.test(location.hash));
  assert.equal(await rows(), 4);
  await p.click('[data-act=r-chart][data-mode=group]');
  await p.waitForSelector('[data-act=r-chart][data-mode=group][aria-pressed=true]');
  assert.deepEqual(errs, []);
  await close();
});

test('R5 notebook filters, mark reviewed and Clear filters', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r5@example.com');
  await sessionWithMistakes(p, 1);
  await p.goto(L.B + '#/app/notebook?tab=mistakes');
  await p.waitForSelector('.ucat-nb-table');
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 3);
  await p.locator('.ucat-nb-filters summary').click();
  await p.selectOption('select[data-nf=section]', 'dm');
  await p.waitForFunction(() => /section=dm/.test(location.hash));
  await p.waitForSelector('.ucat-empty:has-text("Nothing matches these filters")');
  await p.click('.ucat-empty [data-act=n-clear]');
  await p.waitForSelector('.ucat-nb-table');
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 3);
  await p.locator('[data-act=n-reviewed]').first().click();
  await p.waitForSelector('.ucat-toast:has-text("Marked reviewed")');
  await p.waitForSelector('[data-act=n-reviewed]:has-text("Mark unreviewed")');
  await p.locator('.ucat-nb-filters summary').click().catch(() => {});
  await p.selectOption('select[data-nf=rev]', 'no');
  await p.waitForFunction(() => /rev=no/.test(location.hash));
  await p.waitForSelector('.ucat-nb-table');
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 2);
  await p.click('.ucat-tabs a:has-text("Reviewed")');
  await p.waitForSelector('.ucat-tabs a[aria-selected=true]:has-text("Reviewed")');
  await p.click('.ucat-nb-filters [data-act=n-clear]');
  await p.waitForSelector('.ucat-nb-table');
  assert.equal(await p.locator('.ucat-nb-table tbody tr').count(), 1);
  assert.deepEqual(errs, []);
  await close();
});

test('R6 notebook "Select all shown" checkbox selects every row', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r6@example.com');
  await sessionWithMistakes(p, 1);
  await p.goto(L.B + '#/app/notebook?tab=mistakes');
  await p.waitForSelector('.ucat-nb-table');
  // individual row checkbox works
  await p.locator('[data-sel]').first().check();
  await p.waitForSelector('.ucat-bulk:not([hidden])');
  assert.equal(await p.locator('#nbSelCount').innerText(), '1');
  await p.locator('[data-sel]').first().uncheck();
  await p.locator('input[data-act=n-sel-all]').click();
  await L.shot(p, 'r6-select-all');
  const checked = await p.locator('input[data-act=n-sel-all]').isChecked();
  const count = await p.locator('#nbSelCount').innerText();
  assert.ok(checked, 'select-all checkbox stays checked after click');
  assert.equal(count, '3', 'all 3 rows selected');
  assert.deepEqual(errs, []);
  await close();
});

test('R7 practise selected from the notebook starts a tutor session with only those questions', async () => {
  const { p, errs, close } = await L.newPage();
  await L.signup(p, 'r7@example.com');
  await sessionWithMistakes(p, 1);
  await p.goto(L.B + '#/app/notebook?tab=mistakes');
  await p.waitForSelector('.ucat-nb-table');
  await p.locator('[data-sel]').nth(0).check();
  await p.locator('[data-sel]').nth(1).check();
  await p.click('[data-act=n-practise]');
  await p.waitForSelector('.ucat-modal [data-dlg=ok]');
  assert.match(await L.modal(p).innerText(), /2 questions/);
  await L.modal(p).locator('[data-dlg=ok]').click();
  await p.waitForSelector('.ucat-ready');
  assert.match(await p.locator('.ucat-ready').innerText(), /Questions\s*2/);
  assert.deepEqual(errs, []);
  await close();
});
