/* WhatsApp timestamp headers must never be read as dates or numbers, and a chat with nobody marked as the client confirms nothing.
   Offline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const S = require('../seal.js');
const AI = require('../ai.js');

const real = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const dates = (st) => real(st).filter((c) => c.category === 'Date');
const locked = (st) => { for (const c of real(st)) if (c.source !== null) { assert.ok(E.verify(c, st.sources), c.value); assert.equal(st.sources[c.source].slice(c.start, c.end), c.quote, c.value); } };
const trap = (st, id) => E.quoteRisk(st).traps.find((t) => t.id === id);

const ANDROID = '03/02/27, 9:14 pm - Farida Sheikh: our tiffin service wants a website\n03/02/27, 9:16 pm - Farida Sheikh: spend limit Rs 18,000';
const IOS = '[03/02/27, 9:14:22 PM] Farida Sheikh: our tiffin service wants a website\n[03/02/27, 9:16:05 PM] Farida Sheikh: spend limit Rs 18,000';

/* ---------- masking ---------- */
test('maskHeaders blanks only the header, keeps every offset and leaves ordinary text alone', () => {
  for (const chat of [ANDROID, IOS, ANDROID.replace(/\n/g, '\r\n')]) {
    const m = E.maskHeaders(chat);
    assert.equal(m.length, chat.length);
    assert.ok(!/Farida|9:1|03\/02/.test(m), m);
    for (const w of ['tiffin', 'website', '18,000']) assert.equal(m.indexOf(w), chat.indexOf(w));
    assert.equal(m.split('\n').length, chat.split('\n').length);
  }
  for (const plain of ['Launch on 03/02/27.', 'Priya: website\nPayment: UPI', '03/02/27, 17:00 - Deadline: site must be live']) assert.equal(E.maskHeaders(plain), plain);
});

const FORMATS = [
  '03/02/27, 9:14 pm - ', '03/02/2027, 21:14 - ', '3/2/27, 9:14:05 PM - ', '03.02.27, 21:14 - ', '2027-02-03, 21:14 - ', '03/02/27, 9:14 p.m. - ',
  '[03/02/27, 9:14:22 PM] ', '[03/02/2027, 21:14] ', '‎[03/02/27, 9:14:22 PM] ', '[9:14 pm, 03/02/2027] ', '[21:14, 3/2/2027] '
];
test('every timestamp style is masked and never becomes a date or a number', () => {
  for (const head of FORMATS) {
    const chat = head + 'Farida Sheikh: we want a tiffin website\n' + head + 'Farida Sheikh: spend limit Rs 18,000';
    const st = E.analyze(chat);
    assert.deepEqual(dates(st), [], head);
    assert.deepEqual(real(st).map((c) => c.category).sort(), ['Budget', 'Deliverable'], head);
    locked(st);
  }
});

/* ---------- the five scenarios ---------- */
test('1. Android chat: no date from the timestamps, and the deadline trap stays', () => {
  const st = E.analyze(ANDROID);
  assert.deepEqual(dates(st), []);
  assert.ok(trap(st, 'deadline'));
  locked(st);
});

test('2. iOS chat with seconds: no date from the timestamps', () => {
  const st = E.analyze(IOS);
  assert.deepEqual(dates(st), []);
  assert.ok(trap(st, 'deadline'));
  locked(st);
});

test('3. a single forwarded line: no date, from either app', () => {
  for (const line of ANDROID.split('\n').slice(0, 1).concat(IOS.split('\n').slice(0, 1))) {
    const st = E.analyze(line);
    assert.deepEqual(dates(st), [], line);
    assert.equal(real(st)[0].field, 'Website');
    locked(st);
  }
});

test('4. a real deadline in a timestamped chat stays Confirmed with no false conflict', () => {
  const st = E.analyze(ANDROID + '\n03/02/27, 9:18 pm - Farida Sheikh: live by 14 April 2027');
  assert.deepEqual(dates(st).map((c) => [c.value, c.label, !!c.conflict]), [['14 April 2027', 'Confirmed', false]]);
  assert.equal(trap(st, 'deadline'), undefined);
  locked(st);
});

test('5. timestamped follow-ups add no date in the Reply Loop or the Scope Change Guard', () => {
  const later = '05/02/27, 8:01 am - Farida Sheikh: please add a photo gallery\n05/02/27, 8:02 am - Farida Sheikh: thanks';
  const st = E.analyze('A tiffin service wants a website.');
  for (const text of [later, later.split('\n')[0]]) {
    const items = E.compare(st, text);
    assert.deepEqual(items.map((i) => i.field), ['Photo gallery'], text);
    assert.ok(!E.changeNote(items).includes('Date:'));
  }
  E.applyReply(st, later);
  assert.deepEqual(dates(st), []);
  locked(st);
});

test('timestamps after a marked sender are masked too, including system lines in the middle', () => {
  const chat = '03/02/27, 9:00 pm - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.\n'
    + '03/02/27, 9:14 pm - Farida Sheikh: our tiffin service wants a website\n'
    + '03/02/27, 9:15 pm - Farida Sheikh added Imran\n'
    + '03/02/27, 9:16 pm - Me: I can do that';
  for (const st of [E.analyze(chat), E.analyze(chat, { roles: { Me: 'client' } })]) {
    assert.deepEqual(dates(st), []);
    locked(st);
  }
  assert.deepEqual(dates(E.analyze('[03/02/27, 9:00:00 PM] Messages and calls are end-to-end encrypted.')), []);
  assert.deepEqual(dates(E.analyze('03/02/27, 9:00 pm - Messages and calls are end-to-end encrypted.')), []);
});

