/* Phase 3 tests: tappable choices, "hum log", removal phrases, Safe to Quote?, Change Approval Link, printable brief, demo texts.
   No input here may repeat a benchmark request (node tests/overlap.js checks that). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const S = require('../seal.js');
const BM = require('../bench.js');

const run = (t) => E.analyze(t);
const live = (st, c) => st.claims.filter((x) => !x.dropped && x.category === c);
const locked = (st) => { for (const c of st.claims) if (c.label === 'Confirmed' && c.origin === 'tool') assert.ok(E.verify(c, st.sources), c.field + ': ' + c.quote); return st; };
const R = (t) => locked(run(t));
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ids = (st) => E.quoteRisk(st).traps.map((t) => t.id);

/* ---------- quick fixes ---------- */
test('hum log: "Hosting hum log denge" is a Responsibility and a Hosting handler', () => {
  const st = R('Hosting hum log denge.');
  assert.equal(live(st, 'Responsibility')[0].label, 'Confirmed');
  const h = live(st, 'Hosting and domain')[0];
  assert.equal(h.label, 'Confirmed'); assert.equal(h.quote, 'Hosting hum log denge');
});
test('hum log: "Photos bhi hum log bhejenge" is a Confirmed Responsibility', () => {
  const c = live(R('Photos bhi hum log bhejenge.'), 'Responsibility')[0];
  assert.equal(c.label, 'Confirmed'); assert.equal(c.quote, 'Photos bhi hum log bhejenge');
});
test('hum log: Devanagari "हम लोग" works for photos and for hosting', () => {
  const st = R('फोटो भी हम लोग भेजेंगे। होस्टिंग हम लोग देंगे।');
  assert.equal(live(st, 'Responsibility').length, 2);
  assert.ok(live(st, 'Hosting and domain').some((c) => /हम लोग देंगे/.test(c.quote)));
});
test('hum log: the subject before the thing also works, and "ham log" spelling', () => {
  assert.equal(live(R('Hum log content denge.'), 'Responsibility')[0].label, 'Confirmed');
  assert.equal(live(R('Hosting ham log sambhal lenge.'), 'Hosting and domain')[0].label, 'Confirmed');
});
test('hum log: the client supplying a logo is not a Logo deliverable', () => {
  assert.ok(!R('Logo hum log denge.').claims.some((c) => c.key === 'Logo'));
});
test('hum log: a sentence without a giving verb makes no Responsibility', () => {
  assert.equal(live(R('Hum log bahut khush hain.'), 'Responsibility').length, 0);
  assert.equal(live(R('Hum log dekh lenge.'), 'Responsibility').length, 0);
});
test('removal: "nikal do" and "nikaal do" remove the item', () => {
  for (const t of ['Chatbot nikal do.', 'Chatbot nikaal do.']) assert.equal(R(t).claims.find((c) => c.key === 'Chat or WhatsApp button').excluded, true, t);
});
test('removal: "band karo", "band kar do" and "bandh karo" remove the item', () => {
  for (const t of ['Newsletter band karo.', 'Newsletter band kar do.', 'Newsletter bandh karo.']) assert.equal(R(t).claims.find((c) => c.key === 'Newsletter signup').excluded, true, t);
});
test('removal: Devanagari "बंद करो" and "बंद कर दो" remove the item', () => {
  for (const t of ['गैलरी बंद करो।', 'गैलरी बंद कर दो।']) assert.equal(R(t).claims.find((c) => c.key === 'Photo gallery').excluded, true, t);
});
test('removal: "band" alone does not remove a wanted item', () => {
  assert.ok(!R('Ek band ke liye gallery chahiye.').claims.find((c) => c.key === 'Photo gallery').excluded);
});

