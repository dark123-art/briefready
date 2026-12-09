const test = require('node:test');
const assert = require('node:assert');
const B = require('../engine.js');
const run = (t) => B.analyze(t);
const find = (s, key, label) => s.claims.find((c) => !c.dropped && c.key === key && (!label || c.label === label));

/* [request, claim key, expected label, extra check] */
const CASES = [
  ['We need a website.', 'Website', 'Confirmed'],
  ['Build a modern website quickly.', 'Website', 'Confirmed'],
  ['I want an online store.', 'Online store', 'Confirmed'],
  ['Please make a landing page.', 'Landing page', 'Confirmed'],
  ['Add an order form.', 'Order form', 'Confirmed'],
  ['We need a contact form and a gallery.', 'Photo gallery', 'Confirmed'],
  ['We do not need a blog.', 'Blog', 'Confirmed', (c) => c.excluded],
  ['No blog or search needed.', 'Search', 'Confirmed', (c) => c.excluded],
  ['A blog is not required.', 'Blog', 'Confirmed', (c) => c.excluded],
  ["We don't need a blog, but we want a booking system.", 'Booking', 'Confirmed', (c) => !c.excluded],
  ['Maybe a blog later.', 'Blog', 'Unclear'],
  ['Not sure if we need online payment.', 'Online payment', 'Unclear'],
  ['Can you add a map?', 'Map', 'Unclear'],
  ['The site needs 5 pages.', 'pagecount', 'Confirmed'],
  ['Around 5 pages.', 'pagecount', 'Unclear'],
  ['It must be live by 20 January 2027.', 'date', 'Confirmed'],
  ['Launch on March 3rd.', 'date', 'Confirmed', (c) => /year not stated/.test(c.value)],
  ['We need it in two weeks.', 'looseDate', 'Unclear'],
  ['Finish by Friday.', 'looseDate', 'Unclear'],
  ['Our budget is ₹25,000.', 'budget', 'Confirmed'],
  ['Budget is around $500.', 'budget', 'Unclear'],
  ["We'll send photos.", "resp:we'll send photos", 'Confirmed'],
  ['Ravi will approve the design.', 'approver', 'Confirmed']
];
CASES.forEach(([text, key, label, extra], i) => test('sample ' + (i + 1) + ': ' + text, () => {
  const c = find(run(text), key, label);
  assert.ok(c, 'expected ' + key + ' ' + label);
  if (extra) assert.ok(extra(c));
}));

for (const word of ['modern', 'simple', 'ASAP', 'quickly', 'user-friendly', 'cheap', 'professional']) {
  test('vague term is flagged: ' + word, () => {
    const c = run('We want it ' + word + '.').claims.find((x) => x.category === 'Vague wording');
    assert.ok(c); assert.strictEqual(c.label, 'Unclear'); assert.ok(c.readings.length >= 2);
  });
}

