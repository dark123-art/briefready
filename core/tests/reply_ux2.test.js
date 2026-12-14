/* Step 3 to Step 4 without typing numbers: bare pasted lines are paired for the user to check, and a quick-answer drawer
   numbers them itself. The answer lines are the ones testers typed. Real app.js inside node:vm with a small fake DOM. Offline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');

const APP = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const FIRST = 'five pages\n20 november 2026\nowner\ndiscord or whatsapp\nowner';
const SECOND = 'owner\nwhatsapp\nowner\nhttp://127.0.0.1:8778/index.html\nyes i have';
const NUMBERED = (t) => t.split('\n').map((l, i) => (i + 1) + '. ' + l).join('\n');
/* Lists, in order: pages, date, text, done, images. */
const ASK_A = 'Our bicycle repair studio needs a portfolio website with a contact form. Budget is Rs 34,000.';
/* Lists, in order: text, done, images, style, hosting. */
const ASK_B = 'Our pottery studio needs a website with a contact form and a gallery, 6 pages, by 9 March 2027. Budget is Rs 34,000.';
const top = (st) => E.questions(st).slice(0, 5).map((c) => c.key);
const fact = (st, key) => st.claims.find((c) => !c.dropped && c.key === key && c.label === 'Confirmed');
const locked = (st) => st.claims.filter((c) => !c.dropped && c.label === 'Confirmed' && c.source !== null).forEach((c) => assert.ok(E.verify(c, st.sources), c.key));
const unused = (st) => E.unused(st).filter((u) => u.source > 0).map((u) => u.text);

test('the two requests list the questions the testers were answering', () => {
  assert.deepEqual(top(E.analyze(ASK_A)), ['pagecount', 'date', 'm:text', 'done', 'm:images']);
  assert.deepEqual(top(E.analyze(ASK_B)), ['m:text', 'done', 'm:images', 'm:style', 'm:hosting']);
});

test('bareAnswers proposes numbers in pasted order and changes nothing else', () => {
  assert.equal(E.bareAnswers(FIRST, 5).text, NUMBERED(FIRST));
  assert.equal(E.bareAnswers(SECOND, 5).text, NUMBERED(SECOND));
  assert.equal(E.bareAnswers('Hello\n\n- owner\n• whatsapp\nthanks', 5).text, 'Hello\n\n1. owner\n2. whatsapp\nthanks');
  assert.equal(E.bareAnswers('2-3 weeks\nowner', 5).text, '1. 2-3 weeks\n2. owner');
});

test('bareAnswers leaves single lines, long lists, numbered replies, chats and approvals alone', () => {
  assert.equal(E.bareAnswers('owner', 5), null);
  assert.equal(E.bareAnswers(FIRST, 4), null);
  assert.equal(E.bareAnswers('1. owner\nwhatsapp', 5), null);
  assert.equal(E.bareAnswers('२. owner\nwhatsapp', 5), null);
  assert.equal(E.bareAnswers('[13/12/2026, 9:14 PM] Kiran: owner\n[13/12/2026, 9:15 PM] Me: ok then', 5), null);
  assert.equal(E.bareAnswers('APPROVAL: I approve this draft brief.\nName: Kiran', 5), null);
});

test('numbered: "owner" settles who writes the text and who provides images; "discord or whatsapp" adds no chat button', () => {
  const st = E.analyze(ASK_A);
  E.applyReply(st, NUMBERED(FIRST));
  assert.equal(fact(st, 'm:text').value, 'owner');
  assert.equal(fact(st, 'm:images').value, 'owner');
  assert.equal(fact(st, 'done').value, 'discord or whatsapp');
  assert.ok(!st.claims.some((c) => c.key === 'Chat or WhatsApp button'));
  assert.ok(!E.questions(st).some((c) => ['pagecount', 'date', 'm:text', 'done', 'm:images'].includes(c.key)));
  assert.deepEqual(unused(st), []);
  assert.equal(st.replyNote, '');
  locked(st);
});

test('numbered: "yes i have" and "yes I already have" settle hosting; a bare "yes" stays open and says what is missing', () => {
  for (const words of ['yes i have', 'yes I already have']) {
    const st = E.analyze(ASK_B);
    E.applyReply(st, NUMBERED(SECOND.replace('yes i have', words)));
    assert.equal(fact(st, 'm:hosting').value, words);
    assert.equal(fact(st, 'm:text').value, 'owner');
    assert.equal(fact(st, 'm:images').value, 'owner');
    assert.deepEqual(unused(st), []);
    locked(st);
  }
  const st = E.analyze(ASK_B);
  E.applyReply(st, '5. yes');
  assert.match(st.claims.find((c) => c.key === 'm:hosting').note, /does not say who has or pays for the domain and hosting/);
});

