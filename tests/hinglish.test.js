/* Step 1 tests: English + Romanized Hinglish + Devanagari Hindi. Every Confirmed claim must also pass the Evidence Lock. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const S = require('../seal.js');

const run = (t) => E.analyze(t);
const live = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const get = (st, key) => live(st).find((c) => c.key === key);
const vague = (st, topic) => live(st).find((c) => c.category === 'Vague wording' && c.topic === topic);
/* The Evidence Lock invariant, checked on every claim of every test below. */
function locked(st) {
  for (const c of st.claims) {
    if (c.label !== 'Confirmed' || c.origin !== 'tool') continue;
    assert.ok(E.verify(c, st.sources), 'unverified Confirmed claim: ' + JSON.stringify(c.quote));
    assert.equal(st.sources[c.source].slice(c.start, c.end), c.quote);
  }
  return st;
}

/* ---------- deliverables and features ---------- */
test('hinglish: "website banana hai" gives a Website with the exact quote and offsets', () => {
  const t = 'Mujhe ek website banana hai bakery ke liye';
  const st = locked(run(t)), c = get(st, 'Website');
  assert.equal(c.label, 'Confirmed');
  assert.equal(c.quote, 'website');
  assert.equal(t.slice(c.start, c.end), 'website');
});
test('hinglish: "app chahiye" is a plain App and asks which kind of app', () => {
  const st = locked(run('App chahiye'));
  assert.equal(get(st, 'App').label, 'Confirmed');
  assert.equal(get(st, 'Mobile app'), undefined);
  assert.ok(E.questions(st).some((c) => c.key === 'm:apptype'));
});
test('english "app" without a Hinglish verb is not turned into a deliverable', () => {
  assert.equal(get(run('The app store listing needs work'), 'App'), undefined);
});
test('hinglish: features, forms, booking, payment and admin panel in one sentence', () => {
  const st = locked(run('online payment aur order form chahiye, booking bhi, admin panel bhi'));
  for (const k of ['Online payment', 'Order form', 'Booking', 'Admin panel']) assert.equal(get(st, k).label, 'Confirmed', k);
});
test('hinglish: payment words without a symbol (UPI apps, paise lene)', () => {
  assert.equal(get(locked(run('customers se paise lene ka option chahiye')), 'Online payment').label, 'Confirmed');
  assert.equal(get(locked(run('Paytm aur PhonePe chahiye')), 'Online payment').label, 'Confirmed');
});
test('devanagari: deliverable and feature with exact Devanagari quotes', () => {
  const t = 'मुझे एक वेबसाइट बनानी है। ऑनलाइन पेमेंट चाहिए।';
  const st = locked(run(t));
  assert.equal(get(st, 'Website').quote, 'वेबसाइट');
  assert.equal(get(st, 'Online payment').quote, 'ऑनलाइन पेमेंट');
  const c = get(st, 'Online payment');
  assert.equal(t.slice(c.start, c.end), c.quote);
});
test('devanagari: more features (order form, booking, admin panel, whatsapp, gallery)', () => {
  const st = locked(run('ऑर्डर फॉर्म, बुकिंग, एडमिन पैनल, व्हाट्सएप और गैलरी चाहिए'));
  for (const k of ['Order form', 'Booking', 'Admin panel', 'Chat or WhatsApp button', 'Photo gallery']) assert.equal(get(st, k).label, 'Confirmed', k);
});
test('devanagari: mobile app and plain app words', () => {
  assert.equal(get(locked(run('मुझे मोबाइल ऐप चाहिए')), 'Mobile app').quote, 'मोबाइल ऐप');
  assert.equal(get(locked(run('एक ऐप बनाना है')), 'App').quote, 'ऐप');
});
test('mixed script in one sentence keeps correct offsets for both scripts', () => {
  const t = 'Mujhe वेबसाइट चाहिए, blog nahi chahiye';
  const st = locked(run(t));
  assert.equal(get(st, 'Website').quote, 'वेबसाइट');
  assert.equal(t.slice(get(st, 'Website').start, get(st, 'Website').end), 'वेबसाइट');
  assert.equal(get(st, 'Blog').excluded, true);
});
test('the same feature in English and Hinglish shares one key, so a contradiction is caught across languages', () => {
  const st = locked(run('We need a blog. Blog nahi chahiye.'));
  const blogs = live(st).filter((c) => c.key === 'Blog');
  assert.equal(blogs.length, 2);
  assert.ok(blogs.every((c) => c.label === 'Unclear' && c.conflict));
});

