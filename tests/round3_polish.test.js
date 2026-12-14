/* Round 3 polish: damaged saved data, unsupported-language notice, decluttered page, README. Offline, no browser.
   The startup tests run the REAL app.js inside node:vm against a tiny fake DOM, so they exercise the code that runs on page load. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const S = require('../seal.js');
const AI = require('../ai.js');
const Bench = require('../bench.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const APP = read('app.js');

/* ---------- fake DOM: every id exists, assigned handlers are kept, click() calls onclick ---------- */
function makeApp(initialStorage) {
  const els = new Map();
  const store = new Map(initialStorage === undefined ? [] : [['briefready', initialStorage]]);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const make = (id) => {
    const t = { id, value: '', checked: false, hidden: id === 'results' || id === 'langnotice', open: false, textContent: '', className: '', children: [], dataset: {}, style: {}, disabled: false,
      classList: { add() {}, remove() {}, toggle() {} },
      replaceChildren(...k) { t.children = k; }, append(...k) { t.children.push(...k); },
      click() { if (typeof t.onclick === 'function') return t.onclick({}); },
      focus() {}, select() {}, scrollIntoView() {} };
    return new Proxy(t, { get: (o, k) => (k in o ? o[k] : (typeof k === 'symbol' ? undefined : () => undefined)) });
  };
  const document = {
    getElementById: (id) => { if (!els.has(id)) els.set(id, make(id)); return els.get(id); },
    createElement: (tag) => make('<' + tag + '>'),
    querySelector: () => null, querySelectorAll: () => []
  };
  const window = { BriefReady: E, BriefSeal: S, BriefAI: AI, BriefReadyBench: Bench, localStorage, print() {} };
  const sandbox = { window, document, navigator: {}, location: { href: 'file:///index.html' }, URL, setTimeout: () => 0, console };
  vm.runInNewContext(APP, sandbox, { filename: 'app.js' });
  const $ = (id) => document.getElementById(id);
  return { $, store, run(text) { $('request').value = text; $('go').click(); } };
}

const GOOD = 'We need a website for a florist with a shop and a blog. Budget is Rs 30,000. 5 pages.';
const savedCopy = () => { const a = makeApp(); a.run(GOOD); a.$('save').checked = true; a.$('save').onchange(); return a.store.get('briefready'); };

/* ---------- 1. corrupted or partial localStorage ---------- */
test('a good saved review round-trips: the next page load restores it', () => {
  const raw = savedCopy();
  assert.ok(raw && JSON.parse(raw).state.sources[0] === GOOD);
  const b = makeApp(raw);
  assert.equal(b.$('results').hidden, false);
  assert.equal(b.$('request').value, GOOD);
  assert.equal(b.$('save').checked, true);
  assert.ok(b.$('points').children.length > 3);
  assert.equal(b.store.get('briefready'), raw, 'a valid copy is left alone');
});

test('a restored review keeps a hand-edited brief and its flag', () => {
  const o = JSON.parse(savedCopy());
  o.edited.brief = true; o.text.brief = 'My own wording of the brief';
  const b = makeApp(JSON.stringify(o));
  assert.equal(b.$('brief').value, 'My own wording of the brief');
  assert.equal(b.$('results').hidden, false);
});

