/* Portable Case Export / Import: real app.js inside node:vm with a small fake DOM. Offline. */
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
const APP = read('app.js'), HTML = read('index.html'), CLIENT_HTML = read('client.html');
const BAD = /^That file could not be opened\./;

function matchSimple(node, sel) {
  if (!node || typeof node === 'string') return false;
  if (sel.startsWith('.')) return String(node.className || '').split(/\s+/).includes(sel.slice(1));
  return String(node.tagName || '').toLowerCase() === sel.toLowerCase();
}
function findAll(root, sel, out = []) {
  for (const ch of root.children || []) { if (!ch || typeof ch === 'string') continue; if (matchSimple(ch, sel)) out.push(ch); findAll(ch, sel, out); }
  return out;
}

function makeApp(initialStorage) {
  const els = new Map(), blobs = new Map(), revoked = [], timers = [], network = [];
  const store = new Map(initialStorage === undefined ? [] : [['briefready', initialStorage]]);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const make = (tag, id) => {
    const classes = new Set(); let cls = '';
    const t = {
      id: id || '', tagName: (tag || 'DIV').toUpperCase(), value: '', checked: false,
      hidden: ['results', 'langnotice', 'tourbar', 'sealwrap', 'sealopen', 'notewrap', 'verdict'].includes(id),
      open: false, textContent: '', children: [], dataset: {}, disabled: false, offsetHeight: 48,
      style: { setProperty() {}, removeProperty() {} },
      get className() { return cls; }, set className(v) { cls = String(v || ''); classes.clear(); for (const c of cls.split(/\s+/).filter(Boolean)) classes.add(c); },
      classList: { add(...xs) { for (const x of xs) classes.add(x); cls = [...classes].join(' '); }, remove(...xs) { for (const x of xs) classes.delete(x); cls = [...classes].join(' '); }, contains: (x) => classes.has(x) },
      replaceChildren(...k) { t.children = k; }, append(...k) { t.children.push(...k); },
      querySelector(sel) { return findAll(t, sel)[0] || null; }, querySelectorAll(sel) { return findAll(t, sel); },
      click() { if (typeof t.onclick === 'function') return t.onclick({}); },
      focus() {}, select() {}, scrollIntoView() {}
    };
    return new Proxy(t, { get: (o, k) => (k in o ? o[k] : (typeof k === 'symbol' ? undefined : () => undefined)) });
  };
  const body = make('body', 'body');
  const document = {
    documentElement: make('html', ''), body,
    getElementById: (id) => { if (!els.has(id)) els.set(id, make('div', id)); return els.get(id); },
    createElement: (tag) => make(tag, ''), querySelector: () => null, querySelectorAll: () => []
  };
  class FakeBlob { constructor(parts, opts) { this.text = parts.join(''); this.type = (opts && opts.type) || ''; } }
  let n = 0;
  class FakeURL extends URL { static createObjectURL(b) { const u = 'blob:fake/' + (++n); blobs.set(u, b); return u; } static revokeObjectURL(u) { revoked.push(u); } }
  const window = { BriefReady: E, BriefSeal: S, BriefAI: AI, BriefReadyBench: Bench, localStorage, print() {} };
  const fail = () => { network.push('request'); throw new Error('network is not available'); };
  const sandbox = { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL: FakeURL, Blob: FakeBlob, fetch: fail, XMLHttpRequest: fail,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {}, console };
  vm.runInNewContext(APP, sandbox, { filename: 'app.js' });
  const $ = (id) => document.getElementById(id);
  const api = {
    $, store, revoked, blobs, body, network, sandbox,
    run(text) { $('request').value = text; $('go').click(); },
    flush() { while (timers.length) timers.shift().fn(); },
    exportJson() { const before = blobs.size; $('exportcase').onclick(); assert.equal(blobs.size, before + 1, 'a file was made'); return [...blobs.values()].pop().text; },
    async importText(text, size) { $('importfile').files = [{ size: size === undefined ? Buffer.byteLength(text) : size, text: async () => text }]; await $('importfile').onchange(); },
    seal() { $('sealsample').click(); $('seal').click(); if (!$('sealopen').hidden && !$('sealack').checked) { $('sealack').checked = true; $('seal').click(); } }
  };
  return api;
}

const REQ = 'Our pottery studio needs a small site with a shop page and a blog. 5 pages. Budget is Rs 25,000. Delivery in 4 weeks.';
const KEY = 'gsk_' + 'Ab12'.repeat(10);
const strip = (json) => { const o = JSON.parse(json); delete o.exportedAt; return o; };

