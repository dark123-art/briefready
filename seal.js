/* BriefReady Approval Seal: freezes an approved brief with SHA-256. Deterministic rules, no network, no AI model. */
(function (root) {
  'use strict';
  const MAX = 5000;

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
    const all = sentences(message);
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

  const SEC_NAME = { D: 'Sealed date', R: 'Replaces seal', B: 'Brief', Q: 'Approval sentence', F: 'Full approval message', O: 'Open items', C: 'Check instruction' };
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

  function build({ brief, approval, open, date, supersedes } = {}) {
    const chk = checkApproval(approval);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    const cleanBrief = canon(brief);
    if (!cleanBrief) return { ok: false, reason: 'The brief is empty.' };
    if (!validDate(date)) return { ok: false, reason: 'Date must be YYYY-MM-DD.' };

    const fullMessage = canon(approval);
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
      fullMessage,
      '',
      'STILL OPEN WHEN APPROVED'
    );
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
    return { ok: true, text, id, hash, quote: chk.quote };
  }

  function normLines(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (lines.length) lines[0] = lines[0].trimStart();
    return lines;
  }

  function verify(sealedText, expectedId) {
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
    if (exp && claimedId !== exp) return { status: 'different', id: claimedId, expectedId: exp, hash: actualHash, matched: false };
    return { status: 'intact', id: claimedId, hash: actualHash, matched: Boolean(exp) };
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

  const api = { sha256, canon, checkApproval, openPoints, build, verify, drift };
  if (typeof module !== 'undefined') module.exports = api; else root.BriefSeal = api;
})(this);
