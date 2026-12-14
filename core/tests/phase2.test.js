/* Phase 2 tests: hosting, polarity lists, logo ownership, people counts, compact budget ranges, Hinglish and Hindi approvals and revisions,
   Scope Change Guard v2 and Client Answer Link v2. None of these inputs may repeat a benchmark request (node tests/overlap.js checks that). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const S = require('../seal.js');

const run = (t) => E.analyze(t);
const live = (st) => st.claims.filter((c) => !c.dropped && c.label !== 'Missing');
const cat = (st, c) => live(st).filter((x) => x.category === c);
const has = (st, c) => cat(st, c).length > 0;
/* Evidence Lock: every Confirmed claim must point at its exact words. */
function locked(st) {
  for (const c of st.claims) if (c.label === 'Confirmed' && c.origin === 'tool') assert.ok(E.verify(c, st.sources), 'Evidence Lock failed for ' + c.field + ': ' + c.quote);
  return st;
}
const R = (t) => locked(run(t));
const root = path.join(__dirname, '..');

/* ---------------- Part A: hosting and domain ---------------- */
test('hosting: "our own domain" is a Confirmed hosting and domain statement', () => {
  const c = cat(R('The shop will live on our own domain, nothing else to say.'), 'Hosting and domain')[0];
  assert.ok(c && c.label === 'Confirmed' && !c.excluded); assert.equal(c.quote, 'our own domain');
});
test('hosting: "hosting and the domain" is one statement with the full phrase quoted', () => {
  const c = cat(R('Please look after the hosting and the domain for the shop.'), 'Hosting and domain')[0];
  assert.equal(c.quote, 'hosting and the domain'); assert.equal(c.label, 'Confirmed');
});
test('hosting: "domain and hosting" in the other order is found too', () => {
  assert.equal(cat(R('Domain and hosting are on your side.'), 'Hosting and domain')[0].quote.toLowerCase(), 'domain and hosting');
});
test('hosting: "no hosting" is a Confirmed exclusion, like "no blog"', () => {
  const c = cat(R('Please skip hosting, we already pay for it elsewhere.'), 'Hosting and domain')[0];
  assert.equal(c.label, 'Confirmed'); assert.equal(c.excluded, true);
});
test('hosting: a hedge makes it Unclear, never Confirmed', () => {
  const c = cat(R('Maybe you can take care of hosting later.'), 'Hosting and domain')[0];
  assert.equal(c.label, 'Unclear'); assert.ok(c.question);
});
test('hosting: Hinglish "aap sambhal lena" is Confirmed and "sambhal lena" is not a Responsibility or vague wording', () => {
  const st = R('Hosting aur domain tum sambhal lena.');
  assert.equal(cat(st, 'Hosting and domain')[0].label, 'Confirmed');
  assert.equal(cat(st, 'Responsibility').length, 0);
});
test('hosting: "dekh lena" after hosting is read as who handles it, not as vague wording', () => {
  const st = R('Domain aur hosting aap dekh lena.');
  assert.equal(cat(st, 'Hosting and domain')[0].label, 'Confirmed');
  assert.equal(cat(st, 'Vague wording').length, 0); assert.equal(cat(st, 'Responsibility').length, 0);
});
test('hosting: "dekh lena" about something else is still vague wording', () => {
  assert.ok(cat(R('Colours tum dekh lena.'), 'Vague wording').some((c) => c.topic === 'defer'));
});
test('hosting: Devanagari "होस्टिंग और डोमेन आप संभाल लेना" is Confirmed with no false Responsibility', () => {
  const st = R('होस्टिंग और डोमेन आप संभाल लेना।');
  assert.equal(cat(st, 'Hosting and domain')[0].label, 'Confirmed'); assert.equal(cat(st, 'Responsibility').length, 0);
});
test('hosting: Devanagari "देख लेना" after hosting is not flagged as vague', () => {
  const st = R('डोमेन और होस्टिंग तुम देख लेना।');
  assert.equal(cat(st, 'Vague wording').length, 0); assert.equal(cat(st, 'Responsibility').length, 0);
});
test('hosting: Devanagari negation "होस्टिंग नहीं चाहिए" is a Confirmed exclusion', () => {
  const c = cat(R('होस्टिंग नहीं चाहिए।'), 'Hosting and domain')[0];
  assert.equal(c.excluded, true); assert.equal(c.label, 'Confirmed');
});
test('hosting: once stated in Devanagari the "do you have hosting" question is not asked again', () => {
  assert.ok(!run('मुझे वेबसाइट चाहिए। डोमेन और होस्टिंग हमारे पास है।').claims.some((c) => c.label === 'Missing' && c.key === 'm:hosting'));
});
test('hosting: the question is still asked when nothing was said', () => {
  assert.ok(run('We need a website.').claims.some((c) => c.label === 'Missing' && c.key === 'm:hosting'));
});
test('hosting: the older "domain is ready" wording keeps one claim, not two', () => {
  assert.equal(cat(R('Our domain is ready.'), 'Hosting and domain').length, 1);
});
test('Invention Detector: a hosting line the client never wrote is flagged as invented', () => {
  const st = run('We need a website for a dentist. Budget is Rs 30,000.');
  const r = E.audit(st, 'Free hosting for one year').find((x) => /hosting/i.test(x.line));
  assert.equal(r.verdict, 'invented');
});

