'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const pages = (t) => E.analyze(t).claims.filter((c) => c.key === 'pagecount');
const clash = (t) => pages(t).some((c) => c.conflict);

test('the same page count in digits and words is not a conflict', () => {
  for (const t of ['Portfolio with 7 pages. Yes, seven pages.', 'Total 7 pages chahiye. Haan, saat pages.', 'कुल सात पेज चाहिए। हाँ, 7 पेज।', 'Site of 7 pages. कुल ७ पेज।']) {
    assert.strictEqual(pages(t).length, 2, t);
    assert.ok(!clash(t), t);
    assert.ok(pages(t).every((c) => c.label === 'Confirmed'), t);
  }
});
test('different page counts and ranges still conflict', () => {
  for (const t of ['Portfolio with 7 pages. Actually nine pages.', 'Portfolio with 7 pages. It is 7 to 12 pages.', 'Portfolio with 7 pages. Plan 7-12 pages.']) {
    assert.ok(clash(t), t);
  }
});
test('a compound number is not cut to its first word', () => {
  assert.ok(clash('The catalogue has twenty two pages. It has 20 pages.'));
});
