'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');
const S = require('../seal.js');

test('a refusal typed with a curly apostrophe is never sealed as approval', () => {
  for (const t of ['I don’t approve the draft.', 'We can’t approve it today.', 'Please don’t proceed.', 'Approved by my partner? She hasn’t agreed.']) {
    assert.strictEqual(S.checkApproval(t).ok, false, t);
  }
});
test('a curly apostrophe negates like a straight one, and the quote keeps the client characters', () => {
  for (const t of ['We don’t need a newsletter.', 'I don’t want any testimonials.']) {
    const st = E.analyze(t);
    const f = st.claims.filter((c) => c.category === 'Feature');
    assert.ok(f.length && f.every((c) => c.excluded), t);
    assert.ok(f.every((c) => E.verify(c, st.sources)), t);
  }
});