/* ---------------- Part A: responsibility and logo ---------------- */
test('"dekh" is not a giving verb: "domain aap dekh lo" makes no Responsibility', () => {
  assert.equal(cat(R('Domain aap dekh lo.'), 'Responsibility').length, 0);
});
test('"bhi" between the thing and the subject still gives a Responsibility', () => {
  const c = cat(R('Photos bhi hum denge.'), 'Responsibility')[0];
  assert.ok(c && c.label === 'Confirmed'); assert.equal(c.quote, 'Photos bhi hum denge');
});
test('Devanagari "लोगो भी हम देंगे" is a Responsibility, not a Logo deliverable', () => {
  const st = R('वीडियो भी हम देंगे और लोगो भी हम देंगे।');
  assert.ok(cat(st, 'Responsibility').some((c) => /लोगो/.test(c.quote)));
  assert.ok(!cat(st, 'Deliverable').some((c) => c.key === 'Logo'));
});
test('Hinglish "logo bhi hum denge" is a Responsibility, not a Logo deliverable', () => {
  const st = R('Photos hum bhejenge aur logo bhi hum denge.');
  assert.ok(cat(st, 'Responsibility').some((c) => /logo/i.test(c.quote)));
  assert.ok(!cat(st, 'Deliverable').some((c) => c.key === 'Logo'));
});
test('"and send the logo" carries the client subject of the sentence', () => {
  const st = R('We will write all the copy and send the logo next Tuesday.');
  assert.ok(cat(st, 'Responsibility').some((c) => /send the logo/.test(c.quote)));
  assert.ok(!cat(st, 'Deliverable').some((c) => c.key === 'Logo'));
});
test('a logo the freelancer must make stays a Deliverable', () => {
  assert.ok(cat(R('Please design a logo for us.'), 'Deliverable').some((c) => c.key === 'Logo'));
  assert.ok(cat(R('You will design the logo.'), 'Deliverable').some((c) => c.key === 'Logo'));
});

/* ---------------- Part A: polarity across a comma list ---------------- */
test('polarity: "not asking for SEO, hosting, or a mobile app" excludes all three', () => {
  const st = R('We are not asking for SEO, hosting, or a mobile app right now.');
  assert.equal(st.claims.find((c) => c.key === 'Mobile app').excluded, true);
  assert.equal(st.claims.find((c) => c.key === 'SEO').excluded, true);
  assert.equal(cat(st, 'Hosting and domain')[0].excluded, true);
});
test('polarity: a list with "and" after a negation is excluded as well', () => {
  const st = R("I don't want a blog, a gallery and a shop.");
  assert.ok(['Blog', 'Photo gallery'].every((k) => st.claims.find((c) => c.key === k).excluded === true));
});
test('polarity: a NEW statement after the comma is not negated', () => {
  const st = R('We do not want a blog, a gallery is needed.');
  const g = st.claims.find((c) => c.key === 'Photo gallery');
  assert.equal(g.label, 'Confirmed'); assert.ok(!g.excluded);
});
test('polarity: "but" still ends a negation', () => {
  const g = R("We don't want a blog, but we do want a gallery.").claims.find((c) => c.key === 'Photo gallery');
  assert.ok(!g.excluded && g.label === 'Confirmed');
});
test('polarity: a plain list without negation stays wanted', () => {
  const st = R('We want a gallery, testimonials, or a blog.');
  assert.ok(['Photo gallery', 'Testimonials', 'Blog'].every((k) => !st.claims.find((c) => c.key === k).excluded));
});
test('polarity: a hedge earlier in the list is not turned into a rejection', () => {
  assert.equal(R('Maybe a blog, a gallery, or a shop.').claims.find((c) => c.key === 'Photo gallery').label, 'Unclear');
});