function sealedCase() {
  const a = makeApp();
  a.run(REQ);
  a.$('reply').value = 'Also add a newsletter signup.'; a.$('apply').click();
  a.$('brief').value = 'HAND EDITED BRIEF: pottery site'; a.$('brief').oninput();
  a.seal();
  return a;
}

/* ---------- markup and safety ---------- */
test('Export sits in Step 8 beside Print, Import sits in Step 1 beside Clear all, and Step 2 is untouched', () => {
  const sec = (from, to) => HTML.slice(HTML.indexOf(from), HTML.indexOf(to));
  assert.ok(sec('id="h-seal"', 'id="h-bench"').includes('id="exportcase"') && sec('id="h-seal"', 'id="h-bench"').includes('id="printbtn"'));
  assert.ok(sec('id="h-in"', 'id="h-src"').includes('id="importcase"') && sec('id="h-in"', 'id="h-src"').includes('id="clear"'));
  assert.ok(!sec('id="h-rev"', 'id="h-ai"').includes('exportcase') && !sec('id="h-rev"', 'id="h-ai"').includes('importcase'));
  assert.match(HTML, /<input type="file" id="importfile" accept="[^"]*json[^"]*" hidden/);
});

test('app.js still has no HTML sinks and the CSPs are exact', () => {
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) assert.equal(APP.includes(bad), false, bad);
  assert.ok(HTML.includes("connect-src https://api.groq.com; img-src 'self' data:"));
  assert.ok(CLIENT_HTML.includes("connect-src 'none'"));
  assert.doesNotThrow(() => new vm.Script(APP));
});

/* ---------- export ---------- */
test('export makes briefready-case.json with version, exportedAt, state, edited and text', () => {
  const a = sealedCase();
  const json = a.exportJson();
  const o = JSON.parse(json);
  assert.equal(o.version, 1);
  assert.ok(!Number.isNaN(Date.parse(o.exportedAt)));
  assert.deepEqual(Object.keys(o).sort(), ['edited', 'exportedAt', 'state', 'text', 'version']);
  assert.equal(o.state.sources[0], REQ);
  assert.equal(o.edited.brief, true);
  assert.equal(o.text.brief, 'HAND EDITED BRIEF: pottery site');
  const link = a.body.children.find((c) => c.download);
  assert.equal(link.download, 'briefready-case.json');
  assert.match(link.href, /^blob:/);
  assert.match(a.$('status').textContent, /Case file downloaded/);
});

test('export revokes its blob URL and makes no network request', () => {
  const a = sealedCase();
  a.exportJson();
  assert.equal(a.revoked.length, 0, 'not revoked before the click has had time to start');
  a.flush();
  assert.deepEqual(a.revoked, [[...a.blobs.keys()][0]]);
  assert.equal(a.network.length, 0);
});

test('export with nothing reviewed says so and downloads nothing', () => {
  const a = makeApp();
  a.$('exportcase').onclick();
  assert.equal(a.blobs.size, 0);
  assert.match(a.$('status').textContent, /Review a request first/);
});

test('a Groq key typed into #aikey never appears anywhere in the exported file', () => {
  const a = sealedCase();
  a.$('aikey').value = KEY; a.$('aikey').oninput && a.$('aikey').oninput();
  const json = a.exportJson();
  assert.ok(!json.includes(KEY));
  assert.ok(!/gsk_/.test(json));
  assert.ok(!/aikey|apiKey|api_key|groq/i.test(Object.keys(JSON.parse(json)).concat(Object.keys(JSON.parse(json).state), Object.keys(JSON.parse(json).text)).join(' ')));
  assert.ok(![...a.body.children].some((c) => String(c.download || '').includes('gsk_') || String(c.href || '').includes(KEY)));
  assert.ok(!a.$('status').textContent.includes(KEY));
  assert.ok(![...a.store.values()].some((v) => v.includes(KEY)));
});

test('if the key itself was pasted into the request text, export is refused instead of leaking it', () => {
  const a = makeApp();
  a.run(REQ + ' Note to self ' + KEY);
  a.$('aikey').value = KEY;
  a.$('exportcase').onclick();
  assert.equal(a.blobs.size, 0);
  assert.match(a.$('status').textContent, /Groq key appears inside the case text/);
  assert.ok(!a.$('status').textContent.includes(KEY));
});

