/* Phase 5, Feature B: Adversarial Dispute Stress-Test Simulator (disputeSim, disputeScore) and its panel in Step 2.
   None of these inputs may repeat a benchmark request (node tests/benchmark.js prints the overlap count). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const run = (input, sealed) => { const st = typeof input === 'string' ? E.analyze(input) : input; return { st, by: Object.fromEntries(E.disputeSim(st, sealed).map((r) => [r.id, r])) }; };
const IDS = ['revisions', 'hosting', 'budget', 'deadline', 'self', 'postapproval'];
const ATTACKS = {
  revisions: 'Client demands 4th free edit',
  hosting: 'Client assumes hosting is included',
  budget: 'Client claims price was a maximum cap or undefined',
  deadline: 'Client demands early launch',
  self: 'Client denies asking for an item you proposed in chat',
  postapproval: 'Client claims agreed brief never said that'
};
const SETTLED = 'Pottery studio needs a booking website. Two rounds of revisions included. Hosting and domain: the client will arrange and pay. Budget is Rs 45,000. Launch on 9 June 2027.';

/* ---------- shape ---------- */
test('disputeSim returns the six scenarios in a fixed order with exactly five fields each', () => {
  const res = E.disputeSim(E.analyze(SETTLED), false);
  assert.equal(res.length, 6);
  assert.deepEqual(res.map((r) => r.id), IDS);
  for (const r of res) {
    assert.deepEqual(Object.keys(r).sort(), ['attack', 'evidence', 'id', 'reason', 'status']);
    assert.equal(r.attack, ATTACKS[r.id]);
    assert.ok(r.status === 'shielded' || r.status === 'exposed');
    assert.ok(typeof r.reason === 'string' && /[.!?]$/.test(r.reason));
  }
});

test('a fully settled brief is protected on 6 of 6 only when an intact seal is passed', () => {
  const st = E.analyze(SETTLED);
  assert.equal(E.disputeScore(E.disputeSim(st, true)).headline, 'Dispute checks: 6 / 6 backed');
  const open = E.disputeSim(st, false);
  assert.deepEqual(E.disputeScore(open), { shielded: 5, total: 6, headline: 'Dispute checks: 5 / 6 backed' });
  const post = open.find((r) => r.id === 'postapproval');
  assert.equal(post.status, 'exposed');
  assert.equal(post.evidence, null);
  assert.match(post.reason, /No intact Approval Seal/);
});

test('post-approval protection needs hasSeal to be exactly true', () => {
  const st = E.analyze(SETTLED);
  for (const v of [false, undefined, null, 0, 1, 'true', {}, []]) assert.equal(E.disputeSim(st, v).find((r) => r.id === 'postapproval').status, 'exposed', String(v));
  assert.equal(E.disputeSim(st, true).find((r) => r.id === 'postapproval').status, 'shielded');
});

test('an empty or malformed state never throws and is exposed on all six', () => {
  for (const bad of [null, undefined, {}, { claims: 'x' }, { claims: [], sources: [] }, E.analyze('')]) {
    const res = E.disputeSim(bad, true);
    assert.equal(res.length, 6);
    assert.ok(res.every((r) => r.status === 'exposed'), JSON.stringify(bad));
  }
});

/* ---------- the Evidence Lock rule ---------- */
test('every shielded result points at a live Confirmed claim that passes verify()', () => {
  const st = E.analyze(SETTLED);
  for (const r of E.disputeSim(st, true)) {
    assert.equal(r.status, 'shielded');
    const c = st.claims.find((x) => x.id === r.evidence.claimId);
    assert.ok(c && !c.dropped && c.label === 'Confirmed' && E.verify(c, st.sources), r.id);
    assert.equal(st.sources[r.evidence.source].slice(r.evidence.start, r.evidence.end), r.evidence.quote);
  }
});

test('a Confirmed claim whose quote no longer matches its source cannot shield', () => {
  const st = E.analyze(SETTLED);
  const rev = st.claims.find((c) => c.key === 'm:revisions' && c.label === 'Confirmed');
  rev.quote = 'Five rounds of revisions included';
  assert.equal(E.verify(rev, st.sources), false);
  const r = run(st, true).by.revisions;
  assert.equal(r.status, 'exposed');
  assert.equal(r.evidence.source, null);
  assert.equal(r.evidence.start, -1);
  assert.match(r.reason, /no longer matches/);
});

