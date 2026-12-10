const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine.js');
const S = require('../seal.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* ---------- Feature 1: Live multi-label character-offset highlighter ---------- */
test('sourceSpans returns verified UTF-16 spans with distinct ok, excl, unclear and self kinds', () => {
  const st = E.analyze('Floral shop website. No newsletter popup please. Launch by next Friday.');
  const spans = E.sourceSpans(st, 0);
  assert.ok(spans.some((s) => s.kind === 'ok' && s.field === 'Website'));
  assert.ok(spans.some((s) => s.kind === 'excl'));
  assert.ok(spans.some((s) => s.kind === 'unclear'));
  for (const s of spans) {
    assert.ok(s.start >= 0 && s.end > s.start && s.end <= st.sources[0].length);
  }
});

test('sourceSpans preserves self-proposed highlights and skips dropped claims', () => {
  const chat = 'Client: Boutique portal needed.\nMe: Should we include a chatbot?';
  const st = E.analyze(chat);
  assert.ok(E.sourceSpans(st, 0).some((s) => s.kind === 'self'));
  const target = st.claims.find((c) => c.origin === 'self');
  target.dropped = true;
  assert.ok(!E.sourceSpans(st, 0).some((s) => s.id === target.id));
});

/* ---------- Feature 2: Speaker-Aware WhatsApp Thread Engine & Speaker Lock ---------- */
test('parseThread detects bracketed WhatsApp, dash WhatsApp, and plain multi-speaker chat with exact offsets', () => {
  const bracket = '[11/12/2026, 8:10 PM] Kiran: Boutique portal needed.\n[11/12/2026, 8:12 PM] Me: Should I include WhatsApp alerts?';
  const p1 = E.parseThread(bracket);
  assert.equal(p1.isThread, true);
  assert.deepEqual(p1.speakers, ['Kiran', 'Me']);
  assert.equal(p1.turns.length, 2);
  assert.equal(bracket.slice(p1.turns[0].start, p1.turns[0].end), 'Boutique portal needed.');
  assert.equal(bracket.slice(p1.turns[1].start, p1.turns[1].end), 'Should I include WhatsApp alerts?');

  const dash = '11/12/2026, 8:10 pm - Priya: Need a dentist website.\n11/12/2026, 8:11 pm - You: Budget Rs 48,000?';
  const p2 = E.parseThread(dash);
  assert.equal(p2.isThread, true);
  assert.deepEqual(p2.speakers, ['Priya', 'You']);
});

test('parseThread ignores ordinary multi-line requests with field colons', () => {
  const plain = 'Budget: Rs 42,000\nPages: 6 pages\nTimeline: 18 February 2027';
  const p = E.parseThread(plain);
  assert.equal(p.isThread, false);
});

test('Speaker Lock quarantines freelancer proposals as Unclear while keeping client claims Confirmed with Evidence Lock', () => {
  const chat = [
    '[11/12/2026, 8:10 PM] Kiran: Clinic website needed with booking form.',
    '[11/12/2026, 8:11 PM] Me: I propose adding a podcast player for Rs 72,000.',
    '[11/12/2026, 8:12 PM] Kiran: No podcast. Budget is Rs 36,000.'
  ].join('\n');
  const st = E.analyze(chat);
  assert.equal(st.thread.isThread, true);
  const clinicSite = st.claims.find((c) => c.key === 'Website');
  assert.equal(clinicSite.label, 'Confirmed');
  assert.equal(E.verify(clinicSite, st.sources), true);

  const clientBudget = st.claims.filter((c) => c.key === 'budget' && c.label === 'Confirmed');
  assert.equal(clientBudget.length, 1);
  assert.equal(clientBudget[0].value, 'Budget is Rs 36,000');

  const selfBudget = st.claims.find((c) => c.origin === 'self' && c.key === 'budget');
  assert.equal(selfBudget, undefined, 'superseded self budget dropped once client settled budget');
});

test('Speaker Lock records client acknowledgement note without falsely confirming unstated item', () => {
  const chat = 'Me: Shall we add an ecommerce store for Rs 55,000?\nClient: Haan';
  const st = E.analyze(chat);
  const store = st.claims.find((c) => c.key === 'Online store');
  assert.equal(store.origin, 'self');
  assert.equal(store.label, 'Unclear');
  assert.match(store.note, /Client replied "Haan"/);
  assert.ok(!st.claims.some((c) => c.label === 'Confirmed' && c.key === 'Online store'));
});

test('Speaker roles can be flipped via analyze(text, { roles })', () => {
  const chat = 'Asha: Dental portal needed.\nRohan: Budget Rs 41,000.';
  const st1 = E.analyze(chat);
  assert.equal(st1.claims.find((c) => c.key === 'budget').label, 'Confirmed');

  const st2 = E.analyze(chat, { roles: { Asha: 'client', Rohan: 'self' } });
  const rohanBudget = st2.claims.find((c) => c.key === 'budget');
  assert.equal(rohanBudget.label, 'Unclear');
  assert.equal(rohanBudget.origin, 'self');
});

/* ---------- Feature 3: Zero-State Tamper Spotlight in Approval Seal ---------- */
test('Tamper Spotlight pinpoints modified brief line without needing the original copy', () => {
  const orig = S.build({
    brief: 'PROJECT BRIEF\nDeliverables:\n- Bakery website\nBudget:\n- Rs 40,000',
    approval: 'Looks good, approved!',
    open: [],
    date: '2026-12-10'
  });
  const tampered = orig.text.replace('- Rs 40,000', '- Rs 85,000');
  const v = S.verify(tampered, orig.id);
  assert.equal(v.status, 'altered');
  assert.ok(Array.isArray(v.tamperLines) && v.tamperLines.length >= 1);
  assert.ok(v.tamperLines.some((t) => t.type === 'modified' && t.section === 'Brief' && t.text === '- Rs 85,000'));
});

test('Tamper Spotlight spots added lines, removed lines, date edits, and approval edits', () => {
  const orig = S.build({
    brief: 'Line one\nLine two\nLine three',
    approval: 'Confirmed, please start.',
    open: ['Unclear: Deadline'],
    date: '2026-12-10'
  });

  const added = S.verify(orig.text.replace('Line two', 'Line two\nInjected scope line'), orig.id);
  assert.equal(added.status, 'altered');
  assert.ok(added.tamperLines.some((t) => t.type === 'added' && t.section === 'Brief' && t.text === 'Injected scope line'));

  const removed = S.verify(orig.text.replace('Line two\n', ''), orig.id);
  assert.equal(removed.status, 'altered');
  assert.ok(removed.tamperLines.some((t) => t.type === 'removed' && t.section === 'Brief' && t.count === 1));

  const dateEdit = S.verify(orig.text.replace('2026-12-10', '2026-12-25'), orig.id);
  assert.equal(dateEdit.status, 'altered');
  assert.ok(dateEdit.tamperLines.some((t) => t.type === 'modified' && t.section === 'Sealed date'));

  const quoteEdit = S.verify(orig.text.replace('"Confirmed, please start."', '"Confirmed for tomorrow."'), orig.id);
  assert.equal(quoteEdit.status, 'altered');
  assert.ok(quoteEdit.tamperLines.some((t) => t.type === 'modified' && t.section === 'Approval sentence'));
});

test('Tamper Spotlight detects tampering of the SEAL-INDEX line itself and stays compatible with legacy seals', () => {
  const orig = S.build({ brief: 'Simple site', approval: 'Approved.', open: [], date: '2026-12-10' });
  const badIdx = orig.text.replace(/SEAL-INDEX ([A-Z]):([0-9a-f]{8})/, (_, k, h) => 'SEAL-INDEX ' + k + ':' + (h[0] === '0' ? '1' : '0') + h.slice(1));
  const v = S.verify(badIdx, orig.id);
  assert.equal(v.status, 'altered');
  assert.ok(v.tamperLines.length >= 1);

  const withoutIdx = orig.text.replace(/^SEAL-INDEX .*$/m, '');
  const v2 = S.verify(withoutIdx, orig.id);
  assert.equal(v2.status, 'altered');
  assert.deepEqual(v2.tamperLines, []);
});

test('UI wiring keeps CSP intact, zero innerHTML, and connects WhatsApp demo + threadbar + tamper list', () => {
  for (const f of ['index.html', 'client.html', 'app.js', 'engine.js', 'seal.js']) {
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read(f)), f);
  }
  assert.match(read('index.html'), /id="exwa"/);
  assert.match(read('index.html'), /id="threadbar"/);
  assert.match(read('index.html'), /id="sealchain"/);
  assert.match(read('index.html'), /connect-src https:\/\/api\.groq\.com/);
  assert.match(read('client.html'), /connect-src 'none'/);
  assert.match(read('app.js'), /tamperlist/);
});
