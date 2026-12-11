const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

/* ---------- Feature A: Indian spoken-number and fraction budget engine ---------- */
const budgets = (text) => { const st = E.analyze(text); return { st, list: st.claims.filter((c) => c.category === 'Budget' && c.label !== 'Missing') }; };
/* A spoken amount equals its digits when the Scope Change Guard calls the two budgets the same fact. */
const verdict = (said, later) => {
  const st = E.analyze('Client: Budget ' + said + ' hai.');
  const it = E.compare(st, 'Budget ' + later + ' hai.').find((i) => i.field === 'Budget');
  return it && it.type;
};

const TABLE = [
  ['sawa do lakh', 'Rs 2,25,000'], ['saadhe teen lakh', 'Rs 3,50,000'], ['dedh lakh', '150000'], ['dhai lakh', '250000'],
  ['paune do lakh', '175000'], ['sawa lakh', '125000'], ['paune ek lakh', '75000'], ['saadhe chaar hazaar', '4500'], ['dedh hazaar', '1500'],
  ['dhai crore', '25000000'], ['sawa teen crore', '32500000'], ['paanch lakh', '5 lakh'], ['pachas hazaar', '50000'], ['bees hazaar', '20k'],
  ['das lakh', '1000000'], ['sau hazaar', '100000'], ['ek sau pachas hazaar', '150000'], ['do lakh pachas hazaar', '2.5 lakh'],
  ['ek crore pachas lakh', '1.5 crore'], ['2 lakh 50 hazaar', '250000'], ['sawa 2 lakh', '225000'], ['saadhe 3 lakh', '350000'],
  ['डेढ़ लाख', '150000'], ['ढाई लाख', '250000'], ['अढ़ाई लाख', '250000'], ['सवा दो लाख', '225000'], ['साढ़े तीन लाख', '350000'],
  ['पौने दो लाख', '175000'], ['पचास हज़ार', '50000'], ['बीस हजार', '20000'], ['पांच लाख', '500000'], ['पाँच लाख', '500000'],
  ['सौ करोड़', '1000000000'], ['डेढ़ करोड़', '15000000'], ['एक सौ पचास हज़ार', '150000'], ['दो लाख पचास हज़ार', '250000']
];
for (const [spoken, digits] of TABLE) {
  test('spoken "' + spoken + '" equals ' + digits, () => {
    assert.equal(verdict(spoken, digits), 'same');
    assert.equal(verdict(digits, spoken), 'same');
  });
}

test('the three examples from the brief: sawa do lakh, saadhe teen lakh and डेढ़ लाख', () => {
  assert.equal(verdict('sawa do lakh', '225000'), 'same');
  assert.equal(verdict('saadhe teen lakh', '350000'), 'same');
  assert.equal(verdict('डेढ़ लाख', '150000'), 'same');
  assert.equal(verdict('sawa do lakh', '2,00,000'), 'changed');
});

test('spelling variants and Devanagari forms read as the same amount', () => {
  for (const v of ['dedh', 'derh', 'डेढ़', 'डेढ़']) assert.equal(verdict(v + ' lakh', '150000'), 'same', v);
  for (const v of ['dhai', 'dhaai', 'adhai', 'ढाई', 'अढ़ाई']) assert.equal(verdict(v + ' lakh', '250000'), 'same', v);
  for (const v of ['saadhe', 'sadhe', 'साढ़े']) assert.equal(verdict(v + ' teen lakh', '350000'), 'same', v);
  for (const v of ['paune', 'poune', 'पौने']) assert.equal(verdict(v + ' do lakh', '175000'), 'same', v);
  /* nukta typed as a separate mark equals the built-in letter */
  assert.equal(verdict('डे\u0922\u093C lakh'.replace('डे\u0922\u093C', 'डे\u095D'), '150000'), 'same');
  assert.equal(verdict('हज\u093Cार'.length ? 'पचास ह\u091C\u093Cार' : '', '50000'), 'same');
  assert.equal(verdict('दो लाख', '२००००० '), 'same');
});

test('"dedh lakh" versus "dhai lakh" is a change in the Scope Change Guard', () => {
  assert.equal(verdict('dedh lakh', 'dhai lakh'), 'changed');
  assert.equal(verdict('डेढ़ लाख', 'ढाई लाख'), 'changed');
  const st = E.analyze('Client: Budget dedh lakh hai.');
  const it = E.compare(st, 'Budget ab dhai lakh hai.').find((i) => i.field === 'Budget');
  assert.equal(it.type, 'changed');
  assert.equal(it.was, 'dedh lakh');
  assert.ok(it.cost && it.time, 'the change carries its cost and timeline prompts');
});

