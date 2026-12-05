#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const engine = require('../engine.js');
const { VALID_TYPES, findAllOccurrences, normalizeEOL, validateDataset } = require('./validate.js');

const EVALUATED_SET = new Set(VALID_TYPES);

function mapEngineClaim(claim) {
  if (claim.dropped) return null;
  let type = null;
  if (claim.excluded) {
    type = 'Negated';
  } else if (claim.category === 'Vague wording') {
    type = 'Vague';
  } else if (EVALUATED_SET.has(claim.category)) {
    type = claim.category;
  }
  if (!type) return null;
  return {
    claim,
    type,
    status: String(claim.label || '').toLowerCase(),
    excluded: !!claim.excluded,
    start: claim.start,
    end: claim.end,
    quote: claim.quote || '',
    value: claim.value || '',
    field: claim.field || '',
    key: claim.key || '',
  };
}

function overlapLen(aStart, aEnd, bStart, bEnd) {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

function resolveHumanLabels(doc, textOverride) {
  const text = textOverride !== undefined ? textOverride : normalizeEOL(doc.text).text;
  return doc.labels.map((label, idx) => {
    let spans = [];
    if (label.status !== 'missing') {
      const q = normalizeEOL(label.quote).text;
      if (Number.isInteger(label.start) && Number.isInteger(label.end)) {
        spans = [{ start: label.start, end: label.end }];
      } else {
        spans = findAllOccurrences(text, q);
      }
    }
    return { index: idx, label, spans };
  });
}

function missingAffinity(eClaim, hLabel) {
  const hv = (hLabel.value || '').toLowerCase();
  const ek = (eClaim.key || '').toLowerCase();
  if (eClaim.type === 'Content') {
    const hText = /\b(text|copy|writ|content)\b/.test(hv);
    const hImg = /\b(photo|image|picture|logo|video|media)\b/.test(hv);
    if (ek === 'm:text' && hText) return 3;
    if (ek === 'm:images' && hImg) return 3;
    if ((ek === 'm:text' && hImg) || (ek === 'm:images' && hText)) return 0;
    return 1;
  }
  if (eClaim.type === 'Feature') {
    const hPay = /\b(pay|payment|checkout|stripe|razorpay)\b/.test(hv);
    if (ek === 'm:payment' && hPay) return 3;
    if (ek === 'm:features' && !hPay) return 2;
    return 1;
  }
  return 1;
}

function evaluateRequest(fileEntry) {
  const { doc } = fileEntry;
  const text = fileEntry.normalizedText !== undefined ? fileEntry.normalizedText : normalizeEOL(doc.text).text;
  const state = engine.analyze(text);
  const allClaims = state.claims.filter((c) => !c.dropped);
  const enginePoints = [];
  const outOfSchemaPoints = [];

  for (const c of allClaims) {
    const mapped = mapEngineClaim(c);
    if (mapped) enginePoints.push(mapped);
    else outOfSchemaPoints.push(c);
  }

  const humanItems = resolveHumanLabels(doc, text);
  const matchedHuman = new Set();
  const matchedEngine = new Set();
  const matches = [];

  // Pass 1: Match quoted engine points to quoted human labels by type + overlapping quote span.
  const candidates = [];
  enginePoints.forEach((ep, ei) => {
    if (ep.status === 'missing' || ep.start < 0 || ep.end <= ep.start) return;
    humanItems.forEach((hi, hiIdx) => {
      if (hi.label.status === 'missing' || hi.label.type !== ep.type) return;
      for (const span of hi.spans) {
        const ov = overlapLen(ep.start, ep.end, span.start, span.end);
        if (ov > 0) {
          const exact = ep.start === span.start && ep.end === span.end ? 1 : 0;
          candidates.push({ ei, hiIdx, span, ov, exact });
        }
      }
    });
  });

  candidates.sort((a, b) => b.exact - a.exact || b.ov - a.ov || a.ei - b.ei || a.hiIdx - b.hiIdx);
  for (const cand of candidates) {
    if (matchedEngine.has(cand.ei) || matchedHuman.has(cand.hiIdx)) continue;
    matchedEngine.add(cand.ei);
    matchedHuman.add(cand.hiIdx);
    const ep = enginePoints[cand.ei];
    const hi = humanItems[cand.hiIdx];
    const validQuote = engine.verify(ep.claim, state.sources);
    matches.push({
      ei: cand.ei,
      hiIdx: cand.hiIdx,
      ep,
      hi,
      humanSpan: cand.span,
      exactSpan: cand.exact === 1 && validQuote,
      validQuote,
      matchKind: 'span',
    });
  }

  // Pass 2: Match Missing items by type (and affinity for multi-slot types like Content/Feature).
  const missingCandidates = [];
  enginePoints.forEach((ep, ei) => {
    if (ep.status !== 'missing' || matchedEngine.has(ei)) return;
    humanItems.forEach((hi, hiIdx) => {
      if (hi.label.status !== 'missing' || matchedHuman.has(hiIdx)) return;
      if (hi.label.type !== ep.type) return;
      const score = missingAffinity(ep, hi.label);
      if (score > 0) missingCandidates.push({ ei, hiIdx, score });
    });
  });
  missingCandidates.sort((a, b) => b.score - a.score || a.ei - b.ei || a.hiIdx - b.hiIdx);
  for (const cand of missingCandidates) {
    if (matchedEngine.has(cand.ei) || matchedHuman.has(cand.hiIdx)) continue;
    matchedEngine.add(cand.ei);
    matchedHuman.add(cand.hiIdx);
    matches.push({
      ei: cand.ei,
      hiIdx: cand.hiIdx,
      ep: enginePoints[cand.ei],
      hi: humanItems[cand.hiIdx],
      humanSpan: null,
      exactSpan: true,
      validQuote: true,
      matchKind: 'missing',
    });
  }

  // Diagnostics & failures for this request
  const failures = [];
  let wrongQuoteCount = 0;
  let exactQuoteCount = 0;
  let inexactQuoteCount = 0;
  let wronglyConfirmedCount = 0;
  let engineConfirmedCount = 0;
  let engineQuotedCount = 0;

  for (const m of matches) {
    const { ep, hi } = m;
    if (m.matchKind === 'span') {
      engineQuotedCount++;
      if (!m.validQuote || !m.exactSpan) {
        wrongQuoteCount++;
        inexactQuoteCount++;
        failures.push({
          cause: 'wrong_quote_span',
          requestId: doc.id,
          type: ep.type,
          quote: ep.quote,
          expectedQuote: hi.label.quote,
          detail: `Engine quoted "${ep.quote}" [${ep.start},${ep.end}) vs human "${hi.label.quote}" [${m.humanSpan.start},${m.humanSpan.end})`,
        });
      } else {
        exactQuoteCount++;
      }
    }

    if (ep.status === 'confirmed') {
      engineConfirmedCount++;
      const badStatus = hi.label.status === 'unclear' || hi.label.status === 'missing';
      const badNegation = hi.label.type === 'Negated' && !ep.excluded;
      if (badStatus || badNegation) {
        wronglyConfirmedCount++;
        failures.push({
          cause: 'wrongly_confirmed',
          requestId: doc.id,
          type: ep.type,
          quote: ep.quote,
          detail: `Engine marked Confirmed ("${ep.value}"), human labelled ${hi.label.type} (${hi.label.status})`,
        });
      }
    }
  }

  // Unmatched engine points (false positives, and check cross-type overlap for wrong confirmation / missed negation / wrong quote)
  enginePoints.forEach((ep, ei) => {
    if (matchedEngine.has(ei)) return;
    if (ep.status !== 'missing') engineQuotedCount++;
    if (ep.status === 'confirmed') engineConfirmedCount++;

    const validQuote = ep.status === 'missing' ? true : engine.verify(ep.claim, state.sources);
    const sameTypeUnmatchedHuman = humanItems.find(
      (hi, hiIdx) => !matchedHuman.has(hiIdx) && hi.label.type === ep.type && hi.label.status !== 'missing'
    );
    if (!validQuote || (ep.status !== 'missing' && sameTypeUnmatchedHuman)) {
      wrongQuoteCount++;
      failures.push({
        cause: 'wrong_quote_span',
        requestId: doc.id,
        type: ep.type,
        quote: ep.quote,
        expectedQuote: sameTypeUnmatchedHuman ? sameTypeUnmatchedHuman.label.quote : '',
        detail: !validQuote
          ? `Engine quote "${ep.quote}" failed Evidence Lock verify()`
          : `Engine quoted "${ep.quote}" [${ep.start},${ep.end}) which did not overlap human "${sameTypeUnmatchedHuman.label.quote}"`,
      });
    }

    // Check cross-type overlapping human label (e.g., human said Negated or Vague, engine said positive Confirmed)
    const crossHit =
      ep.start >= 0 && ep.end > ep.start
        ? humanItems.find((hi) =>
            hi.spans.some((s) => overlapLen(ep.start, ep.end, s.start, s.end) > 0)
          )
        : null;

    if (ep.status === 'confirmed') {
      if (crossHit && (crossHit.label.type === 'Negated' || crossHit.label.status !== 'confirmed')) {
        wronglyConfirmedCount++;
        failures.push({
          cause: 'wrongly_confirmed',
          requestId: doc.id,
          type: ep.type,
          quote: ep.quote,
          detail: `Engine marked Confirmed ("${ep.value}"), overlapping human ${crossHit.label.type} (${crossHit.label.status}: "${crossHit.label.quote}")`,
        });
      }
    }

    if (ep.excluded) {
      failures.push({
        cause: 'false_negation',
        requestId: doc.id,
        type: 'Negated',
        quote: ep.quote,
        detail: `Engine marked "${ep.quote}" as negated (${ep.value}) without matching human Negated label`,
      });
    } else {
      failures.push({
        cause: 'false_positive',
        requestId: doc.id,
        type: ep.type,
        quote: ep.quote,
        detail: `Engine output ${ep.type} (${ep.status}: "${ep.value}") with no matching human label`,
      });
    }
  });

  // Unmatched human labels (misses)
  humanItems.forEach((hi, hiIdx) => {
    if (matchedHuman.has(hiIdx)) return;
    const { label } = hi;
    let cause = 'missed_extraction';
    if (label.type === 'Vague') cause = 'missed_vague';
    else if (label.type === 'Negated') cause = 'missed_negation';
    else if (label.status === 'missing') cause = 'missed_missing_gap';

    failures.push({
      cause,
      requestId: doc.id,
      type: label.type,
      quote: label.quote,
      detail: `Missed human label: ${label.type} (${label.status}, value="${label.value}", quote="${label.quote}")`,
    });
  });

  return {
    id: doc.id,
    heldOut: !!doc.held_out,
    source: doc.source,
    humanCount: humanItems.length,
    matchedHumanCount: matchedHuman.size,
    engineCount: enginePoints.length,
    matchedEngineCount: matchedEngine.size,
    outOfSchemaCount: outOfSchemaPoints.length,
    engineQuotedCount,
    exactQuoteCount,
    inexactQuoteCount,
    wrongQuoteCount,
    engineConfirmedCount,
    wronglyConfirmedCount,
    humanItems,
    enginePoints,
    matchedHuman,
    matchedEngine,
    matches,
    failures,
  };
}

function rate(num, den) {
  return den === 0 ? null : Number((num / den).toFixed(4));
}

function summarize(requestResults) {
  const perType = {};
  for (const t of VALID_TYPES) {
    perType[t] = {
      humanTotal: 0,
      matchedHuman: 0,
      engineTotal: 0,
      matchedEngine: 0,
      engineQuoted: 0,
      wrongQuote: 0,
      engineConfirmed: 0,
      wronglyConfirmed: 0,
    };
  }

  let humanTotal = 0;
  let matchedHuman = 0;
  let engineTotal = 0;
  let matchedEngine = 0;
  let outOfSchemaTotal = 0;
  let engineQuoted = 0;
  let wrongQuote = 0;
  let exactQuote = 0;
  let engineConfirmed = 0;
  let wronglyConfirmed = 0;
  let humanVagueTotal = 0;
  let missedVague = 0;
  let humanNegatedTotal = 0;
  let matchedNegated = 0;
  let falseNegation = 0;
  const failures = [];

  for (const r of requestResults) {
    humanTotal += r.humanCount;
    matchedHuman += r.matchedHumanCount;
    engineTotal += r.engineCount;
    matchedEngine += r.matchedEngineCount;
    outOfSchemaTotal += r.outOfSchemaCount;
    engineQuoted += r.engineQuotedCount;
    wrongQuote += r.wrongQuoteCount;
    exactQuote += r.exactQuoteCount;
    engineConfirmed += r.engineConfirmedCount;
    wronglyConfirmed += r.wronglyConfirmedCount;
    failures.push(...r.failures);

    r.humanItems.forEach((hi, idx) => {
      const b = perType[hi.label.type];
      b.humanTotal++;
      if (r.matchedHuman.has(idx)) b.matchedHuman++;
      if (hi.label.type === 'Vague') {
        humanVagueTotal++;
        if (!r.matchedHuman.has(idx)) missedVague++;
      }
      if (hi.label.type === 'Negated') {
        humanNegatedTotal++;
        if (r.matchedHuman.has(idx)) matchedNegated++;
      }
    });

    r.enginePoints.forEach((ep, idx) => {
      const b = perType[ep.type];
      b.engineTotal++;
      if (r.matchedEngine.has(idx)) b.matchedEngine++;
      if (ep.status !== 'missing') b.engineQuoted++;
      if (ep.status === 'confirmed') b.engineConfirmed++;
    });

    for (const f of r.failures) {
      if (f.cause === 'wrong_quote_span' && perType[f.type]) perType[f.type].wrongQuote++;
      if (f.cause === 'wrongly_confirmed' && perType[f.type]) perType[f.type].wronglyConfirmed++;
      if (f.cause === 'false_negation') falseNegation++;
    }
  }

  const byType = {};
  for (const t of VALID_TYPES) {
    const b = perType[t];
    byType[t] = {
      humanTotal: b.humanTotal,
      matchedHuman: b.matchedHuman,
      engineTotal: b.engineTotal,
      matchedEngine: b.matchedEngine,
      tooFewLabels: b.humanTotal < 5,
      recall: rate(b.matchedHuman, b.humanTotal),
      precision: rate(b.matchedEngine, b.engineTotal),
      wrongQuoteRate: rate(b.wrongQuote, b.engineQuoted),
      wronglyConfirmedRate: rate(b.wronglyConfirmed, b.engineConfirmed),
    };
  }

  return {
    requestCount: requestResults.length,
    counts: {
      humanTotal,
      matchedHuman,
      engineTotal,
      matchedEngine,
      outOfSchemaTotal,
      engineQuoted,
      exactQuote,
      wrongQuote,
      engineConfirmed,
      wronglyConfirmed,
      humanVagueTotal,
      missedVague,
      humanNegatedTotal,
      matchedNegated,
      falseNegation,
    },
    overall: {
      recall: rate(matchedHuman, humanTotal),
      precision: rate(matchedEngine, engineTotal),
      wrongQuoteRate: rate(wrongQuote, engineQuoted),
      wronglyConfirmedRate: rate(wronglyConfirmed, engineConfirmed),
      missedVagueRate: rate(missedVague, humanVagueTotal),
      negationAccuracy: rate(matchedNegated, humanNegatedTotal),
    },
    byType,
    failures,
  };
}

function pct(val) {
  return val === null || val === undefined ? 'n/a' : (val * 100).toFixed(1) + '%';
}

function renderMarkdown(report) {
  const { dataset, overall, dev, heldOut, failuresByCause } = report;
  const lines = [
    '# BriefReady Rules Engine Accuracy Report',
    '',
    `- **Dataset size:** ${dataset.totalRequests} human-labelled request(s) (${dataset.devRequests} non-held-out, ${dataset.heldOutRequests} held-out; ${dataset.ignoredExamples} \`example-*\` file(s) ignored)`,
    `- **Evaluated engine:** \`engine.js\` (unmodified deterministic rules across all 15 label types)`,
    `- **Unmapped engine points:** ${overall.counts.outOfSchemaTotal}`,
    '',
    '## Overall Summary',
    '',
    '| Split | Requests | Human points | Engine points | Recall | Precision | Wrong-quote rate | Wrongly-confirmed rate | Missed-vague rate | Negation accuracy |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  const row = (name, s) =>
    `| ${name} | ${s.requestCount} | ${s.counts.humanTotal} | ${s.counts.engineTotal} | ${pct(s.overall.recall)} | ${pct(s.overall.precision)} | ${pct(s.overall.wrongQuoteRate)} | ${pct(s.overall.wronglyConfirmedRate)} | ${pct(s.overall.missedVagueRate)} | ${pct(s.overall.negationAccuracy)} |`;

  lines.push(row('Overall', overall));

  lines.push('', '## Held-out vs tuned', '');
  lines.push(
    '| Split | Requests | Human points | Engine points | Recall | Precision | Wrong-quote rate | Wrongly-confirmed rate | Missed-vague rate | Negation accuracy |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  );
  lines.push(row('Held-out (`held_out: true`)', heldOut));
  lines.push(row('Tuned / non-held-out (`held_out: false`)', dev));

  lines.push('', '## Per-Type Breakdown (Overall)', '');
  lines.push('| Type | Human | Matched | Engine | Matched | Recall | Precision | Wrong-quote rate | Wrongly-confirmed rate |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  const FEW = 'too few labels to report a rate';
  for (const t of VALID_TYPES) {
    const b = overall.byType[t];
    if (b.humanTotal < 5) {
      lines.push(
        `| ${t} | ${b.humanTotal} | ${b.matchedHuman} | ${b.engineTotal} | ${b.matchedEngine} | ${FEW} | ${FEW} | ${FEW} | ${FEW} |`
      );
    } else {
      lines.push(
        `| ${t} | ${b.humanTotal} | ${b.matchedHuman} | ${b.engineTotal} | ${b.matchedEngine} | ${pct(b.recall)} | ${pct(b.precision)} | ${pct(b.wrongQuoteRate)} | ${pct(b.wronglyConfirmedRate)} |`
      );
    }
  }

  lines.push('', '## Failure Cases Grouped by Cause', '');
  const causes = Object.keys(failuresByCause);
  if (causes.length === 0) {
    lines.push('None.');
  } else {
    for (const cause of causes.sort()) {
      const list = failuresByCause[cause];
      lines.push(`### ${cause} (${list.length})`, '');
      for (const f of list) {
        lines.push(`- **${f.requestId}** [${f.type}] quote=${JSON.stringify(f.quote || '')} — ${f.detail}`);
      }
      lines.push('');
    }
  }

  lines.push(
    '',
    '## Limitations',
    '',
    `- **Small sample size:** This report covers ${dataset.totalRequests} request(s) (${dataset.devRequests} non-held-out, ${dataset.heldOutRequests} held-out).`,
    '- **Human labels are few:** Labels were created by humans, but the count per type is small; any type with fewer than 5 human labels prints `too few labels to report a rate` instead of a percentage.',
    '- **Tuning overlap:** The rules in `engine.js` were tuned on non-held-out (`held_out: false`) / similar requests, so only the `held_out: true` split measures accuracy on unseen wording.'
  );

  return lines.join('\n').trimEnd() + '\n';
}

function evaluateDataset(datasetDir, resultsDir) {
  const validation = validateDataset(datasetDir);
  if (validation.errors.length > 0) {
    const err = new Error(`Dataset validation failed:\n${validation.errors.join('\n')}`);
    err.validationErrors = validation.errors;
    throw err;
  }

  const crWarnings = validation.files.filter((f) => f.crWarning).map((f) => f.crWarning);
  const ignoredExamples = validation.files.filter((f) => f.isExample);
  const skippedUnlabelled = validation.files.filter((f) => !f.isExample && f.isUnlabelled);
  const realFiles = validation.files.filter((f) => !f.isExample && !f.isUnlabelled);

  if (realFiles.length === 0) {
    return {
      empty: true,
      datasetDir,
      ignoredExamples: ignoredExamples.length,
      skippedUnlabelled: skippedUnlabelled.map((f) => f.fileName),
      crWarnings,
      realCount: 0,
    };
  }

  const perRequest = realFiles.map(evaluateRequest);
  const devResults = perRequest.filter((r) => !r.heldOut);
  const heldOutResults = perRequest.filter((r) => r.heldOut);

  const overall = summarize(perRequest);
  const dev = summarize(devResults);
  const heldOut = summarize(heldOutResults);

  const failuresByCause = {};
  for (const f of overall.failures) {
    (failuresByCause[f.cause] = failuresByCause[f.cause] || []).push(f);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    dataset: {
      totalRequests: perRequest.length,
      devRequests: devResults.length,
      heldOutRequests: heldOutResults.length,
      ignoredExamples: ignoredExamples.length,
      skippedUnlabelled: skippedUnlabelled.map((f) => f.fileName),
    },
    overall,
    dev,
    heldOut,
    failuresByCause,
    requests: perRequest.map((r) => ({
      id: r.id,
      heldOut: r.heldOut,
      source: r.source,
      humanCount: r.humanCount,
      matchedHumanCount: r.matchedHumanCount,
      engineCount: r.engineCount,
      matchedEngineCount: r.matchedEngineCount,
      wrongQuoteCount: r.wrongQuoteCount,
      wronglyConfirmedCount: r.wronglyConfirmedCount,
      failures: r.failures,
    })),
  };

  if (resultsDir) {
    fs.mkdirSync(resultsDir, { recursive: true });
    fs.writeFileSync(path.join(resultsDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    fs.writeFileSync(path.join(resultsDir, 'report.md'), renderMarkdown(report), 'utf8');
  }

  return {
    empty: false,
    report,
    skippedUnlabelled: skippedUnlabelled.map((f) => f.fileName),
    crWarnings,
  };
}

if (require.main === module) {
  const datasetDir = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, 'dataset');
  const resultsDir = process.argv[3]
    ? path.resolve(process.argv[3])
    : path.join(__dirname, 'results');

  let outcome;
  try {
    outcome = evaluateDataset(datasetDir, resultsDir);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  for (const w of outcome.crWarnings || []) {
    console.log(`WARNING: ${w}`);
  }

  const skipped = outcome.skippedUnlabelled || [];
  if (skipped.length > 0) {
    console.log(`Skipped ${skipped.length} unlabelled file(s) (no labels yet): ${skipped.join(', ')}`);
  }

  if (outcome.empty) {
    console.log(
      `No human-labelled requests found in ${datasetDir} (${outcome.ignoredExamples} example-* file(s) ignored).`
    );
    console.log(
      'Add human-labelled JSON files (see eval/LABELLING_GUIDE.md and eval/dataset/_template.json) and re-run. No report was written.'
    );
    process.exit(0);
  }

  const { report } = outcome;
  console.log(
    `Evaluated ${report.dataset.totalRequests} request(s) (${report.dataset.devRequests} dev, ${report.dataset.heldOutRequests} held-out; ${report.dataset.ignoredExamples} example-* ignored).`
  );
  console.log(
    `Recall: ${pct(report.overall.overall.recall)} | Precision: ${pct(report.overall.overall.precision)} | Wrong-quote: ${pct(report.overall.overall.wrongQuoteRate)} | Wrongly-confirmed: ${pct(report.overall.overall.wronglyConfirmedRate)} | Missed-vague: ${pct(report.overall.overall.missedVagueRate)} | Negation accuracy: ${pct(report.overall.overall.negationAccuracy)}`
  );
  console.log(`Reports written to ${resultsDir}`);
}

module.exports = {
  mapEngineClaim,
  evaluateRequest,
  summarize,
  renderMarkdown,
  evaluateDataset,
};