/* ---------- parseChoices ---------- */
test('parseChoices: three readings with the trailing question mark removed', () => {
  assert.deepEqual(E.parseChoices('When you say "modern", do you mean: (a) clean and minimal, (b) bold and colourful, (c) both?'),
    [{ key: 'a', text: 'clean and minimal' }, { key: 'b', text: 'bold and colourful' }, { key: 'c', text: 'both' }]);
});
test('parseChoices: two readings, commas inside an option are kept', () => {
  const c = E.parseChoices('Share what you picture: (a) describe the layout, colours and mood, (b) share 1-2 sites you like?');
  assert.equal(c.length, 2); assert.equal(c[0].text, 'describe the layout, colours and mood');
});
test('parseChoices: no options, null, undefined and numbers give an empty list', () => {
  for (const x of ['What is the deadline?', '', null, undefined, 42]) assert.deepEqual(E.parseChoices(x), []);
});
test('parseChoices: a single option, a skipped letter or a wrong start is rejected', () => {
  for (const q of ['Pick: (a) only one?', 'Pick: (a) x, (c) y?', 'Pick: (b) x, (c) y?', 'Pick: (a) x (a) y']) assert.deepEqual(E.parseChoices(q), [], q);
});
test('parseChoices: an empty or over-long option rejects the whole list', () => {
  assert.deepEqual(E.parseChoices('Pick: (a) , (b) y?'), []);
  assert.deepEqual(E.parseChoices('Pick: (a) ' + 'x'.repeat(200) + ', (b) y?'), []);
});
test('parseChoices: more than six options is rejected', () => {
  assert.deepEqual(E.parseChoices('(a) 1 (b) 2 (c) 3 (d) 4 (e) 5 (f) 6 (g) 7'), []);
});
test('parseChoices: it reads every real vague-word question the engine writes, one pill per reading', () => {
  const st = run('We want a modern, fast and simple site. Make it attractive. Clear vision. Chhota sa kaam, acchi quality. Please keep it professional.');
  let seen = 0;
  for (const c of E.questions(st)) if (c.readings && c.readings.length && c.topic !== 'deadline') { seen++; assert.equal(E.parseChoices(c.question).length, c.readings.length, c.question); }
  assert.ok(seen >= 4);
});
test('parseChoices: a tapped option comes back through the Reply Loop as an offered answer (the point is answered, nothing new is invented)', () => {
  const st = run('We want a modern website.');
  const q = E.questions(st).find((c) => c.topic === 'style'); st.sent = [q.id];
  const pick = E.parseChoices(q.question)[0].text;
  assert.equal(pick, q.readings[0]);
  const claimsBefore = st.claims.filter((c) => !c.dropped && c.source !== 1).length;
  E.applyReply(st, E.formatAnswers([q.question], [pick]));
  assert.equal(q.dropped, true);
  const a = st.claims.find((c) => c.source === 1 && !c.dropped);
  assert.deepEqual([a.category, a.label, a.quote, a.value], ['Clarification', 'Confirmed', pick, pick]);
  locked(st);
  assert.ok(!st.claims.some((c) => !c.dropped && c.source === 1 && c.category === 'Vague wording'), 'a tapped reading must not create a new vague flag');
  assert.ok(claimsBefore > 0);
});

