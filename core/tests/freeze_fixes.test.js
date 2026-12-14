'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const live = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const of = (st, category) => live(st).filter((c) => c.category === category);
const locked = (st) => st.claims.filter((c) => c.label === 'Confirmed').every((c) => E.verify(c, st.sources));

/* 1. Month-name chat headers */
for (const [name, head] of [
  ['Android, day first', (m) => '14 Feb 2027, 8:0' + m + ' pm - Meera: '],
  ['Android, month first', (m) => 'Feb 14, 2027, 8:0' + m + ' PM - Meera: '],
  ['iOS with seconds and a narrow space', (m) => '[14 Feb 2027, 8:0' + m + ':22\u202fPM] Meera: ']
]) {
  test('month-name header is not a date: ' + name, () => {
    const text = head(1) + 'We want a portfolio site.\n' + head(2) + 'Keep a blog section too.';
    const st = E.analyze(text);
    assert.strictEqual(of(st, 'Date').length, 0);
    assert.strictEqual(E.maskHeaders(text).length, text.length);
    assert.ok(live(st).every((c) => !/2027|Meera/.test(c.quote)));
    assert.ok(E.unused(st).every((s) => !/2027|Meera/.test(s.text)));
    assert.ok(locked(st));
  });
}
test('a real deadline inside a month-name chat is still read, with UTF-16 offsets after an emoji', () => {
  const st = E.analyze('[3 Mar 2027, 7:00 PM] Meera: 🎉 Portfolio site by 9 April 2027.\n[3 Mar 2027, 7:01 PM] Meera: thanks');
  assert.deepStrictEqual(of(st, 'Date').map((c) => [c.value, c.label]), [['9 April 2027', 'Confirmed']]);
  assert.ok(locked(st));
});

/* 2. A sender label is not ownership */
test('a sender called "Our ..." does not make bare hosting owned', () => {
  for (const t of ['Our studio: portfolio site with hosting.', '2 Mar 2027, 6:00 pm - Our bakery: portfolio site with hosting.\n2 Mar 2027, 6:01 pm - Kiran: ok']) {
    assert.strictEqual(E.disputeSim(E.analyze(t), false).find((r) => r.id === 'hosting').status, 'exposed', t);
  }
  assert.strictEqual(E.disputeSim(E.analyze('Kiran: our hosting is with us already.'), false).find((r) => r.id === 'hosting').status, 'shielded');
});

/* 3. Current absence is not an exclusion */
test('"we have none yet" adds neither a wanted nor a not-wanted point', () => {
  for (const t of ['Ab tak koi dhang ki website nahi hai.', 'Humare paas domain nahi hai.', 'अभी कोई वेबसाइट नहीं है।',
    'We do not currently have a website.', 'There is no website yet.', "We haven't got a blog."]) {
    assert.deepStrictEqual(live(E.analyze(t)).map((c) => c.value), [], t);
  }
});
test('an absent item asked for in the next sentence is wanted, with no false conflict', () => {
  const st = E.analyze('Abhi koi website nahi hai, sirf Facebook hai. Ek website banani hai.');
  assert.deepStrictEqual(of(st, 'Deliverable').map((c) => [c.value, c.label, !!c.conflict]), [['Website', 'Confirmed', false]]);
});
test('real exclusions stay excluded', () => {
  for (const t of ['Koi gallery nahi chahiye.', 'Abhi ke liye gallery mat daalo.', 'Purani wali gallery hata do.', 'Bina gallery ke banao.', "Honestly we don't want a gallery."]) {
    const g = live(E.analyze(t)).find((c) => c.key === 'Photo gallery');
    assert.ok(g && (g.excluded || /not decided/.test(g.value)), t);
  }
});

/* 4. Ceilings */
test('ceiling phrases keep the budget Unclear', () => {
  for (const t of ['18k se upar bilkul nahi jayenge', 'Kharcha 18k se zyada nahi', 'Rs 18000 ke upar nahi', '18 हज़ार से ऊपर नहीं',
    'Budget not above 18k', 'Budget within 18k', 'Budget no more than Rs 18000', 'Budget Rs 18000, not above that']) {
    const b = of(E.analyze(t), 'Budget');
    assert.strictEqual(b.length, 1, t);
    assert.strictEqual(b[0].label, 'Unclear', t);
  }
  assert.strictEqual(of(E.analyze('Our budget is Rs 18000.'), 'Budget')[0].label, 'Confirmed');
});

/* 5. Client-supplied assets */
test('"bhej dunga" and friends are client responsibilities, not deliverables', () => {
  for (const t of ['logo kal bhej denge', 'Logo aur photos main de dunga', 'logo bhejunga', 'logo dedenge', 'logo supply karenge', 'लोगो हम भेज देंगे']) {
    const st = E.analyze(t);
    assert.strictEqual(of(st, 'Responsibility').length, 1, t);
    assert.ok(!live(st).some((c) => c.key === 'Logo'), t);
    assert.ok(locked(st));
  }
});
test('asking for a logo design while supplying content keeps the logo as work', () => {
  const st = E.analyze('Logo aap design karo, content main bhej dunga');
  assert.ok(live(st).some((c) => c.key === 'Logo' && !c.excluded));
});