/* ---------- roundtrip ---------- */
test('export then import into a fresh page restores the same case, byte for byte', async () => {
  const a = sealedCase();
  const json = a.exportJson();
  const b = makeApp();
  await b.importText(json);
  assert.match(b.$('status').textContent, /^Case file opened: \d+ point\(s\), sealed as BR-/);
  assert.equal(b.$('request').value, REQ);
  assert.equal(b.$('results').hidden, false);
  assert.equal(b.$('brief').value, 'HAND EDITED BRIEF: pottery site');
  assert.deepEqual(strip(b.exportJson()), strip(json));
});

test('hand-edit flags and text survive; unedited boxes are rebuilt from the points', async () => {
  const a = makeApp(); a.run(REQ);
  a.$('checklist').value = 'my own checklist'; a.$('checklist').oninput();
  const b = makeApp(); await b.importText(a.exportJson());
  const o = JSON.parse(b.exportJson());
  assert.equal(o.edited.checklist, true); assert.equal(o.edited.brief, false);
  assert.equal(b.$('checklist').value, 'my own checklist');
  assert.match(b.$('brief').value, /PROJECT BRIEF/);
});

test('the seal chain and timeline survive, including a second seal that replaces the first', async () => {
  const a = sealedCase();
  const first = JSON.parse(a.exportJson()).state.lastSeal.id;
  a.$('reply').value = 'Also add a gallery page.'; a.$('apply').click();
  a.$('sealmsg').value = E.formatChangeApproval({ decision: 'yes', name: 'Meera', cost: '+Rs 4,000', time: '+3 days' });
  a.$('seal').click(); if (!a.$('sealopen').hidden && !a.$('sealack').checked) { a.$('sealack').checked = true; a.$('seal').click(); }
  const json = a.exportJson(), orig = JSON.parse(json);
  const seals = orig.state.history.filter((h) => h.kind === 'seal');
  assert.equal(seals.length, 2);
  assert.ok(orig.state.lastSeal.text.includes('Replaces seal: ' + first));
  assert.notEqual(orig.state.lastSeal.id, first);
  const b = makeApp();
  await b.importText(json);
  assert.match(b.$('status').textContent, new RegExp('sealed as ' + orig.state.lastSeal.id));
  const back = JSON.parse(b.exportJson());
  assert.equal(back.state.lastSeal.id, orig.state.lastSeal.id);
  assert.deepEqual(back.state.history, orig.state.history);
  assert.deepEqual(E.timeline(back.state).map((t) => t.title), E.timeline(orig.state).map((t) => t.title));
  assert.equal(b.$('timeline').children.length, a.$('timeline').children.length);
});

test('Evidence Lock still holds after an import: every confirmed quote matches its source', async () => {
  const a = sealedCase();
  const b = makeApp(); await b.importText(a.exportJson());
  const st = JSON.parse(b.exportJson()).state;
  for (const c of st.claims) if (!c.dropped && c.label === 'Confirmed' && c.origin !== 'user') assert.ok(E.verify(c, st.sources), c.field);
});

test('import replaces the review on screen and clears the old reply and later-message boxes', async () => {
  const a = sealedCase(); const json = a.exportJson();
  const b = makeApp(); b.run('We need a landing page for a cycling club. Budget Rs 9,000.');
  b.$('reply').value = 'draft reply'; b.$('later').value = 'draft later';
  await b.importText(json);
  assert.equal(b.$('request').value, REQ); assert.equal(b.$('reply').value, ''); assert.equal(b.$('later').value, '');
});

test('import saves on this device only when the save box is ticked', async () => {
  const json = sealedCase().exportJson();
  const b = makeApp(); await b.importText(json);
  assert.equal(b.store.has('briefready'), false);
  const c = makeApp(); c.$('save').checked = true; await c.importText(json);
  assert.ok(c.store.has('briefready'));
  assert.equal(JSON.parse(c.store.get('briefready')).state.sources[0], REQ);
});

test('importing while the Guided Tour runs stops the tour cleanly and ends demo mode', async () => {
  const json = sealedCase().exportJson();
  const b = makeApp();
  b.$('tourbtn').click(); b.$('tournext').click();
  assert.equal(b.$('tourbar').hidden, false);
  await b.importText(json);
  assert.equal(b.$('tourbar').hidden, true);
  assert.equal(b.$('request').value, REQ);
  b.$('save').checked = true; b.$('save').onchange();
  assert.ok(b.store.has('briefready'), 'no longer a tour demo, so saving works');
});

