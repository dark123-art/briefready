#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { VALID_TYPES, validateDocument } = require('./validate.js');

function getDatasetStatus(datasetDir = path.join(__dirname, 'dataset')) {
  if (!fs.existsSync(datasetDir)) {
    throw new Error(`Dataset directory not found: ${datasetDir}`);
  }

  const reqFiles = fs
    .readdirSync(datasetDir, { withFileTypes: true })
    .filter((d) => d.isFile() && /^req-.*\.json$/i.test(d.name))
    .map((d) => d.name)
    .sort();

  const seenIds = new Map();
  const rows = [];
  const typeCounts = {};
  for (const t of VALID_TYPES) typeCounts[t] = 0;

  let validCount = 0;
  let invalidCount = 0;
  let unlabelledCount = 0;
  let heldOutCount = 0;
  let nonHeldOutCount = 0;
  let totalLabels = 0;

  for (const fileName of reqFiles) {
    const fullPath = path.join(datasetDir, fileName);
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, ''));
    } catch (err) {
      invalidCount++;
      rows.push({
        fileName,
        id: '(invalid JSON)',
        heldOut: false,
        labelCount: 0,
        labelledBy: '',
        reviewedBy: '',
        status: `INVALID: ${err.message}`,
        valid: false,
      });
      continue;
    }

    const res = validateDocument(doc, fileName, seenIds);
    const labelCount = Array.isArray(doc.labels) ? doc.labels.length : 0;
    const isValid = res.errors.length === 0;
    const heldOut = doc.held_out === true;

    if (heldOut) heldOutCount++;
    else nonHeldOutCount++;

    if (!isValid) {
      invalidCount++;
    } else if (res.isUnlabelled) {
      validCount++;
      unlabelledCount++;
    } else {
      validCount++;
    }

    if (Array.isArray(doc.labels)) {
      totalLabels += doc.labels.length;
      for (const lbl of doc.labels) {
        if (lbl && Object.prototype.hasOwnProperty.call(typeCounts, lbl.type)) {
          typeCounts[lbl.type]++;
        }
      }
    }

    const status = !isValid
      ? `INVALID (${res.errors.length} error(s))`
      : res.isUnlabelled
        ? 'unlabelled (no labels yet)'
        : 'valid';

    rows.push({
      fileName,
      id: typeof doc.id === 'string' ? doc.id : '',
      heldOut,
      labelCount,
      labelledBy: typeof doc.labelled_by === 'string' ? doc.labelled_by : '',
      reviewedBy: typeof doc.reviewed_by === 'string' ? doc.reviewed_by : '',
      status,
      valid: isValid,
    });
  }

  const typesUnderFive = VALID_TYPES.filter((t) => typeCounts[t] < 5).map((t) => ({
    type: t,
    count: typeCounts[t],
    needed: 5 - typeCounts[t],
  }));

  return {
    datasetDir,
    totals: {
      files: reqFiles.length,
      valid: validCount,
      invalid: invalidCount,
      unlabelled: unlabelledCount,
      labelled: reqFiles.length - unlabelledCount - invalidCount,
      heldOut: heldOutCount,
      nonHeldOut: nonHeldOutCount,
      labels: totalLabels,
    },
    rows,
    typeCounts,
    typesUnderFive,
  };
}

function padTable(headers, dataRows) {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...dataRows.map((r) => String(r[i]).length))
  );
  const fmt = (cols) => cols.map((c, i) => String(c).padEnd(widths[i])).join(' | ');
  const sep = widths.map((w) => '-'.repeat(w)).join('-+-');
  return [fmt(headers), sep, ...dataRows.map(fmt)].join('\n');
}

function formatStatusReport(status) {
  const lines = [`Dataset status (${status.datasetDir}):`, ''];

  if (status.rows.length === 0) {
    lines.push('No req-*.json files found yet.');
  } else {
    const table = padTable(
      ['File', 'ID', 'Held-out', 'Labels', 'Labelled by', 'Reviewed by', 'Validates'],
      status.rows.map((r) => [
        r.fileName,
        r.id || '-',
        r.heldOut ? 'true' : 'false',
        r.labelCount,
        r.labelledBy || '-',
        r.reviewedBy || '-',
        r.status,
      ])
    );
    lines.push(table);
  }

  const t = status.totals;
  lines.push(
    '',
    `Totals: ${t.files} req-*.json file(s) (${t.labelled} labelled, ${t.unlabelled} unlabelled, ${t.invalid} invalid; ${t.heldOut} held-out, ${t.nonHeldOut} non-held-out; ${t.labels} total labels)`
  );

  lines.push('', 'Labels per type (minimum 5 recommended to report a rate):');
  const typeRows = VALID_TYPES.map((type) => {
    const count = status.typeCounts[type];
    const flag = count < 5 ? `UNDER 5 (need ${5 - count} more)` : 'ok (>= 5)';
    return [type, count, flag];
  });
  lines.push(padTable(['Type', 'Count', 'Status'], typeRows));

  lines.push('');
  if (status.typesUnderFive.length === 0) {
    lines.push('All 15 label types have at least 5 labelled examples.');
  } else {
    const summary = status.typesUnderFive
      .map((x) => `${x.type} (${x.count}/5)`)
      .join(', ');
    lines.push(`Types still needing more labelled examples (< 5): ${summary}`);
  }

  return lines.join('\n');
}

if (require.main === module) {
  const datasetDir = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, 'dataset');
  try {
    const status = getDatasetStatus(datasetDir);
    console.log(formatStatusReport(status));
    if (status.totals.invalid > 0) process.exitCode = 1;
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { getDatasetStatus, formatStatusReport };
