/* Step 3 tests: the 50-case benchmark. The labels, the scorer, the report and the wiring are all checked offline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const B = require('../engine.js');
const Bench = require('../bench.js');
const Overlap = require('./overlap.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* ---------- the labelled cases ---------- */
test('there are exactly 50 cases with unique ids and a language of en, hinglish or hi', () => {
  assert.equal(Bench.CASES.length, 50);
  assert.equal(new Set(Bench.CASES.map((c) => c.id)).size, 50);
  for (const c of Bench.CASES) assert.ok(Object.keys(Bench.LANGS).includes(c.lang), c.id);
});
test('the language mix is 20 English, 16 Romanized Hinglish, 14 Devanagari Hindi', () => {
  const n = (l) => Bench.CASES.filter((c) => c.lang === l).length;
  assert.deepEqual([n('en'), n('hinglish'), n('hi')], [20, 16, 14]);
});
test('Devanagari cases contain Devanagari, English cases none, Hinglish cases none', () => {
  const dev = /[ऀ-ॿ]/;
  for (const c of Bench.CASES) assert.equal(dev.test(c.text), c.lang === 'hi', c.id);
});
test('every kind and status used is allowed, and every gold quote is in its text on word edges', () => {
  for (const c of Bench.CASES) {
    assert.ok(c.gold.length >= 2, c.id + ' needs at least 2 gold items');
    for (const g of Bench.goldOf(c)) {
      assert.ok(Bench.KINDS.includes(g.kind), c.id + ' kind ' + g.kind);
      assert.ok(Bench.STATUSES.includes(g.status), c.id + ' status ' + g.status);
      assert.equal(c.text.slice(g.start, g.end), g.quote);
      assert.ok(Bench.wordEdges(c.text, g.start, g.end), c.id + ' quote is inside a word: ' + g.quote);
    }
  }
});
test('no two gold items of one case overlap inside the same matching group', () => {
  for (const c of Bench.CASES) {
    const g = Bench.goldOf(c);
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (g[i].group === g[j].group) assert.ok(g[i].end <= g[j].start || g[j].end <= g[i].start, c.id + ': ' + g[i].quote + ' / ' + g[j].quote);
  }
});
test('the 50 cases cover every theme the task asks for', () => {
  const n = (t) => Bench.CASES.filter((c) => c.tags.includes(t)).length;
  for (const t of ['vague', 'negation', 'hedge', 'budget', 'date', 'reference', 'conflict', 'outside', 'mixed']) assert.ok(n(t) >= 1, t);
  for (const t of ['vague', 'negation', 'hedge', 'budget', 'date', 'reference', 'conflict', 'outside']) assert.ok(n(t) >= 3, t + ' has only ' + n(t));
  assert.ok(Bench.CASES.some((c) => c.gold.some((g) => g[0] === 'Platform')));
});
test('gold labels include items outside the tool word lists, so the benchmark can show misses', () => {
  const found = Bench.run(B);
  assert.ok(found.overall.fn > 0, 'a benchmark that misses nothing would not be measuring anything');
});
test('the engine is not edited to fit the benchmark: bench.js records label fixes and rewrites explicitly', () => {
  assert.ok(Array.isArray(Bench.LABEL_FIXES) && Array.isArray(Bench.TEXT_REWRITES));
  for (const f of [...Bench.LABEL_FIXES, ...Bench.TEXT_REWRITES]) assert.ok(f.id && f.why);
  for (const r of Bench.TEXT_REWRITES) { const c = Bench.CASES.find((x) => x.id === r.id); assert.ok(c.text.includes(r.now) && !c.text.includes(r.was), r.id); }
});

/* ---------- overlap with unit-test inputs ---------- */
test('zero benchmark inputs duplicate an input in tests/*.test.js', () => {
  const r = Overlap.check(Bench.CASES.map((c) => ({ id: c.id, text: c.text })), __dirname);
  assert.ok(r.tests > 500, 'the checker must really read the unit tests');
  assert.deepEqual(r.found, []);
});
test('the overlap checker does catch a copied unit-test input (so zero means zero)', () => {
  assert.ok(Overlap.check([{ id: 'X', text: 'We need a website.' }], __dirname).found.length >= 1);
  assert.ok(Overlap.check([{ id: 'Y', text: 'Hello there. Maybe a blog later. Thanks.' }], __dirname).found.length >= 1);
  assert.ok(Overlap.check([{ id: 'Z', text: 'हमें एक वेबसाइट चाहिए' + ' xyz abc' }], __dirname).found.length === 0);
});

