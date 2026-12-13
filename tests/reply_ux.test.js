/* Reply Loop regressions from blind testers: nothing is ignored silently, BriefReady's own choices settle on the first try,
   and a non-answer never becomes Confirmed. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const B = require('../engine.js');

const REQ = 'Our dance academy wants a modern website.';
const fresh = () => B.analyze(REQ);
const numberOf = (s, key) => {
  const i = B.questions(s).findIndex((c) => c.key === key);
  assert.ok(i >= 0, 'open question for ' + key);
  return i + 1;
};
const reply = (s, key, text) => { B.applyReply(s, numberOf(s, key) + '. ' + text); return s; };
const isOpen = (s, key) => B.questions(s).some((c) => c.key === key);
const noteOf = (s, key) => B.questions(s).find((c) => c.key === key).note;
const vagueFrom = (s, src) => s.claims.filter((c) => !c.dropped && c.category === 'Vague wording' && c.source === src);
const settledBy = (s, key) => s.claims.find((c) => !c.dropped && c.label === 'Confirmed' && (c.key === key || c.key === 'answer:' + key));
const locked = (s) => { for (const c of s.claims) if (!c.dropped && c.label === 'Confirmed' && c.origin === 'tool') assert.ok(B.verify(c, s.sources), c.quote); };

/* ---------- 1. unnumbered lines ---------- */
test('the tester paste of unnumbered lines is explained, not silently ignored', () => {
  const s = fresh(), before = B.questions(s).map((c) => c.question);
  assert.strictEqual(B.applyReply(s, 'owner\nrohan\ndiscord\nblack and white\na)\nb)\nc)'), 0);
  assert.match(s.replyNote, /7 lines had no question number \(1\., 2\., \.\.\.\)/);
  assert.match(s.replyNote, /Step 3, or use Copy client link/);
  assert.match(s.replyNote, /letter on its own, such as "a\)"/);
  assert.deepStrictEqual(B.questions(s).map((c) => c.question), before);
});

test('a partly numbered reply counts only the lines it could not use', () => {
  const s = fresh();
  B.applyReply(s, numberOf(s, 'm:text') + '. owner\ndiscord\nAlso add a blog.');
  assert.ok(settledBy(s, 'm:text'));
  assert.ok(s.claims.some((c) => c.key === 'Blog' && c.label === 'Confirmed'));
  assert.match(s.replyNote, /^Note: 1 line had no question number/);
  assert.doesNotMatch(s.replyNote, /letter on its own/);
});

test('a number that matches no question is reported as such', () => {
  const s = fresh();
  B.applyReply(s, '19. purple');
  assert.match(s.replyNote, /1 line used a number that matches no open question/);
  assert.doesNotMatch(s.replyNote, /had no question number/);
});

test('a fully used reply, a client approval block and a greeting give no note', () => {
  const s = fresh();
  B.applyReply(s, 'Hi!\n' + numberOf(s, 'm:text') + '. owner\n\nAPPROVAL: I approve this draft brief.\nName: Meera\nNote: go ahead\nThanks');
  assert.strictEqual(s.replyNote, '');
});

test('the note is cleared by the next good reply and is not set for an adopted change', () => {
  const s = fresh();
  B.applyReply(s, 'discord');
  assert.ok(s.replyNote);
  reply(s, 'm:text', 'owner');
  assert.strictEqual(s.replyNote, '');
  B.applyReply(s, 'Small change from our side.\nAdd a gallery.', { kind: 'change' });
  assert.strictEqual(s.replyNote, '');
});

/* ---------- 2. BriefReady's own choices ---------- */
for (const answer of ['clean and minimal', 'clean and minimal with lots of empty space', 'bold and colourful', 'Bold and colorful.',
  '(a) clean and minimal', 'b) bold and colourful', 'b)', 'minimal', 'we want clean and minimal please', 'saaf aur sada', 'साफ़ और सादा']) {
  test('own wording settles the style question on the first try: ' + answer, () => {
    const s = reply(fresh(), 'vague:modern', answer);
    assert.ok(!isOpen(s, 'vague:modern'));
    assert.ok(settledBy(s, 'vague:modern'));
    assert.deepStrictEqual(vagueFrom(s, 1), []);
    assert.strictEqual(s.replyNote, '');
    locked(s);
  });
}