const valid = () => JSON.parse(savedCopy());
const BAD = {
  'not JSON at all': () => 'this is not json',
  'JSON cut off halfway': () => savedCopy().slice(0, 200),
  'empty string': () => '',
  'the JSON word null': () => 'null',
  'a number': () => '42',
  'a bare array': () => '[]',
  'empty object': () => '{}',
  'state missing': () => JSON.stringify({ edited: {}, text: {} }),
  'state is a string': () => JSON.stringify({ state: 'x', edited: {}, text: {} }),
  'state is an array': () => JSON.stringify({ state: [], edited: {}, text: {} }),
  'sources missing': () => { const o = valid(); delete o.state.sources; return JSON.stringify(o); },
  'sources is a string': () => { const o = valid(); o.state.sources = 'text'; return JSON.stringify(o); },
  'sources is empty': () => { const o = valid(); o.state.sources = []; return JSON.stringify(o); },
  'sources holds a number': () => { const o = valid(); o.state.sources = [7]; return JSON.stringify(o); },
  'sources holds null': () => { const o = valid(); o.state.sources = [GOOD, null]; return JSON.stringify(o); },
  'claims missing': () => { const o = valid(); delete o.state.claims; return JSON.stringify(o); },
  'claims is an object': () => { const o = valid(); o.state.claims = {}; return JSON.stringify(o); },
  'a claim is a number': () => { const o = valid(); o.state.claims.push(5); return JSON.stringify(o); },
  'a claim is null': () => { const o = valid(); o.state.claims[0] = null; return JSON.stringify(o); },
  'a claim has an unknown label': () => { const o = valid(); o.state.claims[0].label = 'Maybe'; return JSON.stringify(o); },
  'a claim has no readings list': () => { const o = valid(); delete o.state.claims[0].readings; return JSON.stringify(o); },
  'a claim value is not text': () => { const o = valid(); o.state.claims[0].value = { a: 1 }; return JSON.stringify(o); },
  'edited missing (partial save)': () => { const o = valid(); delete o.edited; return JSON.stringify(o); },
  'edited is null': () => { const o = valid(); o.edited = null; return JSON.stringify(o); },
  'edited is an array': () => { const o = valid(); o.edited = []; return JSON.stringify(o); },
  'edited flag is not a boolean': () => { const o = valid(); o.edited.brief = 'yes'; return JSON.stringify(o); },
  'text missing (partial save)': () => { const o = valid(); delete o.text; return JSON.stringify(o); },
  'text is null': () => { const o = valid(); o.text = null; return JSON.stringify(o); },
  'text is an array': () => { const o = valid(); o.text = []; return JSON.stringify(o); },
  'a hand-edited flag with no saved text': () => { const o = valid(); o.edited.brief = true; delete o.text.brief; return JSON.stringify(o); },
  'saved text is not a string': () => { const o = valid(); o.text.message = 12; return JSON.stringify(o); },
  'thread is malformed': () => { const o = valid(); o.state.thread = { isThread: true, speakers: 'Ravi' }; return JSON.stringify(o); },
  'lastSeal is malformed': () => { const o = valid(); o.state.lastSeal = { id: 5 }; return JSON.stringify(o); }
};
for (const [name, make] of Object.entries(BAD)) {
  test('damaged saved data (' + name + '): no throw, cleared, fresh start', () => {
    const raw = make();
    let app;
    assert.doesNotThrow(() => { app = makeApp(raw); });
    assert.equal(app.$('results').hidden, true, 'no review is shown');
    assert.equal(app.$('request').value, '');
    assert.equal(app.$('save').checked, false);
    assert.equal(app.store.has('briefready'), false, 'the damaged copy is removed from storage');
    assert.match(app.$('status').textContent, /damaged|could not be opened/);
  });
}

test('a well-shaped save that still breaks rendering (bad history, bad seal history) is cleared, not thrown', () => {
  for (const wreck of [(st) => { st.history = 'oops'; }, (st) => { st.history = [null]; }, (st) => { st.sealHistory = [null, 5]; }]) {
    const o = valid(); wreck(o.state);
    let app;
    assert.doesNotThrow(() => { app = makeApp(JSON.stringify(o)); });
    assert.equal(app.$('results').hidden, true);
    assert.equal(app.$('request').value, '');
    assert.equal(app.$('save').checked, false);
    assert.equal(app.store.has('briefready'), false);
    assert.match(app.$('status').textContent, /could not be opened/);
  }
});

test('with nothing saved the page starts empty and leaves storage alone', () => {
  const app = makeApp();
  assert.equal(app.$('results').hidden, true);
  assert.equal(app.store.size, 0);
  assert.equal(app.$('status').textContent, '');
});

