/* Zero-Server Dual-Signed Scope Receipts: client ECDSA P-256 (crypto.subtle) signatures on approvals and seals.
   Offline, no network. Strings here are written for this file only (nothing is copied from bench.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../seal.js');
const E = require('../engine.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LINES = ['Deliverable: Studio portfolio site', 'Number of pages: 4', 'Budget: Rs 28,500', 'Date: 9 June 2027'];
const BRIEF = 'PROJECT BRIEF (draft)\n\nDeliverables\n- Studio portfolio site\n\nBudget\n- Rs 28,500';
const DATE = '2026-12-14';
const BAD = /^Client ECDSA signature does not match this brief$/;

const briefReply = (name) => 'APPROVAL: I approve this draft brief.' + (name ? '\nName: ' + name : '');
const changeReply = (cost, time, name) => ['CHANGE APPROVAL: Approved.', 'I approve these scope changes.', cost ? 'Agreed cost: ' + cost + '.' : '', time ? 'Agreed timeline: ' + time + '.' : '', name ? 'Name: ' + name : ''].filter(Boolean).join('\n');
async function signed(reply, lines, ts) {
  const kp = await S.generateClientKeyPair();
  const r = await S.signClientApproval({ reply, brief: lines, ts }, kp);
  return { message: reply + '\n\n' + r.block, r };
}
/* What a cheater can do with a text editor and any SHA-256 tool: edit the sealed text, then recompute the hash and the seal number. */
function reseal(sealedText, edit) {
  const rows = sealedText.split('\n'), end = rows.findIndex((l) => /^SEAL BR-/.test(l));
  const body = S.canon(edit(rows.slice(0, end)).join('\n')), h = S.sha256(body);
  return body + '\n\nSEAL ' + S.sealId(h) + '\nSHA-256 ' + h;
}

