/* BriefReady Approval Seal: freezes an approved brief with SHA-256. Deterministic rules, no network, no AI model. */
(function (root) {
  'use strict';
  const MAX = 5000;
  /* Client signature vocabulary (see the "Client ECDSA P-256 signature" block below). */
  const SIG_LINE = /^\s*(?:CLIENT-(?:TS|DIGEST|SIG)|KEY-FP):/i;
  const SUMMARY_TITLE = 'CLIENT-SIGNED SUMMARY (lines the client saw when signing)';
  const SUMMARY_HEAD = /^CLIENT-SIGNED SUMMARY \(lines the client saw when signing\)$/;
  const TRUST_PLAIN = 'checksum-only', TRUST_SIGNED = 'dual-signed-ecdsa', TRUST_FORGED = 'forged-client-sig';
  const LABEL_PLAIN = 'Checksum only (plain-text approval)', LABEL_SIGNED = 'Client ECDSA P-256 Verified ✓', LABEL_FORGED = 'Client ECDSA signature does not match this brief';
  const VERDICT_FORGED = 'Client ECDSA signature does not match this brief';

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const INIT = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  function utf8(str) {
    const s = String(str == null ? '' : str), out = [];
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const c2 = s.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
          i++;
          continue;
        }
        out.push(0xef, 0xbf, 0xbd);
      } else if (c >= 0xd800 && c <= 0xdfff) out.push(0xef, 0xbf, 0xbd);
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  /* Pure-JS SHA-256 (FIPS 180-4) so it works on file:// pages without crypto.subtle. */
  function sha256(str) {
    const bytes = utf8(str), len = bytes.length, bitLen = len * 8;
    bytes.push(0x80);
    while ((bytes.length + 8) % 64 !== 0) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    for (let s = 24; s >= 0; s -= 8) bytes.push((hi >>> s) & 0xff);
    for (let s = 24; s >= 0; s -= 8) bytes.push((lo >>> s) & 0xff);

    const H = INIT.slice(), W = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        const j = off + i * 4;
        W[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i++) {
        const s0 = (rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3)) >>> 0;
        const s1 = (rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10)) >>> 0;
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((w) => (w >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function canon(text) {
    return String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n').replace(/^\n+|\n+$/g, '');
  }

  /* The danda (।) ends a Hindi sentence; \p{L}\p{N} (not \w) so a Devanagari sentence is not dropped as "no letters". */
  function sentences(text) {
    const out = [], rx = /(?:[^.!?\n।॥]|\.(?=\w)|(?<=\b(?:rs|e\.g|i\.e))\.)+[.!?।॥]*/gi;
    let m;
    while ((m = rx.exec(text))) {
      const lead = m[0].length - m[0].trimStart().length, t = m[0].trim();
      if (/[\p{L}\p{N}]/u.test(t)) out.push({ start: m.index + lead, end: m.index + lead + t.length, text: t });
    }
    return out;
  }

  const APPROVE_WORD = /\b(?:approved|approve|go ahead|agreed|looks good|good to go|proceed|confirmed|please start)\b/i;
  const APPROVE_NEG = /\b(?:not|never|cannot|can't|can not|won't|will not|don't|do not|doesn't|does not|didn't|did not|isn't|is not|aren't|are not|haven't|have not|hasn't|has not|wouldn't|would not|no longer)\b|\bno\s+(?:approval|go\b|agreement|thanks)\b/i;
  const APPROVE_COND = /\b(?:if|once|unless|until|after|but|maybe|will approve|let me check)\b/i;
  const APPROVE_HOLD = /\b(?:wait|hold on|hold off|not yet|don't start|do not start|stop|pause|cancel|let me check|check with|until|unless|but|however|only if|after we|once we|maybe|not sure|on second thought|changed my mind|change my mind|ignore|disregard|scrap that|revise|reconsider|not final|draft only)\b/i;

  /* ---- Hindi and Hinglish wording ----
     \b only knows ASCII letters, so word edges come from Unicode lookarounds. fold() makes the common spellings of a Devanagari
     word equal (nukta, chandrabindu, digits). It is used only to TEST a sentence; the quote still comes from the original text. */
  const WB = '[\\p{L}\\p{M}\\p{N}_]';
  const BASE = { 0x958: '\u0915', 0x959: '\u0916', 0x95A: '\u0917', 0x95B: '\u091C', 0x95C: '\u0921', 0x95D: '\u0922', 0x95E: '\u092B', 0x95F: '\u092F' };
  const fold = (t) => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u093C\u200C\u200D]/g, '').replace(/[\u0958-\u095F]/g, (c) => BASE[c.charCodeAt(0)]).replace(/\u0901/g, '\u0902').replace(/[\u0966-\u096F]/g, (c) => String(c.charCodeAt(0) - 0x966));
  const hi = (src, flags) => new RegExp('(?<!' + WB + ')(?:' + fold(src) + ')(?!' + WB + ')', flags || 'iu');
  const APPROVE_HI = hi('approved?\\s+(?:hai|hain|h|kiya|kar\\s+diya)|approve\\s+(?:hai|kiya|karta|karti|kar\\s+(?:raha|rahi|diya))|finali[sz]e\\s+(?:karo|kar\\s+do|kijiye|kariye|kar\\s+dijiye|kar\\s+dein)|final\\s+(?:karo|kar\\s+do|kijiye)|shuru\\s+(?:karo|kar\\s+do|kardo|kijiye|kariye|kar\\s+dijiye|kar\\s+dein)|start\\s+(?:karo|kar\\s+do|kijiye|kariye)|kaam\\s+shuru|aage\\s+badho|aage\\s+badhiye|go\\s+ahead\\s+(?:karo|kar\\s+do)|(?:theek|thik|tik|sahi|ठीक|सही)\\s+hai\\s*,?\\s*(?:kar\\s+do|karo|kijiye|kariye|chalu\\s+karo)|(?:manzoor|manjoor)\\s+hai|मंज़ूर\\s+है|स्वीकृत\\s+है|अप्रूव्ड\\s+है|अप्रूव\\s+है|फाइनल\\s+(?:करो|कर\\s+दो|कीजिए)|फाइनलाइज़\\s+(?:करो|कर\\s+दो)|शुरू\\s+(?:करो|कर\\s+दो|कीजिए|करें)|शुरु\\s+(?:करो|कर\\s+दो)|आगे\\s+बढ़ो|आगे\\s+बढ़िए');
  /* "koi dikkat nahi" is part of a yes ("no problem"), so it must not count as a refusal. */
  const BENIGN = hi('(?:koi|kuch|kisi)\\s+(?:aur\\s+)?(?:dikkat|problem|issue|samasya|pareshani|tension|change|badlav|sawal|doubt|fark|aapatti|apatti|shikayat|दिक्कत|समस्या|परेशानी|बदलाव|सवाल|आपत्ति|शिकायत)\\s+(?:nahi|nahin|nhi|नहीं?)(?:\\s+hai|\\s+है)?|कोई\\s+(?:दिक्कत|समस्या|परेशानी)\\s+(?:नहीं?)(?:\\s+है)?', 'giu');
  const NEG_HI = hi('nahi|nahin|nhi|na\\s+hi|नहीं?|mat|मत|bina|बिना');
  const COND_HI = hi('lekin|magar|par|parantu|kintu|jabki|agar|jab\\s+tak|jabtak|tab\\s+tak|tabhi|tab\\s+hi|shart|bas\\s+(?:ek|do|itna)|ya\\s+phir|shayad|ho\\s+sakta|लेकिन|मगर|परंतु|किंतु|अगर|जब\\s+तक|बस\\s+(?:एक|दो|इतना)|पर|शायद');
  const HOLD_HI = hi('ruko|ruk\\s+jao|ruk\\s+jaiye|rukiye|ruk\\s+jaiyega|ruk\\s+ja|rukna|ek\\s+minute|ek\\s+min|wait\\s+karo|hold\\s+karo|abhi\\s+(?:nahi|nahin|nhi|mat)|soch\\s+(?:ke|kar|raha|rahi|rahe)|sochke|sochkar|batata\\s+(?:hoon|hu)|batati\\s+(?:hoon|hu)|bata\\s+dunga|bata\\s+dungi|bataunga|bataungi|baad\\s+(?:mein|me|main)|baadme|pehle\\s+(?:check|dekh|confirm|bata|baat)\\w*|check\\s+kar(?:ke|ta|ti|unga|ungi)\\w*|puch(?:ke|kar|na|ta|ti)\\w*|cancel|kancel|raddh|rad\\s+kar|rehne\\s+do|rahne\\s+do|chhod\\s+do|man\\s+badal|mann\\s+badal|plan\\s+badal|badal\\s+diya|revise\\s+karo|ek\\s+change|kuch\\s+change|रुको|रुकिए|रुक\\s+जाओ|रुक\\s+जाइए|एक\\s+मिनट|अभी\\s+(?:नहीं?|मत)|सोच\\s+(?:के|कर|रहा|रही|रहे)|सोचकर|सोचके|बताता\\s+हूं|बताती\\s+हूं|बताऊंगा|बताऊंगी|बाद\\s+में|पहले\\s+(?:चेक|देख|कन्फर्म|बता|बात)[\\p{L}\\p{M}]*|कैंसिल|रद्द|रहने\\s+दो|छोड़\\s+दो|मन\\s+बदल|प्लान\\s+बदल|बदल\\s+दिया');
  const isApprove = (t) => APPROVE_WORD.test(t) || APPROVE_HI.test(fold(t));
  const isNeg = (t) => APPROVE_NEG.test(fold(t)) || NEG_HI.test(fold(t).replace(BENIGN, ' '));
  const isCond = (t) => APPROVE_COND.test(fold(t)) || COND_HI.test(fold(t));
  const isHold = (t) => APPROVE_HOLD.test(fold(t)) || HOLD_HI.test(fold(t));

  function checkApproval(message) {
    if (typeof message !== 'string' || !message.trim()) return { ok: false, reason: 'Paste the client\'s approval message first.' };
    if (message.length > MAX) return { ok: false, reason: 'The approval message is longer than 5,000 characters.' };
    /* Signature lines (random base64 and hex) are not wording, so they must never count as a hold or a condition. */
    const all = sentences(message).filter((x) => !SIG_LINE.test(x.text));
    let clean = null, sawNeg = false, sawCond = false;
    for (const s of all) {
      if (!isApprove(s.text)) continue;
      if (isNeg(s.text)) { sawNeg = true; continue; }
      if (isCond(s.text) || isHold(s.text)) { sawCond = true; continue; }
      if (!clean) clean = s;
    }
    if (clean) {
      const held = all.some((s) => s !== clean && (isNeg(s.text) || isCond(s.text) || isHold(s.text)));
      if (held) return { ok: false, reason: 'The message also contains words that may put the approval on hold. Ask the client for one clear approval message.' };
      return { ok: true, quote: clean.text, start: clean.start, end: clean.end };
    }
    if (sawNeg) return { ok: false, reason: 'That wording refuses or cancels approval. Ask for a clear yes.' };
    if (sawCond) return { ok: false, reason: 'That approval has a condition (such as "if", "once", "but" or "maybe"). Seal only after the client agrees clearly.' };
    if (all.some((s) => isHold(s.text) || isNeg(s.text))) return { ok: false, reason: 'That message asks to wait, think about it or cancel (for example "ruko", "abhi nahi", "baad mein"). It is not an approval.' };
    return { ok: false, reason: 'No clear approval wording found (such as "approved", "go ahead", "looks good", "agreed", "confirmed" or "please start").' };
  }

  function openPoints(state) {
    if (!state || !Array.isArray(state.claims)) return [];
    const seen = new Set(), out = [];
    for (const c of state.claims) {
      if (c.dropped) continue;
      if (c.label === 'Confirmed' && !c.conflict) continue;
      const line = c.conflict ? 'Conflict, not resolved: ' + c.field : (c.label || 'Unclear') + ': ' + c.field + (c.value ? ' (' + c.value + ')' : '');
      if (seen.has(line)) continue;
      seen.add(line);
      out.push(line);
    }
    return out;
  }

  const validDate = (d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
    if (!m) return false;
    const y = +m[1], mo = +m[2], da = +m[3], dt = new Date(Date.UTC(y, mo - 1, da));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === da;
  };
  const idFromHash = (h) => { const u = h.slice(0, 16).toUpperCase(); return 'BR-' + u.slice(0, 4) + '-' + u.slice(4, 8) + '-' + u.slice(8, 12) + '-' + u.slice(12, 16); };

  const SEC_NAME = { D: 'Sealed date', R: 'Replaces seal', B: 'Brief', Q: 'Approval sentence', F: 'Full approval message', O: 'Open items', C: 'Check instruction', S: 'Client-signed summary' };
  function extractEntries(lines, stopAt) {
    const out = []; let sec = 'B', inMeta = true;
    for (let i = 1; i < stopAt; i++) {
      const l = lines[i];
      if (/^\s*SEAL-INDEX\s+/i.test(l) || !l.trim()) continue;
      if (inMeta && /^Sealed on:/i.test(l)) { out.push({ code: 'D', section: SEC_NAME.D, text: l }); continue; }
      if (inMeta && /^Replaces seal:/i.test(l)) { out.push({ code: 'R', section: SEC_NAME.R, text: l }); continue; }
      inMeta = false;
      if (/^APPROVAL SENTENCE \(from the message pasted by the sender\)$/i.test(l)) { sec = 'Q'; continue; }
      if (/^FULL MESSAGE AS PASTED \(by the sender\)$/i.test(l)) { sec = 'F'; continue; }
      if (SUMMARY_HEAD.test(l)) { sec = 'S'; continue; }
      if (/^STILL OPEN WHEN APPROVED$/i.test(l)) { sec = 'O'; continue; }
      if (/^To check:/i.test(l)) { sec = 'C'; out.push({ code: 'C', section: SEC_NAME.C, text: l }); continue; }
      out.push({ code: sec, section: SEC_NAME[sec], text: l });
    }
    return out;
  }
  const lineTag = (e) => sha256('L1|' + e.code + '|' + e.text).slice(0, 8);
  function diffTamperLines(sealedPairs, curEntries) {
    const m = sealedPairs.length, n = curEntries.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (sealedPairs[i].code === curEntries[j].code && sealedPairs[i].tag === lineTag(curEntries[j])) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
    const anchors = [];
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (sealedPairs[i].code === curEntries[j].code && sealedPairs[i].tag === lineTag(curEntries[j])) { anchors.push([i, j]); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    anchors.push([m, n]);
    const out = [];
    let pi = -1, pj = -1;
    for (const [ai, aj] of anchors) {
      const rem = sealedPairs.slice(pi + 1, ai), add = curEntries.slice(pj + 1, aj);
      const paired = Math.min(rem.length, add.length);
      for (let k = 0; k < paired; k++) out.push({ type: 'modified', section: add[k].section, text: add[k].text });
      for (let k = paired; k < add.length; k++) out.push({ type: 'added', section: add[k].section, text: add[k].text });
      if (rem.length > paired) {
        const counts = new Map();
        for (const r of rem.slice(paired)) { const sec = SEC_NAME[r.code] || 'Sealed text'; counts.set(sec, (counts.get(sec) || 0) + 1); }
        for (const [sec, cnt] of counts) out.push({ type: 'removed', section: sec, count: cnt, text: cnt + ' sealed line(s) removed' });
      }
      pi = ai; pj = aj;
    }
    return out.slice(0, 20);
  }

  function build({ brief, approval, open, date, supersedes, clientLines } = {}) {
    const chk = checkApproval(approval);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    const cleanBrief = canon(brief);
    if (!cleanBrief) return { ok: false, reason: 'The brief is empty.' };
    if (!validDate(date)) return { ok: false, reason: 'Date must be YYYY-MM-DD.' };

    const fullMessage = canon(approval);
    /* A message that carries a CLIENT-SIG must verify against the summary lines the client saw, or no seal is made. */
    let client = null, summary = [];
    if (hasClientSig(fullMessage)) {
      summary = normSummary(clientLines);
      client = checkClientSig(fullMessage, summary);
      if (!client.ok) return { ok: false, reason: client.verdict + '. ' + (client.reason || '') + ' Ask the client to approve again from your link, or delete the CLIENT-TS, CLIENT-DIGEST, CLIENT-SIG and KEY-FP lines to seal it as a plain-text approval.', clientSig: client };
    }
    const lines = [
      'BRIEFREADY APPROVAL SEAL',
      'Sealed on: ' + date + ' (date from the sender\'s computer clock, not proven)'
    ];
    if (supersedes && String(supersedes).trim()) lines.push('Replaces seal: ' + String(supersedes).trim());
    lines.push(
      '',
      cleanBrief,
      '',
      'APPROVAL SENTENCE (from the message pasted by the sender)',
      '"' + chk.quote + '"',
      '',
      'FULL MESSAGE AS PASTED (by the sender)',
      fullMessage
    );
    if (client) lines.push('', SUMMARY_TITLE, ...summary.map((l) => '- ' + l));
    lines.push('', 'STILL OPEN WHEN APPROVED');
    const openList = Array.isArray(open) ? open.map((x) => canon(x)).filter(Boolean) : [];
    if (openList.length) for (const item of openList) lines.push('- ' + item);
    else lines.push('- Nothing: every point was Confirmed.');
    lines.push('', 'To check: paste this entire sealed brief into BriefReady and compare the seal number with the one sent to your client.');
    const entries = extractEntries(lines.join('\n').replace(/\r\n?/g, '\n').split('\n'), lines.join('\n').split('\n').length);
    lines.push('SEAL-INDEX ' + entries.map((e) => e.code + ':' + lineTag(e)).join(' '));

    const body = canon(lines.join('\n'));
    const hash = sha256(body), id = idFromHash(hash);
    const text = [
      body,
      '',
      'SEAL ' + id,
      'SHA-256 ' + hash
    ].join('\n');
    return { ok: true, text, id, hash, quote: chk.quote, trustLevel: client ? TRUST_SIGNED : TRUST_PLAIN, trustLabel: client ? LABEL_SIGNED : LABEL_PLAIN, clientSig: client };
  }

  function normLines(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (lines.length) lines[0] = lines[0].trimStart();
    return lines;
  }

  function verify(sealedText, expectedId, opts) {
    const lines = normLines(sealedText);
    if (!lines.length || lines[0] !== 'BRIEFREADY APPROVAL SEAL') return { status: 'malformed', reason: 'Not a readable BriefReady seal.' };
    let sealIdx = -1;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (/^\s*SEAL BR-/i.test(lines[i])) { sealIdx = i; break; }
    }
    if (sealIdx <= 0) return { status: 'malformed', reason: 'No SEAL line found.' };
    const sealMatch = /^\s*SEAL (BR-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4})$/i.exec(lines[sealIdx]);
    if (!sealMatch || sealIdx + 1 >= lines.length) return { status: 'malformed', reason: 'The SEAL or SHA-256 line is missing or damaged.' };
    const shaMatch = /^\s*SHA-256 ([0-9a-f]{64})$/i.exec(lines[sealIdx + 1]);
    if (!shaMatch) return { status: 'malformed', reason: 'The SHA-256 line is missing or damaged.' };
    if (lines.slice(sealIdx + 2).some((l) => l.trim())) return { status: 'malformed', reason: 'Extra text appears after the SHA-256 line and is not part of the seal.' };

    const claimedId = sealMatch[1].toUpperCase(), claimedHash = shaMatch[1].toLowerCase();
    const body = canon(lines.slice(0, sealIdx).join('\n'));
    const actualHash = sha256(body), actualId = idFromHash(actualHash);
    if (actualHash !== claimedHash || actualId !== claimedId) {
      let idxLine = -1;
      for (let i = sealIdx - 1; i >= 1; i--) if (/^\s*SEAL-INDEX\s+/i.test(lines[i])) { idxLine = i; break; }
      let tamperLines = [];
      if (idxLine > 0) {
        const rawIdx = lines[idxLine].replace(/^\s*SEAL-INDEX\s+/i, '').trim();
        const pairs = rawIdx ? rawIdx.split(/\s+/).map((tok) => { const m = /^([A-Z]):([0-9a-f]{8})$/.exec(tok); return m ? { code: m[1], tag: m[2] } : null; }) : [];
        if (pairs.length && pairs.every(Boolean)) {
          tamperLines = diffTamperLines(pairs, extractEntries(lines, sealIdx));
          if (!tamperLines.length) tamperLines = [{ type: 'modified', section: 'Seal index', text: 'SEAL-INDEX verification line or seal metadata was altered.' }];
        } else {
          tamperLines = [{ type: 'modified', section: 'Seal index', text: 'SEAL-INDEX verification line was damaged.' }];
        }
      }
      return { status: 'altered', id: claimedId, actualId, claimedHash, hash: actualHash, tamperLines };
    }
    const exp = String(expectedId || '').trim().toUpperCase();
    /* The text matches its own SHA-256. Anyone can recompute that, so a client ECDSA signature (if any) is checked next. */
    const cs = hasClientSig(clientRegion(lines).join('\n')) ? checkClientSig(lines.join('\n'), undefined) : null;
    if (cs && !cs.ok) return { status: 'forged-client-sig', id: claimedId, hash: actualHash, matched: Boolean(exp) && claimedId === exp, expectedId: exp, trustLevel: TRUST_FORGED, trustLabel: LABEL_FORGED, verdict: cs.verdict, reason: cs.reason, clientSig: cs };
    if (!cs && opts && opts.requireClientSig) return { status: 'forged-client-sig', id: claimedId, hash: actualHash, matched: Boolean(exp) && claimedId === exp, expectedId: exp, trustLevel: TRUST_FORGED, trustLabel: LABEL_FORGED, verdict: VERDICT_FORGED, reason: 'This seal was expected to carry the client\'s ECDSA signature, but it has none.', clientSig: null };
    const trust = { trustLevel: cs ? TRUST_SIGNED : TRUST_PLAIN, trustLabel: cs ? LABEL_SIGNED : LABEL_PLAIN, clientSig: cs };
    if (exp && claimedId !== exp) return Object.assign({ status: 'different', id: claimedId, expectedId: exp, hash: actualHash, matched: false }, trust);
    return Object.assign({ status: 'intact', id: claimedId, hash: actualHash, matched: Boolean(exp) }, trust);
  }

  function sealedBriefLines(sealedText) {
    const lines = normLines(sealedText);
    if (!lines.length || lines[0] !== 'BRIEFREADY APPROVAL SEAL') return null;
    let sealIdx = lines.length;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (/^\s*SEAL BR-/i.test(lines[i])) { sealIdx = i; break; }
    }
    let start = 1;
    if (start < sealIdx && /^\s*Sealed on:/i.test(lines[start])) start++;
    if (start < sealIdx && /^\s*Replaces seal:/i.test(lines[start])) start++;
    let end = -1;
    for (let i = sealIdx - 1; i >= start; i--) {
      if (/^\s*APPROVAL SENTENCE \(from the message pasted by the sender\)$/i.test(lines[i])) { end = i; break; }
    }
    if (end <= start) return null;
    return canon(lines.slice(start, end).join('\n')).split('\n').filter(Boolean);
  }

  function drift(sealedText, currentBrief) {
    const was = sealedBriefLines(sealedText);
    if (!was) return [];
    const now = canon(currentBrief).split('\n').filter(Boolean);
    const have = new Map(), want = new Map();
    for (const l of now) have.set(l, (have.get(l) || 0) + 1);
    const out = [];
    for (const l of was) {
      const c = have.get(l) || 0;
      if (c > 0) have.set(l, c - 1);
      else out.push('- ' + l);
      want.set(l, (want.get(l) || 0) + 1);
    }
    for (const l of now) {
      const c = want.get(l) || 0;
      if (c > 0) want.set(l, c - 1);
      else out.push('+ ' + l);
    }
    return out;
  }

  /* ---- Client ECDSA P-256 signature (Zero-Server Dual-Signed Scope Receipt) ----
     The client's browser signs its approval with a one-time ECDSA P-256 key (crypto.subtle). Only the PUBLIC key travels with the reply:
       CLIENT-TS: <UTC time>   CLIENT-DIGEST: <sha256 of the signed text>   CLIENT-SIG: v1.<public key>.<signature>   KEY-FP: <short key id>
     What is signed: the summary lines the client saw, the decision, the client's name, the agreed cost and timeline, and the time.
     It is NOT a government identity: it shows the same browser key signed this exact text and that the text was not edited later.
     Signing needs crypto.subtle (async). Verifying is also available synchronously through a small BigInt P-256 check, so the
     existing synchronous S.verify() keeps its contract and a seal can be checked even on a page where crypto.subtle is missing. */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64uEnc(bytes) {
    let o = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      o += B64[a >> 2] + B64[((a & 3) << 4) | ((b || 0) >> 4)];
      if (i + 1 < bytes.length) o += B64[((b & 15) << 2) | ((c || 0) >> 6)];
      if (i + 2 < bytes.length) o += B64[c & 63];
    }
    return o;
  }
  function b64uDec(s) {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s) || s.length % 4 === 1) return null;
    const out = []; let acc = 0, bits = 0;
    for (const ch of s) { acc = (acc << 6) | B64.indexOf(ch); bits += 6; if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); acc &= (1 << bits) - 1; } }
    return b64uEnc(out) === s ? out : null;
  }
  const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  function keyFingerprint(pubBytes) {
    const h = sha256(b64uEnc(pubBytes)).slice(0, 12).toUpperCase();
    return h.slice(0, 4) + '-' + h.slice(4, 8) + '-' + h.slice(8, 12);
  }

  const normLine = (l) => String(l == null ? '' : l).replace(/\s+/g, ' ').trim();
  const normSummary = (arr) => (Array.isArray(arr) ? arr : []).map(normLine).filter(Boolean);
  const hasClientSig = (text) => /^\s*CLIENT-SIG:/im.test(String(text == null ? '' : text));
  const isSealText = (text) => normLines(text)[0] === 'BRIEFREADY APPROVAL SEAL';

  /* Fields are read from the approval text itself, with the same function when signing and when checking, so they cannot drift apart. */
  function clientFields(text) {
    let brief = false, change = false, name = '', cost = '', time = '';
    for (const raw of String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n')) {
      const l = raw.trim();
      if (l === 'APPROVAL: I approve this draft brief.') brief = true;
      else if (l === 'CHANGE APPROVAL: Approved.') change = true;
      else if (!name && /^Name: /.test(l)) name = normLine(l.slice(6));
      else if (!cost && /^Agreed cost: .*\.$/.test(l)) cost = normLine(l.slice(13, -1));
      else if (!time && /^Agreed timeline: .*\.$/.test(l)) time = normLine(l.slice(17, -1));
    }
    return { decision: brief && change ? 'brief+change' : brief ? 'brief' : change ? 'change' : '', name, cost, time };
  }
  /* For a sealed text, only the "FULL MESSAGE AS PASTED" part is the client's message. */
  function clientRegion(lines) {
    if (!lines.length || lines[0] !== 'BRIEFREADY APPROVAL SEAL') return lines;
    const a = lines.findIndex((l) => /^FULL MESSAGE AS PASTED \(by the sender\)$/i.test(l));
    if (a < 0) return [];
    let b = lines.length;
    for (let i = a + 1; i < lines.length; i++) if (SUMMARY_HEAD.test(lines[i]) || /^STILL OPEN WHEN APPROVED$/i.test(lines[i])) { b = i; break; }
    return lines.slice(a + 1, b);
  }
  function sealSummaryLines(lines) {
    const h = lines.findIndex((l) => SUMMARY_HEAD.test(l));
    if (h < 0) return null;
    const out = [];
    for (let i = h + 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const m = /^- (.*)$/.exec(lines[i]);
      if (!m) break;
      out.push(m[1]);
    }
    return out;
  }
  function clientCanonical(p) {
    const lines = normSummary(p.lines);
    return ['BRIEFREADY-CLIENT-APPROVAL v1', 'signed-at: ' + p.ts, 'decision: ' + p.decision, 'name: ' + normLine(p.name), 'cost: ' + normLine(p.cost), 'timeline: ' + normLine(p.time), 'lines: ' + lines.length]
      .concat(lines.map((l, i) => (i + 1) + '. ' + l)).join('\n');
  }
  const isoTs = (d) => new Date(d == null ? Date.now() : d).toISOString().replace(/\.\d{3}Z$/, 'Z');

  /* ---- Pure-JS ECDSA P-256 + SHA-256 verification (BigInt; public data only, so no side-channel concern) ---- */
  const P_ = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn, N_ = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const A_ = P_ - 3n, B_ = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
  const G_ = [0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n];
  const mod_ = (a, m) => { const r = a % m; return r >= 0n ? r : r + m; };
  function inv_(a, m) {
    let r0 = mod_(a, m), r1 = m, s0 = 1n, s1 = 0n;
    while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
    return mod_(s0, m);
  }
  function dbl_(a) {
    if (!a || a[1] === 0n) return null;
    const l = mod_((3n * a[0] * a[0] + A_) * inv_(2n * a[1], P_), P_), x = mod_(l * l - 2n * a[0], P_);
    return [x, mod_(l * (a[0] - x) - a[1], P_)];
  }
  function add_(a, b) {
    if (!a) return b;
    if (!b) return a;
    if (a[0] === b[0]) return a[1] === b[1] ? dbl_(a) : null;
    const l = mod_((b[1] - a[1]) * inv_(b[0] - a[0], P_), P_), x = mod_(l * l - a[0] - b[0], P_);
    return [x, mod_(l * (a[0] - x) - a[1], P_)];
  }
  function mul_(k, pt) { let r = null, q = pt; while (k > 0n) { if (k & 1n) r = add_(r, q); q = dbl_(q); k >>= 1n; } return r; }
  const big_ = (bytes) => BigInt('0x' + (hex(bytes) || '0'));
  function p256Verify(pub, sig, message) {
    try {
      if (!pub || !sig || pub.length !== 65 || pub[0] !== 4 || sig.length !== 64) return false;
      const x = big_(pub.slice(1, 33)), y = big_(pub.slice(33)), r = big_(sig.slice(0, 32)), s = big_(sig.slice(32));
      if (x >= P_ || y >= P_ || r < 1n || r >= N_ || s < 1n || s >= N_) return false;
      if (mod_(y * y, P_) !== mod_(x * x * x + A_ * x + B_, P_)) return false;
      const e = BigInt('0x' + sha256(message)), w = inv_(s, N_);
      const R = add_(mul_(mod_(e * w, N_), G_), mul_(mod_(r * w, N_), [x, y]));
      return !!R && mod_(R[0], N_) === r;
    } catch (e) { return false; }
  }

  /* Reads and validates every CLIENT-* line and rebuilds the signed text. ok:false means it is already known to be wrong. */
  function prepClient(text, expected) {
    const lines = normLines(text), region = clientRegion(lines).map((l) => l.trim());
    const bad = (reason) => ({ present: true, ok: false, trustLevel: TRUST_FORGED, trustLabel: LABEL_FORGED, verdict: VERDICT_FORGED, reason });
    const one = (rx) => region.filter((l) => rx.test(l));
    const sigs = one(/^CLIENT-SIG:/i);
    if (!sigs.length) return { present: false };
    if (sigs.length > 1) return bad('The message has more than one CLIENT-SIG line.');
    const m = /^CLIENT-SIG: v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(sigs[0]);
    if (!m) return bad('The CLIENT-SIG line is damaged.');
    const pub = b64uDec(m[1]), sig = b64uDec(m[2]);
    if (!pub || !sig || pub.length !== 65 || sig.length !== 64) return bad('The CLIENT-SIG key or signature is damaged.');
    const tsL = one(/^CLIENT-TS:/i), dgL = one(/^CLIENT-DIGEST:/i), fpL = one(/^KEY-FP:/i);
    const ts = tsL.length === 1 ? /^CLIENT-TS: (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)$/.exec(tsL[0]) : null;
    const dg = dgL.length === 1 ? /^CLIENT-DIGEST: ([0-9a-f]{64})$/.exec(dgL[0]) : null;
    if (!ts) return bad('The CLIENT-TS line is missing or damaged.');
    if (!dg) return bad('The CLIENT-DIGEST line is missing or damaged.');
    const keyFp = keyFingerprint(pub);
    if (fpL.length > 1 || (fpL.length === 1 && fpL[0] !== 'KEY-FP: ' + keyFp)) return bad('The KEY-FP line does not belong to this public key.');
    let summary = expected;
    if (summary === undefined || summary === null) summary = lines[0] === 'BRIEFREADY APPROVAL SEAL' ? sealSummaryLines(lines) : null;
    if (!Array.isArray(summary)) return bad('There are no summary lines to check the signature against.');
    const f = clientFields(region.join('\n'));
    if (!f.decision) return bad('The message does not contain a clear approval line that was signed.');
    const canonical = clientCanonical({ ts: ts[1], decision: f.decision, name: f.name, cost: f.cost, time: f.time, lines: summary });
    const digest = sha256(canonical);
    const meta = { keyFp, signedAt: ts[1], decision: f.decision, name: f.name, cost: f.cost, time: f.time, digest };
    if (digest !== dg[1]) return Object.assign(bad('The signed summary, decision, cost, timeline or time was changed after the client signed.'), meta);
    return { present: true, ok: null, canonical, pub, sig, meta };
  }
  const finishClient = (prep, good) => {
    if (!prep.present) return null;
    if (prep.ok === false) return prep;
    return good
      ? Object.assign({ present: true, ok: true, trustLevel: TRUST_SIGNED, trustLabel: LABEL_SIGNED, verdict: LABEL_SIGNED, reason: '' }, prep.meta)
      : Object.assign({ present: true, ok: false, trustLevel: TRUST_FORGED, trustLabel: LABEL_FORGED, verdict: VERDICT_FORGED, reason: 'The signature does not verify for this summary, decision, cost, timeline and time.' }, prep.meta);
  };
  /* Synchronous check. null when the text carries no CLIENT-SIG. */
  function checkClientSig(text, expected) {
    const prep = prepClient(text, expected);
    return finishClient(prep, prep.present && prep.ok === null && p256Verify(prep.pub, prep.sig, prep.canonical));
  }
  /* The first list of summary lines that this message's signature verifies against, or null. */
  function matchClientLines(message, candidates) {
    for (const c of Array.isArray(candidates) ? candidates : []) {
      const lines = normSummary(c && c.lines ? c.lines : c);
      const r = checkClientSig(message, lines);
      if (r && r.ok) return lines;
    }
    return null;
  }

  function getSubtle() {
    try { if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto.subtle; } catch (e) { /* fall through */ }
    try { if (root && root.crypto && root.crypto.subtle) return root.crypto.subtle; } catch (e) { /* fall through */ }
    try { if (typeof require === 'function') { const w = require('node:crypto').webcrypto; if (w && w.subtle) return w.subtle; } } catch (e) { /* no Web Crypto here */ }
    return null;
  }
  const canSign = () => !!getSubtle();
  const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  async function generateClientKeyPair() {
    const s = getSubtle();
    if (!s) throw new Error('This browser has no Web Crypto (crypto.subtle), so the approval cannot be signed.');
    return s.generateKey(ALG, false, ['sign', 'verify']);
  }
  /* payload: { reply?, decision?, name?, cost?, time?, ts?, brief: [lines the client saw] }. Missing fields are read from `reply`. */
  async function signClientApproval(payload, keyPair) {
    const s = getSubtle(), p = payload || {};
    if (!s) throw new Error('This browser has no Web Crypto (crypto.subtle), so the approval cannot be signed.');
    const f = Object.assign(clientFields(p.reply || ''), ['decision', 'name', 'cost', 'time'].reduce((o, k) => (p[k] ? Object.assign(o, { [k]: p[k] }) : o), {}));
    if (!['brief', 'change', 'brief+change'].includes(f.decision)) throw new Error('Only an approval can be signed (decision must be brief, change or brief+change).');
    const kp = keyPair || await generateClientKeyPair();
    const ts = isoTs(p.ts), lines = normSummary(p.brief || p.lines);
    const canonical = clientCanonical({ ts, decision: f.decision, name: f.name, cost: f.cost, time: f.time, lines });
    const sig = new Uint8Array(await s.sign(SIGN, kp.privateKey, new Uint8Array(utf8(canonical))));
    const pub = new Uint8Array(await s.exportKey('raw', kp.publicKey));
    const digest = sha256(canonical), keyFp = keyFingerprint(pub);
    const out = ['CLIENT-TS: ' + ts, 'CLIENT-DIGEST: ' + digest, 'CLIENT-SIG: v1.' + b64uEnc(pub) + '.' + b64uEnc(sig), 'KEY-FP: ' + keyFp];
    return { ok: true, block: out.join('\n'), lines: out, ts, digest, keyFp, pub: b64uEnc(pub), sig: b64uEnc(sig), canonical };
  }
  /* sealedOrReplyText: a sealed brief (its own signed summary is used) or a client reply (pass the lines the client saw). */
  async function verifyClientSignature(sealedOrReplyText, expectedBriefLines) {
    const expected = expectedBriefLines === undefined || expectedBriefLines === null ? undefined : normSummary(expectedBriefLines);
    const prep = prepClient(sealedOrReplyText, expected);
    if (!prep.present) return { present: false, ok: false, trustLevel: TRUST_PLAIN, trustLabel: LABEL_PLAIN, verdict: LABEL_PLAIN, reason: 'No CLIENT-SIG line: this is a plain-text approval.' };
    if (prep.ok === false) return prep;
    const s = getSubtle();
    let good;
    if (s) {
      try {
        const key = await s.importKey('raw', new Uint8Array(prep.pub), ALG, false, ['verify']);
        good = await s.verify(SIGN, key, new Uint8Array(prep.sig), new Uint8Array(utf8(prep.canonical)));
      } catch (e) { good = false; }
    } else good = p256Verify(prep.pub, prep.sig, prep.canonical);
    return finishClient(prep, good);
  }

  const api = { sealId: idFromHash, clientCanonical, signClientApproval, verifyClientSignature, generateClientKeyPair, canSign, checkClientSig, matchClientLines, clientFields, isClientSigLine: (l) => SIG_LINE.test(String(l)), hasClientSig, keyFingerprint, TRUST_PLAIN, TRUST_SIGNED, TRUST_FORGED, LABEL_PLAIN, LABEL_SIGNED, LABEL_FORGED, VERDICT_FORGED, sha256, canon, checkApproval, openPoints, build, verify, drift };
  if (typeof module !== 'undefined') module.exports = api; else root.BriefSeal = api;
})(this);