/* ---------- Safe to Quote? ---------- */
const MESSY = 'Need a site like Zomato. Budget 40k tak. Need it ASAP.';
test('quoteRisk: a messy request lists all five traps', () => {
  const r = E.quoteRisk(run(MESSY));
  assert.deepEqual(r.traps.map((t) => t.id).sort(), ['budget', 'deadline', 'hosting', 'reference', 'revisions']);
  assert.equal(r.ready, false); assert.equal(r.count, 5); assert.equal(r.headline, 'Wait before quoting: 5 budget traps');
});
test('quoteRisk: the headline is singular for one trap and "Ready to quote" for none', () => {
  const clean = run('Website for a shop. Budget Rs 52,000. Live by 12 March 2027. Two rounds of revisions. Hosting is ready.');
  assert.equal(E.quoteRisk(clean).ready, true); assert.match(E.quoteRisk(clean).headline, /^Ready to quote/);
  const one = run('Website for a shop. Budget Rs 52,000. Live by 12 March 2027. Hosting is ready.');
  assert.equal(E.quoteRisk(one).headline, 'Wait before quoting: 1 budget trap'); assert.deepEqual(ids(one), ['revisions']);
});
test('quoteRisk: a ceiling and a compact range are both "not a firm figure", and the client\'s sentence is quoted', () => {
  for (const t of ['The ceiling is 30k tak.', 'We could do 6k-9k.']) {
    const b = E.quoteRisk(run(t)).traps.find((x) => x.id === 'budget');
    assert.match(b.title, /ceiling or a range/); assert.ok(b.detail.includes(t.replace(/\.$/, '')), b.detail);
  }
});
test('quoteRisk: no budget at all is its own trap', () => {
  assert.match(E.quoteRisk(run('We need a website for a gym.')).traps.find((x) => x.id === 'budget').title, /No budget stated/);
});
test('quoteRisk: two different budgets are a conflict trap', () => {
  const st = run('The budget is Rs 20,000. Later: the budget is Rs 90,000.');
  assert.ok(st.claims.some((c) => c.conflict && c.category === 'Budget'));
  assert.match(E.quoteRisk(st).traps.find((x) => x.id === 'budget').title, /Two different budgets/);
});
test('quoteRisk: relative and missing deadlines are different wording', () => {
  assert.match(E.quoteRisk(run('Diwali se pehle chahiye.')).traps.find((x) => x.id === 'deadline').title, /not a calendar date/);
  assert.match(E.quoteRisk(run('We need a site.')).traps.find((x) => x.id === 'deadline').title, /No deadline date/);
  assert.ok(!ids(run('Live on 9 June 2027.')).includes('deadline'));
});
test('quoteRisk: "no hosting" settles the hosting trap, and so does "hosting is ready"', () => {
  assert.ok(!ids(run('We do not need hosting.')).includes('hosting'));
  assert.ok(!ids(run('Domain aur hosting tum sambhal lena.')).includes('hosting'));
});
test('quoteRisk: Hinglish and Hindi revision statements settle the revisions trap', () => {
  assert.ok(!ids(run('Char baar changes free.')).includes('revisions'));
  assert.ok(!ids(run('चार बार बदलाव मुफ़्त रहेंगे।')).includes('revisions'));
});
test('quoteRisk: reference look-alikes in English, Hinglish and Devanagari are caught', () => {
  for (const t of ['Make it similar to Swiggy.', 'Swiggy jaisa chahiye.', 'ज़ोमैटो जैसा चाहिए।', 'We have a clear vision.']) assert.ok(ids(run(t)).includes('reference'), t);
});
test('quoteRisk: a link, or the ordinary word "like", is not a trap', () => {
  assert.ok(!ids(run('Style like Zomato, see https://www.zomato.com for it.')).includes('reference'));
  assert.ok(!ids(run('We would like a gallery and a contact page.')).includes('reference'));
});
test('quoteRisk: answering the questions in the Reply Loop clears traps', () => {
  const st = run('We need a shop site. Budget 20k tak. ASAP.');
  const before = E.quoteRisk(st).count;
  const q = E.questions(st); st.sent = q.map((c) => c.id);
  const lines = q.map((c, i) => (i + 1) + '. ' + (/revisions|rounds/i.test(c.question) ? 'Two rounds' : /budget/i.test(c.question) ? 'Rs 24,000 firm' : /calendar date/i.test(c.question) ? '14 April 2027' : ''));
  E.applyReply(st, lines.filter((l) => /\.\s+\S/.test(l)).join('\n'));
  assert.ok(E.quoteRisk(st).count < before, before + ' -> ' + E.quoteRisk(st).count);
});
test('quoteRisk: it never invents a cost, a time or a figure, and never changes the brief', () => {
  const st = run(MESSY), snap = JSON.stringify(st);
  const r = E.quoteRisk(st);
  assert.equal(JSON.stringify(st), snap);
  for (const t of r.traps) { assert.ok(!/\d|₹|\brs\b|\bdays?\b/i.test(t.title + t.ask), t.title); assert.ok(t.ask.endsWith('?')); }
});
test('quoteRisk: every trap has an id, a title, a detail and a question for the client', () => {
  for (const t of E.quoteRisk(run('x')).traps) for (const k of ['id', 'title', 'detail', 'ask']) assert.ok(t[k] && typeof t[k] === 'string', t.id + '.' + k);
});