test('a budget you typed in yourself, without the client\'s words, does not shield', () => {
  const st = E.analyze(SETTLED);
  const budget = st.claims.find((c) => c.key === 'budget' && c.label === 'Confirmed');
  Object.assign(budget, { origin: 'user', value: 'Rs 99,999', source: null, start: -1, end: -1, quote: '' });
  const r = run(st, false).by.budget;
  assert.equal(r.status, 'exposed');
  assert.equal(r.evidence.source, null);
  assert.match(r.reason, /added or edited by you/);
});

test('dropped claims are ignored', () => {
  const st = E.analyze(SETTLED);
  for (const c of st.claims) if (c.key === 'budget') c.dropped = true;
  assert.equal(run(st, false).by.budget.status, 'exposed');
});

test('your own proposal can never shield, even if its label is forced to Confirmed', () => {
  const chat = 'Client: Need a catalogue site for my bakery.\nMe: Shall I add a loyalty programme and a blog?';
  const st = E.analyze(chat);
  const mine = st.claims.filter((c) => c.origin === 'self');
  assert.ok(mine.length >= 1);
  const before = run(st, false).by.self;
  assert.equal(before.status, 'exposed');
  for (const c of mine) c.label = 'Confirmed';
  assert.equal(run(st, false).by.self.status, 'exposed');
});

/* ---------- 1. revisions ---------- */
test('revisions: a written number of rounds shields, number words and Hinglish count too', () => {
  assert.equal(run('Need a landing page for a gym. Four rounds of revisions included.').by.revisions.status, 'shielded');
  assert.equal(run('Mujhe ek brochure site chahiye. Teen baar changes free rahenge.').by.revisions.status, 'shielded');
});

test('revisions: a cap of 4 or more says the protection starts after that round', () => {
  const r = run('Need a landing page for a gym. Five rounds of revisions included.').by.revisions;
  assert.equal(r.status, 'shielded');
  assert.match(r.reason, /5 rounds/);
  assert.match(r.reason, /after round 5/);
});

test('revisions: unlimited wording exposes the brief even beside a written number, and points at the words', () => {
  const st = E.analyze('Need a landing page for a gym. Three rounds of revisions included. I expect unlimited revisions though.');
  const r = run(st, false).by.revisions;
  assert.equal(r.status, 'exposed');
  assert.equal(r.evidence.quote, 'unlimited revisions');
  assert.equal(st.sources[0].slice(r.evidence.start, r.evidence.end), 'unlimited revisions');
  assert.equal(r.evidence.claimId, null);
});

test('revisions: "until I am happy" and "as many as I want" style wording is exposed', () => {
  assert.equal(run('Brochure site for a tutor. Revisions until I am happy.').by.revisions.status, 'exposed');
  assert.equal(run('Brochure site for a tutor. Changes as many as I want.').by.revisions.status, 'exposed');
  assert.equal(run('Brochure site for a tutor. Jitne baar changes chahiye honge.').by.revisions.status, 'exposed');
});

test('revisions: a negated mention of unlimited changes is not read as an attack', () => {
  const r = run('Brochure site for a tutor. We do not want unlimited revisions. Two rounds of revisions included.').by.revisions;
  assert.equal(r.status, 'shielded');
});

test('revisions: no mention at all is exposed and points at the Missing point', () => {
  const st = E.analyze('Brochure site for a tutor.');
  const r = run(st, false).by.revisions;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /No limit on rounds of changes/);
  const c = st.claims.find((x) => x.id === r.evidence.claimId);
  assert.equal(c.label, 'Missing');
});

/* ---------- 2. hosting ---------- */
test('hosting: who handles it, or an exclusion, shields; a bare mention does not', () => {
  assert.equal(run('Site for a gym. Hosting and domain: the client will provide.').by.hosting.status, 'shielded');
  assert.equal(run('Site for a gym. No hosting needed.').by.hosting.status, 'shielded');
  const bare = run('Site for a gym with hosting.').by.hosting;
  assert.equal(bare.status, 'exposed');
  assert.match(bare.reason, /nothing says who arranges and pays/);
});

test('hosting: never mentioned is exposed', () => {
  const r = run('Site for a gym.').by.hosting;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /never mentioned/);
});

/* ---------- 3. budget ---------- */
test('budget: a firm figure shields; a ceiling, a range or a hedge does not', () => {
  assert.equal(run('Shop site for a tailor. Budget is Rs 22,000.').by.budget.status, 'shielded');
  for (const t of ['Shop site for a tailor. Budget around 22k.', 'Shop site for a tailor. Budget 22k tak.', 'Shop site for a tailor. Budget is 20-25k.']) {
    const r = run(t).by.budget;
    assert.equal(r.status, 'exposed', t);
    assert.match(r.reason, /ceiling, a range or a hedge/);
  }
});