/* ---------------- Part A: signup, people counts, ranges ---------------- */
test('"newsletter signup" is the newsletter, not a user login', () => {
  const st = R('Add a newsletter signup at the bottom.');
  assert.ok(st.claims.some((c) => c.key === 'Newsletter signup')); assert.ok(!st.claims.some((c) => c.key === 'User login'));
});
test('a plain "signup" is still a user login', () => {
  assert.ok(R('Users need a signup page.').claims.some((c) => c.key === 'User login'));
});
test('Devanagari follower counts are not a budget', () => {
  assert.equal(cat(R('हमारे चैनल पर 30 हज़ार सब्सक्राइबर्स हैं।'), 'Budget').length, 0);
  assert.equal(cat(R('Instagram par 50 hazaar followers hain.'), 'Budget').length, 0);
});
test('English "lakh views" and "5k-8k followers" are not a budget', () => {
  assert.equal(cat(R('The video has 2 lakh views.'), 'Budget').length, 0);
  assert.equal(cat(R('We are growing at 5k-8k followers a month.'), 'Budget').length, 0);
});
test('a real Devanagari budget is still found', () => {
  assert.equal(cat(R('बजट 45 हज़ार रुपये है।'), 'Budget').length, 1);
});
test('compact range "8k-12k" is a budget range and therefore Unclear', () => {
  const c = cat(R('We can spend 8k-12k on this.'), 'Budget')[0];
  assert.equal(c.label, 'Unclear'); assert.equal(c.quote, '8k-12k');
});
test('compact range "8-12k" and "8k to 12k" are Unclear too', () => {
  assert.equal(cat(R('Somewhere around 8-12k is fine.'), 'Budget')[0].label, 'Unclear');
  assert.equal(cat(R('The spend is 8k to 12k.'), 'Budget')[0].label, 'Unclear');
});
test('a single "Rs 9,000" budget is still Confirmed', () => {
  assert.equal(cat(R('The budget is Rs 9,000.'), 'Budget')[0].label, 'Confirmed');
});

/* ---------------- Part A: revisions and approvers in Hinglish and Hindi ---------------- */
test('revisions: "Teen baar changes free" is Confirmed', () => {
  const c = cat(R('Teen baar changes free rahenge.'), 'Revisions')[0];
  assert.equal(c.label, 'Confirmed'); assert.equal(c.quote, 'Teen baar changes free');
});
test('revisions: Devanagari "तीन बार बदलाव मुफ़्त" is Confirmed', () => {
  const c = cat(R('तीन बार बदलाव मुफ़्त रहेंगे।'), 'Revisions')[0];
  assert.equal(c.label, 'Confirmed'); assert.ok(/तीन बार बदलाव/.test(c.quote));
});
test('revisions: a hedged Hinglish count is Unclear', () => {
  assert.equal(cat(R('Shayad do baar changes de sakte hain.'), 'Revisions')[0].label, 'Unclear');
});
test('revisions: once stated, the revision question is not asked', () => {
  assert.ok(!run('Char baar changes free.').claims.some((c) => c.label === 'Missing' && c.key === 'm:revisions'));
});
test('approver: Hinglish "Approval hamare CEO Verma ji denge" is Confirmed', () => {
  const c = cat(R('Approval hamare CEO Verma ji denge.'), 'Approval')[0];
  assert.equal(c.label, 'Confirmed'); assert.equal(c.quote, 'Approval hamare CEO Verma ji denge');
});
test('approver: Devanagari "अप्रूवल हमारे डायरेक्टर वर्मा जी देंगे" is Confirmed', () => {
  const c = cat(R('अप्रूवल हमारे डायरेक्टर वर्मा जी देंगे।'), 'Approval')[0];
  assert.equal(c.label, 'Confirmed'); assert.ok(c.quote.startsWith('अप्रूवल'));
});
test('approver: "Verma ji approve karenge" is found', () => {
  assert.equal(cat(R('Final call Verma ji approve karenge.'), 'Approval')[0].label, 'Confirmed');
});
test('approver: a hedged Hinglish approver is Unclear', () => {
  assert.equal(cat(R('Shayad Verma ji approve karenge.'), 'Approval')[0].label, 'Unclear');
});

