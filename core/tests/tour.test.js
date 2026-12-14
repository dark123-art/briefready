/* 60-second Guided Tour tests: HTML/CSS/CSP checks plus full 6-step replay of real app.js inside node:vm. Offline, no browser. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const S = require('../seal.js');
const AI = require('../ai.js');
const Bench = require('../bench.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HTML = read('index.html');
const CLIENT_HTML = read('client.html');
const CSS = read('styles.css');
const APP = read('app.js');

function matchSimple(node, sel) {
  if (!node || typeof node === 'string') return false;
  if (sel.startsWith('.')) return String(node.className || '').split(/\s+/).includes(sel.slice(1));
  return String(node.tagName || '').toLowerCase() === sel.toLowerCase();
}
function findAll(root, sel, out = []) {
  for (const ch of root.children || []) {
    if (!ch || typeof ch === 'string') continue;
    if (sel === '.tamperlist li') {
      if (matchSimple(ch, '.tamperlist')) {
        for (const li of ch.children || []) if (matchSimple(li, 'li')) out.push(li);
      }
    } else if (matchSimple(ch, sel)) out.push(ch);
    findAll(ch, sel, out);
  }
  return out;
}

function makeTourApp(initialStorage) {
  const els = new Map();
  const store = new Map(initialStorage === undefined ? [] : [['briefready', initialStorage]]);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const make = (tag, id) => {
    const classes = new Set();
    const syncClass = (v) => { classes.clear(); for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c); };
    let cls = '';
    const t = {
      id: id || '', tagName: (tag || 'DIV').toUpperCase(), value: '', checked: false,
      hidden: id === 'results' || id === 'langnotice' || id === 'tourbar' || id === 'sealwrap' || id === 'sealopen' || id === 'notewrap' || id === 'verdict',
      open: false, textContent: '', children: [], dataset: {}, disabled: false, offsetHeight: 48,
      style: { setProperty() {}, removeProperty() {} },
      get className() { return cls; },
      set className(v) { cls = String(v || ''); syncClass(cls); },
      classList: {
        add(...xs) { for (const x of xs) classes.add(x); cls = [...classes].join(' '); },
        remove(...xs) { for (const x of xs) classes.delete(x); cls = [...classes].join(' '); },
        contains(x) { return classes.has(x); }
      },
      replaceChildren(...k) { t.children = k; },
      append(...k) { t.children.push(...k); },
      querySelector(sel) { return findAll(t, sel)[0] || null; },
      querySelectorAll(sel) { return findAll(t, sel); },
      click() { if (typeof t.onclick === 'function') return t.onclick({}); },
      focus() {}, select() {}, scrollIntoView() {}
    };
    return new Proxy(t, { get: (o, k) => (k in o ? o[k] : (typeof k === 'symbol' ? undefined : () => undefined)) });
  };
  const docEl = make('html', '');
  const document = {
    documentElement: docEl,
    getElementById: (id) => { if (!els.has(id)) els.set(id, make('div', id)); return els.get(id); },
    createElement: (tag) => make(tag, ''),
    querySelector: () => null,
    querySelectorAll: () => []
  };
  const window = { BriefReady: E, BriefSeal: S, BriefAI: AI, BriefReadyBench: Bench, localStorage, print() {} };
  const sandbox = { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL, setTimeout: () => 1, clearTimeout() {}, console };
  vm.runInNewContext(APP, sandbox, { filename: 'app.js' });
  const $ = (id) => document.getElementById(id);
  return { $, docEl, store, run(text) { $('request').value = text; $('go').click(); } };
}

/* ---------- 1. Static markup, CSS & CSP safety ---------- */
test('tour controls exist in index.html and tour styles exist in styles.css', () => {
  for (const id of ['tourbtn', 'tourbar', 'tourstep', 'tournext', 'tourrestart', 'tourexit', 'tourtext']) {
    assert.ok(HTML.includes('id="' + id + '"'), 'missing #' + id);
  }
  assert.ok(/<div id="tourbar"[^>]*hidden/.test(HTML), '#tourbar starts hidden');
  for (const cls of ['.tourcta', '.tourbar', '.tour-spot', 'html.touring']) {
    assert.ok(CSS.includes(cls), 'missing CSS rule ' + cls);
  }
});

test('app.js compiles cleanly and keeps zero HTML injection and strict CSPs', () => {
  assert.doesNotThrow(() => new vm.Script(APP));
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) {
    assert.equal(APP.includes(bad), false, 'forbidden DOM sink found: ' + bad);
  }
  assert.ok(HTML.includes("connect-src https://api.groq.com; img-src 'self' data:"));
  assert.ok(CLIENT_HTML.includes("connect-src 'none'"));
});