test('an engine-made review of every benchmark request passes the shape check (so a real save is never thrown away)', () => {
  for (const c of Bench.CASES.slice(0, 50)) {
    const a = makeApp(); a.run(c.text); a.$('save').checked = true; a.$('save').onchange();
    const b = makeApp(a.store.get('briefready'));
    assert.equal(b.$('results').hidden, false, c.id);
    assert.equal(b.$('request').value, c.text, c.id);
  }
});

test('a saved review with a reply, a user-added point and a seal still restores', () => {
  const a = makeApp(); a.run(GOOD);
  a.$('reply').value = '1. Five pages\n2. 20 January 2027'; a.$('apply').click();
  a.$('newval').value = 'Contact form'; a.$('add').click();
  a.$('sealmsg').value = 'Looks good, approved. Please start!'; a.$('sealack').checked = true; a.$('seal').click();
  a.$('save').checked = true; a.$('save').onchange();
  const raw = a.store.get('briefready');
  assert.ok(JSON.parse(raw).state.lastSeal, 'the seal was saved');
  const b = makeApp(raw);
  assert.equal(b.$('results').hidden, false);
  assert.equal(b.$('sealwrap').hidden, false);
});

/* ---------- 2. unsupported language: engine helper ---------- */
const MSG = 'Language not recognised. Rules support English, Romanized Hinglish and Devanagari Hindi only; other languages are not parsed so nothing is guessed. You can try the optional AI Second Read below with your own Groq key (untested against the live API).';
const UNSUPPORTED = {
  Tamil: 'எங்களுக்கு ஒரு பேக்கரி இணையதளம் வேண்டும். பட்ஜெட் 30000 ரூபாய். அடுத்த மாதம் தேவை.',
  Telugu: 'మాకు బేకరీ కోసం వెబ్‌సైట్ కావాలి. బడ్జెట్ 30000.',
  Kannada: 'ನಮಗೆ ಬೇಕರಿಗಾಗಿ ವೆಬ್‌ಸೈಟ್ ಬೇಕು. ಬಜೆಟ್ 30000.',
  Malayalam: 'ഞങ്ങൾക്ക് ബേക്കറിക്കായി ഒരു വെബ്സൈറ്റ് വേണം. ബജറ്റ് 30000.',
  Bengali: 'আমাদের একটি বেকারির ওয়েবসাইট দরকার। বাজেট ৩০০০০ টাকা।',
  Arabic: 'نحتاج إلى موقع إلكتروني لمخبزنا. الميزانية 5000 دولار.',
  Cyrillic: 'Нам нужен сайт для пекарни. Бюджет 50000 рублей.',
  CJK: '我们需要一个面包店网站，预算三万元。',
  Spanish: 'Necesitamos un sitio web para nuestra panadería con un formulario de pedidos. El presupuesto es de 500 euros.',
  German: 'Wir brauchen eine Webseite für unsere Bäckerei mit einem Bestellformular. Das Budget beträgt 500 Euro.',
  French: 'Nous avons besoin pour notre boulangerie des pages pas chères mais très jolies.'
};
for (const [name, text] of Object.entries(UNSUPPORTED)) {
  test('unsupportedLang flags ' + name + ' and analyze() invents nothing for it', () => {
    const st = E.analyze(text);
    const u = E.unsupportedLang(st);
    assert.equal(u.unsupported, true, name);
    assert.equal(u.message, MSG);
    assert.ok(u.script, name);
    assert.equal(st.claims.filter((c) => c.label !== 'Missing').length, 0, 'no extracted point');
    assert.equal(st.claims.filter((c) => c.label === 'Confirmed').length, 0, 'nothing Confirmed');
    assert.ok(E.questions(st).length > 0);
  });
}

test('unsupportedLang names the script for non-Latin text', () => {
  assert.equal(E.unsupportedLang(E.analyze(UNSUPPORTED.Tamil)).script, 'Tamil');
  assert.equal(E.unsupportedLang(E.analyze(UNSUPPORTED.Cyrillic)).script, 'Cyrillic');
  assert.equal(E.unsupportedLang(E.analyze(UNSUPPORTED.CJK)).script, 'CJK');
  assert.equal(E.unsupportedLang(E.analyze(UNSUPPORTED.Spanish)).script, 'Latin');
});

