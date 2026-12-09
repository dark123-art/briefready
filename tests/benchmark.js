#!/usr/bin/env node
/* Benchmark runner (CLI). All scoring and report text come from ../bench.js, the same file the browser button uses.
   Usage: node tests/benchmark.js
   Exit code 1 if an Evidence Lock check fails, a gold quote cannot be found, or a benchmark input overlaps a unit-test input. */
'use strict';
const B = require('../engine.js');
const Bench = require('../bench.js');
const Overlap = require('./overlap.js');

let result;
try { result = Bench.run(B); } catch (e) { console.error('Benchmark labels are broken: ' + e.message); process.exit(1); }
console.log(Bench.format(result));
const ov = Overlap.check(Bench.CASES.map((c) => ({ id: c.id, text: c.text })), __dirname);
console.log('\nOVERLAP CHECK WITH UNIT-TEST INPUTS');
console.log(ov.checked + ' benchmark requests compared with ' + ov.tests + ' quoted strings in tests/*.test.js: ' + ov.found.length + ' duplicates.');
for (const f of ov.found) console.log('  DUPLICATE ' + f.id + ' (' + f.file + '): ' + f.why + ': "' + f.with + '"');
console.log('Informational: ' + ov.shared4.length + ' four-word phrases appear in both a benchmark request and a test string (shared vocabulary, not duplicate inputs).');
for (const f of ov.shared4) console.log('  ' + f.id + ' (' + f.file + '): "' + f.with + '"');
const bad = result.lock.invented > 0 || ov.found.length > 0;
if (bad) { console.error('\nFAILED: ' + (result.lock.invented ? result.lock.invented + ' invented Confirmed claim(s). ' : '') + (ov.found.length ? ov.found.length + ' overlap(s).' : '')); process.exit(1); }
