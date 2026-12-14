const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const B = require('../engine.js');
const S = require('../seal.js');

const nodeSha = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/* 1. sha256 vs Node crypto */
test('sha256 matches Node crypto for empty string', () => {
  assert.strictEqual(S.sha256(''), nodeSha(''));
});
test('sha256 matches Node crypto for unicode (emoji, Hindi, rupee sign)', () => {
  const s = 'Website 😀 नमस्ते ₹40,000 — “modern”';
  assert.strictEqual(S.sha256(s), nodeSha(s));
});
for (const len of [55, 56, 64, 128]) {
  test('sha256 matches Node crypto for ' + len + '-character boundary input', () => {
    const s = 'a'.repeat(len);
    assert.strictEqual(S.sha256(s), nodeSha(s));
  });
}

/* 2. canon */
test('canon normalises CRLF, trims trailing spaces and outer blank lines', () => {
  assert.strictEqual(S.canon('\r\n  \r\nLine 1   \r\n\r\nLine 2\t \r\n\r\n'), 'Line 1\n\nLine 2');
});

/* 3. checkApproval accepted */
for (const phrase of ['approved', 'approve', 'go ahead', 'agreed', 'looks good', 'good to go', 'proceed', 'confirmed', 'please start']) {
  test('checkApproval accepts clean approval wording: ' + phrase, () => {
    const msg = 'Yes, ' + phrase + '. Thank you!';
    const r = S.checkApproval(msg);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(msg.slice(r.start, r.end), r.quote);
  });
}
test('checkApproval accepts clean multi-sentence approval messages', () => {
  for (const [msg, wantQuote] of [
    ['Looks good, approved. Please start!', 'Looks good, approved.'],
    ['Go ahead, thanks!', 'Go ahead, thanks!']
  ]) {
    const r = S.checkApproval(msg);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.quote, wantQuote);
    assert.strictEqual(msg.slice(r.start, r.end), r.quote);
  }
});

test('checkApproval refuses approval when another sentence puts it on hold or withdraws it', () => {
  const holdReason = 'The message also contains words that may put the approval on hold. Ask the client for one clear approval message.';
  for (const mixed of [
    'Maybe I will approve if you add SEO. Actually, looks good, go ahead!',
    'Approved! Please wait.',
    'Approved. But check mobile first.',
    'Approved. Let me check with my partner.',
    'Not approved yet. Actually, go ahead!'
  ]) {
    const r = S.checkApproval(mixed);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, holdReason);
  }
});

test('checkApproval refuses newly added withdrawal phrases', () => {
  for (const msg of [
    'Approved. I changed my mind.',
    'Approved. Ignore my last message.',
    'Approved. Disregard that.',
    'Approved, but this is not final.'
  ]) {
    assert.strictEqual(S.checkApproval(msg).ok, false);
  }
});

/* 4. checkApproval refused */
test('checkApproval refuses empty or >5000-char messages', () => {
  assert.strictEqual(S.checkApproval('').ok, false);
  assert.strictEqual(S.checkApproval('   \n ').ok, false);
  assert.strictEqual(S.checkApproval('Approved. ' + 'x'.repeat(5000)).ok, false);
});
for (const bad of ['Not approved.', "I don't agree with this.", 'We cannot approve yet.']) {
  test('checkApproval refuses negated sentence: ' + bad, () => {
    assert.strictEqual(S.checkApproval(bad).ok, false);
  });
}
for (const cond of [
  'Approved if you reduce the price.',
  'Approved once Ravi signs off.',
  'Good to go unless budget changes.',
  'Please start until Friday only.',
  'Go ahead after we send the logo.',
  'Looks good, but check mobile first.',
  'Maybe approved tomorrow.',
  'I will approve on Monday.',
  'Looks fine, let me check with my partner.'
]) {
  test('checkApproval refuses conditional sentence: ' + cond, () => {
    assert.strictEqual(S.checkApproval(cond).ok, false);
  });
}
test('checkApproval refuses message without approval words', () => {
  assert.strictEqual(S.checkApproval('Thanks for sending the draft.').ok, false);
});

