/* Overlap check: no benchmark input may duplicate an input already used by the unit tests.
   Every quoted string in tests/*.test.js is treated as a possible test input (this also catches expected values such as
   "Online store", which are only ever short fragments). Three things count as a duplicate, after ignoring case, spacing and end punctuation:
   1. a whole benchmark request equal to a test string;
   2. a benchmark sentence equal to a test string or to a sentence of one (8+ characters);
   3. any run of 4 consecutive words of a benchmark request that also occurs in a test string.
   A short fragment such as "Landing page" inside a longer request is not a duplicate input, so it is not flagged. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/^[\s"'.,;:!?।-]+|[\s"'.,;:!?।-]+$/g, '');
/* Quoted string literals ('...', "...", `...`) with escapes, from JavaScript source. */
function literals(src) {
  const out = []; const rx = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g; let m;
  while ((m = rx.exec(src))) {
    const raw = m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3];
    out.push(raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n/g, '\n').replace(/\\(['"`\\])/g, '$1'));
  }
  return out;
}
const split = (t) => String(t).split(/(?<=[.!?।])\s+|\n+/).map(norm).filter(Boolean);

function testStrings(dir) {
  const strings = [];
  for (const f of fs.readdirSync(dir).filter((n) => /\.test\.js$/.test(n) && n !== 'bench.test.js')) {
    for (const s of literals(fs.readFileSync(path.join(dir, f), 'utf8'))) strings.push({ file: f, text: s });
  }
  return strings;
}

const WORDS = /[\p{L}\p{M}\p{N}'_-]+/gu;
const shingles = (t, n) => { const w = norm(t).match(WORDS) || []; const out = []; for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' ')); return out; };

/* items: [{ id, text }]. Returns { checked, tests, found, shared4 } where found lists { id, file, why, with } (empty when there is no overlap). */
function check(items, dir) {
  const tests = testStrings(dir || __dirname);
  const whole = new Map(), sent = new Map(), shingle = new Map();
  for (const t of tests) {
    const n = norm(t.text);
    if (n && !whole.has(n)) whole.set(n, t);
    for (const s of split(t.text)) if (s.length >= 8 && !sent.has(s)) sent.set(s, t);
    for (const g of shingles(t.text, 4)) if (!shingle.has(g)) shingle.set(g, t);
  }
  const found = [], shared4 = [];
  for (const it of items) {
    const n = norm(it.text);
    if (whole.has(n)) found.push({ id: it.id, file: whole.get(n).file, why: 'whole request equals a test string', with: whole.get(n).text });
    for (const s of split(it.text)) if (sent.has(s)) found.push({ id: it.id, file: sent.get(s).file, why: 'sentence equals a test sentence', with: s });
    for (const g of new Set(shingles(it.text, 4))) if (shingle.has(g)) shared4.push({ id: it.id, file: shingle.get(g).file, with: g });
  }
  return { checked: items.length, tests: tests.length, found, shared4 };
}
module.exports = { check, literals, norm };

/* Command line: check the benchmark requests against the unit-test strings, the same check tests/benchmark.js runs. */
if (require.main === module) {
  const r = check(require('../bench.js').CASES.map((c) => ({ id: c.id, text: c.text })), __dirname);
  console.log(r.checked + ' benchmark requests compared with ' + r.tests + ' quoted strings in tests/*.test.js: ' + r.found.length + ' duplicates.');
  for (const f of r.found) console.log('  DUPLICATE ' + f.id + ' (' + f.file + '): ' + f.why);
  if (r.found.length) process.exit(1);
}