/* ---------- the scorer, with a fake engine so the arithmetic is checked by hand ---------- */
const fake = (claims) => ({ analyze: (t) => ({ sources: [t], claims }), verify: () => true });
const mk = (category, quote, text, extra) => { const start = text.indexOf(quote); return Object.assign({ category, key: category + quote, label: 'Confirmed', source: 0, start, end: start + quote.length, quote, origin: 'tool', value: quote }, extra); };
const T = 'We need a blog and a map.';
const one = (gold, claims) => Bench.run(fake(claims), [{ id: 'T1', lang: 'en', tags: [], text: T, gold }]);

test('scorer: a perfect match gives precision, recall and F1 of 1', () => {
  const r = one([['Feature', 'confirmed', 'blog'], ['Feature', 'confirmed', 'map']], [mk('Feature', 'blog', T), mk('Feature', 'map', T)]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [2, 0, 0]);
  assert.deepEqual([r.overall.precision, r.overall.recall, r.overall.f1], [1, 1, 1]);
});
test('scorer: one hit, one miss, one extra gives P 1/2, R 1/2, F1 1/2', () => {
  const r = one([['Feature', 'confirmed', 'blog'], ['Feature', 'confirmed', 'map']], [mk('Feature', 'blog', T), mk('Feature', 'need', T)]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [1, 1, 1]);
  assert.deepEqual([r.overall.precision, r.overall.recall, r.overall.f1], [0.5, 0.5, 0.5]);
  assert.equal(r.per[0].missed[0].quote, 'map');
  assert.equal(r.per[0].extra[0].quote, 'need');
});
test('scorer: a different kind at the same place does not match', () => {
  const r = one([['Feature', 'confirmed', 'blog']], [mk('Date', 'blog', T)]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [0, 1, 1]);
});
test('scorer: Deliverable and Feature are one matching group', () => {
  const r = one([['Deliverable', 'confirmed', 'blog']], [mk('Feature', 'blog', T)]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [1, 0, 0]);
});
test('scorer: matching is one-to-one, so a duplicate detection counts as a false positive', () => {
  const r = one([['Feature', 'confirmed', 'blog']], [mk('Feature', 'blog', T), mk('Feature', 'a blog', T, { key: 'dup' })]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [1, 0, 1]);
});
test('scorer: Missing placeholders and dropped claims are not scored', () => {
  const r = one([['Feature', 'confirmed', 'blog']], [mk('Feature', 'blog', T), mk('Feature', 'map', T, { label: 'Missing' }), mk('Feature', 'need', T, { dropped: true })]);
  assert.deepEqual([r.overall.tp, r.overall.fn, r.overall.fp], [1, 0, 0]);
});
test('scorer: nothing found and nothing expected gives n/a, not NaN or 100%', () => {
  const m = Bench.metrics(0, 0, 0);
  assert.deepEqual([m.precision, m.recall, m.f1], [null, null, null]);
  assert.equal(Bench.pct(null), 'n/a');
  const m2 = Bench.metrics(0, 3, 0);
  assert.deepEqual([m2.precision, m2.recall, m2.f1], [null, 0, 0]);
});
test('scorer: status judgement separates overconfident, polarity, cautious and correct', () => {
  const hit = (g, e) => ({ gold: { status: g }, found: { status: e } });
  assert.equal(Bench.judge(hit('confirmed', 'confirmed')), 'correct');
  assert.equal(Bench.judge(hit('unclear', 'confirmed')), 'overconfident');
  assert.equal(Bench.judge(hit('conflict', 'confirmed')), 'overconfident');
  assert.equal(Bench.judge(hit('excluded', 'confirmed')), 'polarity');
  assert.equal(Bench.judge(hit('confirmed', 'excluded')), 'polarity');
  assert.equal(Bench.judge(hit('confirmed', 'unclear')), 'underconfident');
  assert.equal(Bench.judge(hit('unclear', 'conflict')), 'other');
});
test('scorer: the status of an engine claim is read from conflict, label and excluded', () => {
  const r = one([['Feature', 'excluded', 'blog'], ['Feature', 'conflict', 'map']], [mk('Feature', 'blog', T, { excluded: true }), mk('Feature', 'map', T, { label: 'Unclear', conflict: 'x' })]);
  assert.equal(r.label.correct, 2);
});
test('Evidence Lock check: a Confirmed claim whose quote is not at its offsets is counted as failed', () => {
  const bad = mk('Feature', 'blog', T, { start: 0, end: 4 });
  const r = Bench.run({ analyze: (t) => ({ sources: [t], claims: [bad] }), verify: B.verify }, [{ id: 'T1', lang: 'en', tags: [], text: T, gold: [['Feature', 'confirmed', 'blog'], ['Feature', 'confirmed', 'map']] }]);
  assert.equal(r.lock.total, 1); assert.equal(r.lock.invented, 1); assert.equal(r.lock.rate, 0);
  assert.match(Bench.format(r), /FAILED T1/);
});
test('a gold quote that is not in its text stops the run instead of hiding a typo', () => {
  assert.throws(() => Bench.run(B, [{ id: 'T1', lang: 'en', tags: [], text: T, gold: [['Feature', 'confirmed', 'blogg']] }]), /not found/);
});