test('budget: two different budgets quote both and are exposed', () => {
  const r = run('Shop site for a tailor. Budget is Rs 22,000. Budget is Rs 38,500.').by.budget;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /22,000/);
  assert.match(r.reason, /38,500/);
});

test('budget: no figure at all is exposed', () => {
  assert.match(run('Shop site for a tailor.').by.budget.reason, /never gave a budget figure/);
});

/* ---------- 4. deadline ---------- */
test('deadline: a calendar date shields; festival or relative wording does not', () => {
  assert.equal(run('Shop site for a tailor. Launch on 14 August 2027.').by.deadline.status, 'shielded');
  assert.equal(run('Shop site for a tailor. It must be live by Diwali.').by.deadline.status, 'exposed');
  assert.equal(run('Dukaan ki website chahiye. Diwali se pehle chahiye.').by.deadline.status, 'exposed');
  assert.equal(run('Shop site for a tailor. Needed within 3 weeks.').by.deadline.status, 'exposed');
});

test('deadline: a calendar date that sits beside a relative phrase is exposed and quotes the relative phrase', () => {
  const r = run('Shop site for a tailor. Launch on 14 August 2027, ideally next week.').by.deadline;
  assert.equal(r.status, 'exposed');
  assert.equal(r.evidence.quote, 'next week');
  assert.match(r.reason, /"14 August 2027"/);
});

test('deadline: two different dates are a conflict and exposed', () => {
  const r = run('Shop site for a tailor. Launch on 14 August 2027. Launch on 3 October 2027.').by.deadline;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /14 August 2027/);
  assert.match(r.reason, /3 October 2027/);
});

/* ---------- 5. self-proposals ---------- */
test('self-proposal: an item you offered in chat that the client never confirmed is exposed with its words and speaker', () => {
  const chat = 'Client: Need a catalogue site for my bakery.\nMe: Shall I add a loyalty programme and a blog?\nClient: ok';
  const st = E.analyze(chat);
  const r = run(st, false).by.self;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /You proposed/);
  assert.match(r.reason, /\(Me\)/);
  assert.equal(chat.slice(r.evidence.start, r.evidence.end), r.evidence.quote);
  const c = st.claims.find((x) => x.id === r.evidence.claimId);
  assert.ok(c.origin === 'self' && c.label === 'Unclear');
});

test('self-proposal: a bare "ok" is not confirmation, a named confirmation is', () => {
  const asked = 'Client: Need a salon site.\nMe: I can add online booking.\n';
  assert.equal(run(asked + 'Client: ok').by.self.status, 'exposed');
  const yes = run(asked + 'Client: Yes, add the online booking.');
  assert.equal(yes.by.self.status, 'shielded');
  assert.ok(yes.st.sources[0].slice(yes.by.self.evidence.start, yes.by.self.evidence.end).length > 0);
});

test('self-proposal: with no confirmed deliverable or feature from the client there is nothing to show they asked', () => {
  const r = run('Hello there.', false).by.self;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /nothing to show/);
});

/* ---------- 6. post-approval ---------- */
test('post-approval: a sealed brief with no confirmed client point is still exposed', () => {
  const st = E.analyze('Hello there.');
  const r = run(st, true).by.postapproval;
  assert.equal(r.status, 'exposed');
  assert.match(r.reason, /no point in it is confirmed/);
});

test('post-approval: the shield names the seal when the app has one', () => {
  const st = E.analyze(SETTLED);
  st.lastSeal = { id: 'BR-TEST-0000-0000-0000', text: 'x', quote: 'approved' };
  const r = run(st, true).by.postapproval;
  assert.equal(r.status, 'shielded');
  assert.equal(r.evidence.sealId, 'BR-TEST-0000-0000-0000');
  assert.match(r.reason, /BR-TEST-0000-0000-0000/);
});

/* ---------- determinism, purity, no invention ---------- */
test('disputeSim is deterministic and does not change the state', () => {
  const st = E.analyze(SETTLED + ' Revisions until I am happy.');
  const snap = JSON.stringify(st);
  const a = E.disputeSim(st, true), b = E.disputeSim(st, true);
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(st), snap);
});