test('Evidence Lock: every Confirmed claim quotes the source exactly', () => {
  const text = CASES.map((c) => c[0]).join(' ');
  const s = run(text);
  for (const c of s.claims.filter((x) => x.label === 'Confirmed')) assert.strictEqual(s.sources[c.source].slice(c.start, c.end), c.quote);
});
test('Evidence Lock rejects a tampered quote', () => {
  const s = run('We need a website.'); const c = find(s, 'Website');
  assert.ok(B.verify(c, s.sources)); c.quote = 'webshop'; assert.ok(!B.verify(c, s.sources));
});
test('vague request invents nothing', () => {
  const s = run('Build a modern website quickly.');
  assert.deepStrictEqual(s.claims.filter((c) => c.label === 'Confirmed').map((c) => c.key), ['Website']);
  assert.match(B.brief(s), /Pages\n- Pages: To be confirmed/);
  assert.match(B.brief(s), /Budget: To be confirmed/);
});
test('questions are numbered and limited to five by default', () => {
  const s = run('Build a modern website quickly.');
  const m = B.message(s, false);
  assert.match(m, /\n5\. /); assert.doesNotMatch(m, /\n6\. /);
});
test('unused sentences are reported', () => {
  assert.deepStrictEqual(B.unused(run('We need a website. My dog is called Bruno.')).map((u) => u.text), ['My dog is called Bruno.']);
});
test('Reply Loop: numbered answer confirms an item with a quote from the reply', () => {
  const s = run('We need a website.');
  const q = B.questions(s); const n = q.findIndex((c) => c.key === 'pagecount') + 1;
  B.applyReply(s, n + '. 5 pages');
  const c = find(s, 'pagecount', 'Confirmed');
  assert.strictEqual(c.source, 1); assert.ok(B.verify(c, s.sources));
});
test('Reply Loop: a vague answer stays open', () => {
  const s = run('We need a website.');
  const n = B.questions(s).findIndex((c) => c.key === 'date') + 1;
  B.applyReply(s, n + '. ASAP');
  assert.ok(!find(s, 'date', 'Confirmed'));
});
test('Reply Loop: a changed date becomes a conflict, then can be resolved', () => {
  const s = run('We need a website by 20 January 2027.');
  B.applyReply(s, 'Please deliver by 5 February 2027.');
  const both = s.claims.filter((c) => !c.dropped && c.conflict === 'date');
  assert.strictEqual(both.length, 2); assert.ok(both.every((c) => c.label === 'Unclear'));
  B.resolve(s, both[1].id);
  assert.strictEqual(find(s, 'date', 'Confirmed').value, '5 February 2027');
});
test('contradiction inside one request is a conflict', () => {
  assert.strictEqual(run('Add a blog. We do not need a blog.').claims.filter((c) => c.conflict === 'Blog').length, 2);
});
test('input is capped', () => assert.strictEqual(run('a'.repeat(9000)).sources[0].length, B.MAX));
test('Reply Loop: "no" to a feature question is listed as out of scope', () => {
  const s = run('We need a website with an order form.');
  const n = B.questions(s).findIndex((c) => c.key === 'm:payment') + 1;
  B.applyReply(s, n + '. No, customers only send a request');
  assert.match(B.checklist(s), /OUT OF SCOPE[\s\S]*Payment handling: No, customers/);
});
test('Reply Loop: a date typed against the pages question does not settle it', () => {
  const s = run('We need a website.');
  const n = B.questions(s).findIndex((c) => c.key === 'pagecount') + 1;
  B.applyReply(s, n + '. 20 January 2027');
  assert.ok(!find(s, 'pagecount', 'Confirmed'));
  assert.ok(find(s, 'date', 'Confirmed'));
});
test('Two Readings: no reading enters the brief until the client picks one', () => {
  const s = run('We want a modern website.');
  assert.doesNotMatch(B.brief(s), /clean and minimal/);
  const n = B.questions(s).findIndex((c) => c.key === 'vague:modern') + 1;
  B.applyReply(s, n + '. (a)');
  assert.match(B.brief(s), /clean and minimal \(reply 1: "\(a\)"\)/);
});
const REQ = "We need a modern website for our bakery with an order form. We'll send photos. We don't need a blog. Need it ASAP.";
const verdict = (line, req) => B.audit(run(req || REQ), line)[0].verdict;
test('Detector: matching line is backed', () => assert.strictEqual(verdict('Bakery website with order form'), 'backed'));
test('Detector: refused feature is a contradiction', () => assert.strictEqual(verdict('Includes a blog'), 'contradicts'));
test('Detector: out-of-scope heading agrees with a refusal', () => assert.strictEqual(verdict('Out of scope:\n- Blog'), 'backed'));
test('Detector: new feature is flagged', () => assert.strictEqual(verdict('Online payment through Razorpay'), 'invented'));
test('Detector: invented budget and page count are flagged', () => { assert.strictEqual(verdict('Budget: ₹40,000'), 'invented'); assert.strictEqual(verdict('5 pages'), 'invented'); });
test('Detector: invented timeline is flagged', () => assert.strictEqual(verdict('Delivery within 2 weeks'), 'invented'));
test('Detector: changed date is a contradiction', () => assert.strictEqual(verdict('Launch on 5 February 2027', 'Website by 20 January 2027.'), 'contradicts'));
test('Detector: extra wording is not called fully backed', () => assert.strictEqual(verdict('Website with animations'), 'partly'));
test('Detector: unrecognised line is never called backed', () => assert.strictEqual(verdict('Unlimited coffee for the whole team'), 'unchecked'));
test('Detector: our own draft brief contains nothing invented or contradicted', () => {
  const s = run(REQ);
  assert.deepStrictEqual(B.audit(s, B.brief(s)).filter((r) => ['invented', 'contradicts'].includes(r.verdict)), []);
});
for (const word of ['basic', 'faster', 'polished', 'similar', 'strong', 'solid', 'interactive']) {
  test('word from our evidence is flagged with a reason: ' + word, () => {
    const c = run('We want it ' + word + '.').claims.find((x) => x.category === 'Vague wording');
    assert.ok(c && c.why);
  });
}
test('platform is confirmed with a quote', () => assert.ok(find(run('Design a website for us using Framer.'), 'Framer', 'Confirmed')));
test('revisions and hosting are asked when not stated', () => {
  const s = run('We need a website.');
  assert.ok(find(s, 'm:revisions', 'Missing')); assert.ok(find(s, 'm:hosting', 'Missing'));
});
test('stated revisions are confirmed', () => assert.ok(find(run('Include two revisions.'), 'm:revisions', 'Confirmed')));

