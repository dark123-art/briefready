'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const live = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const find = (t, key) => live(E.analyze(t)).find((c) => c.key === key);

test('friendly "do not forget" wording asks for the item', () => {
  for (const [t, key] of [['Kindly don’t forget a newsletter.', 'Newsletter signup'], ["Don't miss the testimonials.", 'Testimonials'],
    ['We cannot open the shop without a search bar.', 'Search'], ['Testimonials bhoolna mat.', 'Testimonials'], ['न्यूज़लेटर भूलना मत।', 'Newsletter signup']]) {
    const c = find(t, key);
    assert.ok(c && !c.excluded && c.label === 'Confirmed', t);
  }
  const why = find('Why not add testimonials', 'Testimonials');
  assert.ok(why && why.label === 'Unclear' && !why.excluded);
});
test('the idiom does not hide a real refusal in the same sentence', () => {
  assert.strictEqual(find("Don't forget that we don't want testimonials.", 'Testimonials').excluded, true);
});
test('a self-proposed point confirmed by hand is never attributed to the client', () => {
  const st = E.analyze('Asha: Portfolio site chahiye.\nMe: Shall I include testimonials for Rs 45,000?');
  const own = st.claims.filter((c) => c.selfProposed);
  assert.ok(own.length >= 2);
  own.forEach((c) => { c.label = 'Confirmed'; c.byUser = true; });
  const rows = E.printSections(st).confirmed.filter((r) => r.manual);
  assert.ok(rows.length && rows.every((r) => r.quote === ''));
  assert.match(E.brief(st), /manually confirmed by you, requires client check/);
  assert.match(E.checklist(st), /check with client/);
  assert.ok(E.briefDigest(st).some((l) => /our suggestion, please confirm/.test(l)));
  assert.ok(E.audit(st, E.brief(st)).every((r) => r.findings.every((f) => !/45,000|testimonials/i.test(f.evidence))));
});
test('"for 18k" is a budget, but not a user count or a screen size', () => {
  const b = (t) => live(E.analyze(t)).filter((c) => c.category === 'Budget').map((c) => c.label);
  assert.deepStrictEqual(b('Portfolio site for 18k'), ['Confirmed']);
  assert.deepStrictEqual(b('Portfolio site for around 18k'), ['Unclear']);
  assert.deepStrictEqual(b('A portal that holds up for 18k visitors'), []);
  assert.deepStrictEqual(b('Video player tuned for 4k.'), []);
});
test('"sharing photos" from the client is a responsibility', () => {
  const r = (t) => live(E.analyze(t)).filter((c) => c.category === 'Responsibility').length;
  assert.strictEqual(r('I will be sharing a few pictures on Monday'), 1);
  assert.strictEqual(r('Also sharing photos by evening'), 1);
  assert.strictEqual(r('A portal for sharing photos'), 0);
});
test('"look good" and "good UI" are vague; an approval saying "looks good" is not', () => {
  const v = (t) => live(E.analyze(t)).filter((c) => c.category === 'Vague wording').length;
  assert.strictEqual(v('The portfolio must look good'), 1);
  assert.strictEqual(v('Give it a good UI'), 1);
  assert.strictEqual(v('Looks good, approved'), 0);
});