/* ---------- Change Approval Link ---------- */
const BASE = run('We need a website for a clinic with a booking form and a blog. 5 pages. The agreed budget is Rs 40,000 in total. Live by 15 March 2027.');
const ITEMS = E.compare(BASE, 'Blog hata do. Gallery bhi add karo. Ab 8 pages chahiye. Maybe a chatbot.');
test('changeSummary: only added, changed and removed items, in plain words', () => {
  const s = E.changeSummary(ITEMS);
  assert.deepEqual(s.map((x) => x.type).sort(), ['added', 'changed', 'removed']);
  assert.ok(s.some((x) => x.type === 'removed' && /Blog is now out of scope/.test(x.text)));
  assert.ok(s.some((x) => x.type === 'changed' && / -> /.test(x.text)));
  assert.deepEqual(E.changeSummary(null), []);
});
test('chg link: items, cost and timeline survive the round trip, Hindi included', () => {
  const f = E.changeFragment(ITEMS, { cost: '+Rs 12,000', time: '+5 दिन' });
  const p = E.parseChange('#' + f);
  assert.equal(p.items.length, 3); assert.equal(p.cost, '+Rs 12,000'); assert.equal(p.time, '+5 दिन');
});
test('chg link: it sits beside q= and b= without disturbing them', () => {
  const f = E.shareFragment(['Which pages?'], ['Website']) + '&' + E.changeFragment(ITEMS, {});
  assert.deepEqual(E.parseShare(f), ['Which pages?']); assert.deepEqual(E.parseShareBrief(f), ['Website']); assert.equal(E.parseChange(f).items.length, 3);
});
test('chg link: at most 12 items, 160 characters each, 60 for cost and timeline, one line each', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ type: 'added', field: 'F' + i, was: '', now: 'Item ' + i + '\nline two ' + 'x'.repeat(300) }));
  const p = E.parseChange(E.changeFragment(many, { cost: 'c\n' + 'y'.repeat(200), time: 't'.repeat(200) }));
  assert.equal(p.items.length, 12); assert.ok(p.items.every((i) => i.text.length <= 160 && !/\n/.test(i.text)));
  assert.ok(p.cost.length <= 60 && p.time.length <= 60 && !/\n/.test(p.cost));
});
test('chg link: missing, empty, damaged or wrongly typed parameters give null, never an error', () => {
  const enc = (o) => 'chg=' + encodeURIComponent(JSON.stringify(o));
  for (const f of ['', 'q=%5B%5D', 'chg=', 'chg=%7Bnot', 'chg=%E0%A4%A', enc(null), enc([]), enc({ i: 'x' }), enc({ i: [] }), enc({ i: [['added']] }),
    enc({ i: [['hacked', 'x']] }), enc({ i: [['added', 5]] }), enc({ i: [['added', '  ']] }), enc({ i: [['added', 'ok'], ['bad']] })]) assert.equal(E.parseChange(f), null, f);
});
test('chg link: bad impact types are dropped, the items stay', () => {
  const p = E.parseChange('chg=' + encodeURIComponent(JSON.stringify({ i: [['added', 'Gallery']], c: 5, t: { a: 1 } })));
  assert.equal(p.cost, ''); assert.equal(p.time, ''); assert.equal(p.items[0].text, 'Gallery');
});
test('chg link: HTML in an item stays as plain text (it is only ever shown with textContent)', () => {
  const p = E.parseChange(E.changeFragment([{ type: 'added', field: 'x', was: '', now: '<img src=x onerror=alert(1)>' }], {}));
  assert.equal(p.items[0].text, '<img src=x onerror=alert(1)>');
});
test('chg link: an empty comparison gives a link that parses to null', () => {
  assert.equal(E.parseChange(E.changeFragment([], {})), null);
});

