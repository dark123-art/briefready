#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const engine = require('../engine.js');
const { findAllOccurrences, normalizeEOL, validateDocument } = require('./validate.js');

const VAGUE_WATCH_WORDS = [
  'modern',
  'simple',
  'asap',
  'a.s.a.p.',
  'as soon as possible',
  'quickly',
  'quick',
  'urgent',
  'urgently',
  'soon',
  'immediately',
  'user-friendly',
  'user friendly',
  'easy to use',
  'intuitive',
  'professional',
  'clean',
  'basic',
  'faster',
  'fast',
  'polished',
  'similar',
  'strong',
  'solid',
  'interactive',
  'minimal',
  'minimalist',
  'nice',
  'cool',
  'good-looking',
  'attractive',
  'beautiful',
  'catchy',
  'premium',
  'luxury',
  'classy',
  'cheap',
  'affordable',
  'low-cost',
  'etc',
  'and so on',
  'some',
  'a few',
  'several',
];

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findWatchedVagueWords(text) {
  const found = [];
  for (const w of VAGUE_WATCH_WORDS) {
    const rx = new RegExp(`\\b${escapeRegex(w)}\\b`, 'gi');
    const m = rx.exec(text);
    if (m) found.push(m[0]);
  }
  return [...new Set(found)];
}

function resolveSpan(label, text) {
  if (!label || typeof label !== 'object' || label.status === 'missing') return [];
  if (typeof label.quote !== 'string' || label.quote === '') return [];
  const q = normalizeEOL(label.quote).text;
  if (Number.isInteger(label.start) && Number.isInteger(label.end) && text.slice(label.start, label.end) === q) {
    return [{ start: label.start, end: label.end }];
  }
  return findAllOccurrences(text, q);
}

