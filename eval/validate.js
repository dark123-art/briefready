#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const VALID_TYPES = [
  'Deliverable',
  'Pages',
  'Feature',
  'Content',
  'Date',
  'Budget',
  'Responsibility',
  'Platform',
  'Vague',
  'Negated',
  'Approval',
  'Revisions',
  'Hosting and domain',
  'Definition of done',
  'Design',
];
const VALID_STATUSES = ['confirmed', 'unclear', 'missing'];

function normalizeEOL(text) {
  const raw = String(text);
  const changedChars = (raw.match(/\r/g) || []).length;
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return { text: normalized, hadCR: changedChars > 0, changedChars };
}

function findAllOccurrences(text, quote) {
  const spans = [];
  if (!quote) return spans;
  let from = 0;
  while (from <= text.length - quote.length) {
    const idx = text.indexOf(quote, from);
    if (idx === -1) break;
    spans.push({ start: idx, end: idx + quote.length });
    from = idx + 1;
  }
  return spans;
}

function validateDocument(doc, fileName, seenIds) {
  const errors = [];
  const warnings = [];
  const positions = [];
  const fail = (msg) => errors.push(`${fileName}: ${msg}`);

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    fail('root must be a JSON object');
    return { errors, warnings, positions, isUnlabelled: false };
  }

  for (const field of ['id', 'text']) {
    if (typeof doc[field] !== 'string' || doc[field].trim() === '') {
      fail(`missing or empty required string field "${field}"`);
    }
  }

  let text = typeof doc.text === 'string' ? doc.text : '';
  const eol = normalizeEOL(text);
  const crWarning = eol.hadCR
    ? `${fileName}: contains CR characters in "text" (${eol.changedChars} char(s)); normalised to LF before checking quotes and offsets`
    : null;
  if (eol.hadCR) {
    warnings.push(crWarning);
    text = eol.text;
  }

  if (typeof doc.id === 'string' && doc.id.trim() !== '') {
    if (seenIds && seenIds.has(doc.id)) {
      fail(`duplicate id "${doc.id}" (already used in ${seenIds.get(doc.id)})`);
    } else if (seenIds) {
      seenIds.set(doc.id, fileName);
    }
  }

  for (const optStr of ['source', 'labelled_by', 'reviewed_by']) {
    if (doc[optStr] !== undefined && typeof doc[optStr] !== 'string') {
      fail(`"${optStr}" must be a string when provided`);
    }
  }
  if (doc.held_out !== undefined && typeof doc.held_out !== 'boolean') {
    fail('"held_out" must be a boolean when provided');
  }

  if (!Array.isArray(doc.labels)) {
    fail('"labels" must be an array');
    return { errors, warnings, positions, isUnlabelled: false, crWarning, normalizedText: text };
  }

  const isUnlabelled = doc.labels.length === 0;
  if (isUnlabelled) {
    warnings.push(`${fileName}: no labels yet (unlabelled skeleton)`);
    return { errors, warnings, positions, isUnlabelled: true, crWarning, normalizedText: text };
  }

  for (const field of ['source', 'labelled_by']) {
    if (typeof doc[field] !== 'string' || doc[field].trim() === '') {
      fail(`missing or empty required string field "${field}"`);
    }
  }

  doc.labels.forEach((label, idx) => {
    const prefix = `${fileName} labels[${idx}]`;
    if (!label || typeof label !== 'object' || Array.isArray(label)) {
      errors.push(`${prefix}: label must be an object`);
      return;
    }
    if (!VALID_TYPES.includes(label.type)) {
      errors.push(
        `${prefix}: invalid type "${label.type}". Expected one of: ${VALID_TYPES.join(', ')}`
      );
    }
    if (typeof label.value !== 'string' || label.value.trim() === '') {
      errors.push(`${prefix}: missing or empty "value"`);
    }
    if (!VALID_STATUSES.includes(label.status)) {
      errors.push(
        `${prefix}: invalid status "${label.status}". Expected one of: ${VALID_STATUSES.join(', ')}`
      );
    }
    if (typeof label.quote !== 'string') {
      errors.push(`${prefix}: "quote" must be a string`);
      return;
    }

    if (label.status === 'missing') {
      if (label.quote !== '') {
        errors.push(`${prefix}: status is "missing" so "quote" must be "", got "${label.quote}"`);
      } else {
        positions.push({ index: idx, type: label.type, status: label.status, spans: [] });
      }
      return;
    }

    if (label.quote === '') {
      errors.push(`${prefix}: status "${label.status}" requires a non-empty "quote"`);
      return;
    }

    const quoteToCheck = eol.hadCR ? normalizeEOL(label.quote).text : label.quote;
    const spans = findAllOccurrences(text, quoteToCheck);
    if (spans.length === 0) {
      errors.push(
        `${prefix}: quote "${label.quote}" is NOT an exact substring of "text"`
      );
      return;
    }

    if (label.start !== undefined || label.end !== undefined) {
      if (
        !Number.isInteger(label.start) ||
        !Number.isInteger(label.end) ||
        text.slice(label.start, label.end) !== quoteToCheck
      ) {
        errors.push(
          `${prefix}: provided start/end [${label.start}, ${label.end}) does not match quote "${label.quote}"`
        );
        return;
      }
    }

    positions.push({ index: idx, type: label.type, status: label.status, quote: quoteToCheck, spans });
  });

  return { errors, warnings, positions, isUnlabelled: false, crWarning, normalizedText: text };
}

