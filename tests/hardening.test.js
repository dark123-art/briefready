/* Reliability fixes: long-input warning, retired-model swap (see ai.test.js), unfamiliar chat senders and repeated clicks.
   Real app.js inside node:vm with a small fake DOM. Offline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const S = require('../seal.js');
const AI = require('../ai.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const APP = read('app.js'), HTML = read('index.html');

function findAll(root, out = []) {
  for (const ch of root.children || []) { if (!ch || typeof ch === 'string') continue; out.push(ch); findAll(ch, out); }
  return out;
}
function makeApp() {
  const els = new Map(), scrolled = [];
  const make = (tag, id) => {
    const t = {
      id: id || '', tagName: tag, value: '', checked: false, hidden: false, open: false, textContent: '', className: '', children: [], dataset: {},
      style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, contains: () => false },
      replaceChildren(...k) { t.children = k; }, append(...k) { t.children.push(...k); },
      querySelector: () => null, querySelectorAll: () => [],
      click() { if (typeof t.onclick === 'function') return t.onclick({ detail: 0 }); },
      focus() {}, select() {}, scrollIntoView() { scrolled.push(t.id); }
    };
    return t;
  };
  const document = {
    documentElement: make('html'), body: make('body'),
    getElementById: (id) => { if (!els.has(id)) els.set(id, make('div', id)); return els.get(id); },
    createElement: (tag) => make(tag), querySelector: () => null, querySelectorAll: () => []
  };
  const window = { BriefReady: E, BriefSeal: S, BriefAI: AI, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  vm.runInNewContext(APP, { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL, setTimeout() {}, clearTimeout() {}, console }, { filename: 'app.js' });
  const $ = (id) => document.getElementById(id);
  return {
    $, scrolled,
    review(text) { $('request').value = text; $('go').click(); },
    reply(text) { $('reply').value = text; $('apply').click(); },
    compare(text) { $('later').value = text; $('compare').click(); },
    text(id) { return [$(id), ...findAll($(id))].map((n) => n.textContent).join(' '); },
    chip(name) { return findAll($('threadbar')).find((n) => n.tagName === 'button' && n.textContent.startsWith(name + ':')); },
    steps() { return findAll($('timeline')).filter((n) => /^tl-step /.test(n.className)).length; },
    replies() { return findAll($('sources')).filter((n) => /^Client reply/.test(n.textContent)).length; }
  };
}
const live = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const speakerTrap = (st) => E.quoteRisk(st).traps.find((t) => t.id === 'speakers');
const pad = (head, total) => head + ' ' + 'z'.repeat(total - head.length - 1);
const WARN = /Only the first 5,000 characters were read \(trimmed 137 characters\)\./;

/* ---------- 1. input longer than 5,000 characters ---------- */
test('clipWarning is silent up to the limit and counts what was cut beyond it', () => {
  assert.equal(E.clipWarning('q'.repeat(5000)), '');
  assert.equal(E.clipWarning(''), '');
  assert.equal(E.clipWarning('q'.repeat(5001)), 'Only the first 5,000 characters were read (trimmed 1 character).');
  assert.match(E.clipWarning('q'.repeat(5137)), WARN);
  assert.equal(E.clipWarning('q'.repeat(4999) + '\u{1F600}'), 'Only the first 4,999 characters were read (trimmed 2 characters).');
});

test('page: the three message boxes no longer cut a paste silently with maxlength', () => {
  for (const id of ['request', 'reply', 'later']) {
    const tag = HTML.match(new RegExp('<textarea id="' + id + '"[^>]*>'))[0];
    assert.ok(!/maxlength/.test(tag), id);
  }
});

test('request, reply and later message each show the warning; short ones do not', () => {
  const a = makeApp();
  a.review('Our tailoring shop wants an online catalogue.');
  assert.equal(a.$('status').textContent, 'Review ready.');
  a.review(pad('Our tailoring shop wants an online catalogue.', 5137));
  assert.match(a.$('status').textContent, /^Review ready\. Warning: /);
  assert.match(a.$('status').textContent, WARN);
  assert.equal(a.scrolled.at(-1), 'status');
  a.reply(pad('Please include a gallery of stitched work.', 5137));
  assert.match(a.$('status').textContent, WARN);
  assert.equal(a.$('reply').value.length, 5137, 'the untrimmed reply stays in the box');
  a.compare(pad('Also we would like a fabric price table.', 5137));
  assert.match(a.$('scopescore').textContent, WARN);
  a.$('adopt').click();
  assert.match(a.$('status').textContent, WARN);
  a.compare('Also we would like a sizing chart.');
  assert.doesNotMatch(a.$('scopescore').textContent, /characters were read/);
});

/* ---------- 3. chat senders ---------- */
test('defaultRoles: a sender named Client or Customer makes the other named senders you', () => {
  assert.deepEqual(E.defaultRoles(['Dominic', 'Client']), { Dominic: 'self', Client: 'client' });
  assert.deepEqual(E.defaultRoles(['Customer', 'Priyanka', 'Me']), { Customer: 'client', Priyanka: 'self', Me: 'self' });
  assert.deepEqual(E.defaultRoles(['Ravi', 'Amit']), { Ravi: 'client', Amit: 'client' });
  assert.deepEqual(E.defaultRoles(['Client', 'Requirement']), { Client: 'client', Requirement: 'client' });
  assert.deepEqual(E.defaultRoles(['Customer Care', 'Meera']), { 'Customer Care': 'client', Meera: 'client' });
});

