/* Shared helpers for the independent QA suite (tests/e2e/qa-*.test.cjs).
 * Based on tests/e2e/lib.cjs (copied, not imported, so the lead's helpers can change freely).
 * Base URL: env UCAT_BASE (default http://localhost:3111/Ucat-practice/). */
const { chromium } = require('playwright');
const fs = require('node:fs');
const ROOT = process.env.UCAT_BASE || 'http://localhost:3111/Ucat-practice/';
const B = ROOT + 'practice.html';
const SHOTS = process.env.QA_SHOTS || '/tmp/qa/shots';
fs.mkdirSync(SHOTS, { recursive: true });

let browser = null;
async function getBrowser() { if (!browser) browser = await chromium.launch(); return browser; }
async function closeBrowser() { if (browser) { await browser.close(); browser = null; } }

/* New isolated context + page with external requests blocked and error capture. */
async function newPage(opts = {}) {
  const b = await getBrowser();
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1360, height: 900 } }, opts.ctx || {}));
  const p = await ctx.newPage();
  const errs = [];
  attach(p, errs);
  return { ctx, p, errs, close: () => ctx.close() };
}
function attach(p, errs) {
  p.route(/^(?!http:\/\/localhost)/, (r) => r.abort());
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|fonts\.g/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  p.on('dialog', (d) => { errs.push('NATIVE DIALOG ' + d.message()); d.dismiss().catch(() => {}); });
}

const view = (p) => p.locator('.ucat-view');
const txt = async (p) => (await p.locator('.ucat-view').innerText()).replace(/\s+/g, ' ');
const modal = (p) => p.locator('.ucat-modal').last();
/* Waits until a dialog is open and has taken focus (UI.dialog focuses on a 0 ms timer). */
const modalFocused = (p) => p.waitForFunction(() => { const m = document.querySelectorAll('.ucat-modal'); return m.length && m[m.length - 1].contains(document.activeElement); });
const hash = (p) => decodeURIComponent((p.url().split('#')[1] || ''));
/* waitForURL rather than waitForFunction: rAF polling stalls under page.clock. */
async function waitHash(p, re, timeout = 5000) { await p.waitForURL((u) => re.test(decodeURIComponent(u.hash.replace(/^#/, ''))), { timeout, waitUntil: 'commit' }); }

async function signup(p, email = 'qa@example.com', { name = 'Quinn Tester', start = 'dashboard', next } = {}) {
  await p.goto(B + '#/signup' + (next ? '?next=' + encodeURIComponent(next) : ''));
  await p.waitForSelector('#su-name');
  await p.fill('#su-name', name); await p.fill('#su-email', email);
  await p.fill('#su-pw', 'Password123!'); await p.fill('#su-pw2', 'Password123!');
  await p.locator('form button[type=submit]').click();
  await waitHash(p, /onboarding/);
  for (let i = 0; i < 4 && hash(p).includes('onboarding'); i++) {
    await p.waitForSelector('.ucat-onboard form');
    const step = await p.locator('.ucat-steps [aria-current=step]').innerText().catch(() => '');
    if (/Exam/.test(step)) await p.check('input[name=notBooked]').catch(() => {});
    if (await p.locator('input[name=start]').count()) await p.check(`input[name=start][value=${start}]`);
    const before = step;
    await p.locator('.ucat-onboard form button[type=submit]').click();
    await p.waitForFunction((b) => !location.hash.includes('onboarding') || (document.querySelector('.ucat-steps [aria-current=step]') || {}).innerText !== b, before, { timeout: 5000 });
  }
  await p.waitForSelector('.ucat-main, .ucat-player, .ucat-ready', { timeout: 5000 });
}
async function login(p, email, pw = 'Password123!', next) {
  await p.goto(B + '#/login' + (next ? '?next=' + encodeURIComponent(next) : ''));
  await p.waitForSelector('#li-email');
  await p.fill('#li-email', email); await p.fill('#li-pw', pw);
  await p.locator('form button[type=submit]').click();
  await p.waitForFunction(() => !location.hash.startsWith('#/login'));
}

/* Opens the builder for a section, sets mode and length (via the range input
 * index, choosing the achievable length closest to `len`), and clicks Start.
 * Returns once the readiness screen is shown. */
async function buildPractice(p, { section = 'dm', mode = 'untimed', len = 4, begin = true } = {}) {
  await p.goto(B + '#/app/practice?section=' + section);
  await p.waitForSelector('.ucat-builder [data-act=b-start]');
  await p.locator(`input[name=mode][value=${mode}]`).check({ force: true });
  await p.waitForSelector(`.ucat-mode.is-on input[value=${mode}]`, { state: 'attached' });
  await setLen(p, len);
  await p.click('[data-act=b-start]');
  await p.waitForSelector('.ucat-ready [data-act=p-begin]');
  if (begin) { await p.click('[data-act=p-begin]'); await p.waitForSelector('.ucat-player .ucat-p-answers'); }
}
async function setLen(p, len) {
  const r = p.locator('[data-fk=len]');
  if (!(await r.count())) return null;
  const opts = await p.evaluate(() => UCATApp.current().ctx.state.opts);
  let idx = 0; opts.forEach((o, i) => { if (o <= len) idx = i; });
  await r.fill(String(idx));
  await p.waitForFunction((v) => (document.querySelector('#ucatSumN') || {}).textContent === String(v), opts[idx]);
  return opts[idx];
}
/* Answers the current question: option index k for single-answer; for DM multi, all statements Yes (or `yn` array). */
async function answerCurrent(p, k = 0, yn) {
  const multi = await p.locator('.ucat-ms').count();
  if (multi) {
    const n = await p.locator('.ucat-ms tbody tr').count();
    for (let i = 0; i < n; i++) { const v = yn ? (yn[i] ? 'Y' : 'N') : 'Y'; await p.locator(`input[name=ms-${i}][value=${v}]`).check({ force: true }); }
  } else {
    await p.locator(`.ucat-opt input[value="${k}"]`).check({ force: true });
  }
}
/* 0-based index of the question on screen, from the "N / M" counter (ctx.state.s can be stale after Begin). */
const cur = (p) => p.evaluate(() => { const c = document.querySelector('.ucat-p-count'); return c ? parseInt(c.textContent.match(/\d+/)[0], 10) - 1 : null; });
const waitCur = (p, i, timeout = 5000) => p.waitForFunction((j) => { const c = document.querySelector('.ucat-p-count'); return c && parseInt(c.textContent.match(/\d+/)[0], 10) - 1 === j; }, i, { timeout });
const sessionState = (p) => p.evaluate(async () => { const id = UCATApp.current().ctx.params.id; return id ? await UCATApp.db.getSession(id) : null; });
async function shot(p, name, full = false) { const path = `${SHOTS}/${name}.png`; await p.screenshot({ path, fullPage: full }).catch(() => {}); return path; }
/* Page-level horizontal overflow (document wider than viewport). */
const hOverflow = (p) => p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

module.exports = { ROOT, B, SHOTS, getBrowser, closeBrowser, newPage, attach, view, txt, modal, modalFocused, hash, waitHash, signup, login, buildPractice, setLen, answerCurrent, cur, waitCur, sessionState, shot, hOverflow };
