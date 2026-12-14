/* Thread-Aware Speaker Lock for later messages: compare() (Scope Change Guard, step 7) and applyReply() (Reply Loop, step 4).
   A "Me:" line in a pasted chat is the freelancer's own suggestion. It must never become client scope. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const BASE = 'We run a pottery studio and need a small website with a shop page. Budget is Rs 25,000. Delivery in 4 weeks.';
const THREAD = '[11/12/2026, 9:05 PM] Me: Should we also add a gallery or make it 8 pages?\n[11/12/2026, 9:07 PM] Ravi: Add a blog only.';
const fresh = () => E.analyze(BASE);
const byType = (items, t) => items.filter((i) => i.type === t);

test('compare: a "Me:" suggestion is open, never added or changed', () => {
  const items = E.compare(fresh(), THREAD);
  const gallery = items.find((i) => /gallery/i.test(i.field));
  const pages = items.find((i) => /pages/i.test(i.field));
  assert.equal(gallery.type, 'open');
  assert.equal(pages.type, 'open');
  assert.equal(gallery.selfProposed, true);
  assert.match(gallery.now, /^Proposed by you in chat, not confirmed by the client/);
  assert.match(pages.now, /8 pages/);
  assert.equal(gallery.cost, '');
  assert.equal(gallery.time, '');
});

test('compare: the client line in the same thread is still added', () => {
  const items = E.compare(fresh(), THREAD);
  const added = byType(items, 'added');
  assert.equal(added.length, 1);
  assert.equal(added[0].field, 'Blog');
  assert.equal(added[0].quote, 'blog');
  assert.ok(added[0].cost && added[0].time, 'added items still carry Cost and Timeline prompts');
});

test('compare: nothing from a "Me:" line reaches the Change Note Added/Changed section or the approval link', () => {
  const items = E.compare(fresh(), THREAD);
  const note = E.changeNote(items);
  const addedPart = note.split('Not settled yet')[0];
  assert.match(addedPart, /Added\n- Blog/);
  assert.doesNotMatch(addedPart, /gallery|8 pages/i);
  assert.match(note, /Not settled yet, please answer\n- Proposed by you in chat, not confirmed by the client/);
  const summary = E.changeSummary(items);
  assert.deepEqual(summary, [{ type: 'added', text: 'Blog' }]);
  const frag = decodeURIComponent(E.changeFragment(items, { cost: '', time: '' }));
  assert.doesNotMatch(frag, /gallery|8 pages/i);
  assert.deepEqual(E.parseChange('#' + E.changeFragment(items, {})).items, [{ type: 'added', text: 'Blog' }]);
});

test('compare: a thread with only "Me:" suggestions gives no approval link items at all', () => {
  const only = '[12/12/2026, 10:00 AM] Me: Want me to add a photo gallery?\n[12/12/2026, 10:01 AM] Me: And a newsletter signup?\n[12/12/2026, 10:02 AM] Meera: Let me think.';
  const items = E.compare(fresh(), only);
  assert.ok(items.length >= 1);
  assert.ok(items.every((i) => i.type === 'open' || i.type === 'same'));
  assert.deepEqual(E.changeSummary(items), []);
});

test('compare: a "Me:" suggestion is open even when the brief already contains that point', () => {
  const st = E.analyze('Need a pottery site with a blog and a shop. Budget is Rs 25,000.');
  const items = E.compare(st, '[12/12/2026, 10:00 AM] Me: I can drop the blog if you like.\n[12/12/2026, 10:01 AM] Meera: Okay noted.');
  const blog = items.find((i) => i.field === 'Blog');
  assert.equal(blog.type, 'open');
  assert.notEqual(blog.type, 'removed');
  assert.deepEqual(E.changeSummary(items), []);
});

test('compare: when the client later writes the same point, only the client version is kept', () => {
  const msg = '[12/12/2026, 10:00 AM] Me: Shall I add a newsletter signup?\n[12/12/2026, 10:03 AM] Meera: Yes please add a newsletter signup.';
  const items = E.compare(fresh(), msg);
  const news = items.filter((i) => /newsletter/i.test(i.field));
  assert.equal(news.length, 1);
  assert.equal(news[0].type, 'added');
  assert.ok(!news[0].selfProposed);
});

test('compare: plain "Me:" lines without timestamps are locked too', () => {
  const msg = 'Me: Do you want a booking calendar as well?\nMeera: Only a contact form.';
  const items = E.compare(fresh(), msg);
  assert.ok(items.some((i) => i.type === 'open' && i.selfProposed));
  assert.ok(!byType(items, 'added').some((i) => /book/i.test(i.field)));
});

test('compare: other freelancer prefixes (You, Freelancer, Hum) default to self', () => {
  for (const who of ['You', 'Freelancer', 'Developer', 'Hum']) {
    const msg = '[12/12/2026, 10:00 AM] ' + who + ': Should I include an online payment option?\n[12/12/2026, 10:05 AM] Meera: Not now.';
    const items = E.compare(fresh(), msg);
    const pay = items.find((i) => /payment/i.test(i.field));
    assert.ok(pay, who + ' line was read');
    assert.equal(pay.type, 'open', who + ' is self');
  }
});

test('compare: state.thread.roles flips who is the client', () => {
  const st = fresh();
  st.thread = { isThread: true, speakers: ['Me', 'Ravi'], roles: { Me: 'client', Ravi: 'self' } };
  const items = E.compare(st, THREAD);
  const blog = items.find((i) => i.field === 'Blog');
  assert.equal(blog.type, 'open', 'Ravi was flipped to self');
  assert.equal(blog.selfProposed, true);
  assert.ok(!byType(items, 'open').some((i) => /gallery/.test(i.field) && i.selfProposed), 'Me was flipped to client');
});

test('compare: a thread of client speakers only is read as before', () => {
  const msg = '[12/12/2026, 10:00 AM] Meera: Please add a gallery.\n[12/12/2026, 10:01 AM] Kiran: Agree, add it.';
  const items = E.compare(fresh(), msg);
  const g = items.find((i) => i.field === 'Photo gallery');
  assert.equal(g.type, 'added');
  assert.ok(!g.selfProposed);
});

test('compare: ordinary messages are unchanged and carry no speaker data', () => {
  const items = E.compare(fresh(), 'Also add a newsletter signup. Budget is now Rs 30,000.');
  assert.deepEqual(items.map((i) => i.type).sort(), ['added', 'changed']);
  assert.ok(items.every((i) => !i.selfProposed));
  const changed = items.find((i) => i.type === 'changed');
  assert.match(changed.was, /25,000/);
  assert.match(changed.now, /30,000/);
});

test('compare: a single timestamped line is not a thread and reads like any message', () => {
  const items = E.compare(fresh(), '[12/12/2026, 10:00 AM] Meera: Also add a newsletter signup.');
  assert.equal(items.find((i) => /newsletter/i.test(i.field)).type, 'added');
});

test('compare: Me: text does not shift quote positions of client claims', () => {
  const st = fresh();
  const text = 'Me: Thinking of a gallery for you.\nMeera: Please add a newsletter signup.';
  const items = E.compare(st, text);
  const n = items.find((i) => i.field === 'Newsletter signup' || /newsletter/i.test(i.field));
  assert.equal(n.type, 'added');
  assert.equal(n.quote.toLowerCase(), n.quote.toLowerCase());
  assert.ok(text.includes(n.quote));
});

/* ---------------- Reply Loop ---------------- */