test('"sawa do lakh" and "Rs 2,25,000" in one brief are one fact, "dedh lakh" and "dhai lakh" are a conflict', () => {
  const same = budgets('Budget sawa do lakh hai. Baad mein: Budget is Rs 2,25,000.').list;
  assert.deepEqual(same.map((c) => c.label), ['Confirmed', 'Confirmed']);
  const diff = budgets('Budget dedh lakh hai. Baad mein: Budget dhai lakh.').list;
  assert.deepEqual(diff.map((c) => c.label), ['Unclear', 'Unclear']);
  assert.ok(diff.every((c) => c.conflict === 'budget' && /different answers/i.test(c.question)));
  const dev = budgets('बजट डेढ़ लाख है। अब बजट ढाई लाख है।').list;
  assert.deepEqual(dev.map((c) => c.label), ['Unclear', 'Unclear']);
});

test('Invention Detector backs "Rs 2,25,000" from "sawa do lakh" and flags a different amount', () => {
  const st = E.analyze('Client: Budget sawa do lakh hai.');
  const ok = E.audit(st, 'Budget: Rs 2,25,000')[0];
  assert.equal(ok.findings.length, 1);
  assert.equal(ok.findings[0].verdict, 'backed');
  assert.equal(ok.findings[0].evidence, 'sawa do lakh');
  assert.ok(!ok.findings.some((f) => f.verdict === 'invented'), 'the digits are not an invented number');
  const bad = E.audit(st, 'Budget: dhai lakh')[0];
  assert.equal(bad.findings[0].verdict, 'contradicts');
  const wrong = E.audit(st, 'Budget: Rs 2,50,000')[0];
  assert.ok(wrong.findings.some((f) => f.verdict === 'contradicts'));
  assert.ok(wrong.findings.some((f) => f.verdict === 'invented'), 'a number the client never wrote is still flagged');
  const back = E.audit(E.analyze('Budget Rs 2,25,000 only.'), 'Budget: sawa do lakh')[0];
  assert.equal(back.findings[0].verdict, 'backed');
});

test('every spoken claim keeps exact UTF-16 offsets and passes verify()', () => {
  const texts = [
    'Budget sawa do lakh hai.', 'Mera budget saadhe teen lakh hai, website chahiye.', 'बजट डेढ़ लाख रुपये है।', 'बजट साढ़े तीन लाख है',
    '🙂🙂 Budget dhai lakh hai 🙂', 'Hi 😀 बजट पौने दो लाख tak', 'Client: Budget ek sau pachas hazaar hai.\nMe: ok', 'पचास ह\u091C\u093Cार का बजट',
    'Budget do lakh pachas hazaar hai', 'Budget \u200Bsawa lakh hai', 'बजट अढ़ाई लाख है।'
  ];
  for (const t of texts) {
    const st = E.analyze(t);
    const b = st.claims.filter((c) => c.category === 'Budget');
    assert.ok(b.length >= 1, 'a budget claim for: ' + t);
    for (const c of b) {
      assert.equal(E.verify(c, st.sources), true, t);
      assert.equal(st.sources[0].slice(c.start, c.end), c.quote);
      assert.ok(!/^\s|\s$/.test(c.quote));
    }
  }
  const emoji = E.analyze('🙂🙂 Budget dhai lakh hai');
  assert.equal(emoji.claims.find((c) => c.category === 'Budget').quote, 'dhai lakh');
});

test('hedges, ceilings and ranges keep a spoken amount Unclear', () => {
  const unclear = [
    'Budget sawa do lakh tak hai.', 'Budget approx sawa do lakh.', 'Budget around dedh lakh.', 'Budget roughly saadhe teen lakh.',
    'Budget lagbhag dhai lakh hai.', 'Budget zyada se zyada dedh lakh.', 'Budget maybe sawa do lakh.', 'Budget shayad dedh lakh hoga.',
    'Budget do teen lakh hai.', 'Budget do se teen lakh hai.', 'Budget paanch se das hazaar hai.', 'बजट डेढ़ लाख तक है।', 'बजट शायद ढाई लाख है।',
    'बजट लगभग साढ़े तीन लाख है।', 'Budget dedh lakh ke andar hai.'
  ];
  for (const t of unclear) {
    const b = budgets(t).list;
    assert.ok(b.length >= 1 && b.every((c) => c.label === 'Unclear'), t + ' -> ' + JSON.stringify(b.map((c) => c.label)));
    assert.ok(b.every((c) => c.question));
  }
  assert.equal(budgets('Budget sawa do lakh hai.').list[0].label, 'Confirmed');
});

