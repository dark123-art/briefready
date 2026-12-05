#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { findAllOccurrences, normalizeEOL } = require('./validate.js');

function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function closestSubstrings(text, phrase, limit = 3) {
  if (!text || !phrase) return [];
  const lowerText = text.toLowerCase();
  const lowerPhrase = phrase.toLowerCase();

  // 1. Exact case-insensitive matches first
  const ciMatches = [];
  let from = 0;
  while (from <= lowerText.length - lowerPhrase.length && lowerPhrase.length > 0) {
    const idx = lowerText.indexOf(lowerPhrase, from);
    if (idx === -1) break;
    ciMatches.push({
      start: idx,
      end: idx + phrase.length,
      quote: text.slice(idx, idx + phrase.length),
      score: 1,
      reason: 'case-insensitive match',
    });
    from = idx + 1;
  }
  if (ciMatches.length > 0) return ciMatches.slice(0, limit);

  // 2. Collect candidate word spans (1 to N+2 words) and score by normalized Levenshtein similarity
  const tokens = [];
  const rx = /\S+/g;
  let m;
  while ((m = rx.exec(text))) {
    tokens.push({ start: m.index, end: m.index + m[0].length, word: m[0] });
  }
  const phraseWords = phrase.trim().split(/\s+/).filter(Boolean).length || 1;
  const minSpan = Math.max(1, phraseWords - 1);
  const maxSpan = Math.min(tokens.length, phraseWords + 2);
  const scored = [];
  const seen = new Set();

  for (let i = 0; i < tokens.length; i++) {
    for (let len = minSpan; len <= maxSpan && i + len <= tokens.length; len++) {
      const start = tokens[i].start;
      const end = tokens[i + len - 1].end;
      const sub = text.slice(start, end);
      const key = `${start}:${end}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Also check stripped trailing punctuation variant
      const variants = [[start, end, sub]];
      const stripped = sub.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (stripped && stripped !== sub) {
        const lead = sub.indexOf(stripped);
        variants.push([start + lead, start + lead + stripped.length, stripped]);
      }

      for (const [vs, ve, vsub] of variants) {
        const maxLen = Math.max(lowerPhrase.length, vsub.length);
        if (maxLen === 0) continue;
        const dist = editDistance(lowerPhrase, vsub.toLowerCase());
        const sim = 1 - dist / maxLen;
        if (sim > 0.25) {
          scored.push({
            start: vs,
            end: ve,
            quote: vsub,
            score: Number(sim.toFixed(4)),
            reason: 'closest match',
          });
        }
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.start - b.start || a.quote.length - b.quote.length);
  const picked = [];
  for (const cand of scored) {
    if (picked.some((p) => cand.start < p.end && p.start < cand.end)) continue;
    picked.push(cand);
    if (picked.length >= limit) break;
  }
  return picked;
}

function formatContext(text, start, end, radius = 25) {
  const left = Math.max(0, start - radius);
  const right = Math.min(text.length, end + radius);
  const prefix = left > 0 ? '...' : '';
  const suffix = right < text.length ? '...' : '';
  const before = text.slice(left, start).replace(/\r?\n/g, '\\n');
  const match = text.slice(start, end).replace(/\r?\n/g, '\\n');
  const after = text.slice(end, right).replace(/\r?\n/g, '\\n');
  return `${prefix}${before}[[${match}]]${after}${suffix}`;
}

function findQuotesInText(text, phrase) {
  const occurrences = findAllOccurrences(text, phrase).map((sp) => ({
    start: sp.start,
    end: sp.end,
    quote: text.slice(sp.start, sp.end),
    context: formatContext(text, sp.start, sp.end),
  }));
  if (occurrences.length > 0) {
    return { found: true, phrase, occurrences, suggestions: [] };
  }
  const suggestions = closestSubstrings(text, phrase).map((s) => ({
    start: s.start,
    end: s.end,
    quote: s.quote,
    score: s.score,
    reason: s.reason,
    context: formatContext(text, s.start, s.end),
  }));
  return { found: false, phrase, occurrences: [], suggestions };
}

function lookupQuote(id, phrase, datasetDir = path.join(__dirname, 'dataset')) {
  if (!id || phrase === undefined) {
    throw new Error('Usage: node eval/quote.js <id> "<phrase>"');
  }
  const fileName = id.endsWith('.json') ? id : `${id}.json`;
  const filePath = path.join(datasetDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Dataset file not found: ${filePath}`);
  }
  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
  if (typeof doc.text !== 'string') {
    throw new Error(`${fileName} has no "text" string.`);
  }
  const eol = normalizeEOL(doc.text);
  const crWarning = eol.hadCR
    ? `WARNING: ${fileName} contains CR characters in "text" (${eol.changedChars} char(s)); normalised to LF before checking quotes and offsets.`
    : null;
  return { fileName, id: doc.id, crWarning, result: findQuotesInText(eol.text, phrase) };
}

if (require.main === module) {
  const [id, phrase] = process.argv.slice(2);
  if (!id || phrase === undefined || phrase === '') {
    console.error('Usage: node eval/quote.js <id> "<phrase>"');
    process.exit(1);
  }
  try {
    const { fileName, crWarning, result } = lookupQuote(id, phrase);
    if (crWarning) console.log(crWarning);
    if (result.found) {
      console.log(`Found ${result.occurrences.length} exact occurrence(s) of ${JSON.stringify(phrase)} in ${fileName}:`);
      result.occurrences.forEach((occ, i) => {
        console.log(`  [${i + 1}] start=${occ.start}, end=${occ.end}, quote=${JSON.stringify(occ.quote)}`);
        console.log(`      context: ${occ.context}`);
      });
    } else {
      console.log(`Phrase ${JSON.stringify(phrase)} was NOT found in ${fileName}.`);
      if (result.suggestions.length === 0) {
        console.log('No close substring match found in text.');
      } else {
        console.log('Closest substring suggestion(s) (original phrase not altered):');
        result.suggestions.forEach((s, i) => {
          console.log(
            `  [${i + 1}] start=${s.start}, end=${s.end}, quote=${JSON.stringify(s.quote)} (${s.reason}, similarity=${(s.score * 100).toFixed(0)}%)`
          );
          console.log(`      context: ${s.context}`);
        });
      }
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { editDistance, closestSubstrings, formatContext, findQuotesInText, lookupQuote };