/* ---------- corrupted or tampered files ---------- */
const good = () => JSON.parse(sealedCase().exportJson());
const bads = {
  'not JSON at all': () => 'this is not json {',
  'empty file': () => '',
  'JSON array': () => '[1,2,3]',
  'JSON null': () => 'null',
  'truncated file': () => JSON.stringify(good()).slice(0, 400),
  'missing version': () => { const o = good(); delete o.version; return JSON.stringify(o); },
  'newer version': () => { const o = good(); o.version = 2; return JSON.stringify(o); },
  'version as text': () => { const o = good(); o.version = '1'; return JSON.stringify(o); },
  'no sources': () => { const o = good(); o.state.sources = []; return JSON.stringify(o); },
  'source is a number': () => { const o = good(); o.state.sources = [7]; return JSON.stringify(o); },
  'claims not a list': () => { const o = good(); o.state.claims = 'x'; return JSON.stringify(o); },
  'claim with an invented label': () => { const o = good(); o.state.claims[0].label = 'Verified'; return JSON.stringify(o); },
  'claim missing readings': () => { const o = good(); delete o.state.claims[0].readings; return JSON.stringify(o); },
  'history not a list': () => { const o = good(); o.state.history = { kind: 'seal' }; return JSON.stringify(o); },
  'history entry without a kind': () => { const o = good(); o.state.history.push({ id: 1 }); return JSON.stringify(o); },
  'damaged last seal': () => { const o = good(); o.state.lastSeal = { id: 5 }; return JSON.stringify(o); },
  'edited flag without its text': () => { const o = good(); o.edited.message = true; delete o.text.message; return JSON.stringify(o); },
  'edited flag of the wrong type': () => { const o = good(); o.edited.brief = 'yes'; return JSON.stringify(o); },
  'thread roles missing': () => { const o = good(); o.state.thread = { speakers: [] }; return JSON.stringify(o); },
  'sent is not a list': () => { const o = good(); o.state.sent = 'c1'; return JSON.stringify(o); }
};
for (const [name, make] of Object.entries(bads)) {
  test('rejects a corrupted case file cleanly: ' + name, async () => {
    const a = makeApp(); a.run('We need a 3 page site for a chess club. Budget is Rs 12,000.');
    const before = strip(a.exportJson());
    const text = make();
    await assert.doesNotReject(() => a.importText(text));
    assert.match(a.$('status').textContent, BAD);
    assert.match(a.$('status').textContent, /current work was not changed/);
    assert.equal(a.$('request').value.startsWith('We need a 3 page site for a chess club'), true);
    assert.deepEqual(strip(a.exportJson()), before, 'active work is untouched');
  });
}

test('rejects a file over the size cap without reading it', async () => {
  const a = makeApp(); a.run(REQ);
  let read = false;
  a.$('importfile').files = [{ size: 5000000, text: async () => { read = true; return '{}'; } }];
  await a.$('importfile').onchange();
  assert.equal(read, false);
  assert.match(a.$('status').textContent, BAD);
});

test('a file that cannot be read is rejected cleanly', async () => {
  const a = makeApp(); a.run(REQ);
  a.$('importfile').files = [{ size: 10, text: async () => { throw new Error('disk gone'); } }];
  await assert.doesNotReject(() => a.$('importfile').onchange());
  assert.match(a.$('status').textContent, BAD);
  assert.equal(a.$('request').value, REQ);
});

test('choosing no file does nothing', async () => {
  const a = makeApp(); a.run(REQ); a.$('status').textContent = 'before';
  a.$('importfile').files = [];
  await a.$('importfile').onchange();
  assert.equal(a.$('status').textContent, 'before');
});

test('a hostile __proto__ key in the file does not pollute Object.prototype', async () => {
  const o = good(); const text = JSON.stringify(o).replace('"state":{', '"state":{"__proto__":{"polluted":"yes"},');
  const a = makeApp();
  await a.importText(text);
  assert.equal(({}).polluted, undefined);
  assert.equal(vm.runInNewContext('({}).polluted', a.sandbox), undefined);
});

test('a bad file rejected during a running tour leaves the tour running', async () => {
  const a = makeApp(); a.$('tourbtn').click();
  await a.importText('nonsense');
  assert.equal(a.$('tourbar').hidden, false);
  assert.match(a.$('status').textContent, BAD);
});