test('a spoken range is never equal to a single amount', () => {
  assert.equal(verdict('Rs 2,00,000', 'do se teen lakh'), 'open');
  const st = E.analyze('Client: Budget Rs 3,00,000 hai.');
  assert.ok(!E.compare(st, 'Budget do teen lakh').some((i) => i.type === 'same'));
});

test('chains: ascending or repeated units are not merged into one amount', () => {
  const b = budgets('Budget do lakh aur paanch lakh.').list;
  assert.deepEqual(b.map((c) => c.quote), ['do lakh', 'paanch lakh']);
  assert.ok(b.every((c) => c.label === 'Unclear'), 'two different amounts conflict');
  assert.equal(budgets('Budget do lakh paanch hazaar hai.').list[0].quote, 'do lakh paanch hazaar');
  assert.equal(verdict('do lakh paanch hazaar', '205000'), 'same');
});

test('unsafe or half-read spoken numbers are left alone, never read as a wrong firm amount', () => {
  /* "sawa sau" is 125, so it must not turn into "sau hazaar" = 100,000 */
  assert.equal(budgets('Budget sawa sau hazaar hai.').list.length, 0);
  assert.equal(budgets('Budget dedh sau hazaar hai.').list.length, 0);
  /* "paune" without a number before a unit cannot be read, and saadhe needs a number */
  assert.equal(budgets('Budget saadhe lakh hai.').list.length, 0);
  /* an English verb "do" before a digit amount does not become a range */
  const b = budgets('Please do 2 hazaar of edits.').list;
  assert.ok(b.every((c) => c.quote === '2 hazaar'));
});

test('counts and non-money uses of spoken numbers are not budgets', () => {
  for (const t of ['Instagram par dedh lakh followers hain.', 'ढाई लाख subscribers hain', 'Do lakh views mile the.', 'Teen hazaar customers hain.']) {
    assert.equal(budgets(t).list.length, 0, t);
  }
  assert.equal(budgets('Mujhe teen pages chahiye.').list.length, 0);
  assert.equal(budgets('Ek website chahiye.').list.length, 0);
});

test('currency words and rupee words stay inside the quote and the amount still compares', () => {
  const b = budgets('Budget Rs sawa do lakh hai.').list;
  assert.equal(b.length, 1);
  assert.equal(b[0].label, 'Confirmed');
  assert.equal(verdict('sawa do lakh rupaye', 'Rs 2,25,000'), 'same');
  assert.equal(verdict('डेढ़ लाख रुपये', '1,50,000'), 'same');
  assert.equal(budgets('₹ डेढ़ लाख').list[0].quote, '₹ डेढ़ लाख');
});

test('existing digit amounts behave as before', () => {
  assert.equal(verdict('Rs 40,000', '₹40000'), 'same');
  assert.equal(verdict('1.5 lakh', '150000'), 'same');
  assert.equal(verdict('50 hazaar', '50k'), 'same');
  assert.equal(verdict('40000', '50000'), 'changed');
  const r = budgets('Budget 15-20 hazaar hai.').list;
  assert.equal(r[0].label, 'Unclear');
  assert.equal(budgets('Budget 20k tak hai.').list[0].label, 'Unclear');
  assert.equal(budgets('Our budget stands at Rs 47,500.').list[0].label, 'Confirmed');
});

test('a spoken budget goes through the full brief and Evidence Lock without invented claims', () => {
  const st = E.analyze('Client: Boutique website chahiye, 5 pages. Budget sawa do lakh hai. Launch 15 March 2027.');
  const confirmed = st.claims.filter((c) => c.label === 'Confirmed' && c.origin === 'tool');
  assert.ok(confirmed.length >= 3);
  for (const c of confirmed) assert.equal(E.verify(c, st.sources), true, c.field);
  const bud = st.claims.find((c) => c.category === 'Budget');
  assert.equal(bud.quote, 'sawa do lakh');
  assert.equal(bud.value, 'sawa do lakh');
});