/* Synthetic tests for reference links/examples and unstated-vision phrases (not Round 1 quotes). */
test('synthetic: URL reference is Confirmed with exact quote and follow-up question', () => {
  const s = run('Build a website. Check out https://example.com/shop.');
  const c = find(s, 'ref:https://example.com/shop', 'Confirmed');
  assert.ok(c);
  assert.strictEqual(c.category, 'Design');
  assert.strictEqual(c.value, 'Link mentioned');
  assert.strictEqual(c.quote, 'https://example.com/shop');
  assert.ok(find(s, 'm:refparts', 'Missing'));
  assert.ok(B.questions(s).some((q) => q.key === 'm:refparts' && /layout, colours, features, or tone/i.test(q.question)));
});

test('synthetic: domain reference (www / .com) is Confirmed with exact quote', () => {
  const s1 = run('Use www.example.org as a reference.');
  const c1 = find(s1, 'ref:www.example.org', 'Confirmed');
  assert.ok(c1 && c1.category === 'Design' && c1.value === 'Link mentioned');
  const s2 = run('Inspired by example.com.');
  const c2 = find(s2, 'ref:example.com', 'Confirmed');
  assert.ok(c2 && c2.category === 'Design' && c2.value === 'Link mentioned' && c2.quote === 'example.com');
});

for (const phrase of ['similar to Acme', 'like Stripe', 'inspired by North Studio', 'as a reference', 'check out that bakery', 'see this site']) {
  test('synthetic: reference phrase without URL stays Unclear: ' + phrase, () => {
    const s = run('Build a website, ' + phrase + '.');
    const c = s.claims.find((x) => !x.dropped && x.category === 'Design' && x.key.startsWith('refphrase:'));
    assert.ok(c, 'expected Unclear refphrase for ' + phrase);
    assert.strictEqual(c.label, 'Unclear');
    assert.ok(!s.claims.some((x) => x.label === 'Confirmed' && x.category === 'Design'));
  });
}

for (const phrase of ['clear vision', 'I know what I want', 'you will know what I mean', "I'll know it when I see it", 'you know the style']) {
  test('synthetic: vision phrase flagged Unclear with two readings and question: ' + phrase, () => {
    const s = run('Need a website. ' + phrase + '.');
    const c = s.claims.find((x) => !x.dropped && x.category === 'Vague wording' && x.topic === 'vision');
    assert.ok(c, 'expected vision vague flag for ' + phrase);
    assert.strictEqual(c.label, 'Unclear');
    assert.strictEqual(c.why, 'The client says a vision exists, but has not stated it.');
    assert.ok(c.readings.length >= 2);
    assert.ok(B.questions(s).some((q) => q.key === c.key));
  });
}