test('choice words typed back without a number raise no new "clean" or "minimal" question', () => {
  const s = fresh();
  B.applyReply(s, 'clean and minimal\n14. clean and minimal with lots of empty space');
  assert.deepStrictEqual(vagueFrom(s, 1), []);
  assert.match(s.replyNote, /had no question number/);
  assert.match(s.replyNote, /matches no open question/);
});

test('a follow-up style question takes its own choice', () => {
  const s = B.analyze('Keep the portfolio clean.');
  const key = B.questions(s).find((c) => c.category === 'Vague wording').key;
  reply(s, key, 'lots of empty space');
  assert.ok(!isOpen(s, key));
});

test('hedged, negated or unrelated wording is not taken as a choice', () => {
  for (const answer of ['maybe clean and minimal', 'clean and minimal?', 'modern']) {
    const s = reply(fresh(), 'vague:modern', answer);
    assert.ok(isOpen(s, 'vague:modern'), answer);
  }
});

/* ---------- 3. non-answers ---------- */
for (const key of ['m:text', 'm:images', 'approver', 'done', 'm:hosting', 'm:revisions', 'vague:modern']) {
  test('a bare yes, ok or haan leaves ' + key + ' open with a reason', () => {
    for (const answer of ['yes', 'Ok.', 'haan ji']) {
      const s = reply(fresh(), key, answer);
      assert.ok(isOpen(s, key), answer);
      assert.match(noteOf(s, key), /so this is still open/);
      assert.match(s.replyNote, /1 answer did not settle the question/);
    }
  });
}

test('the note says which detail is missing', () => {
  assert.strictEqual(noteOf(reply(fresh(), 'approver', 'yes'), 'approver'), 'Reply "yes" does not name who gives final approval, so this is still open.');
});

test('a bare letter is refused where the question offers no choices', () => {
  for (const key of ['m:text', 'done', 'm:features', 'approver']) for (const answer of ['a)', '(b)', 'c']) {
    const s = reply(fresh(), key, answer);
    assert.ok(isOpen(s, key), key + ' ' + answer);
    assert.match(noteOf(s, key), /does not match a choice/);
  }
});

test('revisions need a count', () => {
  const s = reply(fresh(), 'm:revisions', 'discord or whatsapp');
  assert.ok(isOpen(s, 'm:revisions'));
  assert.match(noteOf(s, 'm:revisions'), /give a number of rounds/);
  assert.ok(!s.claims.some((c) => c.key === 'Chat or WhatsApp button'));
  for (const answer of ['3', 'two rounds', 'unlimited', 'infinite', 'none', 'No', 'do baar']) {
    assert.ok(!isOpen(reply(fresh(), 'm:revisions', answer), 'm:revisions'), answer);
  }
});

test('hosting takes an owner or provider, not an unrelated name', () => {
  for (const answer of ['rohan', 'discord']) assert.ok(isOpen(reply(fresh(), 'm:hosting', answer), 'm:hosting'), answer);
  for (const answer of ['owner', 'client', 'me', 'we already have it', 'you handle it', 'Hostinger', 'hum lenge']) {
    assert.ok(!isOpen(reply(fresh(), 'm:hosting', answer), 'm:hosting'), answer);
  }
});

test('short real answers settle their own question and do not come back', () => {
  for (const [key, answer] of [['approver', 'owner'], ['approver', 'rohan'], ['m:text', 'owner'], ['m:images', 'rohan'], ['done', 'discord or whatsapp']]) {
    const s = reply(fresh(), key, answer);
    assert.ok(!isOpen(s, key), key + ' ' + answer);
    assert.strictEqual(settledBy(s, key).quote, answer);
    assert.ok(!B.questions(s).some((c) => c.source === 1), 'no new question from: ' + answer);
    assert.ok(!s.claims.some((c) => c.key === 'Chat or WhatsApp button'));
    locked(s);
  }
});

test('a feature the client asks for inside such an answer is still picked up', () => {
  const s = reply(fresh(), 'm:text', 'owner, and also add a blog');
  assert.ok(s.claims.some((c) => c.key === 'Blog' && c.label === 'Confirmed'));
});

/* ---------- the page ---------- */
test('Step 4 shows the note and the client form offers letters only where there are choices', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(read('index.html'), /<p id="replynote"[^>]*role="status"/);
  assert.match(read('app.js'), /\$\('replynote'\)\.textContent/);
  assert.match(read('client.js'), /parseChoices\(q\)\.length \?/);
});