/* ---------- the page ---------- */
function findAll(root, out = []) {
  for (const ch of root.children || []) { if (!ch || typeof ch === 'string') continue; out.push(ch); findAll(ch, out); }
  return out;
}
function makeApp() {
  const els = new Map();
  const make = (tag, id) => {
    const attrs = {};
    const t = {
      id: id || '', tagName: tag, value: '', checked: false, hidden: false, textContent: '', className: '', children: [], dataset: {},
      style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, contains: () => false },
      replaceChildren(...k) { t.children = k; }, append(...k) { t.children.push(...k); },
      setAttribute(k, v) { attrs[k] = String(v); }, getAttribute: (k) => (k in attrs ? attrs[k] : null),
      querySelector: () => null, querySelectorAll: () => [],
      click() { if (typeof t.onclick === 'function') return t.onclick({ detail: 0 }); },
      focus() {}, select() {}, scrollIntoView() {}
    };
    return t;
  };
  const document = {
    documentElement: make('html'), body: make('body'),
    getElementById: (id) => { if (!els.has(id)) els.set(id, make('div', id)); return els.get(id); },
    createElement: (tag) => make(tag), querySelector: () => null, querySelectorAll: () => []
  };
  const window = { BriefReady: E, BriefSeal: require('../seal.js'), BriefAI: require('../ai.js'), localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  vm.runInNewContext(APP, { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL, setTimeout() {}, clearTimeout() {}, console }, { filename: 'app.js' });
  const $ = (id) => document.getElementById(id);
  const text = (id) => [$(id), ...findAll($(id))].map((n) => n.textContent).join(' ');
  return {
    $, text,
    review(t) { $('request').value = t; $('go').click(); },
    paste(t) { $('reply').value = t; $('apply').click(); },
    replies() { return findAll($('sources')).filter((n) => /^Client reply/.test(n.textContent)).length; },
    asks() { return findAll($('quicklist')).filter((n) => n.tagName === 'label').map((n) => n.textContent); },
    input(n) { return findAll($('quicklist')).find((x) => x.id === 'quick' + (n - 1)); }
  };
}

test('page: bare lines are held until the user checks the pairing, then apply in one more tap', () => {
  const a = makeApp();
  a.review(ASK_A);
  a.paste(FIRST);
  assert.equal(a.replies(), 0, 'nothing applied yet');
  assert.equal(a.$('reply').value, FIRST);
  assert.equal(a.$('numberbox').hidden, false);
  assert.match(a.text('numbermsg'), /Nothing has been applied yet/);
  assert.match(a.text('numberlist'), /Who will write the text for each page\?\s+→ owner/);
  assert.equal(a.$('numberlines').textContent, "Number these 5 lines as 1–5 to match Step 3's questions");
  a.$('numberlines').click();
  assert.equal(a.$('reply').value, NUMBERED(FIRST));
  assert.equal(a.replies(), 0, 'numbering does not apply');
  assert.equal(a.$('numberbox').hidden, true);
  a.$('apply').click();
  assert.equal(a.replies(), 1);
  assert.equal(a.$('replynote').hidden, true);
  assert.match(a.$('brief').value, /discord or whatsapp/);
  assert.ok(!/WhatsApp button/.test(a.$('brief').value));
});

test('page: lines that are not answers can still be applied as written, and editing the box withdraws the offer', () => {
  const a = makeApp();
  a.review(ASK_A);
  a.paste('Please add a blog.\nAlso a photo gallery.');
  assert.equal(a.replies(), 0);
  a.$('reply').oninput();
  assert.equal(a.$('numberbox').hidden, true);
  a.$('apply').click();
  a.$('applyasis').click();
  assert.equal(a.replies(), 1);
  assert.equal(a.$('numberbox').hidden, true);
});

test('page: the drawer numbers answers itself, keeps skipped numbers and keeps pasted text', () => {
  const a = makeApp();
  a.review(ASK_A);
  assert.equal(a.asks().length, 5);
  assert.match(a.asks()[2], /^3\. Who will write the text/);
  const set = (n, v) => { a.input(n).value = v; a.input(n).oninput(); };
  set(3, 'owner'); set(5, 'owner');
  a.$('reply').value = 'Please add a blog.';
  a.$('quickfill').click();
  assert.equal(a.$('reply').value, 'Please add a blog.\n3. owner\n5. owner');
  set(1, 'five pages');
  a.$('quickfill').click();
  assert.equal(a.$('reply').value, 'Please add a blog.\n1. five pages\n3. owner\n5. owner');
  assert.equal(a.replies(), 0, 'filling does not apply');
  a.$('apply').click();
  assert.equal(a.replies(), 1);
  assert.deepEqual(a.asks().map((q) => q.slice(0, 2)), ['1.', '2.', '3.', '4.', '5.']);
  assert.ok(!a.asks().some((q) => /Who will write the text/.test(q)), 'the list follows the new questions');
  assert.equal(a.input(1).value, '', 'an old answer never moves to another question');
});

test('page: a choice question offers the same (a)/(b)/(c) pills as the client form', () => {
  const a = makeApp();
  a.review('I want a modern website for my tailoring unit, 4 pages, by 2 May 2027, budget Rs 18,000.');
  if (!a.asks().some((q) => /When you say "modern"/.test(q))) { a.$('allq').checked = true; a.$('allq').onchange(); }
  const pill = findAll(a.$('quicklist')).find((n) => n.tagName === 'button' && n.textContent === '(a) clean and minimal');
  assert.equal(pill.getAttribute('aria-pressed'), 'false');
  pill.click();
  assert.equal(pill.getAttribute('aria-pressed'), 'true');
  a.$('quickfill').click();
  assert.match(a.$('reply').value, /^\d\. clean and minimal$/);
});