/* ---------- the real numbers ---------- */
const real = Bench.run(B);
test('Evidence Lock on the benchmark: every tool-made Confirmed claim verifies and none is invented', () => {
  assert.ok(real.lock.total > 100);
  assert.equal(real.lock.passed, real.lock.total);
  assert.equal(real.lock.invented, 0);
  assert.equal(real.lock.rate, 1);
});
test('the engine never makes a claim with offsets outside its request', () => {
  for (const c of Bench.CASES) for (const k of B.analyze(c.text).claims) if (k.label !== 'Missing') { assert.ok(k.start >= 0 && k.end <= c.text.length && k.end > k.start, c.id); assert.equal(c.text.slice(k.start, k.end), k.quote, c.id); }
});
test('the totals add up: per-language and per-kind counts equal the overall counts', () => {
  const sum = (o, f) => Object.values(o).reduce((n, m) => n + m[f], 0);
  for (const f of ['tp', 'fn', 'fp']) { assert.equal(sum(real.byLang, f), real.overall[f], 'lang ' + f); assert.equal(sum(real.byGroup, f), real.overall[f], 'group ' + f); }
  assert.equal(real.gold, Bench.CASES.reduce((n, c) => n + c.gold.length, 0));
  assert.equal(real.overall.tp + real.overall.fn, real.gold);
  assert.equal(real.label.detected, real.overall.tp);
  assert.equal(real.label.correct + real.label.polarity + real.label.overconfident + real.label.underconfident + real.label.other, real.overall.tp);
  assert.equal(real.errors.length, real.overall.tp - real.label.correct);
  assert.equal(Object.values(real.byLang).reduce((n, m) => n + m.cases, 0), 50);
});
test('precision, recall and F1 are probabilities and F1 is their harmonic mean', () => {
  for (const m of [real.overall, ...Object.values(real.byLang), ...Object.values(real.byGroup)]) for (const k of ['precision', 'recall', 'f1']) assert.ok(m[k] === null || (m[k] >= 0 && m[k] <= 1));
  const o = real.overall; assert.ok(Math.abs(o.f1 - 2 * o.precision * o.recall / (o.precision + o.recall)) < 1e-12);
});
test('the benchmark is deterministic: two runs give identical reports', () => {
  assert.equal(Bench.format(Bench.run(B)), Bench.format(Bench.run(B)));
});
test('the report prints exactly the numbers that run() computed, with every failure listed', () => {
  const text = Bench.format(real);
  assert.ok(text.includes('Precision ' + Bench.pct(real.overall.precision)));
  assert.ok(text.includes('Recall    ' + Bench.pct(real.overall.recall)));
  assert.ok(text.includes('F1        ' + Bench.pct(real.overall.f1)));
  assert.ok(text.includes('Missed ' + real.overall.fn + ', false positives ' + real.overall.fp));
  assert.ok(text.includes(real.lock.passed + ' of ' + real.lock.total + ' tool-made Confirmed claims pass B.verify'));
  assert.ok(text.includes('MISSED GOLD ITEMS (' + real.overall.fn + ')'));
  assert.ok(text.includes('FALSE POSITIVES (' + real.overall.fp + ')'));
  assert.equal((text.match(/^\[[A-Z]{2}\d\d [A-Za-z ]+\] expected /gm) || []).length, real.overall.fn);
  assert.equal((text.match(/^\[[A-Z]{2}\d\d [A-Za-z ]+\] tool found /gm) || []).length, real.overall.fp);
  for (const l of Object.values(Bench.LANGS)) assert.ok(text.includes(l));
  const line = Bench.summary(real);
  for (const v of [real.overall.precision, real.overall.recall, real.overall.f1]) assert.ok(line.includes(Bench.pct(v)));
  assert.ok(line.includes(real.lock.passed + '/' + real.lock.total));
});