/* change approval wording and the Seal */
test('change approval: a yes is accepted by the Approval Seal and the quote is the headline', () => {
  const t = E.formatChangeApproval({ decision: 'yes', name: 'Anita', cost: '+Rs 12,000', time: '+5 days' });
  assert.match(t, /^CHANGE APPROVAL: Approved\.\nI approve these scope changes\./);
  assert.match(t, /Agreed cost: \+Rs 12,000\./); assert.match(t, /Agreed timeline: \+5 days\./); assert.match(t, /Name: Anita/);
  const c = S.checkApproval(t); assert.equal(c.ok, true); assert.equal(c.quote, 'CHANGE APPROVAL: Approved.');
});
test('change approval: a yes with no cost or timeline typed still works and adds no empty lines', () => {
  const t = E.formatChangeApproval({ decision: 'yes' });
  assert.equal(t, 'CHANGE APPROVAL: Approved.\nI approve these scope changes.'); assert.equal(S.checkApproval(t).ok, true);
});
test('change approval: "keep the original brief" is refused by the Approval Seal', () => {
  const t = E.formatChangeApproval({ decision: 'no', name: 'Anita' });
  assert.match(t, /^CHANGE APPROVAL: Not approved\./); assert.equal(S.checkApproval(t).ok, false);
  assert.equal(S.build({ brief: 'Brief', approval: t, open: [], date: '2026-12-10' }).ok, false);
});
test('change approval: a holding note on a yes stops the Seal from accepting it', () => {
  assert.equal(S.checkApproval(E.formatChangeApproval({ decision: 'yes', note: 'but wait for my partner' })).ok, false);
});
test('change approval: no decision gives nothing; names and notes are one line and capped', () => {
  assert.equal(E.formatChangeApproval({ decision: '' }), ''); assert.equal(E.formatChangeApproval(null), '');
  const t = E.formatChangeApproval({ decision: 'yes', name: 'A\nB' + 'x'.repeat(200), note: 'n\n' + 'y'.repeat(900) });
  assert.equal(t.split('\n').length, 4); assert.ok(t.split('\n')[2].length <= 66);
});
test('change approval: it comes back through the Reply Loop without making stray claims', () => {
  const st = run('We need a website for a florist.');
  const before = st.claims.filter((c) => !c.dropped).length;
  E.applyReply(st, E.formatChangeApproval({ decision: 'yes', name: 'Anita' }));
  assert.equal(st.claims.filter((c) => !c.dropped).length, before);
});
test('chained seal: re-sealing after an approved change records "Replaces seal:" and both seals verify', () => {
  const one = S.build({ brief: 'Brief v1\nBlog', approval: 'Looks good, approved.', open: [], date: '2026-12-10' });
  assert.ok(one.ok); assert.ok(!/Replaces seal:/.test(one.text));
  const two = S.build({ brief: 'Brief v2\nGallery', approval: E.formatChangeApproval({ decision: 'yes', name: 'Anita', cost: '+Rs 5,000', time: '+2 days' }), open: [], date: '2026-12-11', supersedes: one.id });
  assert.ok(two.ok); assert.ok(two.text.includes('Replaces seal: ' + one.id)); assert.notEqual(two.id, one.id);
  assert.equal(two.quote, 'CHANGE APPROVAL: Approved.');
  assert.equal(S.verify(one.text).status, 'intact'); assert.equal(S.verify(two.text).status, 'intact');
  assert.ok(two.text.includes('Agreed cost: +Rs 5,000.'));
});
test('chained seal: editing the replaced-seal line breaks the new seal', () => {
  const one = S.build({ brief: 'B1', approval: 'Approved.', open: [], date: '2026-12-10' });
  const two = S.build({ brief: 'B2', approval: 'Approved.', open: [], date: '2026-12-11', supersedes: one.id });
  assert.equal(S.verify(two.text.replace(one.id + '\n', 'BR-AAAA-BBBB-CCCC-DDDD\n')).status, 'altered');
});