test('the message is exported once and equals the text the page shows', () => {
  assert.equal(E.UNSUPPORTED_MESSAGE, MSG);
  assert.ok(MSG.includes('Language not recognised.') && MSG.includes('(untested against the live API)'));
});

test('English, Romanized Hinglish and Devanagari are never flagged: the app demos', () => {
  const demo = (n) => new RegExp('const ' + n + " = '([^']+)'").exec(APP)[1];
  const wa = /const WHATSAPP = '([^']+)'/.exec(APP)[1].replace(/\\n/g, '\n');
  const ex = /\$\('example'\)\.onclick = \(\) => loadExample\("([^"]+)"\)/.exec(APP)[1];
  for (const t of [demo('HINGLISH'), demo('HINDI'), wa, ex]) assert.equal(E.unsupportedLang(E.analyze(t)).unsupported, false, t.slice(0, 40));
});

test('English, Romanized Hinglish and Devanagari are never flagged: all 50 benchmark requests', () => {
  for (const c of Bench.CASES) assert.equal(E.unsupportedLang(E.analyze(c.text)).unsupported, false, c.id);
});

test('short or odd supported text is not flagged: "Hello", a made-up word, Hinglish and Hindi with nothing to extract', () => {
  for (const t of ['Hello', 'asdf qwer zxcv', 'Bakery website', 'Namaste, kaise hain aap', 'नमस्ते, कैसे हैं आप', 'ok thanks', '12345', '!!!', 'Hi, can you call me tomorrow?']) {
    assert.equal(E.unsupportedLang(E.analyze(t)).unsupported, false, t);
  }
});

test('mixed text: another script plus English words that yield points is read, not flagged', () => {
  const st = E.analyze('எங்களுக்கு இது வேண்டும். We need a blog and an order form for our bakery.');
  assert.ok(st.claims.some((c) => c.label !== 'Missing'));
  assert.equal(E.unsupportedLang(st).unsupported, false);
});

test('a mostly-English text with one foreign word is not flagged', () => {
  assert.equal(E.unsupportedLang(E.analyze('Please make it simple, por favor.')).unsupported, false);
});

test('your own added point or the AI does not hide the notice; a later English reply does not either', () => {
  const st = E.analyze(UNSUPPORTED.Tamil);
  st.claims.push({ id: 'u1', category: 'Deliverable', key: 'user:1', field: 'Deliverable', value: 'Website', label: 'Confirmed', origin: 'user', source: null, start: -1, end: -1, quote: '', readings: [], priority: 50, question: '' });
  assert.equal(E.unsupportedLang(st).unsupported, true);
  E.applyReply(st, '1. Five pages\n2. 20 January 2027');
  assert.ok(st.claims.some((c) => c.source === 1 && c.label !== 'Missing'), 'the reply produced points');
  assert.equal(E.unsupportedLang(st).unsupported, true, 'the request itself is still unread');
});

test('unsupportedLang is a pure read: it never changes the state and tolerates bad input', () => {
  const st = E.analyze(UNSUPPORTED.Telugu), before = JSON.stringify(st);
  E.unsupportedLang(st);
  assert.equal(JSON.stringify(st), before);
  for (const bad of [null, undefined, {}, { sources: [] }, { sources: [5], claims: [] }, { sources: ['x'] }, { sources: [''], claims: [] }, 'text']) {
    assert.doesNotThrow(() => E.unsupportedLang(bad));
    assert.equal(E.unsupportedLang(bad).unsupported, false);
  }
});

test('analyze() output for English and Hinglish is unchanged by the helper (same claims, same Evidence Lock)', () => {
  const st = E.analyze('We need a modern website for our bakery with an order form. Blog nahi chahiye. Budget 35 hazaar tak hai.');
  for (const c of st.claims.filter((x) => x.label === 'Confirmed')) assert.ok(E.verify(c, st.sources), c.field);
});