test('reasons add no price or date: every number in them comes from the brief text (or is the 4th edit or a round count)', () => {
  const st = E.analyze(SETTLED);
  const text = st.sources.join(' ');
  for (const r of E.disputeSim(st, true)) {
    for (const n of r.reason.replace(/step 8/, '').match(/\d[\d,]*/g) || []) assert.ok(text.includes(n) || n === '4' || n === '2', r.id + ': ' + n);
  }
  const gaps = E.disputeSim(E.analyze('Shop site for a tailor.'), false);
  for (const r of gaps) assert.ok(!/\d/.test(r.reason.replace(/4th|step 8/g, '')), r.id + ': ' + r.reason);
});

test('disputeScore counts shielded results and handles junk input', () => {
  assert.deepEqual(E.disputeScore([]), { shielded: 0, total: 0, headline: 'Dispute checks: 0 / 0 backed' });
  assert.deepEqual(E.disputeScore(null), { shielded: 0, total: 0, headline: 'Dispute checks: 0 / 0 backed' });
  assert.equal(E.disputeScore([{ status: 'shielded' }, { status: 'exposed' }]).headline, 'Dispute checks: 1 / 2 backed');
});

test('the Hinglish demo from the page: budget ceiling and Diwali wording are exposed, matching the quote-risk banner', () => {
  const st = E.analyze('Humein apni dukaan ke liye ek simple website chahiye jisme online order form ho. Teen baar changes free rahenge. Hosting aur domain tum sambhal lena. Budget 35 hazaar tak hai. Diwali se pehle chahiye.');
  const { by } = run(st, false);
  assert.equal(by.budget.status, 'exposed');
  assert.equal(by.deadline.status, 'exposed');
  const trapIds = E.quoteRisk(st).traps.map((t) => t.id);
  assert.ok(trapIds.includes('budget') && trapIds.includes('deadline'));
  assert.equal(by.revisions.status, 'shielded');
  assert.equal(by.hosting.status, 'shielded');
});

/* ---------- the panel: static guards (render-check.js covers 375px in a real browser) ---------- */
test('index.html has the stress-test panel inside Step 2, before the list of points', () => {
  const html = read('index.html');
  const rev = html.indexOf('id="h-rev"'), panel = html.indexOf('Stress-test against 6 common disputes'), pts = html.indexOf('id="points"');
  assert.ok(rev > 0 && panel > rev && panel < pts);
  for (const id of ['disputesim', 'disputescore', 'disputelist']) assert.ok(html.includes('id="' + id + '"'), id);
});

test('the CSP is unchanged and no library or inline script was added', () => {
  const html = read('index.html');
  assert.ok(html.includes('content="default-src \'self\'; script-src \'self\'; style-src \'self\'; connect-src https://api.groq.com; img-src \'self\' data:"'));
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(scripts.length > 0 && scripts.every((t) => /src="[a-z.]+\.js"/.test(t)), scripts.join(' '));
  assert.equal(/<style|style="/.test(html.replace(/<meta[^>]*>/g, '')), false);
});

test('the panel is built with textContent only: no innerHTML-style sinks in app.js, and app.js still compiles', () => {
  const app = read('app.js');
  const body = app.slice(app.indexOf('function renderDispute'), app.indexOf('function renderSealChain'));
  assert.ok(body.length > 200);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(/.test(body), false);
  assert.ok(/textContent/.test(body));
  assert.doesNotThrow(() => new vm.Script(app, { filename: 'app.js' }));
  for (const f of ['engine.js', 'seal.js', 'client.js', 'ai.js']) assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
});

test('engine.js stays free of network and storage calls', () => {
  assert.equal(/\bfetch\(|XMLHttpRequest|WebSocket|localStorage|\bimport\(/.test(read('engine.js')), false);
});

test('the panel has 375px-safe styles: wrapping rows and buttons', () => {
  const css = read('styles.css');
  assert.match(css, /\.drow\{[^}]*overflow-wrap:anywhere/);
  assert.match(css, /button\.dgo\{[^}]*white-space:normal/);
});

test('Feature A + B integration: spoken Indian fractions shield or expose budget disputes accurately', () => {
  const shielded = E.analyze('Boutique site. Budget is sawa do lakh. Two rounds of edits. Hosting is ready. Launch on 28 April 2027.');
  const r1 = E.disputeSim(shielded, false);
  const b1 = r1.find((x) => x.id === 'budget');
  assert.equal(b1.status, 'shielded');
  assert.match(b1.reason, /sawa do lakh/i);

  const ceiling = E.analyze('Boutique site. Budget is sawa do lakh tak. Launch on 28 April 2027.');
  const r2 = E.disputeSim(ceiling, false);
  assert.equal(r2.find((x) => x.id === 'budget').status, 'exposed');
});