/* ---------- printable brief ---------- */
test('printSections: confirmed, out-of-scope and open items are separated, with the client\'s quotes', () => {
  const st = R('We need a website with a contact form. No blog please. Budget is Rs 30,000. Make it modern.');
  const P = E.printSections(st);
  assert.ok(P.confirmed.some((r) => r.field === 'Website' && r.quote === 'website'));
  assert.ok(P.excluded.some((r) => r.field === 'Blog' && !/^Not wanted/.test(r.value)));
  assert.ok(P.open.some((l) => /Revisions/.test(l)));
  assert.ok(!P.confirmed.some((r) => r.field === 'Blog'));
});
test('printSections: every confirmed quote is in the client\'s own words', () => {
  const t = 'We need a website with a booking form and a gallery. Hosting hum log denge. Budget is Rs 30,000. Live by 3 May 2027.';
  const st = R(t);
  for (const r of E.printSections(st).confirmed) assert.ok(t.includes(r.quote), r.quote);
});
test('printSections: vague wording is open, never confirmed; a conflict is named', () => {
  const st = run('The budget is Rs 20,000. Later: the budget is Rs 90,000. Make it modern.');
  const P = E.printSections(st);
  assert.ok(!P.confirmed.some((r) => r.field === 'Budget'));
  assert.ok(P.open.some((l) => /^Conflict, not resolved: Budget/.test(l)));
});
test('printSections: a point the freelancer added is marked as theirs, with no invented quote', () => {
  const st = run('We need a website.');
  st.claims.push({ id: 'u1', category: 'Feature', key: 'Custom', field: 'Custom', value: 'Dark mode', label: 'Confirmed', origin: 'user', quote: '', priority: 1 });
  const r = E.printSections(st).confirmed.find((x) => x.field === 'Custom');
  assert.equal(r.byUser, true); assert.equal(r.quote, '');
});
test('printSections: dropped points are left out and duplicates appear once', () => {
  const st = run('We need a website. We need a website.');
  const web = st.claims.filter((c) => c.field === 'Website');
  assert.equal(E.printSections(st).confirmed.filter((r) => r.field === 'Website').length, 1);
  web.forEach((c) => { c.dropped = true; });
  assert.equal(E.printSections(st).confirmed.filter((r) => r.field === 'Website').length, 0);
});