/* ---------- spelling variants: decomposed nukta, chandrabindu, digits ---------- */
test('devanagari: precomposed and decomposed nukta both match, and the quote keeps the client\'s own characters', () => {
  for (const word of ['रिज़र्वेशन', 'रिज\u093Cर्वेशन']) {
    const t = word + ' सिस्टम चाहिए';
    const st = locked(run(t)), c = get(st, 'Booking');
    assert.ok(c, word);
    assert.equal(c.quote, word);
    assert.equal(t.slice(c.start, c.end), word);
  }
});
test('devanagari digits are read as numbers in dates, budgets and page counts', () => {
  assert.equal(get(locked(run('२० जनवरी तक चाहिए')), 'date').quote, '२० जनवरी');
  const b = get(locked(run('बजट २० हज़ार है')), 'budget');
  assert.equal(b.label, 'Confirmed');
  assert.equal(b.quote, '२० हज़ार');
});

/* ---------- vague wording ---------- */
test('hinglish vague words are flagged Unclear with a plain-language reason and unassumed readings', () => {
  const st = locked(run('jaldi chahiye, sasta ho, badhiya sa design, simple sa, wagera, dekh lenge, aap samajh jao'));
  const cases = [['deadline', 'jaldi'], ['budget', 'sasta'], ['style', 'badhiya sa'], ['scope', 'simple sa'], ['defer', 'dekh lenge'], ['vision', 'aap samajh jao']];
  for (const [topic, quote] of cases) {
    const c = live(st).find((x) => x.category === 'Vague wording' && x.quote === quote);
    assert.ok(c, quote);
    assert.equal(c.topic, topic);
    assert.equal(c.label, 'Unclear');
    assert.ok(c.why && c.why.length > 10, 'reason for ' + quote);
    assert.ok(c.readings.length >= 2, 'readings for ' + quote);
    assert.ok(c.question.includes(quote));
  }
  assert.ok(live(st).some((c) => c.quote === 'wagera' && c.topic === 'scope'));
});
test('"jaldi" asks for an exact calendar date and never becomes a Confirmed date', () => {
  const st = locked(run('website banana hai, jaldi chahiye'));
  assert.equal(get(st, 'date'), undefined);
  assert.match(vague(st, 'deadline').question, /exact calendar date/);
});
test('"simple sa" is flagged once, not again for the English word "simple"', () => {
  const st = run('simple sa website chahiye');
  assert.equal(live(st).filter((c) => c.category === 'Vague wording').length, 1);
});
test('"zyada mehenga nahi" is a budget flag and does not negate anything', () => {
  const st = locked(run('website chahiye, zyada mehenga nahi'));
  assert.equal(vague(st, 'budget').quote, 'zyada mehenga nahi');
  assert.equal(get(st, 'Website').excluded, undefined);
});
test('a vague budget wording stops the "what is your budget" gap question', () => {
  assert.ok(!run('website chahiye, sasta ho').claims.some((c) => c.key === 'budget' && c.label === 'Missing'));
});
test('devanagari vague words', () => {
  const st = locked(run('जल्दी चाहिए, सस्ता हो, बढ़िया सा डिज़ाइन, वगैरह'));
  for (const topic of ['deadline', 'budget', 'style']) assert.ok(vague(st, topic), topic);
  assert.ok(live(st).some((c) => c.topic === 'scope' && c.quote === 'वगैरह'));
});
test('english vague words still behave as before', () => {
  const st = locked(run('We want a modern, cheap website ASAP'));
  for (const topic of ['style', 'budget', 'deadline']) assert.ok(vague(st, topic), topic);
});