/* ---------------- Part A: more vague wording, every hit reported ---------------- */
test('vague: two different words from one pattern give two flags', () => {
  const quotes = cat(R('Design bahut badhiya aur shandar hona chahiye.'), 'Vague wording').map((c) => c.quote);
  assert.ok(quotes.includes('badhiya') && quotes.includes('shandar'));
});
test('vague: the same word twice is flagged once', () => {
  assert.equal(cat(R('Badhiya look, badhiya feel.'), 'Vague wording').filter((c) => c.quote === 'Badhiya' || c.quote === 'badhiya').length, 1);
});
test('vague: Devanagari "सिंपल", "आकर्षक" and "छोटा सा" are flagged', () => {
  const q = cat(R('एक सिंपल और आकर्षक पेज, छोटा सा।'), 'Vague wording').map((c) => c.quote);
  assert.ok(q.includes('सिंपल') && q.includes('आकर्षक') && q.includes('छोटा सा'));
});
test('vague: Hinglish "chhota sa", "acchi quality" and feminine "mehengi" are flagged', () => {
  const q = cat(R('Chhota sa kaam, acchi quality, zyada mehengi nahi.'), 'Vague wording').map((c) => c.quote.toLowerCase());
  assert.ok(q.includes('chhota sa') && q.includes('acchi quality') && q.includes('zyada mehengi nahi'));
});
test('vague: "look great" is flagged but is never an approval', () => {
  assert.ok(cat(R('It should look great on a phone.'), 'Vague wording').some((c) => c.topic === 'style'));
});

/* ---------------- Part B: Scope Change Guard v2 ---------------- */
const BASE = run('We need a website for a dental clinic with a booking form and a blog. 5 pages. The total budget is Rs 40,000. Live by 15 March 2027. Two rounds of revisions. Our domain is ready.');
const cmp = (m) => E.compare(BASE, m);
const one = (m, field) => cmp(m).find((i) => i.field === field);
test('Scope Guard: Hinglish "blog hata do" removes the English "Blog" item', () => {
  const i = one('Blog hata do.', 'Blog'); assert.equal(i.type, 'removed'); assert.equal(i.was, 'in the brief');
});
test('Scope Guard: Devanagari "ब्लॉग हटा दो" removes the same item', () => {
  assert.equal(one('ब्लॉग हटा दो।', 'Blog').type, 'removed');
});
test('Scope Guard: a Devanagari mention of a wanted item is "already in the brief"', () => {
  assert.equal(one('ब्लॉग भी चाहिए।', 'Blog').type, 'same');
});
test('Scope Guard: a new Devanagari item is Added under the English key', () => {
  const i = one('गैलरी भी चाहिए।', 'Photo gallery'); assert.equal(i.type, 'added'); assert.equal(i.quote, 'गैलरी');
});
test('Scope Guard: "Budget 50 hazaar" is read as 50,000, not 50', () => {
  const i = one('Budget 50 hazaar kar do.', 'Budget'); assert.equal(i.type, 'changed'); assert.equal(i.now, 'Budget 50 hazaar');
});
test('Scope Guard: "40 hazaar" equals "Rs 40,000"', () => {
  assert.equal(one('Budget 40 hazaar hi rahega.', 'Budget').type, 'same');
});
test('Scope Guard: Hinglish "Do baar changes free" equals "Two rounds of revisions"', () => {
  assert.equal(one('Hum do baar changes free denge.', 'Revisions').type, 'same');
});
test('Scope Guard: a different revision count is a change', () => {
  assert.equal(one('Paanch baar changes free honge.', 'Revisions').type, 'changed');
});
test('Scope Guard: Devanagari "पाँच पेज" equals "5 pages"; "8 पेज" is a change', () => {
  assert.equal(one('पाँच पेज रखना।', 'Number of pages').type, 'same');
  assert.equal(one('8 पेज चाहिए।', 'Number of pages').type, 'changed');
});
test('Scope Guard: "15 मार्च 2027" equals "15 March 2027", "15 अप्रैल 2027" does not', () => {
  assert.equal(one('15 मार्च 2027 को लाइव करना है।', 'Date').type, 'same');
  assert.equal(one('15 अप्रैल 2027 को लाइव करना है।', 'Date').type, 'changed');
});
test('Scope Guard: the same day without a year is shown as a change, not hidden', () => {
  assert.equal(one('Live on 15 March please.', 'Date').type, 'changed');
});
test('Scope Guard: Hinglish hosting change is shown with the old and the new words', () => {
  const i = one('Domain aur hosting aap sambhal lena.', 'Hosting and domain'); assert.equal(i.type, 'changed'); assert.ok(/domain is ready/i.test(i.was));
});
test('Scope Guard: a hedged Hinglish addition is "not settled", with no cost prompts', () => {
  const i = one('Shayad chatbot bhi laga denge.', 'Chat or WhatsApp button'); assert.equal(i.type, 'open'); assert.equal(i.cost, ''); assert.equal(i.time, '');
});
test('Scope Guard: items that are already in the brief carry no cost or timeline prompt', () => {
  const i = one('Blog bhi chahiye.', 'Blog'); assert.equal(i.type, 'same'); assert.equal(i.cost + i.time, '');
});