test('the benchmark is untouched: same numbers as before this round', () => {
  const r = Bench.run(E);
  assert.equal(Bench.summary(r), '50 cases, 274 gold items. Precision 98.7%, recall 82.8%, F1 90.1%. Evidence Lock 151/151 Confirmed claims verified (0 invented).');
  assert.equal(r.errors.filter((e) => e.j === 'overconfident').length, 0, '0 overconfident');
  assert.deepEqual(r.confirmedFalse.map((x) => x.id + ':' + x.quote), ['EN12:services page'], 'the one known false positive, unchanged');
  assert.equal(r.lock.invented, 0);
  assert.equal(r.lock.passed, 151);
});

/* ---------- 3. the notice and the collapsed panels in the page (real app.js, fake DOM) ---------- */
test('page: a Tamil request shows the amber notice, an English one hides it, a Hinglish one hides it', () => {
  const a = makeApp();
  a.run(UNSUPPORTED.Tamil);
  assert.equal(a.$('langnotice').hidden, false);
  assert.equal(a.$('langnotice').textContent, MSG);
  assert.match(a.$('status').textContent, /language was not recognised/);
  assert.equal(a.$('points').children.filter((n) => /confirmed/.test(String(n.className))).length, 0);
  a.run('We need a modern website for our bakery with an order form.');
  assert.equal(a.$('langnotice').hidden, true);
  assert.equal(a.$('langnotice').textContent, '');
  a.run(UNSUPPORTED.Spanish);
  assert.equal(a.$('langnotice').hidden, false);
  a.run('Humein apni dukaan ke liye ek simple website chahiye. Blog nahi chahiye.');
  assert.equal(a.$('langnotice').hidden, true);
  a.run('नमस्ते जी, आज मौसम बहुत अच्छा है।');
  assert.equal(a.$('langnotice').hidden, true);
});

test('page: the notice survives a restore from a saved copy', () => {
  const a = makeApp(); a.run(UNSUPPORTED.Arabic); a.$('save').checked = true; a.$('save').onchange();
  const b = makeApp(a.store.get('briefready'));
  assert.equal(b.$('langnotice').hidden, false);
});

test('page: one-line summaries say Ready to quote / Wait before quoting: N trap(s) and Dispute checks: X / 6 backed', () => {
  const a = makeApp();
  a.run('We need a website for a florist. Budget is Rs 30,000.');
  assert.match(a.$('risksummary').textContent, /^Wait before quoting: \d+ traps?$/);
  assert.match(a.$('disputescore').textContent, /^Dispute checks: \d \/ 6 backed$/);
  const b = makeApp();
  b.run('हमें अपने कोचिंग सेंटर के लिए एक आकर्षक वेबसाइट चाहिए जिसमें संपर्क फॉर्म हो। सामग्री हम लोग देंगे। गैलरी नहीं चाहिए। बजट 25 हज़ार रुपये है। 20 जनवरी 2027 तक चाहिए। तीन बार बदलाव मुफ़्त। होस्टिंग और डोमेन आप संभाल लेना। अप्रूवल हमारे डायरेक्टर वर्मा जी देंगे।');
  assert.equal(b.$('risksummary').textContent, 'Ready to quote');
});

/* ---------- 4. index.html structure and security invariants ---------- */
const HTML = read('index.html');
const at = (s) => { const i = HTML.indexOf(s); assert.ok(i >= 0, 'missing: ' + s); return i; };

test('index.html: Start here line is above Step 1; samples sit in a labelled row; all four demo buttons remain', () => {
  assert.ok(at('Start here — no login or account needed.') < at('id="h-in"'));
  assert.ok(at('Or load a sample:') > at('id="h-in"'));
  for (const id of ['example', 'exhi', 'exhn', 'exwa']) assert.match(HTML, new RegExp('<button id="' + id + '">'));
  const row = /class="row samples"[\s\S]*?<\/div>/.exec(HTML)[0];
  for (const id of ['exhi', 'exhn', 'exwa']) assert.ok(row.includes('id="' + id + '"'), id + ' is in the sample row');
  assert.ok(!row.includes('id="example"') && !row.includes('id="go"'));
});