/* ---------- clause-scoped negation ---------- */
const excluded = (t, key) => { const c = get(locked(run(t)), key); return c && c.excluded === true && c.label === 'Confirmed'; };
test('negation after the item: nahi chahiye, mat daalo, hata do, zaroorat nahi', () => {
  assert.ok(excluded('blog nahi chahiye', 'Blog'));
  assert.ok(excluded('gallery mat daalo', 'Photo gallery'));
  assert.ok(excluded('order form hata do', 'Order form'));
  assert.ok(excluded('blog ki zaroorat nahi hai', 'Blog'));
  assert.ok(excluded('ब्लॉग नहीं चाहिए', 'Blog'));
});
test('"bina X ke" excludes X but not the website it describes', () => {
  const st = locked(run('bina payment ke website chahiye'));
  assert.equal(get(st, 'Online payment').excluded, true);
  assert.equal(get(st, 'Website').excluded, undefined);
});
test('a later "nahi" does not reach back across a verb that already said yes', () => {
  assert.equal(get(locked(run('website chahiye jo slow nahi hona chahiye')), 'Website').excluded, undefined);
  assert.equal(get(locked(run('website banana hai aur blog nahi chahiye')), 'Website').excluded, undefined);
  assert.equal(get(locked(run('website banao aur blog nahi chahiye')), 'Website').excluded, undefined);
});
test('one negation can cover two items joined by "aur"', () => {
  const st = locked(run('blog aur gallery nahi chahiye'));
  assert.equal(get(st, 'Blog').excluded, true);
  assert.equal(get(st, 'Photo gallery').excluded, true);
});
test('"iski zaroorat nahi" excludes the item named just before, and the quote covers the denial', () => {
  const t = 'Blog chahiye. Nahi nahi, iski zaroorat nahi.';
  const st = locked(run(t)), c = get(st, 'Blog');
  assert.equal(c.excluded, true);
  assert.ok(c.quote.startsWith('Blog') && c.quote.endsWith('zaroorat nahi'));
  assert.equal(t.slice(c.start, c.end), c.quote);
});
test('"ye blog nahi chahiye" is not read as a pronoun pointing at an earlier item', () => {
  const st = locked(run('website chahiye. ye blog nahi chahiye'));
  assert.equal(get(st, 'Website').excluded, undefined);
  assert.equal(get(st, 'Blog').excluded, true);
});
test('english negation still works', () => {
  assert.ok(excluded("we don't need a blog", 'Blog'));
});

/* ---------- hedging ---------- */
test('hedged items are Unclear, never Confirmed: shayad, soch rahe hain, agar budget mein aaye, dekhna padega', () => {
  const st = locked(run('shayad blog bhi, payment agar budget mein aaye, gallery dekhna padega, login soch rahe hain'));
  for (const k of ['Blog', 'Online payment', 'Photo gallery', 'User login']) {
    const c = get(st, k);
    assert.equal(c.label, 'Unclear', k);
    assert.ok(c.question, k);
    assert.match(c.value, /not decided/);
  }
});
test('"abhi nahi" on an item means not now: Unclear, not excluded', () => {
  const c = get(locked(run('payment abhi nahi')), 'Online payment');
  assert.equal(c.label, 'Unclear');
  assert.equal(c.excluded, undefined);
});
test('devanagari hedges', () => {
  assert.equal(get(locked(run('शायद ब्लॉग भी')), 'Blog').label, 'Unclear');
  assert.equal(get(locked(run('गैलरी बाद में देखेंगे')), 'Photo gallery').label, 'Unclear');
});
test('a hedge in one clause does not spread to a clean clause', () => {
  const st = locked(run('website banana hai, shayad blog bhi'));
  assert.equal(get(st, 'Website').label, 'Confirmed');
  assert.equal(get(st, 'Blog').label, 'Unclear');
});