test('applyReply: "Me:" chat lines stay self-proposed and Unclear', () => {
  const st = fresh();
  const n = E.applyReply(st, THREAD);
  const mine = st.claims.filter((c) => c.source === 1 && c.speaker === 'Me');
  assert.ok(mine.length >= 2);
  for (const c of mine) {
    assert.equal(c.origin, 'self');
    assert.equal(c.label, 'Unclear');
    assert.equal(c.selfProposed, true);
    assert.notEqual(c.label, 'Confirmed');
    assert.match(c.question, /^We suggested "/);
  }
  const blog = st.claims.find((c) => c.source === 1 && c.field === 'Blog');
  assert.equal(blog.label, 'Confirmed');
  assert.equal(blog.origin, 'tool');
  assert.equal(blog.speaker, 'Ravi');
  assert.equal(n, mine.length + 1);
});

test('applyReply: Evidence Lock holds for every claim from a thread reply', () => {
  const st = fresh();
  E.applyReply(st, THREAD);
  for (const c of st.claims) {
    if (c.dropped || c.source !== 1) continue;
    assert.equal(st.sources[1].slice(c.start, c.end), c.quote, c.field + ' quote matches its position');
    if (c.label === 'Confirmed') assert.ok(E.verify(c, st.sources), c.field + ' verifies');
  }
  assert.ok(!st.claims.some((c) => c.origin === 'self' && c.label === 'Confirmed'));
});

test('applyReply: self suggestions become questions, not Confirmed brief lines', () => {
  const st = fresh();
  E.applyReply(st, THREAD);
  const qs = E.questions(st).map((c) => c.question);
  assert.ok(qs.some((q) => /^We suggested "gallery"/.test(q)));
  const brief = E.brief(st);
  assert.doesNotMatch(brief.split('\n').filter((l) => /^- /.test(l) && !/To be confirmed|Unclear|open/i.test(l)).join('\n'), /gallery/i);
});

test('applyReply: a self suggestion never removes a Missing placeholder', () => {
  const st = E.analyze('Need a website for a candle shop.');
  const gap = st.claims.find((c) => c.key === 'm:features' && c.label === 'Missing');
  assert.ok(gap, 'a missing-features placeholder exists');
  E.applyReply(st, '[12/12/2026, 10:00 AM] Me: How about a photo gallery?\n[12/12/2026, 10:02 AM] Meera: Let me check and tell you.');
  assert.equal(!!gap.dropped, false);
});

test('applyReply: a client line in the thread does settle the Missing placeholder', () => {
  const st = E.analyze('Need a website for a candle shop.');
  const gap = st.claims.find((c) => c.key === 'm:features' && c.label === 'Missing');
  E.applyReply(st, '[12/12/2026, 10:00 AM] Me: What features do you want?\n[12/12/2026, 10:02 AM] Meera: A blog and a contact form.');
  assert.equal(gap.dropped, true);
});

test('applyReply: numbered replies work exactly as before', () => {
  const st = E.analyze('We need a website for a yoga class. Budget is around Rs 20,000.');
  const q = E.questions(st);
  const budgetIdx = q.findIndex((c) => c.key === 'budget') + 1;
  assert.ok(budgetIdx > 0);
  E.applyReply(st, budgetIdx + '. Rs 22,000');
  const b = st.claims.find((c) => !c.dropped && c.key === 'budget' && c.label === 'Confirmed');
  assert.match(b.value, /22,000/);
  assert.equal(b.origin, 'tool');
  assert.ok(!b.selfProposed);
});

test('applyReply: a numbered line and a chat thread in one paste each keep their rules', () => {
  const st = E.analyze('We need a website for a yoga class. Budget is around Rs 20,000.');
  const q = E.questions(st);
  const budgetIdx = q.findIndex((c) => c.key === 'budget') + 1;
  const reply = budgetIdx + '. Rs 22,000\n[12/12/2026, 10:00 AM] Me: Maybe a class timetable page?\n[12/12/2026, 10:02 AM] Anita: No timetable needed.';
  E.applyReply(st, reply);
  assert.ok(st.claims.some((c) => !c.dropped && c.key === 'budget' && c.label === 'Confirmed' && /22,000/.test(c.value) && c.origin === 'tool'));
  assert.ok(st.claims.filter((c) => c.speaker === 'Me').every((c) => c.origin === 'self' && c.label === 'Unclear'));
});

test('applyReply: a non-chat reply is read like a request', () => {
  const st = fresh();
  E.applyReply(st, 'Also add a newsletter signup.');
  const c = st.claims.find((x) => /newsletter/i.test(x.field));
  assert.equal(c.label, 'Confirmed');
  assert.equal(c.origin, 'tool');
  assert.equal(c.speaker, undefined);
});

test('applyReply: roles saved in the review are respected', () => {
  const st = E.analyze('[11/12/2026, 8:00 PM] Me: Hi, what do you need?\n[11/12/2026, 8:01 PM] Zoya: A site for my bakery with a blog.');
  assert.equal(st.thread.roles.Me, 'self');
  E.applyReply(st, '[12/12/2026, 9:00 AM] Me: Want an order form too?\n[12/12/2026, 9:01 AM] Zoya: Not sure yet.');
  const order = st.claims.find((c) => c.source === 1 && /order/i.test(c.field));
  assert.equal(order.origin, 'self');
  assert.equal(order.label, 'Unclear');
});

test('applyReply: the Scope Change Guard adopt path (kind: change) keeps self suggestions Unclear', () => {
  const st = fresh();
  E.applyReply(st, THREAD, { kind: 'change' });
  assert.ok(st.claims.some((c) => c.source === 1 && c.origin === 'self' && c.label === 'Unclear'));
  assert.ok(!st.claims.some((c) => c.source === 1 && c.speaker === 'Me' && c.label === 'Confirmed'));
});

test('highlight spans mark "Me:" text as self, client text as ok', () => {
  const st = fresh();
  E.applyReply(st, THREAD);
  const spans = E.sourceSpans(st, 1);
  assert.ok(spans.some((s) => s.kind === 'self'));
  assert.ok(spans.some((s) => s.kind === 'ok' && st.sources[1].slice(s.start, s.end) === 'blog'));
});

test('seal safety: self suggestions from a reply thread are not proof for the Dispute Stress-Test', () => {
  const st = fresh();
  E.applyReply(st, THREAD);
  const confirmedBlog = st.claims.filter((c) => !c.dropped && c.label === 'Confirmed' && c.origin === 'tool' && c.field === 'Blog');
  assert.equal(confirmedBlog.length, 1);
  assert.ok(st.claims.filter((c) => c.origin === 'self').every((c) => c.label !== 'Confirmed'));
});
