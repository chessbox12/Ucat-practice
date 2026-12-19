/* Regression tests for the practice builder (P0 empty categories, per-subtest
 * drafts, achievable lengths, availability vs accuracy chips, empty pools).
 * Run: node --test tests/e2e/practice.test.cjs (server on UCAT_BASE). */
const test = require('node:test');
const assert = require('node:assert');
const { B, newPage, closeBrowser, signup, setLen, answerCurrent } = require('./qa-lib.cjs');

const state = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector(s);
  return {
    checked: [...document.querySelectorAll('[name=types]:checked')].map((x) => x.value),
    count: q('#ucatLenOut strong') ? +q('#ucatLenOut strong').textContent : 0,
    eligible: q('#ucatLenOut span') ? +q('#ucatLenOut span').textContent.replace(/\D/g, '') : 0,
    sum: +(q('#ucatSumN') || {}).textContent,
    start: q('[data-act=b-start]').disabled,
    range: !!q('[data-fk=len]'),
    empty: (q('.ucat-qcount-empty') || {}).innerText || '',
    allBtn: q('[data-fk=b-all]').disabled, clearBtn: q('[data-fk=b-clear]').disabled,
  };
});
const toggle = async (p, id) => { const before = (await state(p)).checked.includes(id); await p.locator(`[data-fk=t-${id}]`).click({ force: true }); await p.waitForFunction(([i, b]) => document.querySelector(`[data-fk=t-${i}]`).checked !== b, [id, before]); };
const open = async (p, section) => { await p.goto(B + '#/app/practice?section=' + section); await p.waitForSelector('.ucat-builder [data-act=b-start]'); };
// Expected union size from the real bank for a set of categories (all other filters at All).
const expected = (p, section, types) => p.evaluate(([s, t]) => UCATApp.published(s).filter((q) => t.includes(q.type)).length, [section, types]);

let P;
test.before(async () => { P = await newPage(); await signup(P.p, 'practice@example.com'); });
test.after(async () => { await P.close(); await closeBrowser(); });

test('eligibility function: union, dedupe, then filters (fixture bank)', async () => {
  const r = await P.p.evaluate(() => {
    const mk = (id, types) => ({ id, type: types[0], types, stimulusId: id, pos: 0, difficulty: 'intro', section: 'zz' });
    const bank = [mk('a1', ['A']), mk('a2', ['A']), mk('b1', ['B']), mk('b2', ['B']), mk('b3', ['B']), mk('ab', ['A', 'B']), mk('u', ['C'])];
    bank.push(bank[0]); // duplicate reference must not count twice
    const data = { qstats: {}, bookmarks: {}, recent: new Set() };
    const st = (types) => ({ section: 'zz', types, pool: 'all', diff: [], recent: false });
    const seq = [[], ['A'], ['A', 'B'], ['B'], [], ['B'], ['B', 'A'], ['A']];
    return seq.map((t) => A_ids(UCATApp.eligibleQuestions(st(t), data, bank)));
    function A_ids(qs) { return qs.map((q) => q.id).sort().join(','); }
  });
  assert.deepStrictEqual(r.map((x) => (x ? x.split(',').length : 0)), [0, 3, 6, 4, 0, 4, 6, 3]);
  assert.ok(!r.join(',').includes('u'), 'unrelated question never added');
});

test('group selection: zero, one, exact capacity, over capacity', async () => {
  const r = await P.p.evaluate(() => {
    const qs = UCATApp.published('vr').filter((q) => q.type === 'tf');
    const pick = (n) => UCATApp.selectGroups(qs, n, true, 42);
    const ok = (s) => new Set(s.ids).size === s.ids.length && s.ids.every((id) => qs.some((q) => q.id === id));
    const opts = UCATApp.lengthOptions(qs);
    return { n: qs.length, opts: opts.slice(0, 4), zero: pick(0).ids.length, one: pick(1), cap: pick(qs.length), over: pick(qs.length + 10), nine: pick(9), again: pick(9).ids.join() === pick(9).ids.join(), ok: [pick(9), pick(qs.length)].every(ok) };
  });
  assert.deepStrictEqual(r.opts, [3, 6, 9, 12]);
  assert.strictEqual(r.zero, 0);
  assert.strictEqual(r.one.actual, 3, 'smallest whole passage when 1 is asked');
  assert.strictEqual(r.cap.actual, r.n); assert.strictEqual(r.over.actual, r.n);
  assert.strictEqual(r.nine.actual, 9); assert.ok(r.again, 'deterministic for a seed'); assert.ok(r.ok, 'unique ids, all eligible');
});