/* ---------- 2. Full 6-step replay and controls ---------- */
test('tour walks cleanly through all 6 steps and opens collapsed panels in Step 2', () => {
  const { $, docEl } = makeTourApp();
  assert.equal($('tourbar').hidden, true);

  $('tourbtn').click();
  assert.equal($('tourbar').hidden, false);
  assert.equal(docEl.classList.contains('touring'), true);
  assert.equal($('tourstep').textContent, 'Step 1 of 6');
  assert.match($('tourtext').textContent, /Live Evidence Heatmap \+ Speaker Lock/);
  assert.match($('tourtext').textContent, /Speaker Lock/);
  assert.match($('request').value, /Ravi:/);

  $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 2 of 6');
  assert.equal($('riskdetails').open, true);
  assert.equal($('disputedetails').open, true);
  assert.match($('tourtext').textContent, /Safe to Quote\? \+ Dispute Stress-Test/);
  assert.match($('tourtext').textContent, /Dispute checks: 1 \/ 6 backed/);

  $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 3 of 6');
  assert.match($('tourtext').textContent, /Conflict caught/);
  assert.match($('tourtext').textContent, /Conflict: keep this one/);

  $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 4 of 6');
  assert.match($('sealout').value, /BR-[0-9A-F]{4}-/);
  assert.match($('tourtext').textContent, /Approve and seal/);
  assert.match($('tourtext').textContent, /Shielded \(Dispute checks: 2 \/ 6 backed\)/);

  $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 5 of 6');
  assert.match($('tourtext').textContent, /Tamper Spotlight/);
  assert.match($('tourtext').textContent, /Altered after sealing/);
  assert.match($('tourtext').textContent, /99,000/);

  $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 6 of 6');
  assert.equal($('tournext').disabled, true);
  assert.match($('tourtext').textContent, /Scope Change Guard \+ PDF/);
  assert.ok($('printview').children.length > 0);
});

test('Next at Step 6 stays at Step 6, Restart returns to Step 1, and Exit/Escape clean up', () => {
  const { $, docEl } = makeTourApp();
  $('tourbtn').click();
  for (let i = 0; i < 8; i++) $('tournext').click();
  assert.equal($('tourstep').textContent, 'Step 6 of 6');
  assert.equal($('tournext').disabled, true);

  $('tourrestart').click();
  assert.equal($('tourstep').textContent, 'Step 1 of 6');
  assert.equal($('tournext').disabled, false);

  $('tourexit').click();
  assert.equal($('tourbar').hidden, true);
  assert.equal(docEl.classList.contains('touring'), false);
  assert.match($('status').textContent, /Tour ended/);
  assert.ok($('request').value.includes('Ravi:'), 'demo remains visible after exit');

  $('tourbtn').click();
  assert.equal($('tourbar').hidden, false);
  $('tourbar').onkeydown({ key: 'Escape' });
  assert.equal($('tourbar').hidden, true);
  assert.equal(docEl.classList.contains('touring'), false);
});

/* ---------- 3. Isolation from saved data & normal user actions ---------- */
test('tour asks before replacing active work and never overwrites localStorage', () => {
  const seed = makeTourApp();
  seed.run('We want a simple 4 page website for a dental practice. Budget Rs 28,000.');
  seed.$('save').checked = true;
  seed.$('save').onchange();
  const savedBefore = seed.store.get('briefready');
  assert.ok(savedBefore);

  const app = makeTourApp(savedBefore);
  app.$('tourbtn').click();
  assert.equal(app.$('tourbar').hidden, true, 'first click asks instead of wiping current review');
  assert.match(app.$('tourbtn').textContent, /Replace my current review\?/);

  app.$('tourbtn').click();
  assert.equal(app.$('tourbar').hidden, false);
  assert.equal(app.$('tourstep').textContent, 'Step 1 of 6');
  assert.equal(app.store.get('briefready'), savedBefore, 'demo does not touch localStorage');

  app.$('save').checked = true;
  app.$('save').onchange();
  assert.match(app.$('status').textContent, /tour demo is never saved/i);
  assert.equal(app.store.get('briefready'), savedBefore);
});

test('loading a custom review or clicking Clear all ends an active tour cleanly', () => {
  const { $, docEl, store } = makeTourApp();
  $('tourbtn').click();
  $('tournext').click();
  assert.equal($('tourbar').hidden, false);

  $('request').value = 'We need a 6 page portfolio site for an architect. Budget Rs 32,000.';
  $('go').click();
  assert.equal($('tourbar').hidden, true);
  assert.equal(docEl.classList.contains('touring'), false);
  assert.match($('status').textContent, /Review ready\./);

  $('save').checked = true;
  $('save').onchange();
  assert.ok(store.get('briefready'), 'saving works normally once tour ends');

  $('tourbtn').click();
  $('tourbtn').click();
  assert.equal($('tourbar').hidden, false);
  $('clear').click();
  assert.equal($('tourbar').hidden, true);
  assert.equal(docEl.classList.contains('touring'), false);
});
