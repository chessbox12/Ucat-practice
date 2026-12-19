/* Unit tests for marking and the shared score tally (no browser). */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, key: () => null }; };
global.window = global; global.localStorage = mem(); global.sessionStorage = mem();
for (const f of ['js/ucat/qr-bank.js', 'js/ucat/vr-bank.js', 'js/ucat/dm-bank.js', 'js/ucat/studio/core.js']) require(path.join(__dirname, '..', '..', f));
const A = global.UCATApp; A.boot();
const M = A.marking;

test('DM five-statement marks: 2 all right, 1 with one wrong, 0 otherwise', () => {
  const q = { format: 'multi', statements: [1, 2, 3, 4, 5], answers: [true, false, true, false, true] };
  assert.deepStrictEqual(M.mark(q, [true, false, true, false, true]), { marks: 2, max: 2, outcome: 'correct' });
  assert.deepStrictEqual(M.mark(q, [true, false, true, false, false]), { marks: 1, max: 2, outcome: 'partial' });
  assert.deepStrictEqual(M.mark(q, [false, true, true, false, true]), { marks: 0, max: 2, outcome: 'incorrect' });
  assert.strictEqual(M.mark(q, null).outcome, 'unanswered');
});

test('combined fixture: 5 presented, 3/6 marks = 50%, 2/5 fully correct = 40%', () => {
  const qr = { format: 'single', options: ['a', 'b', 'c', 'd'], answer: 1 };
  const dm = { format: 'multi', statements: [1, 2, 3, 4, 5], answers: [true, true, true, true, true] };
  const sessionA = [M.mark(qr, 1), M.mark(qr, 1), M.mark(qr, 0), M.mark(qr, null)];
  const sessionB = [M.mark(dm, [true, true, true, true, false])];
  const t = M.tally(sessionA.concat(sessionB));
  assert.deepStrictEqual(
    { presented: t.presented, answered: t.answered, skipped: t.skipped, full: t.full, partial: t.partial, incorrect: t.incorrect, marks: t.marks, max: t.max, marksPct: t.marksPct, fullPct: t.fullPct },
    { presented: 5, answered: 4, skipped: 1, full: 2, partial: 1, incorrect: 1, marks: 3, max: 6, marksPct: 50, fullPct: 40 });
  // Averaging the two session percentages (50% and 50%) happens to match; check a case where it doesn't.
  const lopsided = M.tally([M.mark(qr, 1)].concat([M.mark(dm, null), M.mark(dm, null), M.mark(dm, null)]));
  assert.strictEqual(lopsided.marksPct, 14); // 1/7, not mean(100%, 0%) = 50%
});

test('tally of nothing has no percentages', () => {
  const t = M.tally([]);
  assert.strictEqual(t.marksPct, null); assert.strictEqual(t.fullPct, null);
});

test('question ids are stable and preview sample is a subset', () => {
  const ids = A.published().map((q) => q.id);
  assert.ok(ids.includes('qr-phone-plans-1-q1') && ids.includes('vr-' + global.UCAT_VR.passages[0].id + '-q1'));
  assert.strictEqual(new Set(ids).size, ids.length);
  const prev = Object.values(A.content.questions).filter((q) => q.preview);
  const by = (s) => prev.filter((q) => q.section === s).length;
  assert.deepStrictEqual([by('vr'), by('dm'), by('qr')], [16, 12, 40]);
});

test('guest data keys go to sessionStorage, account keys to localStorage', () => {
  A.ls.set('ucatData:guestabc', { x: 1 }); A.ls.set('ucatData:u1', { y: 1 });
  assert.ok(sessionStorage.getItem('ucatData:guestabc')); assert.strictEqual(localStorage.getItem('ucatData:guestabc'), null);
  assert.ok(localStorage.getItem('ucatData:u1')); assert.strictEqual(sessionStorage.getItem('ucatData:u1'), null);
});