/* ---------- CLI and browser can never drift: both only call bench.js ---------- */
test('bench.js runs in a browser-like context (no require, no module) and gives the same report as Node', () => {
  const ctx = { console };
  ctx.self = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('engine.js'), ctx);
  vm.runInContext(read('bench.js'), ctx);
  assert.equal(typeof ctx.BriefReadyBench.run, 'function');
  const browser = ctx.BriefReadyBench.format(ctx.BriefReadyBench.run(ctx.BriefReady));
  assert.equal(browser, Bench.format(real));
});
test('the CLI and the page both call bench.js and contain no scoring code of their own', () => {
  const cli = read('tests/benchmark.js'), app = read('app.js');
  assert.match(cli, /require\('\.\.\/bench\.js'\)/); assert.match(cli, /Bench\.run\(B\)/); assert.match(cli, /Bench\.format\(result\)/);
  assert.match(app, /BriefReadyBench\.run\(B\)/); assert.match(app, /BriefReadyBench\.format\(res\)/);
  for (const src of [cli, app]) assert.ok(!/precision\s*[=:]|recall\s*[=:]|\bf1\s*[=:]|\.tp\s*\+\+|new Set\(.*gold/.test(src.replace(/Precision/g, '')), 'scoring must live in bench.js only');
});
test('index.html loads bench.js before app.js and has the Run benchmark button; client.html never loads it', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('<script src="bench.js">') > html.indexOf('<script src="engine.js">'));
  assert.ok(html.indexOf('<script src="bench.js">') < html.indexOf('<script src="app.js">'));
  assert.match(html, /<button id="benchrun" class="primary">Run benchmark<\/button>/);
  assert.ok(!/bench/i.test(read('client.html')) && !/bench/i.test(read('client.js')));
});
test('CSPs are unchanged: index.html allows only api.groq.com, client.html blocks every connection', () => {
  const csp = (f) => /Content-Security-Policy" content="([^"]+)"/.exec(read(f))[1];
  assert.match(csp('index.html'), /connect-src https:\/\/api\.groq\.com;/);
  assert.ok(!/connect-src[^;]*(?:\*|http:)/.test(csp('index.html')));
  assert.match(csp('client.html'), /connect-src 'none'/);
  assert.ok(!/<script[^>]+(?:ai|bench)\.js/.test(read('client.html')));
});
test('bench.js and its runner use no HTML-string sink, no network and no eval', () => {
  for (const f of ['bench.js', 'tests/benchmark.js', 'tests/overlap.js', 'app.js']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|localStorage/.test(read(f).replace(/\bwindow\.localStorage\b/g, '')), f);
});
test('bench.js does not ask the AI module for anything: it scores the rules engine only', () => {
  assert.ok(!/BriefAI|ai\.js|api\.groq/.test(read('bench.js')));
});
