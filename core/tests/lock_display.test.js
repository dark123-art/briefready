/* AI Second Read follows Speaker Lock, and explanations and unused lines never show chat timestamp headers. Offline. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const AI = require('../ai.js');

const at = (t, who, msg) => '05/04/27, ' + t + ' pm - ' + who + ': ' + msg;
const sug = (quote, value, extra) => Object.assign({ category: 'Feature', field: 'Feature', value: value || quote, quote, excluded: false }, extra || {});
const run = (st, ...claims) => { const g = AI.gate(st, claims); AI.apply(st, g.accepted); return g; };
const added = (st) => st.claims.filter((c) => c.aiNote);
const HEADER = /\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2}|\d{1,2}:\d{2}|Meenal/;

test('AI suggestion quoted only from your own message is never Confirmed', () => {
  const st = E.analyze(at('6:01', 'Me', 'a seating chart picker would help') + '\n' + at('6:02', 'Meenal', 'okay noted'));
  run(st, sug('seating chart picker'));
  const [c] = added(st);
  assert.equal(c.label, 'Unclear');
  assert.equal(c.origin, 'self');
  assert.equal(c.selfProposed, true);
  assert.equal(c.speaker, 'Me');
  assert.ok(E.verify(c, st.sources));
  assert.equal(st.sources[0].slice(c.start, c.end), c.quote);
  assert.match(c.question, /We suggested/);
});

test('a chat where every sender is you confirms nothing from the AI', () => {
  const st = E.analyze(at('6:01', 'Me', 'a seating chart picker would help') + '\n' + at('6:02', 'Me', 'thanks'));
  run(st, sug('seating chart picker'));
  assert.equal(added(st)[0].label, 'Unclear');
  assert.equal(added(st)[0].origin, 'self');
});

test('the client turn is preferred when both sides used the same words', () => {
  const st = E.analyze(at('6:01', 'Me', 'maybe a seating chart picker') + '\n' + at('6:02', 'Meenal', 'yes add the seating chart picker'));
  st.claims = [];
  run(st, sug('seating chart picker'));
  const [c] = added(st);
  assert.equal(c.speakerRole, 'client');
  assert.equal(c.origin, 'ai');
  assert.equal(c.label, 'Confirmed');
  assert.ok(c.start > st.sources[0].indexOf('Meenal'));
});

test('flipping a sender changes what the AI may confirm', () => {
  const st = E.analyze(at('6:01', 'Rohit', 'a seating chart picker would help') + '\n' + at('6:02', 'Meenal', 'okay noted'));
  st.claims = [];
  st.thread.roles.Rohit = 'self';
  run(st, sug('seating chart picker'));
  assert.equal(added(st)[0].label, 'Unclear');
  assert.equal(added(st)[0].origin, 'self');
});

test('an untimestamped chat also follows Speaker Lock, and a quote cannot span two messages or a sender label', () => {
  const st = E.analyze('Me: a seating chart picker would help\nMeenal: okay noted');
  st.claims = [];
  const g = run(st, sug('seating chart picker'), sug('would help\nMeenal: okay', 'help'), sug('Meenal: okay', 'okay'));
  assert.equal(added(st).length, 1);
  assert.equal(added(st)[0].origin, 'self');
  assert.equal(g.blocked.length, 2);
});

test('words that exist only in a message header are blocked', () => {
  const st = E.analyze(at('6:01', 'Meenal', 'please plan our fest') + '\n' + at('6:02', 'Meenal', 'thanks'));
  const g = run(st, sug('Meenal'), sug('05/04/27', 'date', { category: 'Date', field: 'Date' }));
  assert.equal(added(st).length, 0);
  assert.equal(g.blocked.length, 2);
  for (const b of g.blocked) assert.match(b.reason, /header/);
});

test('plain requests are gated as before', () => {
  const st = E.analyze('Our fest page wants a seating chart picker.');
  st.claims = [];
  run(st, sug('seating chart picker'));
  assert.equal(added(st)[0].label, 'Confirmed');
  assert.equal(added(st)[0].origin, 'ai');
});

const stamps = {
  android: (t, who, msg) => at(t, who, msg),
  dotted: (t, who, msg) => '05/04/27, ' + t + ' p.m. - ' + who + ': ' + msg,
  ios: (t, who, msg) => '[05/04/27, ' + t + ':11 PM] ' + who + ': ' + msg
};

test('explanations quote the message without its timestamp header', () => {
  for (const [name, head] of Object.entries(stamps)) {
    const st = E.analyze(head('6:01', 'Meenal', 'spend can go up to Rs 30,000') + '\n' + head('6:02', 'Meenal', 'it should be ready before the fest'));
    const texts = [...E.quoteRisk(st).traps.map((t) => t.detail), ...E.disputeSim(st, false).map((d) => d.reason)];
    assert.ok(texts.some((t) => t.includes('spend can go up to Rs 30,000')), name);
    for (const t of texts) assert.doesNotMatch(t, HEADER, name + ': ' + t);
    for (const c of st.claims) if (c.source !== null && c.label !== 'Missing') assert.ok(E.verify(c, st.sources), name);
  }
});

test('unused lines drop the header and still point at the original characters', () => {
  for (const [name, head] of Object.entries(stamps)) {
    const chat = head('6:01', 'Meenal', 'hope you are doing great') + '\r\n' + head('6:02', 'Meenal', 'my cousin shared your number');
    const list = E.unused(E.analyze(chat));
    assert.deepEqual(list.map((s) => s.text), ['hope you are doing great', 'my cousin shared your number'], name);
    for (const s of list) assert.equal(chat.slice(s.start, s.end), s.text, name);
  }
});