function validateDataset(datasetDir) {
  if (!fs.existsSync(datasetDir)) {
    throw new Error(`Dataset directory not found: ${datasetDir}`);
  }
  const entries = fs
    .readdirSync(datasetDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.json') && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort();

  const seenIds = new Map();
  const allErrors = [];
  const allWarnings = [];
  const files = [];

  for (const fileName of entries) {
    const fullPath = path.join(datasetDir, fileName);
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, ''));
    } catch (err) {
      allErrors.push(`${fileName}: invalid JSON (${err.message})`);
      continue;
    }
    const { errors, warnings, positions, isUnlabelled, crWarning, normalizedText } = validateDocument(doc, fileName, seenIds);
    allErrors.push(...errors);
    allWarnings.push(...warnings);
    if (!errors.length) {
      files.push({
        fileName,
        fullPath,
        doc,
        normalizedText,
        crWarning,
        isExample:
          fileName.startsWith('example-') ||
          (typeof doc.id === 'string' && doc.id.startsWith('example-')),
        isUnlabelled,
        warnings,
        positions,
      });
    }
  }

  return { entries, files, errors: allErrors, warnings: allWarnings };
}

if (require.main === module) {
  const datasetDir = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, 'dataset');

  const result = validateDataset(datasetDir);
  if (result.errors.length > 0) {
    console.error(`Validation FAILED with ${result.errors.length} error(s):`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const realLabelledCount = result.files.filter((f) => !f.isExample && !f.isUnlabelled).length;
  const unlabelledCount = result.files.filter((f) => !f.isExample && f.isUnlabelled).length;
  const exampleCount = result.files.filter((f) => f.isExample).length;

  console.log(
    `Validated ${result.files.length} file(s) in ${datasetDir} (${realLabelledCount} labelled dataset, ${unlabelledCount} unlabelled, ${exampleCount} example-*):`
  );
  for (const f of result.files) {
    const tag = f.isExample
      ? ' [EXAMPLE - ignored by runner]'
      : f.isUnlabelled
        ? ' [WARNING: no labels yet]'
        : f.doc.held_out
          ? ' [held-out]'
          : '';
    console.log(`- ${f.fileName} (id=${f.doc.id}, labels=${f.doc.labels.length})${tag}`);
    for (const w of f.warnings) {
      console.log(`    WARNING: ${w}`);
    }
    for (const p of f.positions) {
      if (p.spans.length === 0) {
        console.log(`    labels[${p.index}] ${p.type} (${p.status}): no quote (missing)`);
      } else {
        const spanText = p.spans.map((s) => `[${s.start}, ${s.end})`).join(', ');
        console.log(
          `    labels[${p.index}] ${p.type} (${p.status}): "${p.quote}" @ ${spanText}`
        );
      }
    }
  }

  if (realLabelledCount === 0) {
    console.log(
      '\nNote: 0 human-labelled dataset files found yet (only example-* or unlabelled files). Add labels to req-XX.json files before running eval.'
    );
  }
}

module.exports = {
  VALID_TYPES,
  VALID_STATUSES,
  normalizeEOL,
  findAllOccurrences,
  validateDocument,
  validateDataset,
};