function reviewRequest(id, datasetDir = path.join(__dirname, 'dataset')) {
  if (!id) throw new Error('Usage: node eval/review.js <id>');
  const fileName = id.endsWith('.json') ? id : `${id}.json`;
  const filePath = path.join(datasetDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Dataset file not found: ${filePath}`);
  }

  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  const rawText = typeof doc.text === 'string' ? doc.text : '';
  const eol = normalizeEOL(rawText);
  const text = eol.text;
  const crWarning = eol.hadCR
    ? `${fileName}: contains CR characters in "text" (${eol.changedChars} char(s)); normalised to LF before review`
    : null;

  const val = validateDocument(doc, fileName);
  const sents = engine.sentences(text);
  const labels = Array.isArray(doc.labels) ? doc.labels : [];

  const labelRows = labels.map((lbl, idx) => {
    const spans = resolveSpan(lbl, text);
    const primary = spans[0] || null;
    const surrounding = primary
      ? sents.filter((s) => primary.start < s.end && s.start < primary.end).map((s) => s.text)
      : [];
    return {
      index: idx,
      type: lbl && lbl.type ? lbl.type : '',
      status: lbl && lbl.status ? lbl.status : '',
      value: lbl && lbl.value ? lbl.value : '',
      quote: lbl && typeof lbl.quote === 'string' ? lbl.quote : '',
      spans,
      surroundingSentence: surrounding.join(' ') || (lbl && lbl.status === 'missing' ? '(missing item — no span)' : '(not found in text)'),
    };
  });

  // Uncovered sentences: sentences in text that no label span overlaps
  const allSpans = labelRows.flatMap((r) => r.spans);
  const uncoveredSentences = sents.filter(
    (s) => !allSpans.some((sp) => sp.start < s.end && s.start < sp.end)
  );

  // Likely-mistake warnings & fix blockers
  const fixReasons = [];
  const advisoryWarnings = [];

  if (crWarning) advisoryWarnings.push(crWarning);

  for (const err of val.errors) {
    fixReasons.push(`Schema/quote error: ${err}`);
  }
  if (val.isUnlabelled) {
    fixReasons.push('No labels yet (labels array is empty).');
  }

  // Confirmed with no quote & missing with quote
  labelRows.forEach((r) => {
    if (r.status === 'confirmed' && !r.quote) {
      fixReasons.push(`labels[${r.index}] (${r.type}): status is "confirmed" but has no quote.`);
    }
    if (r.status === 'missing' && r.quote !== '') {
      fixReasons.push(`labels[${r.index}] (${r.type}): status is "missing" but has a non-empty quote ${JSON.stringify(r.quote)}.`);
    }
  });

  // Same quote labelled with two different types
  const byQuote = new Map();
  for (const r of labelRows) {
    if (!r.quote) continue;
    const key = r.spans[0] ? `${r.spans[0].start}:${r.spans[0].end}:${r.quote}` : r.quote;
    if (!byQuote.has(key)) byQuote.set(key, []);
    byQuote.get(key).push(r);
  }
  for (const group of byQuote.values()) {
    const types = [...new Set(group.map((g) => g.type))];
    if (types.length > 1) {
      fixReasons.push(
        `Same quote ${JSON.stringify(group[0].quote)} labelled with multiple types: ${types.join(', ')}.`
      );
    }
  }

  // Overlapping spans of the same type
  for (let i = 0; i < labelRows.length; i++) {
    for (let j = i + 1; j < labelRows.length; j++) {
      const a = labelRows[i];
      const b = labelRows[j];
      if (!a.type || a.type !== b.type) continue;
      for (const sa of a.spans) {
        for (const sb of b.spans) {
          if (sa.start < sb.end && sb.start < sa.end) {
            fixReasons.push(
              `Overlapping spans of same type "${a.type}": labels[${a.index}] [${sa.start},${sa.end}) and labels[${b.index}] [${sb.start},${sb.end}).`
            );
          }
        }
      }
    }
  }

  // No Vague labels when text contains watched vague words
  const hasVagueLabel = labelRows.some((r) => r.type === 'Vague');
  if (!hasVagueLabel) {
    const hits = findWatchedVagueWords(text);
    if (hits.length > 0) {
      fixReasons.push(
        `No Vague labels found, but text contains vague word(s): ${hits.join(', ')}.`
      );
    }
  }

  // Empty reviewed_by
  const reviewedBy = typeof doc.reviewed_by === 'string' ? doc.reviewed_by.trim() : '';
  if (!reviewedBy) {
    advisoryWarnings.push('reviewed_by is empty (second reviewer has not signed off yet).');
  }

  const ready = fixReasons.length === 0;
  const verdict = ready
    ? reviewedBy
      ? `READY FOR REVIEW (reviewed_by: ${reviewedBy})`
      : 'READY FOR REVIEW (warning: reviewed_by is empty — add reviewer name after check)'
    : `NEEDS FIXES: ${fixReasons.join(' | ')}`;

  return {
    fileName,
    id: doc.id || '',
    labelledBy: doc.labelled_by || '',
    reviewedBy,
    heldOut: !!doc.held_out,
    labelRows,
    uncoveredSentences,
    fixReasons,
    advisoryWarnings,
    ready,
    verdict,
  };
}

function formatReview(review) {
  const lines = [
    `Review for ${review.fileName} (id=${review.id || '-'}, held_out=${review.heldOut}, labelled_by=${review.labelledBy || '(empty)'}, reviewed_by=${review.reviewedBy || '(empty)'})`,
    '',
    `Labels (${review.labelRows.length}):`,
  ];

  if (review.labelRows.length === 0) {
    lines.push('  (none)');
  } else {
    for (const r of review.labelRows) {
      const spanStr =
        r.status === 'missing'
          ? 'no span (missing)'
          : r.spans.length > 0
            ? r.spans.map((s) => `[${s.start}, ${s.end})`).join(', ')
            : 'NOT FOUND';
      lines.push(
        `  [${r.index}] ${r.type} (${r.status}) | value=${JSON.stringify(r.value)} | quote=${JSON.stringify(r.quote)} @ ${spanStr}`
      );
      lines.push(`      sentence: ${r.surroundingSentence}`);
    }
  }

  lines.push('', `Sentences not covered by any label (${review.uncoveredSentences.length}):`);
  if (review.uncoveredSentences.length === 0) {
    lines.push('  (every sentence is covered by at least one label)');
  } else {
    for (const s of review.uncoveredSentences) {
      lines.push(`  - [${s.start}, ${s.end}) ${s.text}`);
    }
  }

  const allWarnings = [...review.fixReasons, ...review.advisoryWarnings];
  lines.push('', `Warnings (${allWarnings.length}):`);
  if (allWarnings.length === 0) {
    lines.push('  (none)');
  } else {
    for (const w of allWarnings) {
      lines.push(`  - ${w}`);
    }
  }

  lines.push('', review.verdict);
  return lines.join('\n');
}

if (require.main === module) {
  const [id] = process.argv.slice(2);
  if (!id) {
    console.error('Usage: node eval/review.js <id>');
    process.exit(1);
  }
  try {
    const rev = reviewRequest(id);
    console.log(formatReview(rev));
    if (!rev.ready) process.exitCode = 1;
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { VAGUE_WATCH_WORDS, findWatchedVagueWords, reviewRequest, formatReview };