test('P0: deselecting the last category leaves zero, in both orders', async () => {
  const { p } = P; await open(p, 'vr');
  let s = await state(p); assert.deepStrictEqual(s.checked, ['tf', 'mc']);
  assert.strictEqual(s.eligible, await expected(p, 'vr', ['tf', 'mc']));
  await toggle(p, 'mc'); s = await state(p); assert.deepStrictEqual(s.checked, ['tf']); assert.strictEqual(s.eligible, await expected(p, 'vr', ['tf']));
  await toggle(p, 'tf'); s = await state(p);
  assert.deepStrictEqual(s.checked, []); assert.strictEqual(s.start, true); assert.strictEqual(s.range, false); assert.match(s.empty, /Choose at least one category/);
  await toggle(p, 'mc'); await toggle(p, 'tf'); await toggle(p, 'mc'); s = await state(p); assert.deepStrictEqual(s.checked, ['tf']);
  await toggle(p, 'tf'); s = await state(p); assert.deepStrictEqual(s.checked, []); assert.strictEqual(s.start, true);
});

test('every category pair follows the 8-step sequence (DM, QR, VR)', async () => {
  const { p } = P;
  for (const section of ['vr', 'dm', 'qr']) {
    await open(p, section);
    const ids = await p.evaluate(() => [...document.querySelectorAll('[name=types]')].map((x) => x.value));
    const tot = {}; for (const id of ids) tot[id] = await expected(p, section, [id]);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      await p.click('[data-fk=b-clear]').catch(() => {}); await p.waitForFunction(() => !document.querySelector('[name=types]:checked'));
      const steps = [[a, [a]], [b, [a, b]], [a, [b]], [b, []], [b, [b]], [a, [a, b]], [b, [a]]];
      for (const [t, want] of steps) {
        await toggle(p, t);
        const s = await state(p);
        assert.deepStrictEqual(s.checked.sort(), want.slice().sort(), `${section} ${a}/${b} after ${t}`);
        assert.strictEqual(s.range ? s.eligible : 0, want.reduce((n, x) => n + tot[x], 0), `${section} ${a}/${b} eligible`);
        assert.strictEqual(s.start, want.length === 0, 'Start disabled only when empty');
      }
    }
  }
});

test('Clear from all-selected and Select all are separate, stable actions', async () => {
  const { p } = P;
  for (const section of ['vr', 'dm', 'qr']) {
    await open(p, section); await p.click('[data-fk=b-all]').catch(() => {});
    let s = await state(p); assert.strictEqual(s.allBtn, true); assert.strictEqual(s.clearBtn, false);
    await p.click('[data-fk=b-clear]'); s = await state(p);
    assert.deepStrictEqual(s.checked, [], section + ' clear'); assert.strictEqual(s.start, true); assert.strictEqual(s.clearBtn, true);
    await p.click('[data-fk=b-all]'); s = await state(p);
    assert.strictEqual(s.checked.length, await p.locator('[name=types]').count()); assert.strictEqual(s.start, false);
  }
});

test('each subtest keeps its own draft across switches, reload and the Practice link', async () => {
  const { p } = P;
  await open(p, 'qr'); await p.click('[data-fk=b-all]').catch(() => {});
  await toggle(p, 'sales'); await toggle(p, 'survey');
  const qr = await state(p);
  assert.strictEqual(qr.eligible, (await expected(p, 'qr', qr.checked)));
  await p.click('[data-fk=sec-dm]'); await p.waitForSelector('[data-fk=t-ordering]');
  await p.click('[data-fk=b-all]').catch(() => {}); await toggle(p, 'ordering');
  const dm = await state(p);
  await p.click('[data-fk=sec-qr]'); await p.waitForSelector('[data-fk=t-sales]');
  assert.deepStrictEqual((await state(p)).checked, qr.checked, 'QR draft kept after visiting DM');
  await p.click('[data-fk=sec-dm]'); await p.waitForSelector('[data-fk=t-ordering]');
  assert.deepStrictEqual((await state(p)).checked, dm.checked, 'DM keeps its own draft');
  await p.reload(); await p.waitForSelector('[data-act=b-start]');
  assert.deepStrictEqual((await state(p)).checked, dm.checked, 'after reload');
  await p.click('.ucat-nav a[href$="/app/practice"]'); await p.waitForSelector('[data-act=b-start]');
  assert.deepStrictEqual((await state(p)).checked, dm.checked, 'Practice link restores the draft, not an old config');
});

test('keyboard Space and label clicks change exactly one category once', async () => {
  const { p } = P; await open(p, 'dm'); await p.click('[data-fk=b-all]').catch(() => {});
  await p.focus('[data-fk=t-venn]'); await p.keyboard.press('Space');
  await p.waitForFunction(() => !document.querySelector('[data-fk=t-venn]').checked);
  let s = await state(p); assert.strictEqual(s.checked.length, 5); assert.ok(!s.checked.includes('venn'));
  assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.fk), 't-venn', 'focus stays on the box');
  await p.locator('.ucat-cat:has([data-fk=t-venn]) .ucat-cat-name').click();
  await p.waitForFunction(() => document.querySelector('[data-fk=t-venn]').checked);
  s = await state(p); assert.strictEqual(s.checked.length, 6);
});