/* cost and timeline prompts */
test('impact: an added item asks about extra cost and the delivery date', () => {
  const i = one('Ek gallery bhi add karo.', 'Photo gallery');
  assert.ok(/extra cost/i.test(i.cost) && /delivery date/i.test(i.time));
});
test('impact: a removed item asks whether the price falls and whether finished work is billable', () => {
  const i = one('Blog hata do.', 'Blog'); assert.ok(/price go down/i.test(i.cost) && /billable/i.test(i.cost) && /earlier/i.test(i.time));
});
test('impact: a changed budget asks whether it is the total or an extra amount', () => {
  assert.ok(/total budget, or extra/i.test(one('Budget 60 hazaar kar do.', 'Budget').cost));
});
test('impact: a changed date asks about a rush fee and whether the date can be met', () => {
  const i = one('15 अप्रैल 2027 तक चाहिए।', 'Date'); assert.ok(/rush fee/i.test(i.cost) && /can this date be met/i.test(i.time));
});
test('impact: changed revisions ask whether the extra rounds are free or charged', () => {
  assert.ok(/free or charged/i.test(one('Paanch baar changes free honge.', 'Revisions').cost));
});
test('impact: the prompts never contain an invented amount or date', () => {
  for (const i of cmp('Blog hata do. Gallery add karo. Budget 60 hazaar. 15 अप्रैल 2027 tak. Paanch baar changes.')) assert.ok(!/\d/.test(i.cost + i.time), i.field + ': ' + i.cost + ' ' + i.time);
});
test('change note: every added, changed and removed item gets a Cost and a Timeline line', () => {
  const items = cmp('Blog hata do. Gallery bhi add karo. Budget 60 hazaar kar do. Blog bhi chahiye.');
  const note = E.changeNote(items), n = items.filter((i) => ['added', 'changed', 'removed'].includes(i.type)).length;
  assert.equal((note.match(/^ {4}Cost: /gm) || []).length, items.filter((i) => ['added', 'changed', 'removed'].includes(i.type) && i.cost).length);
  assert.equal((note.match(/^ {4}Timeline: /gm) || []).length, n);
  assert.ok(n >= 3);
});
test('change note: the client\'s own words stay in their language, in the quote', () => {
  assert.ok(E.changeNote(cmp('ब्लॉग हटा दो।')).includes('(you wrote: "ब्लॉग")'));
});
test('change note: "same" and "open" sections have no prompts under them', () => {
  const note = E.changeNote(cmp('Blog bhi chahiye. Shayad chatbot bhi.'));
  assert.ok(!/Cost:|Timeline:/.test(note));
});
test('change note: nothing found keeps the old plain sentence', () => {
  assert.equal(E.changeNote([]), 'No change found in the latest message. Please read it yourself.');
});
test('Scope Guard never edits the brief', () => {
  const before = JSON.stringify(BASE.claims); cmp('Blog hata do. Gallery add karo.'); assert.equal(JSON.stringify(BASE.claims), before);
});