test('synthetic: Evidence Lock holds for reference URLs and vision phrases', () => {
  const s = run('Build a website like https://example.com. I have a clear vision.');
  for (const c of s.claims.filter((x) => x.label === 'Confirmed')) {
    assert.strictEqual(s.sources[c.source].slice(c.start, c.end), c.quote);
  }
});

test('synthetic: request without references or vision phrases produces no reference/vision points', () => {
  const s = run('We need a website with 5 pages and features like search. Launch on 20 January 2027. Budget is ₹25,000.');
  assert.ok(!s.claims.some((x) => x.key.startsWith('ref:') || x.key.startsWith('refphrase:') || x.key === 'm:refparts' || x.topic === 'vision'));
});

test('synthetic: email address does not produce a reference point', () => {
  const s = run('Email us at info@bakery.com.');
  assert.ok(!s.claims.some((x) => x.category === 'Design' && x.label !== 'Missing'));
});

test('synthetic: current/existing site domain stays Unclear with question', () => {
  const s = run('Our current site is bakery.com.');
  const c = find(s, 'refunclear:bakery.com', 'Unclear');
  assert.ok(c);
  assert.strictEqual(c.category, 'Design');
  assert.strictEqual(c.quote, 'bakery.com');
  assert.strictEqual(c.question, 'Is this your current site or a reference?');
  assert.ok(!find(s, 'ref:bakery.com', 'Confirmed'));
});

test('synthetic: list of page names after like does not produce a reference point', () => {
  const s = run('We need pages like Home, About and Contact.');
  assert.ok(!s.claims.some((x) => x.key.startsWith('ref:') || x.key.startsWith('refphrase:')));
});

test('synthetic: I\'d like <Name> does not produce a reference point', () => {
  const s = run("I'd like Ravi to approve it.");
  assert.ok(!s.claims.some((x) => x.key.startsWith('ref:') || x.key.startsWith('refphrase:')));
});

test('synthetic: version number 2.0 does not produce a reference point', () => {
  const s = run('Version 2.0 of the site.');
  assert.ok(!s.claims.some((x) => x.key.startsWith('ref:') || x.key.startsWith('refphrase:')));
});

test('synthetic: e.g. abbreviation does not produce a reference point', () => {
  const s = run('We want features e.g. a gallery.');
  assert.ok(!s.claims.some((x) => x.key.startsWith('ref:') || x.key.startsWith('refphrase:')));
  assert.ok(find(s, 'Photo gallery', 'Confirmed'));
});

test('synthetic: vague word inside loose date phrase is still flagged', () => {
  const s = run("We need a website in a few days. We'll send the photos.");
  assert.ok(s.claims.some((x) => x.category === 'Vague wording' && x.quote === 'a few'));
});