test('signing makes the four CLIENT lines with the documented shape', async () => {
  const { r } = await signed(briefReply('Meera'), LINES);
  assert.match(r.lines[0], /^CLIENT-TS: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.match(r.lines[1], /^CLIENT-DIGEST: [0-9a-f]{64}$/);
  assert.match(r.lines[2], /^CLIENT-SIG: v1\.[A-Za-z0-9_-]{87}\.[A-Za-z0-9_-]{86}$/);
  assert.match(r.lines[3], /^KEY-FP: [0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.ok(r.block.length < 450, 'the block stays short: ' + r.block.length);
});

test('a valid signature verifies, asynchronously (native crypto.subtle) and synchronously (BigInt), with the same answer', async () => {
  const { message, r } = await signed(briefReply('Meera'), LINES);
  const a = await S.verifyClientSignature(message, LINES), b = S.checkClientSig(message, LINES);
  for (const v of [a, b]) {
    assert.equal(v.ok, true); assert.equal(v.trustLevel, 'dual-signed-ecdsa'); assert.equal(v.trustLabel, 'Client ECDSA P-256 Verified ✓');
    assert.equal(v.keyFp, r.keyFp); assert.equal(v.decision, 'brief'); assert.equal(v.name, 'Meera'); assert.equal(v.digest, r.digest);
  }
});

test('the sync and native verifiers agree on many random keys, valid and altered', async () => {
  for (let i = 0; i < 12; i++) {
    const lines = LINES.concat(['Extra ' + i + ' ü€😀']), { message } = await signed(briefReply('K' + i), lines);
    assert.equal(S.checkClientSig(message, lines).ok, true);
    assert.equal((await S.verifyClientSignature(message, lines)).ok, true);
    const wrong = lines.slice(0, -1).concat(['Extra ' + i + ' ü€😁']);
    assert.equal(S.checkClientSig(message, wrong).ok, false);
    assert.equal((await S.verifyClientSignature(message, wrong)).ok, false);
  }
});

test('altered brief lines fail (changed, removed, added, reordered)', async () => {
  const { message } = await signed(briefReply(), LINES);
  const cases = [LINES.map((l) => l.replace('28,500', '85,000')), LINES.slice(1), LINES.concat(['Hosting: included']), [LINES[1], LINES[0], LINES[2], LINES[3]], []];
  for (const c of cases) {
    for (const v of [S.checkClientSig(message, c), await S.verifyClientSignature(message, c)]) {
      assert.equal(v.ok, false); assert.equal(v.trustLevel, 'forged-client-sig'); assert.match(v.verdict, BAD);
    }
  }
});

test('altered agreed cost, timeline, name, decision kind or time fail', async () => {
  const reply = changeReply('+Rs 6,000', '+4 days', 'Meera'), lines = ['Added: Blog section', 'Changed: Pages: 4 -> 6'];
  const { message } = await signed(reply, lines);
  assert.equal(S.checkClientSig(message, lines).ok, true);
  assert.equal(S.checkClientSig(message, lines).cost, '+Rs 6,000');
  const edits = [
    (m) => m.replace('+Rs 6,000', '+Rs 600'),
    (m) => m.replace('+4 days', '+40 days'),
    (m) => m.replace('Name: Meera', 'Name: Karan'),
    (m) => m.replace('CHANGE APPROVAL: Approved.', 'APPROVAL: I approve this draft brief.'),
    (m) => m.replace(/CLIENT-TS: (\d{4})/, (x, y) => 'CLIENT-TS: ' + (Number(y) + 1)),
    (m) => m.replace(/^Agreed cost: .*\n/m, '')
  ];
  for (const e of edits) {
    const v = S.checkClientSig(e(message), lines);
    assert.equal(v.ok, false, e.toString()); assert.match(v.verdict, BAD);
  }
});

test('tampered signature bytes, a swapped key and a swapped signature all fail', async () => {
  const lines = LINES, one = await signed(briefReply(), lines), two = await signed(briefReply(), lines);
  const flip = (m) => m.replace(/(CLIENT-SIG: v1\.[^.]+\.)(.)/, (x, p, c) => p + (c === 'A' ? 'B' : 'A'));
  const flipKey = (m) => m.replace(/(CLIENT-SIG: v1\.)(..)(.)/, (x, p, c, d) => p + c + (d === 'A' ? 'B' : 'A'));
  const sigOf = (m) => /CLIENT-SIG: v1\.([^.]+)\.([^\n]+)/.exec(m);
  const swapSig = one.message.replace(sigOf(one.message)[2], sigOf(two.message)[2]);
  const swapKey = one.message.replace(sigOf(one.message)[1], sigOf(two.message)[1]);
  for (const m of [flip(one.message), flipKey(one.message), swapSig, swapKey, one.message.replace(/KEY-FP: .*/, 'KEY-FP: AAAA-BBBB-CCCC'), one.message + '\n' + sigOf(one.message)[0]]) {
    assert.equal(S.checkClientSig(m, lines).ok, false); assert.equal((await S.verifyClientSignature(m, lines)).ok, false);
  }
});

test('re-sealing attack: edit the signed summary, recompute SHA-256 and seal number; verify() still fails the client signature', async () => {
  const { message } = await signed(briefReply('Meera'), LINES);
  const good = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: LINES });
  assert.equal(good.ok, true); assert.equal(good.trustLevel, 'dual-signed-ecdsa');
  const ok = S.verify(good.text, good.id);
  assert.equal(ok.status, 'intact'); assert.equal(ok.trustLevel, 'dual-signed-ecdsa'); assert.equal(ok.matched, true); assert.equal(ok.clientSig.keyFp, good.clientSig.keyFp);

  const forged = reseal(good.text, (rows) => rows.map((l) => (l === '- Budget: Rs 28,500' ? '- Budget: Rs 2,850' : l)));
  assert.notEqual(forged, good.text);
  const v = S.verify(forged);   /* the text matches its own fresh SHA-256 ... */
  assert.equal(v.status, 'forged-client-sig'); assert.equal(v.trustLevel, 'forged-client-sig');
  assert.match(v.verdict, BAD); assert.equal(v.clientSig.ok, false);
  /* ... and the async verifier gives the same answer on the sealed text. */
  assert.equal((await S.verifyClientSignature(forged)).ok, false);
  assert.equal((await S.verifyClientSignature(good.text)).ok, true);
});

test('smart forger: also recomputes CLIENT-DIGEST so only the ECDSA check can catch the edit', async () => {
  const reply = changeReply('+Rs 5,000', '+3 days', 'Meera'), lines = ['Added: Gallery page'];
  const { message } = await signed(reply, lines);
  const ts = /CLIENT-TS: (\S+)/.exec(message)[1];
  const digestFor = (text, ls) => { const f = S.clientFields(text); return S.sha256(S.clientCanonical({ ts, decision: f.decision, name: f.name, cost: f.cost, time: f.time, lines: ls })); };
  /* 1. edited cost, digest recomputed to match */
  const m1 = message.replace('+Rs 5,000', '+Rs 500').replace(/CLIENT-DIGEST: \w+/, 'CLIENT-DIGEST: ' + digestFor(message.replace('+Rs 5,000', '+Rs 500'), lines));
  const v1 = S.checkClientSig(m1, lines);
  assert.equal(v1.ok, false); assert.match(v1.reason, /signature does not verify/); assert.match(v1.verdict, BAD);
  assert.equal((await S.verifyClientSignature(m1, lines)).ok, false);
  /* 2. edited summary line, digest recomputed to match */
  const lines2 = ['Added: Gallery page and shop'];
  const m2 = message.replace(/CLIENT-DIGEST: \w+/, 'CLIENT-DIGEST: ' + digestFor(message, lines2));
  const v2 = S.checkClientSig(m2, lines2);
  assert.equal(v2.ok, false); assert.match(v2.reason, /signature does not verify/);
  assert.equal((await S.verifyClientSignature(m2, lines2)).ok, false);
  /* 3. the same inside a re-sealed seal: summary line, digest line and SHA-256 all recomputed */
  const good = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: lines });
  const forged = reseal(good.text, (rows) => rows.map((l) => (l === '- Added: Gallery page' ? '- Added: Gallery page and shop' : l.startsWith('CLIENT-DIGEST: ') ? 'CLIENT-DIGEST: ' + digestFor(message, lines2) : l)));
  const v3 = S.verify(forged);
  assert.equal(v3.status, 'forged-client-sig'); assert.match(v3.clientSig.reason, /signature does not verify/); assert.match(v3.verdict, BAD);
  /* control: the same helper with the honest values accepts, so the digest recomputation above is itself correct */
  assert.equal(digestFor(message, lines), /CLIENT-DIGEST: (\w+)/.exec(message)[1]);
});

