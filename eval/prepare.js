#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeEOL } = require('./validate.js');

function prepareRequest(inputPath, id, options = {}) {
  const datasetDir = options.datasetDir || path.join(__dirname, 'dataset');
  const heldOut = !!options.heldOut;

  if (!inputPath || !id) {
    throw new Error('Usage: node eval/prepare.js <input.txt> <id> [--held-out]');
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id) || id.includes('..')) {
    throw new Error(`Invalid id "${id}". Use letters, numbers, ".", "_", or "-" (must not start with "_").`);
  }

  const resolvedInput = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInput)) {
    throw new Error(`Input file not found: ${resolvedInput}`);
  }

  const rawText = fs.readFileSync(resolvedInput, 'utf8');
  if (rawText.length === 0) {
    throw new Error(`Input file is empty: ${resolvedInput}`);
  }
  const eol = normalizeEOL(rawText);

  fs.mkdirSync(datasetDir, { recursive: true });
  const fileName = id.endsWith('.json') ? id : `${id}.json`;
  const cleanId = id.endsWith('.json') ? id.slice(0, -5) : id;
  const outPath = path.join(datasetDir, fileName);

  if (fs.existsSync(outPath)) {
    throw new Error(`Refusing to overwrite existing file: ${outPath}`);
  }

  const skeleton = {
    id: cleanId,
    source: '',
    text: eol.text,
    held_out: heldOut,
    labels: [],
    labelled_by: '',
    reviewed_by: '',
  };

  fs.writeFileSync(outPath, JSON.stringify(skeleton, null, 2) + '\n', 'utf8');
  return { outPath, skeleton, lineEndingChanges: eol.changedChars };
}

function parseArgs(argv) {
  const positional = [];
  let heldOut = false;
  for (const arg of argv) {
    if (arg === '--held-out') heldOut = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown flag: ${arg}`);
    else positional.push(arg);
  }
  return { inputPath: positional[0], id: positional[1], heldOut, extra: positional.slice(2) };
}

if (require.main === module) {
  try {
    const { inputPath, id, heldOut, extra } = parseArgs(process.argv.slice(2));
    if (extra.length > 0 || !inputPath || !id) {
      console.error('Usage: node eval/prepare.js <input.txt> <id> [--held-out]');
      process.exit(1);
    }
    const { outPath, skeleton, lineEndingChanges } = prepareRequest(inputPath, id, { heldOut });
    console.log(
      `Created ${outPath} (id=${skeleton.id}, held_out=${skeleton.held_out}, textLength=${skeleton.text.length}, labels=0).`
    );
    console.log(
      `Normalised line endings (CRLF/CR -> LF): ${lineEndingChanges} character(s) changed.`
    );
    console.log('Next: fill "source", "labelled_by", "reviewed_by", and "labels", then run npm run eval:validate.');
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { prepareRequest, parseArgs };