/* ---------------- Part B: Client Answer Link v2 ---------------- */
test('link: the old call shapes still work', () => {
  const f = E.shareFragment(['One?', 'Two?']); assert.deepEqual(E.parseShare(f), ['One?', 'Two?']); assert.deepEqual(E.parseShareBrief(f), []);
});
test('link: a brief summary travels in the link and does not disturb the questions', () => {
  const f = E.shareFragment(['Which pages?'], ['Deliverable: Website', 'Not wanted: Blog']);
  assert.deepEqual(E.parseShare('#' + f), ['Which pages?']); assert.deepEqual(E.parseShareBrief('#' + f), ['Deliverable: Website', 'Not wanted: Blog']);
});
test('link: the summary is limited to 14 lines of 140 characters, with no line breaks', () => {
  const b = E.parseShareBrief(E.shareFragment([], Array.from({ length: 30 }, (_, i) => 'Line ' + i + '\nwith break ' + 'x'.repeat(300))));
  assert.equal(b.length, 14); assert.ok(b.every((l) => l.length <= 140 && !/\n/.test(l)));
});
test('link: damaged or wrong-typed summaries give nothing, never an error', () => {
  for (const f of ['b=%7Bnot-json', 'b=%5B1%2C2%5D', 'b=%5B%22ok%22%2C%22%22%5D', 'b=%E0%A4%A']) assert.deepEqual(E.parseShareBrief(f), []);
});
test('link: Hindi questions and summary survive the round trip', () => {
  const f = E.shareFragment(['कितने पेज चाहिए?'], ['बजट: 45 हज़ार']);
  assert.deepEqual(E.parseShare(f), ['कितने पेज चाहिए?']); assert.deepEqual(E.parseShareBrief(f), ['बजट: 45 हज़ार']);
});
test('link: briefDigest lists Confirmed points only, with exclusions marked', () => {
  const st = run('We need a website. No blog please. Maybe a gallery. Budget is Rs 20,000.');
  const d = E.briefDigest(st);
  assert.ok(d.some((l) => /Website/.test(l)) && d.some((l) => /Not wanted: Blog/.test(l)) && d.some((l) => /Budget/.test(l)));
  assert.ok(!d.some((l) => /gallery/i.test(l)));
});
test('link: briefDigest does not repeat the field name when the value already starts with it', () => {
  const d = E.briefDigest(run('The budget is Rs 20,000.'));
  assert.ok(d.some((l) => /^budget is rs 20,000$/i.test(l))); assert.ok(!d.some((l) => /^budget: budget/i.test(l)));
});
test('link: briefDigest is capped at 14 lines', () => {
  const many = run('We need a website with a blog, a gallery, a map, search, login, newsletter, menu, SEO, testimonials, payment, catalogue, cart, booking, admin panel, live chat.');
  assert.ok(E.briefDigest(many).length <= 14);
});