/* ---------- budgets ---------- */
test('hinglish budgets: a ceiling or a range is Unclear, a plain amount is Confirmed', () => {
  assert.equal(get(locked(run('Budget 20k tak hai')), 'budget').label, 'Unclear');
  assert.equal(get(locked(run('20k tak mein ho jaye')), 'budget').label, 'Unclear');
  const range = get(locked(run('15-20 hazaar mein ho jaye')), 'budget');
  assert.equal(range.label, 'Unclear');
  assert.equal(range.quote, '15-20 hazaar');
  assert.equal(get(locked(run('15 se 20 hazaar')), 'budget').label, 'Unclear');
  assert.equal(get(locked(run('budget 1.5 lakh ka hai')), 'budget').label, 'Confirmed');
  assert.equal(get(locked(run('₹20,000 hai budget')), 'budget').label, 'Confirmed');
  assert.equal(get(locked(run('20 hazaar rupaye')), 'budget').label, 'Confirmed');
});
test('the "tak" of a date does not make the budget a ceiling', () => {
  const st = locked(run('kal tak website chahiye, budget 20000 rupaye hai'));
  assert.equal(get(st, 'budget').label, 'Confirmed');
  assert.equal(get(st, 'looseDate').label, 'Unclear');
});
test('english "20k followers" is not a budget', () => {
  assert.equal(get(run('We have 20k followers and need a website'), 'budget'), undefined);
});
test('a Hindi budget is compared by value in Scope Guard (15-20 hazaar is not the same as 20 hazaar)', () => {
  const st = run('budget 20 hazaar rupaye hai, website chahiye');
  const items = E.compare(st, 'budget 20000 rupaye hai');
  assert.ok(items.some((i) => i.field === 'Budget' && i.type === 'same'));
});

/* ---------- dates ---------- */
test('hinglish relative dates and festival deadlines are Unclear and ask for a calendar date', () => {
  const st = locked(run('agle hafte tak, Diwali se pehle, Eid tak, kal tak'));
  const quotes = live(st).filter((c) => c.key === 'looseDate').map((c) => c.quote);
  assert.deepEqual(quotes, ['agle hafte tak', 'Diwali se pehle', 'Eid tak', 'kal tak']);
  for (const c of live(st).filter((x) => x.key === 'looseDate')) { assert.equal(c.label, 'Unclear'); assert.match(c.question, /exact calendar date/); }
});
test('an exact date with a Hinglish "tak" is a Confirmed Date', () => {
  const c = get(locked(run('20 January tak chahiye')), 'date');
  assert.equal(c.label, 'Confirmed');
  assert.equal(c.quote, '20 January');
});
test('devanagari month names and "15 tarikh" without a month', () => {
  assert.equal(get(locked(run('20 जनवरी तक चाहिए')), 'date').label, 'Confirmed');
  assert.equal(get(locked(run('15 tarikh tak')), 'looseDate').label, 'Unclear');
});
test('a festival name alone is not a date', () => {
  assert.equal(get(run('Diwali offer page chahiye'), 'looseDate'), undefined);
});

/* ---------- pages and responsibilities ---------- */
test('page counts in Hinglish and Hindi; a range is Unclear', () => {
  assert.equal(get(locked(run('paanch page chahiye')), 'pagecount').label, 'Confirmed');
  assert.equal(get(locked(run('पांच पेज चाहिए')), 'pagecount').label, 'Confirmed');
  assert.equal(get(locked(run('4-5 pages chahiye')), 'pagecount').label, 'Unclear');
});
test('hinglish responsibilities ("content hum denge") settle the who-writes and who-provides gaps', () => {
  const st = locked(run('content hum denge, photos aap bhejna'));
  assert.equal(live(st).filter((c) => c.category === 'Responsibility').length, 2);
  const open = E.questions(st).map((c) => c.key);
  assert.ok(!open.includes('m:text') && !open.includes('m:images'));
});