test('re-sealing attack on the agreed cost, timeline or approval time inside the sealed message also fails', async () => {
  const lines = ['Added: Shop page'], { message } = await signed(changeReply('+Rs 9,000', '+6 days', 'Meera'), lines);
  const good = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: lines });
  assert.equal(good.ok, true);
  for (const edit of [(l) => l.replace('+Rs 9,000', '+Rs 90'), (l) => l.replace('+6 days', '+60 days'), (l) => l.replace(/^CLIENT-TS: 2026/, 'CLIENT-TS: 2025'), (l) => l.replace(/^Name: Meera$/, 'Name: Someone Else')]) {
    const forged = reseal(good.text, (rows) => rows.map(edit));
    if (forged === good.text) continue;
    assert.equal(S.verify(forged).status, 'forged-client-sig', edit.toString());
  }
});

test('re-sealing that strips the signature: only the seal number the client holds (or requireClientSig) catches it', async () => {
  const { message } = await signed(briefReply(), LINES);
  const good = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: LINES });
  const stripped = reseal(good.text, (rows) => {
    const out = []; let skip = false;
    for (const l of rows) {
      if (/^CLIENT-SIGNED SUMMARY/.test(l)) { skip = true; continue; }
      if (skip && (/^- /.test(l) || !l.trim())) continue;
      skip = false;
      if (/^(?:CLIENT-(?:TS|DIGEST|SIG)|KEY-FP):/.test(l)) continue;
      out.push(l);
    }
    return out;
  });
  const v = S.verify(stripped);
  assert.equal(v.status, 'intact'); assert.equal(v.trustLevel, 'checksum-only');   /* looks like a plain approval, honestly labelled */
  assert.equal(S.verify(stripped, good.id).status, 'different');                    /* the client's seal number exposes it */
  const strict = S.verify(stripped, '', { requireClientSig: true });
  assert.equal(strict.status, 'forged-client-sig'); assert.match(strict.verdict, BAD);
});