test('a proposal from a named seller is not a Confirmed client point', () => {
  const st = E.analyze('Dominic: We could build an iOS app for ₹72,000.\nCustomer: let me ask my partner');
  const found = live(st);
  assert.ok(found.length >= 2);
  for (const c of found) { assert.equal(c.origin, 'self', c.value); assert.equal(c.label, 'Unclear', c.value); }
  assert.equal(speakerTrap(st), undefined);
});

test('a pasted form with a Client line keeps its requirements as the client\'s own', () => {
  const st = E.analyze('Client: Lotus Opticals\nRequirement: an appointment system and a gallery');
  assert.ok(live(st).every((c) => c.origin !== 'self'));
  assert.equal(speakerTrap(st), undefined);
});

test('two senders with nobody marked as you raise the trap and the banner until one is marked', () => {
  const chat = 'Ravi: our gym wants a class booking page\nAmit: we could add a trainer blog';
  assert.equal(speakerTrap(E.analyze(chat)).title, 'Multiple speakers detected — mark who is You vs Client before quoting');
  assert.equal(E.quoteRisk(E.analyze(chat)).ready, false);
  assert.equal(speakerTrap(E.analyze(chat, { roles: { Amit: 'self' } })), undefined);
  const a = makeApp();
  a.review(chat);
  assert.match(a.text('threadbar'), /Multiple speakers detected — mark who is You vs Client before quoting/);
  assert.match(a.text('riskbody'), /Multiple speakers detected/);
  a.chip('Amit').click();
  assert.doesNotMatch(a.text('threadbar'), /Multiple speakers detected/);
  assert.doesNotMatch(a.text('riskbody'), /Multiple speakers detected/);
});

test('a later chat from unmarked senders is flagged, and the mark survives applying it again', () => {
  const later = 'Kiran: the yoga timetable should be on the home page\nSunil: a payment gateway could follow';
  const a = makeApp();
  a.review('A yoga studio near the lake wants a small site.');
  a.compare(later);
  assert.match(a.$('scopescore').textContent, /Multiple speakers detected[^.]*\(Kiran, Sunil\)/);
  a.reply(later);
  assert.match(a.text('riskbody'), /Multiple speakers detected/);
  a.chip('Sunil').click();
  assert.equal(a.$('reply').value, later);
  assert.match(a.$('status').textContent, /review restarted from the request/);
  a.$('apply').click();
  assert.doesNotMatch(a.text('riskbody'), /Multiple speakers detected/);
  assert.match(a.text('points'), /Speaker Lock \(Sunil\)/);
});

test('later chats use the same Client fallback', () => {
  const st = E.analyze('A dance academy wants a small site.');
  const items = E.compare(st, 'Dominic: we could throw in a mobile app\nClient: hmm, will think');
  assert.deepEqual(items.map((i) => i.type), ['open']);
  assert.equal(items[0].selfProposed, true);
});

/* ---------- 4. repeated clicks ---------- */
test('repeatsLast matches only the latest later message, trimmed', () => {
  const st = E.analyze('A pet clinic wants a site.');
  assert.equal(E.repeatsLast(st, 'A pet clinic wants a site.'), false, 'the request itself is not a reply');
  E.applyReply(st, 'Add a vaccination reminder page.');
  assert.equal(E.repeatsLast(st, '  Add a vaccination reminder page.\n'), true);
  assert.equal(E.repeatsLast(st, 'Add a grooming page.'), false);
  st.sent = ['fresh-question'];
  assert.equal(E.repeatsLast(st, 'Add a vaccination reminder page.'), false, 'new questions were sent since');
});

test('Apply reply twice with the same text adds one source and one timeline step', () => {
  const a = makeApp();
  a.review('A pet clinic wants a site.');
  a.reply('Add a photo gallery of rescued puppies.');
  const steps = a.steps(), replies = a.replies();
  assert.equal(replies, 1);
  a.reply('  Add a photo gallery of rescued puppies.  ');
  assert.match(a.$('status').textContent, /^Nothing added: this is the same message/);
  assert.equal(a.steps(), steps);
  assert.equal(a.replies(), replies);
  a.reply('Actually add a blog too.');
  assert.equal(a.replies(), 2);
});

test('the second half of a double click on Apply keeps the first message', () => {
  const a = makeApp();
  a.review('A pet clinic wants a site.');
  a.reply('Add a search bar for medicines.');
  const first = a.$('status').textContent;
  a.$('apply').onclick({ detail: 2 });
  assert.equal(a.$('status').textContent, first);
});

test('Add these to the brief twice adds the change once', () => {
  const a = makeApp();
  a.review('A pet clinic wants a site.');
  a.compare('Please also include online payment for consultations.');
  a.$('adopt').click();
  const steps = a.steps(), replies = a.replies();
  a.$('adopt').click();
  assert.match(a.$('status').textContent, /^Nothing added: this is the same message/);
  assert.equal(a.steps(), steps);
  assert.equal(a.replies(), replies);
});