test('length steps through whole-passage totals and the count agrees everywhere', async () => {
  const { p } = P; await open(p, 'vr'); await p.click('[data-fk=b-all]').catch(() => {}); await toggle(p, 'mc');
  const opts = await p.evaluate(() => UCATApp.current().ctx.state.opts);
  assert.ok(opts.every((n) => n % 3 === 0), 'True/False/Can\'t tell passages have 3 each: ' + opts.slice(0, 5));
  for (const want of [3, 6, 18]) {
    const got = await setLen(p, want); assert.strictEqual(got, want);
    const s = await state(p); assert.strictEqual(s.count, want); assert.strictEqual(s.sum, want);
    assert.strictEqual(await p.getAttribute('[data-fk=len]', 'aria-valuetext'), `${want} questions`);
  }
  await setLen(p, 6); await p.locator('input[name=mode][value=timed]').check({ force: true });
  const ids = await p.evaluate(() => { const c = UCATApp.computeBuilder(UCATApp.current().ctx); return c.sel.ids; });
  await p.click('[data-act=b-start]'); await p.waitForSelector('.ucat-ready [data-act=p-begin]');
  const sess = await p.evaluate(async () => (await UCATApp.db.getSession(location.hash.split('/').pop())));
  assert.deepStrictEqual(sess.items.map((i) => i.qid), ids, 'Start reuses the previewed selection (no reroll)');
  assert.strictEqual(sess.status, 'ready', 'no timer before Begin'); assert.strictEqual(sess.deadline, null);
  assert.match(await p.locator('.ucat-ready').innerText(), /\b6\b/);
});

test('empty pool hides the slider; Reset filters keeps categories', async () => {
  const { p } = P; await open(p, 'dm'); await p.click('[data-fk=b-all]').catch(() => {}); await toggle(p, 'venn');
  await p.locator('.ucat-more summary').click();
  await p.locator('[data-fk=pool-bookmarked]').check({ force: true });
  await p.waitForSelector('.ucat-qcount-empty');
  let s = await state(p); assert.strictEqual(s.range, false); assert.strictEqual(s.start, true); assert.strictEqual(s.checked.length, 5);
  await p.click('[data-fk=reset-filters]'); await p.waitForSelector('[data-fk=len]');
  s = await state(p); assert.strictEqual(s.checked.length, 5, 'categories unchanged'); assert.strictEqual(s.start, false);
});

test('chips keep "N available" after an attempt; accuracy is a separate label', async () => {
  const { p } = P; await open(p, 'dm'); await p.click('[data-fk=b-clear]').catch(() => {}); await toggle(p, 'syllogism');
  const before = await p.locator('.ucat-cat:has([data-fk=t-syllogism]) .ucat-cat-n').innerText();
  await p.locator('input[name=mode][value=untimed]').check({ force: true }); await setLen(p, 1);
  await p.click('[data-act=b-start]'); await p.click('[data-act=p-begin]'); await p.waitForSelector('.ucat-ms');
  await answerCurrent(p, 0, [false, false, false, false, false]);
  await p.click('[data-act=p-finish]'); await p.locator('.ucat-modal button.ucat-btn-primary').click();
  await p.waitForSelector('.ucat-results');
  await open(p, 'dm');
  const n = await p.locator('.ucat-cat:has([data-fk=t-syllogism]) .ucat-cat-n').innerText();
  const acc = await p.locator('.ucat-cat:has([data-fk=t-syllogism]) .ucat-cat-acc').innerText();
  assert.strictEqual(n, before); assert.match(n, /^\d+ available$/); assert.match(acc, /^\d+% fully correct$/);
});

test('drafts are per profile: a second account starts from defaults', async () => {
  const Q = await newPage();
  try {
    await signup(Q.p, 'other@example.com'); await open(Q.p, 'vr');
    assert.deepStrictEqual((await state(Q.p)).checked, ['tf', 'mc']);
  } finally { await Q.close(); }
});

test('legacy saved config (strings) still loads', async () => {
  const { p } = P;
  await p.evaluate(() => { const u = UCATApp.auth.current(); const k = 'ucatData:' + u.id; const b = JSON.parse(localStorage.getItem(k)); b.prefs.lastPractice.vr = { section: 'vr', types: 'mc', len: 'custom', custom: '8', mode: 'tutor', pool: 'all', diff: '', shuffle: '1' }; localStorage.setItem(k, JSON.stringify(b)); const dk = 'ucatDraft:' + u.id; const d = JSON.parse(localStorage.getItem(dk) || '{}'); delete d.vr; localStorage.setItem(dk, JSON.stringify(d)); });
  await open(p, 'vr');
  const s = await state(p); assert.deepStrictEqual(s.checked, ['mc']); assert.strictEqual(s.count, 8);
  assert.ok(await p.locator('input[name=mode][value=tutor]').isChecked());
});