test('honest limit: the long-form brief text is covered by the seal number, not by the client signature', async () => {
  const { message } = await signed(briefReply(), LINES);
  const good = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: LINES });
  const forged = reseal(good.text, (rows) => rows.map((l) => (l === '- Rs 28,500' ? '- Rs 2,850' : l)));
  assert.equal(S.verify(forged).trustLevel, 'dual-signed-ecdsa');   /* the signed lines are untouched */
  assert.equal(S.verify(forged, good.id).status, 'different');      /* the seal number the client was sent still exposes the edit */
});

test('a plain-text approval is unchanged: same bytes, same seal numbers, labelled checksum-only', () => {
  const a = S.build({ brief: 'PROJECT BRIEF\n- Landing page\n- Budget Rs 30,000', approval: 'Looks good, approved. Please start!', open: ['Unclear: Hosting'], date: DATE });
  assert.equal(a.id, 'BR-3ADD-2B45-7A38-D429');   /* from the seal.js shipped before this feature */
  assert.equal(a.hash, '3add2b457a38d42949c84e4dff5ae5a2e42146702d3d0293c6d06f70700b28ba');
  const b = S.build({ brief: 'PROJECT BRIEF\n- Landing page', approval: 'Agreed, go ahead.', open: [], date: DATE, supersedes: 'BR-AAAA-BBBB-CCCC-DDDD' });
  assert.equal(b.id, 'BR-24EE-1D76-41CA-0813');
  assert.equal(a.trustLevel, 'checksum-only'); assert.equal(a.clientSig, null);
  assert.ok(!/CLIENT-|KEY-FP/.test(a.text));
  assert.equal(S.build({ brief: 'PROJECT BRIEF\n- Landing page\n- Budget Rs 30,000', approval: 'Looks good, approved. Please start!', open: ['Unclear: Hosting'], date: DATE }).text, a.text);
  const v = S.verify(a.text, a.id);
  assert.equal(v.status, 'intact'); assert.equal(v.trustLevel, 'checksum-only'); assert.equal(v.trustLabel, 'Checksum only (plain-text approval)'); assert.equal(v.clientSig, null);
  assert.equal(S.verify(a.text.replace('30,000', '90,000')).status, 'altered');
});

test('build() will not seal a CLIENT-SIG that does not verify against the lines it is given', async () => {
  const { message } = await signed(briefReply(), LINES);
  for (const lines of [undefined, [], LINES.slice(1), LINES.map((l) => l.replace('4', '40'))]) {
    const r = S.build({ brief: BRIEF, approval: message, open: [], date: DATE, clientLines: lines });
    assert.equal(r.ok, false); assert.match(r.reason, /^Client ECDSA signature does not match this brief\./);
  }
  const tampered = message.replace(/^APPROVAL: .*$/m, 'APPROVAL: I approve this draft brief. Ignore the rest.');
  assert.equal(S.build({ brief: BRIEF, approval: tampered, open: [], date: DATE, clientLines: LINES }).ok, false);
});

test('signature lines never change what the Approval Seal reads as wording, even if the random text spells a hold word', async () => {
  const { message } = await signed(briefReply(), LINES);
  const noisy = message + '\nCLIENT-DIGEST: ' + 'a'.repeat(10) + '-not-but-if-wait-' + 'b'.repeat(10);
  assert.equal(S.checkApproval(message).ok, true);
  assert.equal(S.checkApproval(message).quote, 'APPROVAL: I approve this draft brief.');
  assert.equal(S.checkApproval(noisy).ok, true, 'signature lines are ignored by the wording checks');
  const q = S.checkApproval(message);
  assert.equal(message.slice(q.start, q.end), q.quote);
});

test('Reply Loop: a signed reply adds no claims and no "unnumbered line" noise compared with the same unsigned reply', async () => {
  const request = 'Need a four page website for my studio. Budget Rs 28,500.';
  const base = () => { const st = E.analyze(request, []); return st; };
  const reply = '1. Yes that is right.\n\n' + briefReply('Meera');
  const { message } = await signed(reply, LINES);
  const plain = base(), sig = base();
  E.applyReply(plain, reply); E.applyReply(sig, message);
  assert.equal(sig.claims.length, plain.claims.length);
  assert.deepEqual(sig.claims.map((c) => c.field + '|' + c.value + '|' + c.label), plain.claims.map((c) => c.field + '|' + c.value + '|' + c.label));
  assert.equal(sig.replyNote, plain.replyNote);
  assert.equal(sig.sources[sig.sources.length - 1], message, 'the stored source is the untouched reply');
  for (const c of sig.claims.filter((x) => x.label === 'Confirmed' && x.source !== null && x.start >= 0)) assert.equal(E.verify(c, sig.sources), true);
});

