'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const { validateDataset, validateDocument } = require('./validate.js');
const { evaluateDataset } = require('./run.js');
const { prepareRequest, parseArgs } = require('./prepare.js');
const { lookupQuote } = require('./quote.js');
const { getDatasetStatus, formatStatusReport } = require('./status.js');

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'briefready-eval-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('validateDocument reports character positions and fails loudly on bad quote or missing labelled_by', () => {
  const good = {
    id: 't-01',
    source: 'unit test',
    text: 'We need a website.',
    held_out: false,
    labels: [{ type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' }],
    labelled_by: 'Tester',
    reviewed_by: '',
  };
  const ok = validateDocument(good, 't-01.json', new Map());
  assert.strictEqual(ok.errors.length, 0);
  assert.deepStrictEqual(ok.positions[0].spans, [{ start: 10, end: 17 }]);

  const badQuote = {
    ...good,
    labels: [{ type: 'Deliverable', value: 'Website', quote: 'webshop', status: 'confirmed' }],
  };
  const res1 = validateDocument(badQuote, 'bad-quote.json', new Map());
  assert.ok(res1.errors.some((e) => e.includes('bad-quote.json') && e.includes('labels[0]')));

  const missingLabeller = { ...good, labelled_by: '' };
  const res2 = validateDocument(missingLabeller, 'no-labeller.json', new Map());
  assert.ok(res2.errors.some((e) => e.includes('no-labeller.json') && e.includes('labelled_by')));
});

test('validateDataset rejects a broken quote file written to a temp folder and cleans up', () => {
  let leakedPath = '';
  withTempDir((tmp) => {
    const brokenFile = path.join(tmp, 'broken-temp.json');
    leakedPath = brokenFile;
    fs.writeFileSync(
      brokenFile,
      JSON.stringify({
        id: 'broken-temp',
        source: 'temp test',
        text: 'We need a website.',
        held_out: false,
        labels: [{ type: 'Deliverable', value: 'Website', quote: 'nonexistent', status: 'confirmed' }],
        labelled_by: 'Tester',
      })
    );
    const res = validateDataset(tmp);
    assert.strictEqual(res.errors.length, 1);
    assert.match(res.errors[0], /broken-temp\.json labels\[0\]: quote "nonexistent" is NOT an exact substring/);
  });
  assert.strictEqual(fs.existsSync(leakedPath), false);
});

test('validateDataset passes on repo eval/dataset without running on placeholder data', () => {
  const res = validateDataset(path.join(__dirname, 'dataset'));
  assert.strictEqual(res.errors.length, 0);
  assert.ok(res.files.every((f) => f.isExample));
});

test('evaluateDataset ignores example-* files and returns empty when no real data exists', () => {
  const outcome = evaluateDataset(path.join(__dirname, 'dataset'), null);
  assert.strictEqual(outcome.empty, true);
  assert.strictEqual(outcome.realCount, 0);
  assert.strictEqual(outcome.ignoredExamples, 2);
});