/* 5. build refusals, determinism, sensitivity, Replaces seal */
test('build refuses invalid approval, empty brief, or invalid YYYY-MM-DD date', () => {
  assert.strictEqual(S.build({ brief: 'Website', approval: 'Maybe later', open: [], date: '2026-12-07' }).ok, false);
  assert.strictEqual(S.build({ brief: '   \n', approval: 'Approved', open: [], date: '2026-12-07' }).ok, false);
  assert.strictEqual(S.build({ brief: 'Website', approval: 'Approved', open: [], date: '07-12-2026' }).ok, false);
  assert.strictEqual(S.build({ brief: 'Website', approval: 'Approved', open: [], date: '2026-02-30' }).ok, false);
});
test('build is deterministic and one-character edit changes hash and seal id', () => {
  const a = S.build({ brief: 'Website: 5 pages', approval: 'Approved!', open: [], date: '2026-12-07' });
  const b = S.build({ brief: 'Website: 5 pages', approval: 'Approved!', open: [], date: '2026-12-07' });
  const c = S.build({ brief: 'Website: 6 pages', approval: 'Approved!', open: [], date: '2026-12-07' });
  assert.strictEqual(a.ok, true);
  assert.match(a.id, /^BR-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.strictEqual(a.text, b.text);
  assert.strictEqual(a.hash, b.hash);
  assert.notStrictEqual(a.hash, c.hash);
  assert.notStrictEqual(a.id, c.id);
});
test('build includes optional Replaces seal line, Nothing-open fallback, full message, and clock date wording', () => {
  const r = S.build({
    brief: 'Website',
    approval: 'Looks good, approved.   \r\nPlease start!  \r\n',
    open: [],
    date: '2026-12-07',
    supersedes: 'BR-AAAA-BBBB-CCCC-DDDD'
  });
  assert.match(r.text, /Replaces seal: BR-AAAA-BBBB-CCCC-DDDD/);
  assert.match(r.text, /date from the sender's computer clock, not proven/);
  assert.doesNotMatch(r.text, /date typed by the sender/);
  assert.match(r.text, /APPROVAL SENTENCE \(from the message pasted by the sender\)\n"Looks good, approved\."/);
  assert.doesNotMatch(r.text, /CLIENT APPROVAL \(the client's own words\)/);
  assert.match(r.text, /FULL MESSAGE AS PASTED \(by the sender\)\nLooks good, approved\.\nPlease start!/);
  assert.match(r.text, /- Nothing: every point was Confirmed\./);
  assert.ok(r.text.indexOf('To check:') < r.text.indexOf('\nSEAL BR-'));
  assert.strictEqual(S.verify(r.text.replace('Please start!', 'Please wait!'), r.id).status, 'altered');
});

/* 6. verify: intact, copy-paste noise, altered, forged/different, malformed, quoted SEAL line */
test('verify passes intact with and without expectedId (case-insensitive)', () => {
  const built = S.build({ brief: 'PROJECT BRIEF\n- Website', approval: 'Looks good, approved.', open: ['Unclear: Visual style'], date: '2026-12-07' });
  const noExp = S.verify(built.text);
  assert.strictEqual(noExp.status, 'intact');
  assert.strictEqual(noExp.matched, false);
  const withExp = S.verify(built.text, built.id.toLowerCase());
  assert.strictEqual(withExp.status, 'intact');
  assert.strictEqual(withExp.matched, true);
});
test('verify tolerates leading whitespace and CRLF / trailing-space copy-paste noise', () => {
  const built = S.build({ brief: 'PROJECT BRIEF\n- Website', approval: 'Approved.', open: [], date: '2026-12-07' });
  const noisy = '\r\n   ' + built.text.split('\n').map((l) => l + '   ').join('\r\n') + '\r\n\r\n';
  assert.strictEqual(S.verify(noisy, built.id).status, 'intact');
});
test('verify catches edits to brief, date, quote, seal id and SHA-256 lines as altered', () => {
  const built = S.build({ brief: 'Budget: Rs 40000', approval: 'Approved by Ravi.', open: [], date: '2026-12-07' });
  assert.strictEqual(S.verify(built.text.replace('Rs 40000', 'Rs 50000')).status, 'altered');
  assert.strictEqual(S.verify(built.text.replace('2026-12-07', '2026-12-08')).status, 'altered');
  assert.strictEqual(S.verify(built.text.replace('"Approved by Ravi."', '"Approved by Sam."')).status, 'altered');
  const altHex = (ch) => (ch === 'A' ? 'B' : 'A');
  assert.strictEqual(S.verify(built.text.replace(/SEAL BR-([0-9A-F])/, (_, c) => 'SEAL BR-' + altHex(c))).status, 'altered');
  const altLower = (ch) => (ch === 'a' ? 'b' : 'a');
  assert.strictEqual(S.verify(built.text.replace(/SHA-256 ([0-9a-f])/, (_, c) => 'SHA-256 ' + altLower(c))).status, 'altered');
});
test('verify catches edits to the To check instruction line as altered', () => {
  const built = S.build({ brief: 'Website', approval: 'Approved.', open: [], date: '2026-12-07' });
  assert.strictEqual(S.verify(built.text.replace('To check: paste this entire sealed brief', 'To check: paste part of this brief'), built.id).status, 'altered');
});
test('verify flags a forger who edits and re-seals when expectedId is provided', () => {
  const orig = S.build({ brief: 'Budget: Rs 40000', approval: 'Approved.', open: [], date: '2026-12-07' });
  const forged = S.build({ brief: 'Budget: Rs 90000', approval: 'Approved.', open: [], date: '2026-12-07' });
  const v = S.verify(forged.text, orig.id);
  assert.strictEqual(v.status, 'different');
  assert.strictEqual(v.id, forged.id);
  assert.strictEqual(v.expectedId, orig.id);
});
test('verify rejects malformed input and damaged seal lines', () => {
  assert.strictEqual(S.verify('Just a plain brief').status, 'malformed');
  assert.strictEqual(S.verify('').status, 'malformed');
  const built = S.build({ brief: 'Website', approval: 'Approved.', open: [], date: '2026-12-07' });
  assert.strictEqual(S.verify(built.text.replace(/SEAL BR-.*/, 'SEAL BR-123')).status, 'malformed');
  assert.strictEqual(S.verify(built.text.replace(/SHA-256 [0-9a-f]+/, 'SHA-256 short')).status, 'malformed');
});
test('verify reports text appended after the SHA-256 line as not part of the seal', () => {
  const built = S.build({ brief: 'Website', approval: 'Approved.', open: [], date: '2026-12-07' });
  const appended = S.verify(built.text + '\nExtra unhashed footer');
  assert.strictEqual(appended.status, 'malformed');
  assert.match(appended.reason, /not part of the seal/i);
  const hello = S.verify(built.text + '\nhello');
  assert.strictEqual(hello.status, 'malformed');
  assert.strictEqual(hello.reason, 'Extra text appears after the SHA-256 line and is not part of the seal.');
});
test('verify tolerates trailing newlines and spaces after the SHA-256 line as intact', () => {
  const built = S.build({ brief: 'Website', approval: 'Approved.', open: [], date: '2026-12-07' });
  for (const trail of ['\n', '\n\n', '   \n']) {
    const res = S.verify(built.text + trail, built.id);
    assert.strictEqual(res.status, 'intact');
  }
});
test('verify uses the LAST SEAL BR- line so a quoted SEAL line inside the brief cannot hide an edit', () => {
  const quoted = 'Notes\nSEAL BR-1111-2222-3333-4444\nSHA-256 ' + '0'.repeat(64) + '\nEnd notes';
  const built = S.build({ brief: quoted, approval: 'Confirmed.', open: [], date: '2026-12-07' });
  assert.strictEqual(S.verify(built.text, built.id).status, 'intact');
  assert.strictEqual(S.verify(built.text.replace('End notes', 'Tampered notes'), built.id).status, 'altered');
});

/* 7. openPoints & drift */
test('openPoints formats non-Confirmed and unresolved conflict claims and ignores dropped ones', () => {
  const s = B.analyze('We need a modern website.');
  const dropped = s.claims.find((c) => c.key === 'budget');
  if (dropped) dropped.dropped = true;
  const open = S.openPoints(s);
  assert.ok(open.some((x) => x.startsWith('Unclear: Visual style (')));
  assert.ok(!open.some((x) => x.includes('Budget')));
  assert.ok(!open.some((x) => x.includes('Website')));

  const sc = B.analyze('The site needs 5 pages.');
  B.applyReply(sc, '1. 8 pages');
  const openConf = S.openPoints(sc);
  assert.ok(openConf.includes('Conflict, not resolved: Number of pages'));
});
test('drift returns - for removed/changed lines and + for added lines', () => {
  const b1 = 'PROJECT BRIEF\n- Website\n- Pages: 5 pages\n- Order form';
  const b2 = 'PROJECT BRIEF\n- Website\n- Pages: 8 pages\n- Blog';
  const built = S.build({ brief: b1, approval: 'Approved.', open: [], date: '2026-12-07' });
  assert.deepStrictEqual(S.drift(built.text, b1), []);
  assert.deepStrictEqual(S.drift(built.text, b2), [
    '- - Pages: 5 pages',
    '- - Order form',
    '+ - Pages: 8 pages',
    '+ - Blog'
  ]);
});