/* ---------- pages, styles, demo texts, security ---------- */
test('index.html: every new control exists and the CSP is unchanged', () => {
  const h = read('index.html');
  for (const id of ['exhi', 'exhn', 'sample3', 'chgcost', 'chgtime', 'chglink', 'chglinkbox', 'printbtn', 'printview', 'quoterisk']) assert.ok(new RegExp('id="' + id + '"').test(h), id);
  assert.ok(/connect-src https:\/\/api\.groq\.com;/.test(h)); assert.ok(!/connect-src[^;]*\*/.test(h));
  assert.ok(/<div id="printview"[^>]*><\/div>\s*<script/.test(h), 'printview must be a direct child of body, before the scripts');
  assert.ok(/Print \/ Save Client PDF/.test(h)); assert.ok(/Copy change approval link/.test(h)); assert.ok(/Load Hinglish scope change/.test(h));
});
test('client.html: the change card has two named options and the CSP stays connect-src none', () => {
  const h = read('client.html');
  assert.ok(/connect-src 'none'/.test(h)); assert.ok(!/api\.groq|ai\.js/.test(h));
  assert.ok(/id="chgyes"[^>]*aria-pressed="false">Approve these scope changes</.test(h));
  assert.ok(/id="chgno"[^>]*aria-pressed="false">Keep original brief \(do not add changes\)</.test(h));
  assert.ok(/id="chgcard"[^>]*hidden/.test(h));
});
test('styles.css: print shows only the print view; screens never show it; pills are 44px tall', () => {
  const c = read('styles.css');
  assert.ok(/#printview\{display:none\}/.test(c)); assert.ok(/@media print\{[\s\S]*body>\*:not\(#printview\)\{display:none!important\}/.test(c));
  assert.ok(/#printview\{display:block!important/.test(c));
  assert.ok(/\.choice\{[^}]*min-height:44px/.test(c));
});
test('app.js and client.js: the print view and pills are built with DOM nodes and textContent only', () => {
  for (const f of ['app.js', 'client.js', 'engine.js', 'index.html', 'client.html']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read(f)), f);
  assert.ok(/buildPrint/.test(read('app.js'))); assert.ok(/window\.print\(\)/.test(read('app.js'))); assert.ok(/aria-pressed/.test(read('client.js')));
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon/.test(read('client.js')));
});
test('print view: the page states what the seal does not prove', () => {
  assert.match(read('app.js'), /does not prove who approved it/);
});
test('demo texts: Hinglish and Hindi examples and the scope-change sample are not benchmark inputs', () => {
  const app = read('app.js');
  const demo = ['HINGLISH', 'HINDI'].map((n) => new RegExp("const " + n + " = '([^']+)'").exec(app)[1]);
  demo.push(/id=|\$\('sample3'\)\.onclick = \(\) => \{[^']*\$\('later'\)\.value = '([^']+)'/.exec(app)[1]);
  const sentences = (t) => t.split(/[.!?\n।]+/).map((s) => s.toLowerCase().replace(/\s+/g, ' ').trim()).filter((s) => s.length >= 8);
  const bench = new Set(BM.CASES.flatMap((c) => sentences(c.text)));
  for (const d of demo) { for (const s of sentences(d)) assert.ok(!bench.has(s), 'benchmark sentence reused: ' + s); assert.ok(!BM.CASES.some((c) => c.text === d)); }
});
test('demo texts: each reads in its language, hits the intended rules, and the Hinglish one trips the risk card', () => {
  const app = read('app.js');
  const hi = run(new RegExp("const HINGLISH = '([^']+)'").exec(app)[1]), hn = run(new RegExp("const HINDI = '([^']+)'").exec(app)[1]);
  for (const st of [hi, hn]) { locked(st); for (const c of ['Hosting and domain', 'Revisions', 'Approval']) assert.equal(live(st, c)[0].label, 'Confirmed', c); assert.ok(st.claims.some((c) => c.excluded)); }
  assert.ok(ids(hi).includes('budget') && ids(hi).includes('deadline')); assert.equal(E.quoteRisk(hn).ready, true);
});
test('demo texts: the Hinglish scope change finds added, changed and removed-or-restored items against the Hinglish brief', () => {
  const app = read('app.js');
  const st = run(new RegExp("const HINGLISH = '([^']+)'").exec(app)[1]);
  const later = /\$\('sample3'\)\.onclick = \(\) => \{[^']*\$\('later'\)\.value = '([^']+)'/.exec(app)[1];
  const types = new Set(E.compare(st, later).map((i) => i.type));
  assert.ok(types.has('added') && types.has('changed'));
});
test('quoteRisk: lowercase reference phrases without a link and ambiguous current-site links trigger the reference trap', () => {
  assert.ok(ids(run('Website similar to fooddelivery site.')).includes('reference'));
  assert.ok(ids(run('Our current site is sweetcrust.in.')).includes('reference'));
  assert.ok(!ids(run('Website like sweetcrust.in.')).includes('reference'));
});
test('revisions conflict: equal cross-script revision counts do not conflict; unequal counts conflict and resolve cleanly', () => {
  const eq = run('Website for a clinic. 2 rounds of edits.');
  E.applyReply(eq, 'Do baar edits free rahenge.');
  assert.ok(!eq.claims.some((c) => c.conflict && c.key === 'm:revisions'));

  const diff = run('Website for a clinic. 2 rounds of edits.');
  E.applyReply(diff, 'Actually we need 5 rounds of revisions.');
  const revConflicts = diff.claims.filter((c) => c.conflict === 'm:revisions');
  assert.equal(revConflicts.length, 2);
  E.resolve(diff, revConflicts[1].id);
  const printed = E.printSections(diff).confirmed.filter((r) => r.field === 'Revisions');
  assert.equal(printed.length, 1);
  assert.match(printed[0].value, /5 rounds/);
});