test('evaluateDataset scores all 15 types, supports legacy 10-type files, enforces <5 threshold, and writes enhanced report', () => {
  withTempDir((tmp) => {
    const ds = path.join(tmp, 'dataset');
    const out = path.join(tmp, 'results');
    fs.mkdirSync(ds);

    fs.writeFileSync(
      path.join(ds, 'example-skip.json'),
      JSON.stringify({
        id: 'example-skip',
        source: 'example',
        text: 'We need a website.',
        labels: [{ type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' }],
        labelled_by: 'Example',
      })
    );

    // Legacy 10-type request (no held_out field, only original types)
    fs.writeFileSync(
      path.join(ds, 'req-legacy.json'),
      JSON.stringify({
        id: 'req-legacy',
        source: 'synthetic fixture',
        text: 'We need a modern website without a blog.',
        labels: [
          { type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' },
          { type: 'Vague', value: 'modern', quote: 'modern', status: 'unclear' },
          { type: 'Negated', value: 'Not wanted: Blog', quote: 'blog', status: 'confirmed' },
        ],
        labelled_by: 'Tester',
      })
    );

    // 4 more Deliverable requests so Deliverable reaches 5 labels while other types stay < 5
    for (let i = 1; i <= 4; i++) {
      fs.writeFileSync(
        path.join(ds, `req-dev-${i}.json`),
        JSON.stringify({
          id: `req-dev-${i}`,
          source: 'synthetic fixture',
          text: 'We need a website. Include two revisions. Ravi will approve the design.',
          held_out: false,
          labels: [
            { type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' },
            { type: 'Revisions', value: 'two revisions', quote: 'two revisions', status: 'confirmed' },
            { type: 'Approval', value: 'Ravi will approve the design', quote: 'Ravi will approve the design', status: 'confirmed' },
          ],
          labelled_by: 'Tester',
        })
      );
    }

    fs.writeFileSync(
      path.join(ds, 'req-heldout.json'),
      JSON.stringify({
        id: 'req-heldout',
        source: 'synthetic held-out fixture',
        text: 'Hosting and domain are ready. Done when the form sends emails. Need it zesty.',
        held_out: true,
        labels: [
          { type: 'Hosting and domain', value: 'Hosting and domain are ready', quote: 'Hosting and domain are ready', status: 'confirmed' },
          { type: 'Definition of done', value: 'Done when the form sends emails', quote: 'Done when the form sends emails', status: 'confirmed' },
          { type: 'Design', value: 'Visual style', quote: '', status: 'missing' },
          { type: 'Vague', value: 'zesty', quote: 'zesty', status: 'unclear' },
        ],
        labelled_by: 'Tester',
      })
    );

    const outcome = evaluateDataset(ds, out);
    assert.strictEqual(outcome.empty, false);
    const { report } = outcome;
    assert.strictEqual(report.dataset.totalRequests, 6);
    assert.strictEqual(report.dataset.devRequests, 5);
    assert.strictEqual(report.dataset.heldOutRequests, 1);
    assert.strictEqual(report.dataset.ignoredExamples, 1);
    assert.strictEqual(report.overall.counts.outOfSchemaTotal, 0);
    assert.strictEqual(report.overall.byType.Deliverable.tooFewLabels, false);
    assert.strictEqual(report.overall.byType['Definition of done'].tooFewLabels, true);
    assert.strictEqual(report.overall.byType['Definition of done'].matchedHuman, 1);
    assert.strictEqual(report.overall.byType['Hosting and domain'].matchedHuman, 1);
    assert.strictEqual(report.overall.byType.Design.matchedHuman, 1);

    const md = fs.readFileSync(path.join(out, 'report.md'), 'utf8');
    assert.match(md, /## Held-out vs tuned/);
    assert.match(md, /## Limitations/);
    assert.match(md, /\| Deliverable \| 5 \| 5 \|/);
    assert.match(md, /\| Definition of done \| 1 \| 1 \| .* \| too few labels to report a rate \|/);
  });
});

test('prepare.js creates skeleton with exact raw text, respects --held-out, and refuses to overwrite', () => {
  withTempDir((tmp) => {
    const rawFile = path.join(tmp, 'raw.txt');
    const ds = path.join(tmp, 'dataset');
    const exactText = '  Need a website with order form.\nSecond line!  ';
    fs.writeFileSync(rawFile, exactText, 'utf8');

    const parsed = parseArgs([rawFile, 'req-01', '--held-out']);
    assert.strictEqual(parsed.heldOut, true);

    const { outPath, skeleton } = prepareRequest(rawFile, 'req-01', {
      heldOut: parsed.heldOut,
      datasetDir: ds,
    });
    assert.ok(fs.existsSync(outPath));
    assert.strictEqual(skeleton.id, 'req-01');
    assert.strictEqual(skeleton.text, exactText);
    assert.strictEqual(skeleton.source, '');
    assert.strictEqual(skeleton.labelled_by, '');
    assert.strictEqual(skeleton.reviewed_by, '');
    assert.strictEqual(skeleton.held_out, true);
    assert.deepStrictEqual(skeleton.labels, []);

    assert.throws(
      () => prepareRequest(rawFile, 'req-01', { datasetDir: ds }),
      /Refusing to overwrite existing file/
    );
  });
});

test('validate.js warns on unlabelled skeleton and run.js skips unlabelled files by name', () => {
  withTempDir((tmp) => {
    const rawFile = path.join(tmp, 'raw.txt');
    const ds = path.join(tmp, 'dataset');
    const out = path.join(tmp, 'results');
    fs.writeFileSync(rawFile, 'We need a website.', 'utf8');
    prepareRequest(rawFile, 'req-01', { datasetDir: ds });

    const val = validateDataset(ds);
    assert.strictEqual(val.errors.length, 0);
    assert.ok(val.warnings.some((w) => w.includes('req-01.json') && w.includes('no labels yet')));

    const outcome = evaluateDataset(ds, out);
    assert.strictEqual(outcome.empty, true);
    assert.deepStrictEqual(outcome.skippedUnlabelled, ['req-01.json']);
    assert.strictEqual(fs.existsSync(out), false);

    // Add one labelled file alongside the unlabelled skeleton and verify CLI output skips req-01.json
    fs.writeFileSync(
      path.join(ds, 'req-02.json'),
      JSON.stringify({
        id: 'req-02',
        source: 'synthetic fixture',
        text: 'We need a website.',
        held_out: false,
        labels: [{ type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' }],
        labelled_by: 'Tester',
      })
    );
    const cliOut = cp.execFileSync(
      process.execPath,
      [path.join(__dirname, 'run.js'), ds, out],
      { encoding: 'utf8' }
    );
    assert.match(cliOut, /Skipped 1 unlabelled file\(s\) \(no labels yet\): req-01\.json/);
    assert.match(cliOut, /Evaluated 1 request\(s\)/);
  });
});

test('quote.js reports exact offsets with context and suggests closest match when absent', () => {
  withTempDir((tmp) => {
    const ds = path.join(tmp, 'dataset');
    fs.mkdirSync(ds);
    const text = 'We need a website with an order form and another website.';
    fs.writeFileSync(
      path.join(ds, 'req-01.json'),
      JSON.stringify({
        id: 'req-01',
        source: 'temp',
        text,
        held_out: false,
        labels: [],
        labelled_by: '',
        reviewed_by: '',
      })
    );

    const exact = lookupQuote('req-01', 'website', ds);
    assert.strictEqual(exact.result.found, true);
    assert.strictEqual(exact.result.occurrences.length, 2);
    assert.strictEqual(exact.result.occurrences[0].start, 10);
    assert.strictEqual(exact.result.occurrences[0].end, 17);
    assert.strictEqual(text.slice(10, 17), 'website');
    assert.strictEqual(exact.result.occurrences[1].start, 49);
    assert.strictEqual(exact.result.occurrences[1].end, 56);
    assert.match(exact.result.occurrences[0].context, /\[\[website\]\]/);

    const near = lookupQuote('req-01', 'ordr form', ds);
    assert.strictEqual(near.result.found, false);
    assert.ok(near.result.suggestions.length >= 1);
    assert.strictEqual(near.result.suggestions[0].quote, 'order form');
    assert.strictEqual(
      text.slice(near.result.suggestions[0].start, near.result.suggestions[0].end),
      'order form'
    );
  });
});

test('status.js counts req-*.json files, validation state, and flags types under 5', () => {
  withTempDir((tmp) => {
    const ds = path.join(tmp, 'dataset');
    fs.mkdirSync(ds);
    fs.writeFileSync(
      path.join(ds, 'req-01.json'),
      JSON.stringify({
        id: 'req-01',
        source: 'temp',
        text: 'We need a website.',
        held_out: false,
        labels: [{ type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' }],
        labelled_by: 'Sanjeev',
        reviewed_by: 'Dominic',
      })
    );
    fs.writeFileSync(
      path.join(ds, 'req-02.json'),
      JSON.stringify({
        id: 'req-02',
        source: '',
        text: 'Need a landing page.',
        held_out: true,
        labels: [],
        labelled_by: '',
        reviewed_by: '',
      })
    );
    // Non-req file should not appear in req-*.json table
    fs.writeFileSync(
      path.join(ds, 'example-01.json'),
      JSON.stringify({
        id: 'example-01',
        source: 'ex',
        text: 'We need a website.',
        labels: [{ type: 'Deliverable', value: 'Website', quote: 'website', status: 'confirmed' }],
        labelled_by: 'Ex',
      })
    );

    const status = getDatasetStatus(ds);
    assert.strictEqual(status.totals.files, 2);
    assert.strictEqual(status.totals.labelled, 1);
    assert.strictEqual(status.totals.unlabelled, 1);
    assert.strictEqual(status.totals.heldOut, 1);
    assert.strictEqual(status.totals.labels, 1);
    assert.strictEqual(status.typeCounts.Deliverable, 1);
    assert.strictEqual(status.typesUnderFive.length, 15);

    const textReport = formatStatusReport(status);
    assert.match(textReport, /req-01\.json/);
    assert.match(textReport, /req-02\.json/);
    assert.match(textReport, /unlabelled \(no labels yet\)/);
    assert.match(textReport, /UNDER 5/);
  });
});
