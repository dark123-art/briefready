/* Client Answer Link: length check, compact fragment and backwards compatibility. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const HOST = 'file:///home/user/briefready/client.html#';
const dev = (n) => 'यह एक लंबा हिंदी सुझाव है '.repeat(n).trim();
const Q = (n) => Array.from({ length: n }, (_, i) => 'Question number ' + (i + 1) + ' about the studio website?');

test('threshold is 1,800 characters and the warning is empty at or below it', () => {
  assert.equal(E.LINK_WARN, 1800);
  assert.equal(E.linkWarning(0, 'client'), '');
  assert.equal(E.linkWarning(1800, 'client'), '');
  assert.equal(E.linkWarning(1800, 'change'), '');
  assert.match(E.linkWarning(1801, 'client'), /1801 characters/);
  assert.match(E.linkWarning(1801, 'change'), /1801 characters/);
});

test('warning rejects nonsense lengths quietly', () => {
  for (const v of [NaN, undefined, null, 'abc', -5, Infinity]) assert.equal(E.linkWarning(v, 'client'), '');
});

test('client warning names only the options that are on, and says the link still works', () => {
  const both = E.linkWarning(2400, 'client', { hints: true, brief: true });
  assert.match(both, /2400 characters/);
  assert.match(both, /untick the Hinglish\/Hindi hints/);
  assert.match(both, /untick the draft brief summary/);
  assert.match(both, /WhatsApp or SMS/);
  assert.match(both, /still works/);
  const none = E.linkWarning(2400, 'client', {});
  assert.doesNotMatch(none, /untick/);
  assert.match(none, /send fewer questions/);
  assert.doesNotMatch(E.linkWarning(2400, 'client', { brief: true }), /Hinglish/);
});

test('change-link warning talks about items, cost and timeline, not hints', () => {
  const w = E.linkWarning(3000, 'change');
  assert.match(w, /change approval link is 3000 characters/);
  assert.doesNotMatch(w, /hint/i);
});

test('a long Hindi hint list pushes a real link past the threshold; exact length is measurable', () => {
  const q = Q(8), hints = q.map((_, i) => dev(3 + (i % 2)));
  const frag = E.shareFragment(q, ['Five pages', 'Budget Rs 20,000'], hints);
  const url = HOST + frag;
  assert.ok(url.length > E.LINK_WARN, 'length ' + url.length);
  assert.match(E.linkWarning(url.length, 'client', { hints: true, brief: true }), new RegExp(url.length + ' characters'));
});

test('the same questions without hints or summary stay under the threshold', () => {
  const frag = E.shareFragment(Q(8), [], null);
  assert.ok((HOST + frag).length < E.LINK_WARN);
  assert.equal(E.linkWarning((HOST + frag).length, 'client'), '');
});

test('a long Hindi link still round-trips exactly', () => {
  const q = Q(6), hints = q.map((_, i) => dev(2 + i % 3)), brief = ['Five pages', 'Delivery in 3 weeks'];
  const frag = E.shareFragment(q, brief, hints);
  assert.deepEqual(E.parseShare(frag), q);
  assert.deepEqual(E.parseShareBrief(frag), brief);
  assert.deepEqual(E.parseShareHints(frag), hints);
});

test('a long change link: 12 Hindi items plus notes pass the threshold and parse back', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ type: 'added', field: 'F' + i, now: 'नया पेज ' + 'जोड़ें '.repeat(12) + i }));
  const frag = E.changeFragment(items, { cost: '+Rs 5,000', time: '+3 days' });
  assert.ok((HOST + frag).length > E.LINK_WARN);
  const parsed = E.parseChange(frag);
  assert.equal(parsed.items.length, 12);
  assert.equal(parsed.cost, '+Rs 5,000');
});

test('compact fragment: whitespace is collapsed and blank questions go with their hint slot', () => {
  const frag = E.shareFragment(['  Pages?\n  how many ', '   ', 'Budget?'], [], ['एक', 'दो', 'तीन']);
  assert.deepEqual(E.parseShare(frag), ['Pages? how many', 'Budget?']);
  assert.deepEqual(E.parseShareHints(frag), ['एक', 'तीन']);
});

test('compact fragment: empty hint lists and empty brief lines are left out', () => {
  const q = ['A?', 'B?'];
  const plain = 'q=' + encodeURIComponent(JSON.stringify(q));
  assert.equal(E.shareFragment(q, [], ['', '  ']), plain);
  assert.equal(E.shareFragment(q, ['', '   '], null), plain);
  assert.equal(E.shareFragment(q, undefined, undefined), plain);
  assert.equal(E.shareFragment(q, null, 'not a list'), plain);
});

test('compact fragment: a hint for only one question keeps the slot so it stays under the right question', () => {
  const frag = E.shareFragment(['A?', 'B?', 'C?'], [], ['', 'दूसरा', '']);
  assert.deepEqual(E.parseShareHints(frag), ['', 'दूसरा', '']);
});

test('compact fragment: repeated summary lines are sent once', () => {
  const frag = E.shareFragment(['A?'], ['Five pages', ' Five   pages ', 'Blog'], null);
  assert.deepEqual(E.parseShareBrief(frag), ['Five pages', 'Blog']);
});

test('compact fragment: caps are unchanged (20 questions, 14 lines, 400/140/260 characters)', () => {
  const q = Array.from({ length: 25 }, (_, i) => 'Q' + i + ' ' + 'x'.repeat(500));
  const b = Array.from({ length: 20 }, (_, i) => 'line ' + i + ' ' + 'y'.repeat(300));
  const h = q.map(() => 'z'.repeat(400));
  const frag = E.shareFragment(q, b, h);
  assert.equal(E.parseShare(frag).length, 20);
  assert.ok(E.parseShare(frag).every((x) => x.length <= 400));
  assert.equal(E.parseShareBrief(frag).length, 14);
  assert.ok(E.parseShareBrief(frag).every((x) => x.length <= 140));
  assert.ok(E.parseShareHints(frag).every((x) => x.length <= 260));
});

test('old links made by the earlier version still parse (q, b, h, chg)', () => {
  const q = ['Which pages?', 'Who writes the text?'];
  const old = 'q=' + encodeURIComponent(JSON.stringify(q)) + '&b=' + encodeURIComponent(JSON.stringify(['Five pages'])) + '&h=' + encodeURIComponent(JSON.stringify(['', 'कौन लिखेगा'])) +
    '&chg=' + encodeURIComponent(JSON.stringify({ i: [['added', 'Blog']], c: '+Rs 1', t: '+2 days' }));
  assert.deepEqual(E.parseShare('#' + old), q);
  assert.deepEqual(E.parseShareBrief('#' + old), ['Five pages']);
  assert.deepEqual(E.parseShareHints('#' + old), ['', 'कौन लिखेगा']);
  assert.deepEqual(E.parseChange('#' + old).items, [{ type: 'added', text: 'Blog' }]);
});

test('old links in any parameter order and with a leading # still parse', () => {
  const q = ['One?'];
  const frag = 'h=' + encodeURIComponent('["एक"]') + '&q=' + encodeURIComponent(JSON.stringify(q));
  assert.deepEqual(E.parseShare(frag), q);
  assert.deepEqual(E.parseShareHints('#' + frag), ['एक']);
});

test('malformed fragments give empty results, never a throw', () => {
  const bad = ['', '#', 'q=', 'q=%', 'q=%E0%A4', 'q={"a":1}', 'q=' + encodeURIComponent('[1,2]'), 'q=' + encodeURIComponent('["", "x"]'),
    'q=' + encodeURIComponent('["ok"]') + '&b=%7Bbroken', 'q=' + encodeURIComponent('["ok"]') + '&h=%', 'chg=%7Bbroken', 'chg=' + encodeURIComponent('{"i":"x"}'), 'chg=' + encodeURIComponent('{"i":[["bogus","x"]]}'), 'chg=' + encodeURIComponent('{"i":[]}'), null, undefined, 42];
  for (const f of bad) {
    assert.doesNotThrow(() => { E.parseShare(f); E.parseShareBrief(f); E.parseShareHints(f); E.parseChange(f); }, String(f));
    assert.ok(Array.isArray(E.parseShare(f)));
  }
  assert.deepEqual(E.parseShare('q=%E0%A4'), []);
  assert.deepEqual(E.parseShareBrief('q=' + encodeURIComponent('["ok"]') + '&b=%7Bbroken'), []);
  assert.deepEqual(E.parseShareHints('q=' + encodeURIComponent('["ok"]') + '&h=%'), []);
  assert.equal(E.parseChange('chg=%7Bbroken'), null);
  assert.equal(E.parseChange('chg=' + encodeURIComponent('{"i":[]}')), null);
});

test('a misaligned hint list on an old link is still ignored', () => {
  const frag = 'q=' + encodeURIComponent('["A?","B?"]') + '&h=' + encodeURIComponent('["one"]');
  assert.deepEqual(E.parseShareHints(frag), []);
});

test('shareFragment never throws on odd input', () => {
  for (const args of [[null], [undefined], [[]], [[null, undefined, 5]], [['A?'], 'x', 7]]) assert.doesNotThrow(() => E.shareFragment(...args));
  assert.deepEqual(E.parseShare(E.shareFragment([null, 'Real?', 5])), ['Real?', '5']);
});
