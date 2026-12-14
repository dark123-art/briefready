'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const locked = (st) => st.claims.filter((c) => c.label === 'Confirmed').every((c) => E.verify(c, st.sources));
const values = (st) => st.claims.filter((c) => c.label === 'Confirmed').map((c) => c.value);

const ANDROID = '\ufeff04/03/2027, 6:00 pm - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them. Tap to learn more.\n' +
  '04/03/2027, 6:01 pm - Farah changed the subject from "Old" to "Studio: new site"\n' +
  '04/03/2027, 6:02 pm - Farah: \u200ePortfolio site for a pottery studio.\n' +
  '04/03/2027, 6:03 pm - Farah: <Media omitted>\n' +
  '04/03/2027, 6:04 pm - Me: Should I add testimonials?\n' +
  '04/03/2027, 6:05 pm - Farah: This message was deleted\n' +
  '04/03/2027, 6:06 pm - Me: You deleted this message\n' +
  '04/03/2027, 6:07 pm - Missed voice call\n' +
  '04/03/2027, 6:08 pm - Farah: Budget is Rs 27,000.\n';
const IOS = '\u200e[04/03/27, 6:00:11 PM] Studio: \u200eMessages and calls are end-to-end encrypted.\r\n' +
  '[04/03/27, 6:01:00 PM] Studio: \u200eFarah changed the group description\r\n' +
  '[04/03/27, 6:02:00 PM] \u202aFarah\u202c: Portfolio site for a pottery studio.\r\n' +
  '\u200e[04/03/27, 6:03:00 PM] Farah: \u200eimage omitted\r\n' +
  '\u200e[04/03/27, 6:03:30 PM] Farah: \u200evideo omitted\r\n' +
  '\u200e[04/03/27, 6:04:00 PM] Farah: \u200eaudio omitted\r\n' +
  '\u200e[04/03/27, 6:05:00 PM] Farah: \u200esticker omitted\r\n' +
  '\u200e[04/03/27, 6:06:00 PM] Farah: \u200erates.pdf \u2022 \u200e2 pages \u200edocument omitted\r\n' +
  '\u200e[04/03/27, 6:07:00 PM] Farah: \u200eMissed video call. \u200eTap to call back\r\n' +
  '[04/03/27, 6:08:00 PM] Me: Should I add testimonials?\r\n' +
  '[04/03/27, 6:09:00 PM] Farah: Budget is Rs 27,000.\r\n';

for (const [name, raw, noise] of [['Android', ANDROID, 6], ['iOS', IOS, 8]]) {
  test(name + ' export: markers and system lines are removed, messages and Speaker Lock stay', () => {
    const r = E.cleanChatExport(raw);
    assert.ok(!/[\ufeff\u200e\u200f\u202a-\u202e]/.test(r.text));
    assert.ok(!/omitted|end-to-end|deleted|Missed|changed the/i.test(r.text), r.text);
    assert.strictEqual(r.removedNoise, noise, r.text);
    assert.strictEqual(r.droppedLines, 0);
    assert.strictEqual(r.text.split('\n').length, 3);
    const st = E.analyze(r.text);
    assert.strictEqual(st.thread.roles.Me, 'self');
    assert.strictEqual(st.thread.roles.Farah, 'client');
    assert.ok(values(st).some((v) => /27,000/.test(v)));
    assert.ok(st.claims.filter((c) => c.key === 'Testimonials').every((c) => c.label === 'Unclear' && c.origin === 'self'));
    assert.ok(locked(st));
  });
}
test('a sentence that only mentions a system phrase is kept', () => {
  const t = '04/03/2027, 6:00 pm - Farah: The old page says image omitted, please fix it.\n04/03/2027, 6:01 pm - Farah: We changed the subject of our classes to glazing.';
  const r = E.cleanChatExport(t);
  assert.strictEqual(r.text, t);
  assert.strictEqual(r.removedNoise, 0);
});
test('a caption under removed media stays with its own sender', () => {
  const r = E.cleanChatExport('04/03/2027, 6:00 pm - Farah: Portfolio site please.\n04/03/2027, 6:01 pm - Me: <Media omitted>\nhere is a testimonials idea');
  assert.match(r.text, /- Me: here is a testimonials idea$/);
  const st = E.analyze(r.text);
  assert.ok(st.claims.filter((c) => c.key === 'Testimonials').every((c) => c.origin === 'self'));
});
test('a long export keeps the newest whole messages, with their senders and the final decisions', () => {
  const lines = [];
  for (let i = 0; i < 300; i++) lines.push('04/03/2027, 6:00 pm - ' + (i % 2 ? 'Me' : 'Farah') + ': older small talk number ' + i);
  lines.push('04/03/2027, 7:00 pm - Me: Should I add testimonials?', '04/03/2027, 7:01 pm - Farah: Final: portfolio site, budget is Rs 27,000.');
  const raw = lines.join('\n'), r = E.cleanChatExport(raw);
  assert.ok(r.text.length <= 5000 && r.text.length > 4800, String(r.text.length));
  assert.strictEqual(r.totalChars, raw.length);
  assert.strictEqual(r.droppedLines, lines.length - r.text.split('\n').length);
  assert.ok(r.text.split('\n').every((l) => /^04\/03\/2027, .+ - (Me|Farah): /.test(l)));
  assert.ok(raw.endsWith(r.text));
  const st = E.analyze(r.text);
  assert.strictEqual(st.thread.roles.Me, 'self');
  assert.ok(values(st).some((v) => /27,000/.test(v)));
  assert.ok(locked(st));
});
test('one enormous last message keeps its sender and its ending', () => {
  for (const body of ['filler words '.repeat(600) + 'budget is Rs 27,000.', 'filler line\n'.repeat(600) + 'budget is Rs 27,000.']) {
    const r = E.cleanChatExport('04/03/2027, 6:00 pm - Farah: ' + body);
    assert.ok(r.text.length <= 5000);
    assert.ok(r.text.startsWith('04/03/2027, 6:00 pm - Farah: '));
    assert.ok(r.text.endsWith('budget is Rs 27,000.'));
  }
});
test('empty, whitespace-only, system-only and binary files give no text', () => {
  for (const raw of ['', null, '   \r\n\n  ', '\ufeff\u200e', '04/03/2027, 6:00 pm - Farah: <Media omitted>', '04/03/2027, 6:00 pm - Farah created group "x"', 'PK\u0003\u0004\u0000\u0000abc']) {
    assert.strictEqual(E.cleanChatExport(raw).text, '', JSON.stringify(raw));
  }
});
test('the size limit is 2 MB', () => assert.strictEqual(E.CHAT_MAX_BYTES, 2 * 1024 * 1024));