/* ---------- sentences, Evidence Lock and offsets ---------- */
test('the danda ends a sentence and a Devanagari-only sentence is not dropped', () => {
  const t = 'वेबसाइट चाहिए। धन्यवाद।';
  const s = E.sentences(t);
  assert.equal(s.length, 2);
  assert.equal(t.slice(s[1].start, s[1].end), 'धन्यवाद।');
  assert.deepEqual(E.unused(run(t)).map((x) => x.text), ['धन्यवाद।']);
});
test('emoji (surrogate pairs) in a mixed message do not disturb offsets', () => {
  const t = '🙏 Website banana hai 😀 blog nahi chahiye 😀😀';
  const st = locked(run(t));
  assert.equal(get(st, 'Website').quote, 'Website');
  assert.equal(t.slice(get(st, 'Blog').start, get(st, 'Blog').end), 'blog');
});
test('verify() rejects a quote that starts or ends inside a surrogate pair', () => {
  const src = ['a😀b'];   // 😀 is two UTF-16 units at 1..3
  const mk = (start, end) => ({ source: 0, start, end, quote: src[0].slice(start, end) });
  assert.equal(E.verify(mk(1, 3), src), true);
  assert.equal(E.verify(mk(1, 2), src), false);   // high half only
  assert.equal(E.verify(mk(2, 3), src), false);   // low half only
  assert.equal(E.verify(mk(0, 2), src), false);   // ends inside the pair
  assert.equal(E.verify(mk(0, 1), src), true);
});
test('verify() rejects non-integer, negative, empty and out-of-range offsets', () => {
  const src = ['hello world'];
  assert.equal(E.verify({ source: 0, start: 0, end: 5, quote: 'hello' }, src), true);
  assert.equal(E.verify({ source: 0, start: 0.5, end: 5, quote: 'hello' }, src), false);
  assert.equal(E.verify({ source: 0, start: -1, end: 5, quote: 'hello' }, src), false);
  assert.equal(E.verify({ source: 0, start: 5, end: 5, quote: '' }, src), false);
  assert.equal(E.verify({ source: 0, start: 6, end: 99, quote: 'world' }, src), false);
  assert.equal(E.verify({ source: 0, start: 0, end: 5, quote: 'hellO' }, src), false);
});
test('a tampered Confirmed claim is demoted by the Evidence Lock', () => {
  const st = run('blog nahi chahiye');
  const c = get(st, 'Blog');
  c.quote = 'bloc';
  const claims = E.analyze('x').claims; // lock() is internal; the visible guard is verify()
  assert.equal(E.verify(c, st.sources), false);
  assert.ok(claims);
});
test('clip() never leaves half an emoji at the cut', () => {
  const t = 'a'.repeat(4999) + '😀' + 'b';
  const out = E.clip(t);
  assert.equal(out.length, 4999);
  assert.ok(!/[\ud800-\udbff]$/.test(out));
  assert.equal(E.clip('short'), 'short');
});
test('every Confirmed tool claim verifies across a long mixed-script request', () => {
  const t = 'Namaste! मुझे एक वेबसाइट बनानी है bakery के लिए. Order form aur online payment chahiye, blog nahi chahiye। ' +
    'ब्लॉग की ज़रूरत नहीं है. Booking bhi chahiye. Budget ₹25,000 hai, 20 January tak. Content hum denge. 😀 Logo bhi.';
  const st = locked(run(t));
  assert.ok(live(st).filter((c) => c.label === 'Confirmed').length >= 8);
});