test('checklist places client responsibilities in their own section outside deliverables', () => {
  const out = B.checklist(run(REQ));
  assert.match(out, /^DELIVERABLES CHECKLIST[\s\S]*\n\nCLIENT RESPONSIBILITIES\n\[ \] We'll send photos/);
  assert.doesNotMatch(out.split('CLIENT RESPONSIBILITIES')[0], /We'll send photos/);
});

const ask = (s, f) => B.questions(s).findIndex(f) + 1;

test('Reply Loop: numbered answers work without a space after the number', () => {
  const s = run('We need a website.');
  const n = ask(s, (c) => c.key === 'm:text');
  B.applyReply(s, n + '.owner');
  assert.ok(find(s, 'm:text', 'Confirmed'));
  assert.ok(!B.questions(s).some((c) => /write the text/.test(c.question)));
});

test('Reply Loop: a date typed without a space is read as a date answer', () => {
  const s = run('We need a website.');
  const n = ask(s, (c) => c.key === 'date');
  B.applyReply(s, n + '.20 november 2026');
  assert.strictEqual(find(s, 'date', 'Confirmed').value, '20 november 2026');
});

test('Reply Loop: typing an offered option closes the question', () => {
  const s = run('We need a modern website.');
  const n = ask(s, (c) => c.topic === 'style');
  B.applyReply(s, n + '. clean and minimal');
  assert.ok(!B.questions(s).some((c) => /modern|"clean"/.test(c.question)));
});

test('Reply Loop: a loose date leaves only one deadline question', () => {
  const s = run('We need a website ASAP.');
  const n = ask(s, (c) => c.topic === 'deadline');
  B.applyReply(s, n + '. within one week');
  const q = B.questions(s).filter((c) => /date/i.test(c.question));
  assert.strictEqual(q.length, 1);
  assert.match(q[0].question, /within one week/);
});

test('Reply Loop: a calendar date closes all deadline questions', () => {
  const s = run('We need a website ASAP.');
  const n = ask(s, (c) => c.topic === 'deadline');
  B.applyReply(s, n + '. 20 January 2027');
  assert.ok(!B.questions(s).some((c) => /date|ASAP/i.test(c.question)));
});

test('Reply Loop: "1.2 rounds" answers question 1 with 2 rounds', () => {
  const s = run('We need a website.');
  const n = ask(s, (c) => c.key === 'm:revisions');
  B.applyReply(s, n + '.2 rounds');
  assert.ok(find(s, 'm:revisions', 'Confirmed'));
});

test('a request stating rounds of changes counts as revisions', () => {
  const s = run('We need a website with 2 rounds of changes.');
  assert.ok(s.claims.some((c) => c.category === 'Revisions' && c.label === 'Confirmed'));
  assert.ok(!s.claims.some((c) => c.key === 'm:revisions' && c.label === 'Missing'));
});


test('client link: questions survive the link and come back unchanged', () => {
  const s = run('We need a modern website for our bakery. Need it ASAP.');
  const qs = B.questions(s).map((c) => c.question);
  assert.deepStrictEqual(B.parseShare('#' + B.shareFragment(qs)), qs);
  const odd = ['Do you want a "café" page & more? 100% #1 ₹5,000 (a) yes, (b) no'];
  assert.deepStrictEqual(B.parseShare('#' + B.shareFragment(odd)), odd);
});

test('client link: broken or hostile fragments give no questions', () => {
  for (const f of ['', '#', '#q=', '#q=%E0%A4%A', '#q=not json', '#q={"a":1}', '#q=[1,2]', '#q=["ok",""]', '#x=1'])
    assert.deepStrictEqual(B.parseShare(f), []);
  assert.strictEqual(B.parseShare('#' + B.shareFragment(Array(50).fill('Why?'))).length, 20);
  assert.strictEqual(B.parseShare('#' + B.shareFragment(['x'.repeat(2000)]))[0].length, 400);
});

test('client link: formatted answers are numbered like the questions and skip blanks', () => {
  const qs = ['one?', 'two?', 'three?'];
  assert.strictEqual(B.formatAnswers(qs, ['a  b\nc', '', '  ok ']), '1. a b c\n3. ok');
  assert.strictEqual(B.formatAnswers(qs, []), '');
});

test('client link: a reply built by the client form is applied by Reply Loop', () => {
  const s = run('We need a modern website for our bakery with an order form. Need it ASAP.');
  s.sent = B.questions(s).slice(0, 5).map((c) => c.id);
  const qs = B.questions(s).slice(0, 5).map((c) => c.question);
  const pages = qs.findIndex((q) => /pages/i.test(q));
  const text = qs.findIndex((q) => /write the text/i.test(q));
  const answers = qs.map(() => '');
  answers[pages] = '5 pages'; answers[text] = 'owner';
  B.applyReply(s, B.formatAnswers(qs, answers));
  assert.ok(find(s, 'pagecount', 'Confirmed'));
  assert.ok(find(s, 'm:text', 'Confirmed'));
});

const base = () => {
  const s = run('We need a website with an order form and a blog is not needed. Budget is Rs 40000. It must be live by 20 January 2027. The site needs 5 pages.');
  return s;
};
const types = (items) => items.map((i) => i.type + ':' + i.field);

test('scope guard: a new feature is added', () => {
  const items = B.compare(base(), 'Please also add a booking system.');
  assert.ok(types(items).includes('added:Booking'));
});

test('scope guard: a different budget, date and page count are changes with old and new values', () => {
  const items = B.compare(base(), 'The budget is now Rs 60000. Launch by 25 January 2027. Make it 8 pages.');
  const ch = items.filter((i) => i.type === 'changed');
  assert.deepStrictEqual(ch.map((i) => i.field).sort(), ['Budget', 'Date', 'Number of pages']);
  assert.match(ch.find((i) => i.field === 'Budget').was, /40000/);
  assert.match(ch.find((i) => i.field === 'Budget').now, /60000/);
});

test('scope guard: dropping a feature is removed from scope, and wanting an excluded one is a change', () => {
  const items = B.compare(base(), 'We do not need the order form any more. Actually we want a blog after all.');
  assert.ok(types(items).includes('removed:Order form'));
  assert.ok(types(items).includes('changed:Blog'));
});

test('scope guard: the same facts are already in the brief, and hedged ones are not settled', () => {
  const items = B.compare(base(), 'We need an order form. Maybe a photo gallery later.');
  assert.ok(types(items).includes('same:Order form'));
  assert.ok(types(items).includes('open:Photo gallery'));
});

test('scope guard: comparing does not change the brief', () => {
  const s = base();
  const before = JSON.stringify(s.claims);
  B.compare(s, 'Add a map. Budget is now Rs 90000.');
  assert.strictEqual(JSON.stringify(s.claims), before);
  assert.strictEqual(s.sources.length, 1);
});

test('scope guard: the change note lists each group with the client quote and asks for approval', () => {
  const note = B.changeNote(B.compare(base(), 'Also add a map. Budget is now Rs 60000.'));
  assert.match(note, /^CHANGE NOTE \(draft, for approval\)/);
  assert.match(note, /Added\n- Map \(you wrote: "map"\)/);
  assert.match(note, /Changed\n- Budget: .*40000.* -> .*60000/);
  assert.match(note, /reply "approved"/);
  assert.strictEqual(B.changeNote([]), 'No change found in the latest message. Please read it yourself.');
});

test('scope guard: a message with only matching facts asks for no approval', () => {
  const note = B.changeNote(B.compare(base(), 'We need an order form.'));
  assert.doesNotMatch(note, /approved/);
});

/* Indian and shorthand budget formats */
const budgetOf = (msg) => B.compare(base(), msg).filter((i) => i.field === 'Budget');
for (const [msg, now] of [
  ['Budget is now 1.5 lakh', /1\.5 lakh/i],
  ['The budget is now 2 lakhs.', /2 lakhs/i],
  ['Budget is now 50k', /50k/i],
  ['Budget is now Rs 1,50,000', /1,50,000/],
  ['Our budget is now 1 crore.', /1 crore/i],
  ['Budget is now Rs 60,000', /60,000/],
]) {
  test('scope guard: budget change is found for "' + msg + '"', () => {
    const b = budgetOf(msg);
    assert.strictEqual(b.length, 1);
    assert.strictEqual(b[0].type, 'changed');
    assert.match(b[0].now, now);
    assert.match(b[0].was, /40000/);
  });
}
test('scope guard: the same amount written differently is not a change', () => {
  const b = budgetOf('Budget is still Rs 40,000.');
  assert.ok(b.every((i) => i.type === 'same'));
  const c = budgetOf('Our budget is ₹40000.');
  assert.ok(c.every((i) => i.type === 'same'));
});
test('analyze: lakh budget in a request is Confirmed with a quote', () => {
  const s = run('We need a website. Budget is 1.5 lakh.');
  const c = s.claims.find((x) => x.field === 'Budget' && x.label === 'Confirmed');
  assert.ok(c && /1\.5 lakh/i.test(c.quote));
});
