/* Tiny assertion helper for the e2e scripts: records PASS/FAIL lines and sets
   a non-zero exit code when anything failed, so scripts can gate a run. */
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail !== undefined ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
  return !!ok;
}
function eq(name, actual, expected) { return check(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected }); }
function done() {
  const f = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - f} passed, ${f} failed`);
  process.exitCode = f ? 1 : 0;
  return f;
}
/* Page errors that matter (fonts are blocked offline, so ignore those loads). */
const realErrors = (errs) => errs.filter((e) => !/ERR_FAILED|ERR_NAME_NOT_RESOLVED|fonts\.g/.test(e));
module.exports = { check, eq, done, realErrors };
