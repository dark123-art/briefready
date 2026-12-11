/* Feature C: language-aware client hints and the Scope Evolution Timeline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const DEVA = /[ऀ-ॿ]/;
const GYM = 'Hamare gym ke liye modern website chahiye, jaldi.';
const SALON = 'Please build a website for our salon with a blog. Budget is Rs 52,000.';
const hints = (st, lang) => E.questions(st).map((c) => E.questionHint(c, lang));
const titles = (st) => E.timeline(st).map((s) => s.title);
const last = (st) => E.timeline(st).slice(-1)[0];
const types = (step) => step.items.map((x) => x.type + ':' + x.field);

test('hint language: Devanagari, Romanized Hinglish, or none for English', () => {
  assert.equal(E.hintLang(E.analyze(GYM)), 'hinglish');
  assert.equal(E.hintLang(E.analyze('हमारी लाइब्रेरी की साइट बनानी है।')), 'hindi');
  assert.equal(E.hintLang(E.analyze(SALON)), '');
  assert.equal(E.hintLang(E.analyze('Our cafe is called Chai Aur Kitab and we need a menu page.')), '');
  assert.equal(E.hintLang(null), '');
});

test('a Hindi reply to an English request changes the suggestion', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'बुकिंग भी जोड़ दीजिए');
  assert.equal(E.hintLang(st), 'hindi');
});

test('every vague-word reading has both translations', () => {
  assert.ok(E.vagueReadings().length > 40);
  for (const r of E.vagueReadings()) {
    const q = 'When you say "x", do you mean: (a) ' + r + ', (b) ' + r + '?';
    assert.match(E.questionHint(q, 'hinglish'), /\(a\) .+\(b\) /, r);
    assert.match(E.questionHint(q, 'hindi'), DEVA, r);
  }
});

test('every generated question gets a hint, in the chosen script', () => {
  const inputs = [GYM, SALON, 'We may want a store app, perhaps with booking. Something like Nykaa. Launch next month, about 8 pages, cheap.',
    'Website chahiye. Shayad 4 pages. Hosting shayad hum denge. Teen baar changes shayad. Budget lagbhag 18000.',
    'Our current website is oldsalon.in and we want it redone with an order form by 12 June maybe.'];
  for (const t of inputs) {
    const st = E.analyze(t), q = E.questions(st);
    for (const h of hints(st, 'hinglish')) { assert.ok(h, t + ' -> ' + q.map((c) => c.question).join(' / ')); assert.doesNotMatch(h.replace(/"[^"]*"/g, ''), DEVA); }
    for (const h of hints(st, 'hindi')) assert.match(h, DEVA, t);
  }
});

test('conflict and self-proposal questions are hinted; unknown text is not guessed', () => {
  const st = E.analyze('Rahul: Site chahiye florist ke liye.\nMe: Shall I add a gallery?\nRahul: Budget is Rs 21,000.');
  E.applyReply(st, 'Budget is Rs 26,000.');
  const q = E.questions(st).map((c) => c.question);
  assert.ok(q.some((x) => x.startsWith('You gave different answers')));
  assert.ok(q.some((x) => x.startsWith('You proposed')));
  assert.ok(hints(st, 'hinglish').every(Boolean));
  assert.equal(E.questionHint('Could you send the brochure?', 'hindi'), '');
  assert.equal(E.questionHint({ question: '' }, 'hindi'), '');
});

test('hints never change the English questions, the message or the choice pills', () => {
  const st = E.analyze(GYM), q = E.questions(st).map((c) => c.question);
  const message = E.message(st, true);
  const frag = E.shareFragment(q, [], hints(st, 'hinglish'));
  assert.deepEqual(E.parseShare(frag), q);
  assert.equal(E.message(st, true), message);
  for (const x of E.parseShare(frag)) assert.deepEqual(E.parseChoices(x), E.parseChoices(q[q.indexOf(x)]));
  assert.equal(E.parseShareHints(frag).length, q.length);
});

test('with hints off the link is byte-for-byte what it was', () => {
  const q = ['What is your budget?'];
  const plain = 'q=' + encodeURIComponent(JSON.stringify(q));
  assert.equal(E.shareFragment(q), plain);
  assert.equal(E.shareFragment(q, [], null), plain);
  assert.equal(E.shareFragment(q, [], ['']), plain);
  assert.deepEqual(E.parseShareHints(plain), []);
});

test('damaged or misaligned hint lists are ignored, long ones are capped', () => {
  const q = 'q=' + encodeURIComponent('["A?","B?"]');
  const h = (v) => E.parseShareHints(q + '&h=' + encodeURIComponent(v));
  assert.deepEqual(h('["only one"]'), []);
  assert.deepEqual(h('[1,2]'), []);
  assert.deepEqual(h('{"a":1}'), []);
  assert.deepEqual(E.parseShareHints(q + '&h=%E0%A4'), []);
  assert.deepEqual(h('["", "ok"]'), ['', 'ok']);
  assert.equal(h(JSON.stringify(['x'.repeat(900), '']))[0].length, 260);
  assert.deepEqual(E.parseShareHints('chg=abc'), []);
});

test('timeline starts with the request, or the chat', () => {
  const st = E.analyze(SALON), [first] = E.timeline(st);
  assert.equal(first.title, 'Original request');
  assert.deepEqual(types(first).sort(), ['confirmed:Blog', 'confirmed:Budget', 'confirmed:Website']);
  assert.equal(titles(E.analyze('Asha: Need a website.\nMe: Sure.\nAsha: With a blog.'))[0], 'Original chat');
});

test('each reply lists only what it changed, with the client\'s own quote', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'Also a photo gallery.');
  assert.equal(last(st).title, 'Client reply 1');
  assert.deepEqual(types(last(st)), ['confirmed:Photo gallery']);
  const x = last(st).items[0];
  assert.equal(st.sources[x.source].slice(x.start, x.end), x.quote);
  E.applyReply(st, 'Thanks, talk soon.');
  assert.deepEqual(last(st).items, []);
});

test('a reversal is Conflicted, then Resolved and Flipped to excluded when you choose', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'Actually no blog.');
  assert.deepEqual(types(last(st)), ['conflict:Blog']);
  assert.match(last(st).items[0].text, /^wanted "blog" \(request\) vs not wanted "blog" \(reply 1\)$/);
  E.resolve(st, st.claims.find((c) => c.conflict && c.excluded).id);
  assert.equal(last(st).title, 'Conflict resolved by you');
  assert.deepEqual(types(last(st)), ['excluded:Blog', 'resolved:Blog']);
  assert.equal(last(st).items[0].flipped, true);
});

test('a reply that answers a conflict question resolves it in that step', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'Budget is Rs 61,000.');
  assert.deepEqual(types(last(st)), ['conflict:Budget']);
  const i = E.questions(st).findIndex((c) => c.conflict) + 1;
  E.applyReply(st, i + '. Rs 61,000');
  assert.ok(types(last(st)).includes('resolved:Budget'));
  assert.ok(types(last(st)).includes('confirmed:Budget'));
});

test('an adopted scope change is its own step and keeps the source number', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'Add a map too.', { kind: 'change' });
  assert.equal(last(st).title, 'Scope change adopted (client reply 1)');
  assert.deepEqual(types(last(st)), ['confirmed:Map']);
});

test('seals list the first frozen points, then only the differences', () => {
  const st = E.analyze(SALON);
  E.recordSeal(st, { id: 'BR-AAAA', date: '2026-12-01' });
  assert.equal(last(st).items.length, 3);
  E.applyReply(st, 'Add a map too.', { kind: 'change' });
  E.recordSeal(st, { id: 'BR-BBBB', date: '2026-12-02', supersedes: 'BR-AAAA' });
  assert.equal(last(st).title, 'Seal #2: BR-BBBB');
  assert.deepEqual(types(last(st)), ['confirmed:Map']);
  assert.match(last(st).note, /Changes since Seal #1.*Replaces BR-AAAA/);
  assert.deepEqual(titles(st), ['Original request', 'Seal #1: BR-AAAA', 'Scope change adopted (client reply 1)', 'Seal #2: BR-BBBB']);
  E.recordSeal(st, { id: 'BR-BBBB', date: '2026-12-02' });
  assert.equal(titles(st).filter((t) => t.startsWith('Seal')).length, 2);
});

test('a settled point that is in conflict at the next seal is not reported as removed', () => {
  const st = E.analyze(SALON);
  E.recordSeal(st, { id: 'BR-DDDD' });
  E.applyReply(st, 'Actually no blog.');
  E.recordSeal(st, { id: 'BR-EEEE', supersedes: 'BR-DDDD' });
  assert.deepEqual(types(last(st)), ['conflict:Blog']);
  assert.match(last(st).items[0].text, /in conflict at this one/);
});

test('a seal made over hand-edited brief text says so', () => {
  const st = E.analyze(SALON);
  E.recordSeal(st, { id: 'BR-CCCC', handEdited: true });
  assert.match(last(st).note, /edited by hand/);
});

test('your own edits are a separate step, marked as yours and never quoted as the client', () => {
  const st = E.analyze(SALON);
  let before = E.snapshot(st);
  st.claims.find((c) => c.field === 'Blog').dropped = true;
  E.record(st, 'edit', before);
  before = E.snapshot(st);
  Object.assign(st.claims.find((c) => c.category === 'Budget'), { value: 'Rs 70,000', origin: 'user' });
  E.record(st, 'edit', before);
  assert.deepEqual(titles(st), ['Original request', 'Your edits']);
  assert.deepEqual(types(last(st)), ['removed:Blog', 'confirmed:Budget']);
  assert.equal(last(st).items[1].by, 'you');
  assert.equal(last(st).items[1].quote, '');
});

test('history survives saving, older saved reviews say what is missing, and timeline() changes nothing', () => {
  const st = E.analyze(SALON);
  E.applyReply(st, 'Add a map too.');
  const copy = JSON.parse(JSON.stringify(st));
  assert.deepEqual(titles(copy), titles(st));
  const text = JSON.stringify(copy);
  E.timeline(copy);
  assert.equal(JSON.stringify(copy), text);
  delete copy.history;
  assert.deepEqual(titles(copy), ['Earlier steps']);
  E.applyReply(copy, 'And live chat.');
  assert.deepEqual(titles(copy), ['Earlier steps', 'Client reply 2']);
  assert.deepEqual(E.timeline(null), []);
});