test('index.html: risk list, dispute list and timeline are <details> that start closed', () => {
  for (const id of ['riskdetails', 'disputedetails', 'tldetails']) assert.match(HTML, new RegExp('<details id="' + id + '"(?![^>]*\\bopen\\b)[^>]*>'), id);
  assert.ok(at('id="quoterisk"') < at('id="riskdetails"') && at('id="riskdetails"') < at('id="riskbody"'));
  assert.ok(at('id="disputedetails"') < at('id="disputelist"'));
  assert.match(HTML, /<summary>Dispute Stress-Test · <span id="disputescore"[^>]*><\/span> — <span id="disputehint">click to expand<\/span><\/summary>/);
  assert.match(HTML, /<span id="risksummary"><\/span>/);
});

test('index.html: order inside Step 2 keeps #disputesim between #h-rev and #points, and the timeline comes after #points', () => {
  const rev = at('id="h-rev"'), notice = at('id="langnotice"'), risk = at('id="quoterisk"'), sim = at('id="disputesim"'), pts = at('id="points"'), tl = at('id="timeline"');
  assert.ok(rev < notice && notice < risk && risk < sim && sim < pts && pts < tl);
  assert.ok(at('Stress-test against 6 common disputes') > rev && at('Stress-test against 6 common disputes') < pts);
  assert.ok(tl < at('id="h-ai"'), 'the timeline is inside Step 2, above the AI section');
  assert.ok(!/<section[^>]*aria-labelledby="h-tl"/.test(HTML), 'no separate timeline card any more');
});

test('index.html: the notice is a hidden amber status line and AI Second Read is labelled experimental', () => {
  assert.match(HTML, /<p id="langnotice" class="note langnotice" role="status" aria-live="polite" hidden><\/p>/);
  assert.match(HTML, /<h2 id="h-ai">AI Second Read[^<]*<span class="exptag">experimental, untested against live Groq API<\/span><\/h2>/);
});

test('invariants: CSPs, no runtime library, no HTML-string sinks, preserved test anchors', () => {
  const csp = (f) => /Content-Security-Policy" content="([^"]+)"/.exec(read(f))[1];
  assert.equal(csp('client.html').match(/connect-src [^;]+/)[0], "connect-src 'none'");
  assert.equal(csp('index.html').match(/connect-src [^;]+/)[0], 'connect-src https://api.groq.com');
  for (const f of ['index.html', 'client.html']) {
    const tags = [...read(f).matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    assert.ok(tags.length && tags.every((t) => /^<script src="[a-z.]+\.js"><\/script>$|^<script src="[a-z.]+\.js">$/.test(t) && !/https?:/.test(t)), f + ' ' + tags.join(' '));
  }
  for (const f of ['app.js', 'engine.js', 'ai.js', 'seal.js', 'client.js', 'bench.js', 'index.html', 'client.html']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read(f)), f);
  assert.match(APP, /const HINGLISH = '/); assert.match(APP, /const HINDI = '/); assert.match(APP, /\$\('sample3'\)\.onclick/);
  assert.ok(!/localStorage|fetch\(|XMLHttpRequest/.test(read('engine.js')));
});

/* ---------- 5. README ---------- */
const README = read('README.md');
test('README: Round 3 header, quickstart commands, honest Round 2 to Round 3 mapping and git timeline', () => {
  assert.match(README.split('\n')[2], /Round 3/);
  assert.ok(!/Round 2\./.test(README.split('\n')[2]));
  for (const cmd of ['open index.html', 'node --test tests/*.test.js', 'node tests/benchmark.js', 'node tests/render-check.js', 'git clone']) assert.ok(README.includes(cmd), cmd);
  assert.match(README, /tests\/overlap\.js` checks that no benchmark input duplicates a unit-test input/);
  assert.match(README, /## Round 2 -> Round 3 improvements/);
  for (const w of ['Client Answer Link v2', 'Scope Change Guard v2', 'Phase 3', 'Phase 4', 'Phase 5']) assert.ok(README.includes(w), w);
  assert.match(README, /declared unsupported instead of guessed|not guessed/i);
  assert.match(README, /## Git timeline/);
  assert.match(README, /Language not recognised/);
});