/* approval words, as the Seal and the Reply Loop read them */
const asked = ['Which pages do you need?', 'What is the deadline?'];
test('approval: a yes is one clean sentence the Approval Seal accepts', () => {
  const t = E.formatAnswers(asked, ['Home and contact', ''], { decision: 'yes', name: 'Anita Rao' });
  assert.ok(t.startsWith('1. Home and contact')); assert.ok(/APPROVAL: I approve this draft brief\./.test(t)); assert.ok(/Name: Anita Rao/.test(t));
  assert.equal(S.checkApproval(t).ok, true);
});
test('approval: "I want changes first" is NOT sealable', () => {
  const t = E.formatApproval({ decision: 'changes', note: 'Make it 6 pages.' });
  assert.equal(S.checkApproval(t).ok, false); assert.ok(/Not approved yet/.test(t)); assert.ok(/Changes: Make it 6 pages\./.test(t));
});
test('approval: "Not ready yet" is NOT sealable', () => {
  assert.equal(S.checkApproval(E.formatApproval({ decision: 'wait' })).ok, false);
});
test('approval: a yes with a holding note is not sealed by accident', () => {
  assert.equal(S.checkApproval(E.formatApproval({ decision: 'yes', note: 'but wait for my partner' })).ok, false);
});
test('approval: no decision adds nothing, and answers alone look as before', () => {
  assert.equal(E.formatApproval({ decision: '' }), ''); assert.equal(E.formatApproval(null), '');
  assert.equal(E.formatAnswers(asked, ['A', 'B']), '1. A\n2. B'); assert.equal(E.formatAnswers(asked, ['A', 'B'], { decision: '' }), '1. A\n2. B');
});
test('approval: a decision without any answer is still a reply', () => {
  assert.ok(E.formatAnswers(asked, ['', ''], { decision: 'yes' }).startsWith('APPROVAL:'));
});
test('approval: names and notes are one line each, cut to their limits', () => {
  const t = E.formatApproval({ decision: 'yes', name: 'A\nB' + 'x'.repeat(200), note: 'n\r\no' + 'y'.repeat(900) });
  assert.equal(t.split('\n').length, 3); assert.ok(t.split('\n')[1].length <= 66); assert.ok(t.split('\n')[2].length <= 507);
});
test('approval: the Reply Loop applies the numbered answers and creates no claims from the approval lines', () => {
  const st = run('We need a website for a florist.');
  const q = E.questions(st).slice(0, 2); st.sent = q.map((c) => c.id);
  const reply = E.formatAnswers(q.map((c) => c.question), ['Home, Shop and Contact', ''], { decision: 'yes', name: 'Anita' });
  E.applyReply(st, reply); locked(st);
  assert.ok(!st.claims.some((c) => !c.dropped && c.origin === 'tool' && c.source === 1 && /approve|APPROVAL|Anita/i.test(c.quote) && c.category !== 'Approval'));
  assert.equal(S.checkApproval(st.sources[1]).ok, true);
});
test('approval: change requests written by the client reach the Reply Loop as ordinary request text', () => {
  const st = run('We need a website for a florist.');
  E.applyReply(st, E.formatAnswers([], [], { decision: 'changes', note: 'Please add a gallery and a map.' }));
  const f = st.claims.filter((c) => c.source === 1 && !c.dropped).map((c) => c.key);
  assert.ok(f.includes('Photo gallery') && f.includes('Map'));
});

/* ---------------- Part B: client.html and security ---------------- */
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('client.html: CSP keeps connect-src none, no AI code, no inline script or style', () => {
  const h = read('client.html');
  assert.ok(/connect-src 'none'/.test(h)); assert.ok(!/api\.groq|ai\.js|<script(?![^>]*\bsrc=)/i.test(h)); assert.ok(!/\sstyle=|<style/i.test(h));
  assert.deepEqual([...h.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ['engine.js', 'seal.js', 'client.js']);
});
test('client.html: the optional approval section and its four choices exist', () => {
  const h = read('client.html');
  for (const id of ['approvecard', 'briefcard', 'brieflist', 'apname', 'apnote', 'progress']) assert.ok(new RegExp('id="' + id + '"').test(h), id);
  assert.deepEqual([...h.matchAll(/name="decision" value="([^"]*)"/g)].map((m) => m[1]), ['yes', 'changes', 'wait', '']);
  assert.ok(/name="decision" value="" checked/.test(h));
});
test('client.html: phone-friendly meta and a form that never needs a network', () => {
  const h = read('client.html'); assert.ok(/name="viewport" content="width=device-width, initial-scale=1"/.test(h)); assert.ok(!/<form|action=|fetch|XMLHttpRequest/.test(h));
});
test('index.html: AI stays opt-in and connect-src is only api.groq.com', () => {
  assert.ok(/connect-src https:\/\/api\.groq\.com;/.test(read('index.html'))); assert.ok(!/connect-src[^;]*\*/.test(read('index.html')));
});
test('no source file writes HTML: zero innerHTML, outerHTML, insertAdjacentHTML or document.write', () => {
  for (const f of ['engine.js', 'app.js', 'client.js', 'seal.js', 'ai.js', 'bench.js', 'client.html', 'index.html']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read(f)), f);
});
test('client.js and engine.js use no network API', () => {
  for (const f of ['client.js', 'engine.js']) assert.ok(!/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/.test(read(f)), f);
});
test('client.js inserts text only with textContent, .value or append', () => {
  const j = read('client.js'); assert.ok(/textContent/.test(j)); assert.ok(!/\.html\s*=|setAttribute\(\s*['"]on/i.test(j));
});