test('a dash-dated chat line is not read as the answer to question 3', () => {
  const st = E.analyze('A tiffin service wants a website.');
  const before = E.questions(st).map((c) => c.question);
  E.applyReply(st, '3-2-27, 9:14 pm - Farida Sheikh: will confirm tonight');
  assert.ok(st.claims.every((c) => !c.note || !/will confirm tonight/.test(c.note)));
  assert.deepEqual(E.questions(st).map((c) => c.question), before);
});

test('the Invention Detector does not treat timestamp digits as numbers the client wrote', () => {
  const st = E.analyze(ANDROID);
  const res = E.audit(st, 'Includes 14 tiffin menus');
  assert.ok(res[0].findings.some((f) => /Number\(s\) the client never wrote: 14/.test(f.text)), JSON.stringify(res[0]));
});

/* ---------- every sender marked as you ---------- */
const BOTH = 'Harpreet: we can build a blog with online payment\nImran: fine, Rs 64,000 then';
const ALL_YOU = { roles: { Harpreet: 'self', Imran: 'self' } };
const NO_CLIENT = 'Nobody in this chat is marked as Client — mark the client\'s name so their words can be confirmed.';

test('all senders marked as you: nothing is Confirmed and Safe to Quote? says why', () => {
  const st = E.analyze(BOTH, ALL_YOU);
  assert.ok(real(st).length >= 3);
  for (const c of real(st)) { assert.equal(c.origin, 'self', c.value); assert.equal(c.label, 'Unclear', c.value); }
  assert.equal(trap(st, 'noclient').title, NO_CLIENT);
  assert.equal(E.quoteRisk(st).ready, false);
  assert.equal(trap(st, 'speakers'), undefined);
  assert.equal(E.noClient(E.analyze(BOTH, { roles: { Harpreet: 'self', Imran: 'client' } })), false);
  locked(st);
});

test('a timestamped chat made only of your own "Me:" lines confirms nothing', () => {
  const st = E.analyze('03/02/27, 9:14 pm - Me: a blog would help\n03/02/27, 9:15 pm - Me: online payment too');
  assert.ok(real(st).length >= 2 && real(st).every((c) => c.label === 'Unclear' && c.origin === 'self'));
  assert.ok(trap(st, 'noclient'));
});

test('your own follow-up to a plain request does not claim the client is missing', () => {
  const st = E.analyze('A tiffin service wants a website.');
  E.applyReply(st, 'Me: shall we add a blog?\nMe: and a gallery?');
  assert.equal(E.noClient(st), false);
});

test('follow-ups from senders all marked as you stay unconfirmed', () => {
  const st = E.analyze(BOTH, ALL_YOU);
  const items = E.compare(st, 'Harpreet: add a photo gallery\nImran: and a search bar');
  assert.ok(items.length === 2 && items.every((i) => i.type === 'open' && i.selfProposed));
  E.applyReply(st, 'Harpreet: add a photo gallery\nImran: and a search bar');
  assert.equal(real(st).filter((c) => c.label === 'Confirmed').length, 0);
});

/* ---------- the page ---------- */
const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function makeApp() {
  const els = new Map();
  const make = (tag) => {
    const t = { tagName: tag, value: '', checked: false, hidden: false, open: false, textContent: '', className: '', children: [], dataset: {}, style: { setProperty() {}, removeProperty() {} },
      classList: { add() {}, remove() {}, contains: () => false }, replaceChildren(...k) { t.children = k; }, append(...k) { t.children.push(...k); },
      querySelector: () => null, querySelectorAll: () => [], click() { if (t.onclick) return t.onclick({ detail: 0 }); }, focus() {}, select() {}, remove() {}, scrollIntoView() {} };
    return t;
  };
  const document = { documentElement: make('html'), body: make('body'), getElementById: (id) => { if (!els.has(id)) els.set(id, make('div')); return els.get(id); }, createElement: make, querySelector: () => null, querySelectorAll: () => [] };
  class FakeURL extends URL { static createObjectURL() { return 'blob:fake'; } static revokeObjectURL() {} }
  const window = { BriefReady: E, BriefSeal: S, BriefAI: AI, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  vm.runInNewContext(APP, { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL: FakeURL, Blob: class {}, setTimeout() {}, clearTimeout() {}, console });
  const $ = (id) => document.getElementById(id);
  const text = (n) => (typeof n === 'string' ? n : n.textContent + ' ' + n.children.map(text).join(' '));
  const all = (n) => n.children.filter((c) => typeof c !== 'string').flatMap((c) => [c, ...all(c)]);
  return { $, review(t) { $('request').value = t; $('go').click(); }, text: (id) => text($(id)), chip: (name) => all($('threadbar')).find((n) => n.tagName === 'button' && n.textContent.startsWith(name + ':')) };
}

test('page: flipping the last client chip warns in the thread bar and in Safe to Quote?', () => {
  const a = makeApp();
  a.review('Harpreet: we can build a blog\nClient: fine');
  assert.ok(!a.text('threadbar').includes(NO_CLIENT));
  a.chip('Client').click();
  assert.ok(a.text('threadbar').includes(NO_CLIENT));
  assert.ok(a.text('riskbody').includes(NO_CLIENT));
  a.chip('Client').click();
  assert.ok(!a.text('threadbar').includes(NO_CLIENT));
});

test('page: exporting a case file says it is not encrypted, once', () => {
  const a = makeApp();
  a.review('A tiffin service wants a website.');
  a.$('exportcase').click();
  a.$('exportcase').click();
  assert.equal(a.$('sealstatus').textContent, 'Exported case files are not encrypted and may hold client messages. Store and share them securely.');
});