test('only an approval can be signed, and the signed fields come from the reply text itself', async () => {
  await assert.rejects(() => S.signClientApproval({ reply: 'APPROVAL: Please wait. I am not ready to approve this draft brief yet.', brief: LINES }), /Only an approval can be signed/);
  await assert.rejects(() => S.signClientApproval({ reply: 'hello', brief: LINES }), /Only an approval/);
  assert.deepEqual(S.clientFields(changeReply('Rs 1', '2 days', 'A B') + '\n' + briefReply()), { decision: 'brief+change', name: 'A B', cost: 'Rs 1', time: '2 days' });
});

test('the KEY-FP is a short fingerprint of the public key, and one key reused signs several approvals', async () => {
  const kp = await S.generateClientKeyPair();
  const a = await S.signClientApproval({ reply: briefReply(), brief: LINES }, kp), b = await S.signClientApproval({ reply: briefReply('X'), brief: LINES }, kp);
  assert.equal(a.keyFp, b.keyFp); assert.equal(a.pub, b.pub); assert.notEqual(a.sig, b.sig);
  assert.equal((await S.generateClientKeyPair().then((k) => S.signClientApproval({ reply: briefReply(), brief: LINES }, k))).keyFp === a.keyFp, false);
  assert.equal(kp.privateKey.extractable, false, 'the private key cannot be exported');
});

test('dispute #6 shows the seal trust: dual-signed, checksum only, forged; booleans still work', () => {
  const st = E.analyze('Need a four page website for my studio. Budget is Rs 28,500. Include a contact form.', []);
  st.lastSeal = { id: 'BR-TEST-TEST-TEST-TEST' };
  const last = (h) => E.disputeSim(st, h)[5];
  assert.equal(last(false).status, 'exposed'); assert.equal(last(true).status, 'shielded');
  const dual = last({ intact: true, trustLevel: 'dual-signed-ecdsa' }), plain = last({ intact: true, trustLevel: 'checksum-only' }), bad = last({ intact: true, trustLevel: 'forged-client-sig' });
  assert.equal(dual.status, 'shielded'); assert.match(dual.reason, /Dual-Signed \(ECDSA P-256\)/);
  assert.equal(plain.status, 'shielded'); assert.match(plain.reason, /Checksum only \(plain-text approval\)/);
  assert.equal(bad.status, 'exposed'); assert.match(bad.reason, /Client ECDSA signature does not match this brief/);
  assert.equal(last({ intact: false, trustLevel: 'dual-signed-ecdsa' }).status, 'exposed');
  assert.equal(last(null).status, 'exposed');
});

test('base64url helpers are strict, and the page files keep their no-network rules', () => {
  const html = read('client.html'), seal = read('seal.js'), client = read('client.js'), app = read('app.js');
  assert.ok(/connect-src 'none'/.test(html));
  assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ['engine.js', 'seal.js', 'client.js']);
  for (const [n, src] of [['seal.js', seal], ['client.js', client]]) { assert.ok(!/fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|innerHTML/.test(src), n + ' has no network or storage or innerHTML'); }
  assert.ok(!/innerHTML/.test(app));
  assert.equal(S.hasClientSig('x\nCLIENT-SIG: v1.a.b'), true); assert.equal(S.hasClientSig('CLIENT-SIG missing colon'), false);
  /* bad encodings in the signature line are rejected, never thrown */
  for (const bad of ['CLIENT-SIG: v1.!!.??', 'CLIENT-SIG: v1.AAAA', 'CLIENT-SIG: v2.AAAA.AAAA', 'CLIENT-SIG: v1..']) assert.equal(S.checkClientSig(briefReply() + '\n' + bad, LINES).ok, false);
});