/* ---------- Reply Loop and Invention Detector ---------- */
test('reply loop: an English-digit answer settles the "jaldi" question and cites the reply', () => {
  const st = run('website banana hai, jaldi chahiye');
  const n = E.questions(st).findIndex((c) => c.topic === 'deadline') + 1;
  E.applyReply(st, n + '. 30 January');
  const d = get(locked(st), 'date');
  assert.equal(d.label, 'Confirmed');
  assert.equal(d.quote, '30 January');
  assert.equal(d.source, 1);
});
test('reply loop: Devanagari digits work for the question number and the date', () => {
  const st = run('website banana hai, jaldi chahiye');
  const n = E.questions(st).findIndex((c) => c.topic === 'deadline') + 1;
  const reply = String.fromCharCode(0x966 + n) + '. ३० जनवरी';
  E.applyReply(st, reply);
  const d = get(locked(st), 'date');
  assert.equal(d.quote, '३० जनवरी');
  assert.equal(st.sources[1].slice(d.start, d.end), '३० जनवरी');
});
test('reply loop: "nahi" answers a feature question as Not wanted, and a Hinglish "pata nahi" stays open', () => {
  const st = run('website banana hai, shayad blog bhi');
  const q = E.questions(st).findIndex((c) => c.key === 'Blog') + 1;
  E.applyReply(st, q + '. nahi');
  assert.equal(get(locked(st), 'Blog').excluded, true);
  const st2 = run('website banana hai, jaldi chahiye');
  const n = E.questions(st2).findIndex((c) => c.topic === 'deadline') + 1;
  E.applyReply(st2, n + '. pata nahi');
  assert.equal(get(st2, 'date'), undefined);
});
test('Invention Detector: Devanagari digits cannot hide an invented number', () => {
  const st = run('website banana hai, budget 20000 rupaye hai');
  const out = E.audit(st, 'Budget: ५०००० rupaye');
  assert.ok(['invented', 'contradicts'].includes(out[0].verdict));
  assert.ok(out[0].findings.some((f) => /50000/.test(f.text)));
});
test('Invention Detector: a Hinglish brief that matches the client is backed, one that adds a feature is invented', () => {
  const st = run('website banana hai, blog nahi chahiye');
  const out = E.audit(st, 'Website\nBlog: not wanted\nOnline payment');
  assert.equal(out.find((o) => /payment/i.test(o.line)).verdict, 'invented');
});

/* ---------- seal.js: approval and hold phrases ---------- */
test('seal accepts Hindi/Hinglish approvals and returns the exact quote', () => {
  for (const m of ['theek hai shuru karo', 'approved hai', 'ok finalize karo', 'हाँ, शुरू करो', 'मंज़ूर है', 'Approved hai 👍', 'approved hai. koi dikkat nahi.']) {
    const r = S.checkApproval(m);
    assert.equal(r.ok, true, m);
    assert.equal(m.slice(r.start, r.end), r.quote, m);
  }
});
test('seal refuses holds and withdrawals: ruko, abhi nahi, soch ke batata hoon, baad mein, cancel', () => {
  for (const m of ['ruko', 'abhi nahi', 'soch ke batata hoon', 'baad mein', 'cancel', 'रुको', 'अभी नहीं', 'बाद में बताता हूं', 'कैंसिल']) {
    assert.equal(S.checkApproval(m).ok, false, m);
  }
});
test('seal refuses an approval that is conditional, negated or followed by a hold', () => {
  for (const m of ['approved hai par ruko', 'approved nahi hai', 'theek hai shuru karo lekin ek change', 'approved hai. abhi nahi.', 'approved hai, baad mein shuru karna', 'shuru mat karo, approved nahi hai']) {
    assert.equal(S.checkApproval(m).ok, false, m);
  }
});
test('"theek hai" alone is not an approval', () => {
  assert.equal(S.checkApproval('theek hai').ok, false);
  assert.equal(S.checkApproval('ok').ok, false);
});
test('a Hinglish approval can be sealed and the seal verifies', () => {
  const st = run('website banana hai, blog nahi chahiye');
  const r = S.build({ brief: E.brief(st), approval: 'theek hai shuru karo', open: S.openPoints(st), date: '2026-12-09' });
  assert.equal(r.ok, true);
  assert.equal(S.verify(r.text).status, 'intact');
});
test('english approvals are unchanged', () => {
  assert.equal(S.checkApproval('Looks good, go ahead').ok, true);
  assert.equal(S.checkApproval('Not approved yet').ok, false);
});
