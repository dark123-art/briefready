/* BriefReady interface. All user text is inserted with textContent, never as HTML. */
(function () {
  'use strict';
  const B = window.BriefReady, S = window.BriefSeal, AI = window.BriefAI, $ = (id) => document.getElementById(id), KEY = 'briefready';
  let state = null, active = null, demoSession = false, tourDriving = false;
  const claimNodes = new Map();
  const edited = { brief: false, checklist: false, message: false };
  const builders = { brief: () => B.brief(state), checklist: () => B.checklist(state), message: () => B.message(state, $('allq').checked) };
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
  const say = (t) => { $('status').textContent = t; };
  /* A change made by hand (or by the AI pass) is written into the timeline as its own step. */
  const logged = (kind, fn) => { const before = B.snapshot(state); const out = fn(); B.record(state, kind, before); return out; };
  const store = (fn) => { try { return fn(window.localStorage); } catch (e) { return null; } };
  const persist = () => demoSession ? null : store((s) => $('save').checked && state ? s.setItem(KEY, JSON.stringify({ state, edited, text: { brief: $('brief').value, checklist: $('checklist').value, message: $('message').value } })) : s.removeItem(KEY));

  function show(source, start, end) { active = { source, start, end }; renderSources(); const m = document.querySelector('mark.on'); if (m) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  function jumpClaim(id) {
    const target = claimNodes.get(id);
    if (!target) return;
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    target.classList.remove('flash');
    void target.offsetWidth;
    target.classList.add('flash');
  }

  /* Live Evidence Heatmap: colour every verified span by Confirmed, Excluded, Unclear or Self-proposed. */
  const KIND_RANK = { excl: 4, ok: 3, unclear: 2, self: 1 };
  function marked(text, i) {
    const spans = B.sourceSpans(state, i);
    const on = active && active.source === i ? [active.start, active.end] : null;
    const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end]), ...(on || [])])].sort((x, y) => x - y);
    return cuts.slice(0, -1).map((from, k) => {
      const to = cuts[k + 1], part = text.slice(from, to);
      if (on && from >= on[0] && to <= on[1]) return el('mark', { className: 'on', textContent: part });
      const hits = spans.filter((s) => from >= s.start && to <= s.end).sort((a, b) => KIND_RANK[b.kind] - KIND_RANK[a.kind]);
      if (!hits.length) return part;
      const top = hits[0];
      const mark = el('mark', { className: 'hl-' + top.kind, tabIndex: 0, title: top.field + ' (' + top.label + ')', textContent: part });
      mark.onclick = () => jumpClaim(top.id);
      mark.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpClaim(top.id); } };
      return mark;
    });
  }

  function renderSources() {
    $('sources').replaceChildren(...state.sources.map((text, i) => el('div', {}, el('h3', { textContent: i ? 'Client reply ' + i : 'Request' }), el('p', { className: 'raw' }, ...marked(text, i)))));
    const u = B.unused(state);
    $('unused').replaceChildren(...(u.length ? u.map((s) => { const b = el('button', { className: 'quote', textContent: s.text }); b.onclick = () => show(s.source, s.start, s.end); return el('li', {}, b); }) : [el('li', { textContent: 'Every sentence is linked to at least one point.' })]));
  }

  function card(c) {
    const icon = { Confirmed: '✓', Unclear: '?', Missing: '○' }[c.label];
    const box = el('article', { className: 'point ' + c.label.toLowerCase() });
    if (c.id) claimNodes.set(c.id, box);
    const sel = el('select', { ariaLabel: 'Label for ' + c.field });
    for (const l of ['Confirmed', 'Unclear', 'Missing']) sel.append(el('option', { textContent: l, selected: l === c.label }));
    sel.onchange = () => {
      if (sel.value === 'Confirmed' && !B.verify(c, state.sources) && c.origin !== 'user') { say('Evidence Lock: "' + c.field + '" has no quote, so it cannot be Confirmed. Edit its text to add it as your own point.'); sel.value = c.label; return; }
      logged('edit', () => { c.label = sel.value; c.byUser = true; if (c.label !== 'Confirmed' && !c.question) c.question = 'Please confirm: ' + c.value; }); update();
    };
    const val = el('input', { value: c.value, ariaLabel: 'Text for ' + c.field, maxLength: 300 });
    val.onchange = () => { const v = val.value.trim(); if (!v) { val.value = c.value; return; } logged('edit', () => { c.value = v; c.origin = 'user'; }); update(); };
    const rm = el('button', { className: 'small', textContent: 'Remove', ariaLabel: 'Remove ' + c.field });
    rm.onclick = () => { logged('edit', () => { c.dropped = true; }); update(); };
    box.append(el('div', { className: 'head' }, el('span', { className: 'badge', textContent: icon + ' ' + c.label }), el('strong', { textContent: c.field }), el('small', { textContent: c.category })), el('div', { className: 'row' }, val, sel, rm));
    if (c.quote) { const q = el('button', { className: 'quote', textContent: (c.source ? 'Reply ' + c.source : 'Request') + ': "' + c.quote + '"' }); q.onclick = () => show(c.source, c.start, c.end); box.append(q); }
    if (c.origin === 'ai' || (c.origin === 'self' && c.aiNote)) box.append(el('p', { className: 'fine aitag', textContent: '🤖 ' + (c.aiNote || 'AI-suggested. Read it yourself.') }));
    if (c.origin === 'self') box.append(el('p', { className: 'fine selftag', textContent: 'Speaker Lock (' + (c.speaker || 'You') + '): Proposed by you — not confirmed in the client\'s own words.' }));
    else if (c.origin === 'user') box.append(el('p', { className: 'fine', textContent: 'Added or edited by you. Not confirmed by the client.' }));
    else if (c.byUser) box.append(el('p', { className: 'fine', textContent: 'Label changed by you.' }));
    if (c.deferred) box.append(el('p', { className: 'fine', textContent: 'Phase 2 / Later: separated from the launch quote unless confirmed for launch.' }));
    if (c.why && c.label !== 'Confirmed') box.append(el('p', { className: 'fine', textContent: 'Why flagged: ' + c.why }));
    if (c.readings.length && c.label !== 'Confirmed') box.append(el('p', { className: 'fine', textContent: 'Possible readings (none is assumed):' }), el('ul', { className: 'readings' }, ...c.readings.map((r) => el('li', { textContent: r }))));
    if (c.note) box.append(el('p', { className: 'note', textContent: c.note }));
    if (c.conflict) { const k = el('button', { textContent: 'Conflict: keep this one' }); k.onclick = () => { B.resolve(state, c.id); update(); }; box.append(el('div', { className: 'row' }, k)); }
    return box;
  }

  function renderThreadBar() {
    const bar = $('threadbar');
    if (!bar) return;
    const th = state && state.thread, unmarked = state ? B.unresolvedSpeakers(state) : [];
    if (!(th && th.isThread) && !unmarked.length) { bar.hidden = true; bar.replaceChildren(); return; }
    bar.hidden = false;
    const speakers = [...new Set([...((th && th.speakers) || []), ...unmarked])], saved = (th && th.roles) || {}, defaults = B.defaultRoles(speakers);
    const btns = speakers.map((sp) => {
      const role = saved[sp] || defaults[sp];
      const b = el('button', { type: 'button', className: 'small rolechip ' + role, textContent: sp + ': ' + (role === 'self' ? 'You (Seller)' : 'Client') });
      b.onclick = () => {
        const nextRoles = Object.assign({}, saved, { [sp]: role === 'self' ? 'client' : 'self' });
        const t = state.sources[0], later = state.sources.slice(1);
        const hints = state.hints;
        reset(); state = B.analyze(t, { roles: nextRoles }); state.hints = hints;
        /* Keep the marks for senders who only appear in a later message, so applying it again uses them. */
        state.thread = { isThread: true, speakers: [...new Set([...((state.thread && state.thread.speakers) || []), ...speakers])], roles: Object.assign({}, state.thread && state.thread.roles, nextRoles) };
        render(); persist();
        if (later.length) {
          if (later.length === 1) $('reply').value = later[0];
          say('Roles changed, so the review restarted from the request. ' + (later.length === 1 ? 'Your later message is back in step 4: click Apply reply again.' : 'Apply your ' + later.length + ' later messages again in step 4.'));
        }
      };
      return b;
    });
    const warn = [...(unmarked.length ? [B.SPEAKER_WARNING + '.'] : []), ...(B.noClient(state) ? [B.NO_CLIENT_WARNING] : [])].map((textContent) => el('p', { className: 'note', role: 'alert', textContent }));
    bar.replaceChildren(...warn, el('p', { className: 'fine', textContent: 'WhatsApp / chat thread detected. Speaker Lock stops your own messages from becoming client scope. Click a name to flip Client / You:' }), el('div', { className: 'row' }, ...btns));
  }
  /* Safe to Quote? Five traps that cost money when a price is given too early. No amount or time is ever suggested. */
  function renderRisk() {
    const r = B.quoteRisk(state), box = $('quoterisk');
    box.className = 'point risk ' + (r.ready ? 'risk-ready' : 'risk-wait');
    $('risksummary').textContent = r.ready ? 'Ready to quote' : 'Wait before quoting: ' + r.count + ' trap' + (r.count === 1 ? '' : 's');
    const kids = [el('p', {}, el('strong', { textContent: r.headline }))];
    if (r.traps.length) kids.push(el('ul', {}, ...r.traps.map((t) => el('li', {}, el('strong', { textContent: t.title.endsWith('.') ? t.title + ' ' : t.title + '. ' }), t.detail, el('br'), el('span', { className: 'fine', textContent: 'Ask: ' + t.ask })))));
    kids.push(el('p', { className: 'fine', textContent: 'This checks five common traps only (change rounds, hosting, budget, deadline, references), plus chats where nobody is marked as you. It does not price the work.' }));
    $('riskbody').replaceChildren(...kids);
  }
  /* Dispute Stress-Test panel. Text only (textContent); the evidence buttons reuse the same jumps as the highlighter. */
  function sealIntact() {
    if (!state || !state.lastSeal || !state.lastSeal.id || !state.lastSeal.text || !S || !$('brief')) return false;
    return S.drift(state.lastSeal.text, $('brief').value).length === 0;
  }
  /* Seal trust, read back from the sealed text itself: client ECDSA signature verified, plain checksum, or a signature that fails. Cached per text. */
  let trustCache = { text: null, res: null };
  function sealState() {
    const L = state && state.lastSeal;
    if (!L || !L.id || !L.text || !S) return { intact: false, trustLevel: '' };
    if (trustCache.text !== L.text) trustCache = { text: L.text, res: S.verify(L.text) };
    const v = trustCache.res, intact = (v.status === 'intact' || v.status === 'different') && sealIntact();
    return { intact, trustLevel: v.status === 'forged-client-sig' ? S.TRUST_FORGED : v.trustLevel || '', keyFp: v.clientSig && v.clientSig.keyFp || '' };
  }
  const TRUST_TEXT = { 'dual-signed-ecdsa': '✓ Cryptographically Client-Signed (ECDSA P-256)', 'checksum-only': '○ Checksum Only (plain-text approval)', 'forged-client-sig': '✗ Client ECDSA signature does not match this brief' };
  function showTrust() {
    const b = $('trustbadge');
    if (!b) return;
    const t = state && state.lastSeal ? sealState() : null;
    if (!t || !TRUST_TEXT[t.trustLevel]) { b.textContent = ''; b.hidden = true; b.className = 'trust'; return; }
    b.textContent = TRUST_TEXT[t.trustLevel] + (t.trustLevel === 'dual-signed-ecdsa' && t.keyFp ? ' · key ' + t.keyFp : '');
    b.className = 'trust ' + (t.trustLevel === 'dual-signed-ecdsa' ? 'trust-signed' : t.trustLevel === 'checksum-only' ? 'trust-plain' : 'trust-forged');
    b.hidden = false;
  }
  function renderDispute() {
    const list = $('disputelist'), score = $('disputescore');
    if (!list || !score) return;
    if (!state) { list.replaceChildren(); score.textContent = ''; return; }
    const dd = $('disputedetails');
    if (dd && !dd.ontoggle) dd.ontoggle = () => { $('disputehint').textContent = dd.open ? 'click to collapse' : 'click to expand'; };
    const res = B.disputeSim(state, sealState()), sc = B.disputeScore(res);
    score.textContent = sc.headline;
    score.className = 'dscore ' + (sc.shielded === sc.total ? 'dall' : 'dsome');
    list.replaceChildren(...res.map((r) => {
      const e = r.evidence, ok = r.status === 'shielded', row = el('li', { className: 'drow ' + (ok ? 'dok' : 'dbad') });
      row.append(el('div', { className: 'head' }, el('span', { className: 'badge', textContent: ok ? '✓ Shielded' : '✗ Exposed' }), el('strong', { textContent: r.attack })), el('p', { className: 'dreason', textContent: r.reason }));
      const acts = [];
      if (e && e.source !== null && e.start >= 0) {
        const q = el('button', { className: 'small dgo', textContent: (e.source ? 'Reply ' + e.source : 'Request') + ': "' + e.quote + '"', title: 'Show these words in the original wording' });
        q.onclick = () => { show(e.source, e.start, e.end); if (e.claimId) jumpClaim(e.claimId); };
        acts.push(q);
      }
      if (e && e.claimId && claimNodes.has(e.claimId) && !(e.source !== null && e.start >= 0)) {
        const g = el('button', { className: 'small dgo', textContent: 'Go to the "' + e.field + '" point' });
        g.onclick = () => jumpClaim(e.claimId);
        acts.push(g);
      }
      if (r.id === 'postapproval') {
        const g = el('button', { className: 'small dgo', textContent: 'Go to step 8: Approval Seal' });
        g.onclick = () => { const h = $('h-seal'); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
        acts.push(g);
      }
      if (acts.length) row.append(el('div', { className: 'row' }, ...acts));
      return row;
    }));
  }
  function renderSealChain() {
    const chain = $('sealchain');
    if (!chain) return;
    const h = (state && state.sealHistory) || [];
    if (h.length > 1) { chain.textContent = 'Seal chain: ' + h.map((x) => x.id).join(' → ') + ' (current)'; chain.hidden = false; }
    else { chain.textContent = ''; chain.hidden = true; }
  }
  /* Hinglish/Hindi client hints (step 3). Off until you tick it; the English questions never change. */
  const asked = () => { const q = B.questions(state); return $('allq').checked ? q : q.slice(0, 5); };
  const hintsFor = (list) => { const lang = B.hintLang(state) || 'hinglish'; return list.map((c) => B.questionHint(c, lang)); };
  function renderHints() {
    const lang = B.hintLang(state), on = !!state.hints;
    $('hints').checked = on;
    $('hintsuggest').textContent = lang && !on ? 'Suggested: the client wrote in ' + (lang === 'hindi' ? 'Hindi' : 'Hinglish') + '. Tick the box above to add ' + (lang === 'hindi' ? 'Hindi' : 'Hinglish') + ' hints to the client link.' : '';
    $('hintsuggest').hidden = !$('hintsuggest').textContent;
    const pick = on ? asked() : [], texts = hintsFor(pick);
    $('hintpreview').replaceChildren(...pick.map((c, i) => el('li', {}, c.question, el('span', { className: 'qhint', textContent: texts[i] || '(no hint for this question; it is sent in English only)' }))));
    $('hintwrap').hidden = !pick.length;
  }

  /* Scope Evolution Timeline: engine data, inserted with textContent only. */
  const TL = { confirmed: ['✓ Confirmed', 'tl-ok'], excluded: ['✗ Excluded', 'tl-no'], conflict: ['! Conflicted', 'tl-warn'], resolved: ['✓ Resolved', 'tl-ok'], removed: ['− Removed', 'tl-no'], reopened: ['? Reopened', 'tl-warn'] };
  function timelineItem(x) {
    const badge = x.flipped && x.type === 'excluded' ? '✗ Flipped to excluded' : x.flipped && x.type === 'confirmed' ? '✓ Flipped to included' : TL[x.type][0];
    const li = el('li', { className: TL[x.type][1] }, el('span', { className: 'badge', textContent: badge }), ' ',
      el('span', { textContent: (x.type === 'conflict' && !x.text.startsWith(x.field) ? x.field + ': ' : '') + x.text + (x.by === 'you' ? ' (added or edited by you)' : '') }));
    const src = x.source === null ? undefined : state.sources[x.source];
    if (typeof src === 'string' && x.quote && src.slice(x.start, x.end) === x.quote) {
      const q = el('button', { type: 'button', className: 'quote', textContent: (x.source ? 'Reply ' + x.source : 'Request') + ': "' + x.quote + '"' });
      q.onclick = () => { show(x.source, x.start, x.end); $('h-src').scrollIntoView({ behavior: 'smooth' }); };
      li.append(q);
    }
    return li;
  }
  function renderTimeline() {
    const steps = B.timeline(state);
    $('h-tl').textContent = 'Scope Evolution Timeline (' + steps.length + ' step' + (steps.length === 1 ? '' : 's') + ')';
    $('timeline').replaceChildren(...steps.map((s) => {
      const li = el('li', { className: 'tl-step tl-' + s.kind }, el('h3', { textContent: s.title }));
      if (s.note) li.append(el('p', { className: 'fine', textContent: s.note }));
      if (s.items.length) li.append(el('ul', {}, ...s.items.map(timelineItem)));
      else if (s.kind !== 'unrecorded') li.append(el('p', { className: 'fine', textContent: s.kind === 'seal' ? 'No settled point differs.' : 'No point was confirmed, excluded, conflicted or resolved here.' }));
      if (s.open !== null && s.open !== undefined) li.append(el('p', { className: 'fine', textContent: s.open + ' point(s) open ' + (s.kind === 'seal' ? 'when sealed.' : 'after this step.') }));
      return li;
    }));
  }

  /* The questions in the order Apply reply numbers them: the ones last copied for the client, else the Step 3 list. */
  const numberedAsks = () => state.sent ? state.sent.map((id) => state.claims.find((c) => c.id === id)) : asked();
  const stillOpen = (c) => !!c && !c.dropped;
  const hideNumberBox = () => { $('numberbox').hidden = true; };

  /* Step 4 quick answers: one box per question, so nobody types 1., 2., ... by hand. They only fill the reply box; Apply reply is still the user's click. */
  const quick = new Map(); let quickFor = null, quickPut = '';
  function renderQuick() {
    if (quickFor !== state) { quickFor = state; quick.clear(); quickPut = ''; }
    const rows = numberedAsks().map((c, i) => {
      if (!stillOpen(c)) return null;
      const input = el('input', { id: 'quick' + i, value: quick.get(c.question) || '', maxLength: 500, autocomplete: 'off' });
      const opts = B.parseChoices(c.question);
      const pills = opts.map((o) => el('button', { type: 'button', className: 'choice', textContent: '(' + o.key + ') ' + o.text }));
      const sync = () => { quick.set(c.question, input.value); pills.forEach((b, k) => b.setAttribute('aria-pressed', String(input.value.trim() === opts[k].text))); };
      pills.forEach((b, k) => { b.onclick = () => { input.value = input.value.trim() === opts[k].text ? '' : opts[k].text; sync(); }; });
      input.oninput = sync; sync();
      return el('div', { className: 'ask' }, el('label', { htmlFor: 'quick' + i, textContent: (i + 1) + '. ' + c.question }), ...(pills.length ? [el('div', { className: 'pills' }, ...pills)] : []), input);
    }).filter(Boolean);
    $('quicklist').replaceChildren(...rows);
    $('quickbox').hidden = !rows.length;
  }
  $('quickfill').onclick = () => {
    const list = numberedAsks(), text = B.formatAnswers(list, list.map((c) => (stillOpen(c) ? quick.get(c.question) : '')));
    if (!text) { say('Type at least one answer first.'); return; }
    /* A second fill replaces the first; anything you pasted yourself is kept. */
    const box = $('reply'), cur = box.value.trim(), kept = quickPut && cur.endsWith(quickPut) ? cur.slice(0, -quickPut.length).trim() : cur;
    box.value = kept ? kept + '\n' + text : text; quickPut = text;
    hideNumberBox(); say('Numbered answers are in the reply box. Check them, then click Apply reply.'); box.focus();
  };

  /* Bare lines: show which line would answer which question, before anything is applied. */
  function offerNumbers(bare, list) {
    const n = bare.lines.length;
    $('replynote').hidden = true;
    $('numbermsg').textContent = 'Nothing has been applied yet. These ' + n + ' lines have no question numbers. In order, they would answer:';
    $('numberlist').replaceChildren(...bare.lines.map((line, i) => el('li', {}, el('span', { textContent: stillOpen(list[i]) ? list[i].question : '(this question is already settled)' }), ' ', el('strong', { textContent: '→ ' + line }))));
    $('numberlines').textContent = 'Number these ' + n + ' lines as 1–' + n + ' to match Step 3\'s questions';
    $('numberlines').onclick = () => {
      $('reply').value = bare.text; hideNumberBox();
      $('replynote').textContent = 'Numbered, not applied yet. Check each line against its question, change any wrong number, then click Apply reply.'; $('replynote').hidden = false;
    };
    $('numberbox').hidden = false;
    $('numberbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  $('reply').oninput = hideNumberBox;

  /* "Language not recognised": the rules found nothing in a request that is clearly in another script or language. Text only. */
  function renderLangNotice() {
    const u = state ? B.unsupportedLang(state) : { unsupported: false, message: '' };
    $('langnotice').textContent = u.unsupported ? u.message : '';
    $('langnotice').hidden = !u.unsupported;
    return u.unsupported;
  }
  function render() {
    hideNumberBox();
    $('replynote').textContent = (state && state.replyNote) || ''; $('replynote').hidden = !(state && state.replyNote);
    $('results').hidden = !state;
    if (!state) return;
    renderSources();
    renderLangNotice();
    const live = state.claims.filter((c) => !c.dropped);
    const order = { Unclear: 1, Missing: 2, Confirmed: 0 };
    renderThreadBar();
    renderQuick();
    renderRisk();
    $('counts').textContent = ['Confirmed', 'Unclear', 'Missing'].map((l) => live.filter((c) => c.label === l).length + ' ' + l.toLowerCase()).join(' · ');
    claimNodes.clear();
    $('points').replaceChildren(...live.slice().sort((a, b) => (b.conflict ? 1 : 0) - (a.conflict ? 1 : 0) || order[a.label] - order[b.label] || a.priority - b.priority).map(card));
    for (const id of Object.keys(builders)) if (!edited[id]) $(id).value = builders[id]();
    if (state.lastSeal && state.lastSeal.text) { $('sealout').value = state.lastSeal.text; $('sealwrap').hidden = false; }
    renderSealChain();
    renderHints();
    renderTimeline();
    showDrift();
  }
  function update() {
    render(); clearScope(); $('findings').replaceChildren(); $('score').textContent = ''; $('report').hidden = true;
    const kept = Object.keys(edited).filter((k) => edited[k]);
    say(kept.length ? 'Points updated. Your hand-edited ' + kept.join(' and ') + ' was kept; use "Rebuild from points" to refresh it.' : 'Updated.');
    persist();
  }
  const clearSeal = () => { if (!$('sealmsg')) return; $('sealmsg').value = ''; $('sealack').checked = false; $('sealopen').hidden = true; $('sealopenlist').replaceChildren(); $('sealstatus').textContent = ''; if ($('sealchain')) { $('sealchain').textContent = ''; $('sealchain').hidden = true; } $('sealout').value = ''; $('sealwrap').hidden = true; $('sealdrift').textContent = ''; $('sealdrift').hidden = true; $('sealcheck').value = ''; $('sealexp').value = ''; $('verdict').replaceChildren(); $('verdict').hidden = true; $('verdict').className = 'point'; if ($('trustbadge')) { $('trustbadge').textContent = ''; $('trustbadge').hidden = true; } };
  /* AI Second Read. The key lives only in the password box; it is never put in state, storage, a file or a URL. */
  let aiBlocked = [];
  const renderAI = () => {
    $('aiblockedcount').textContent = aiBlocked.length ? aiBlocked.length + ' AI suggestion(s) were blocked and are NOT in the brief.' : '';
    $('aiblocked').replaceChildren(...aiBlocked.map((b) => el('article', { className: 'point audit-invented' }, el('div', { className: 'head' }, el('span', { className: 'badge', textContent: '✗ Blocked' }), el('strong', { textContent: b.field || b.category || 'Suggestion' })),
      el('p', { textContent: b.reason }), b.value ? el('p', { className: 'fine', textContent: 'AI wrote: ' + b.value }) : '', b.quote ? el('p', { className: 'fine', textContent: 'AI quote: "' + b.quote + '"' }) : '')));
  };
  const clearAI = () => { aiBlocked = []; renderAI(); $('aistatus').textContent = ''; $('aikey').value = ''; $('aiok').checked = false; $('airun').disabled = true; };
  const aiReady = () => { $('airun').disabled = !($('aiok').checked && $('aikey').value.trim() && state); };
  $('aikey').oninput = aiReady; $('aiok').onchange = aiReady;
  $('aiforget').onclick = () => { $('aikey').value = ''; aiReady(); $('aistatus').textContent = 'Key removed from this page.'; };
  $('airun').onclick = async () => {
    if (!state || !$('aiok').checked) return;
    $('airun').disabled = true; $('aistatus').textContent = 'Sending the request text to api.groq.com...';
    try {
      const res = await AI.run({ state, key: $('aikey').value });
      const n = logged('ai', () => AI.apply(state, res.accepted)); aiBlocked = res.blocked; update(); renderAI();
      $('aistatus').textContent = 'Done. ' + n + ' AI-suggested point(s) added (see step 2), ' + res.blocked.length + ' blocked, ' + res.skipped.length + ' already found by the rules.';
    } catch (e) { $('aistatus').textContent = (e && e.name === 'AIError' ? e.message : 'Something went wrong. Nothing was used.'); }
    aiReady();
  };

  const reset = () => { clearAI(); $('timeline').replaceChildren(); $('hintpreview').replaceChildren(); $('hintwrap').hidden = true; $('hintsuggest').hidden = true; $('hints').checked = false; $('linkbox').hidden = true; $('linkbox').value = ''; if ($('threadbar')) { $('threadbar').hidden = true; $('threadbar').replaceChildren(); } if ($('findings')) { $('findings').replaceChildren(); $('score').textContent = ''; $('report').hidden = true; $('other').value = ''; } clearScope(); $('later').value = ''; clearSeal(); for (const k in edited) edited[k] = false; active = null; };

  $('go').onclick = () => {
    const t = $('request').value.trim();
    if (!t) { say('Paste a request first.'); $('request').focus(); return; }
    if (!tourDriving) { demoSession = false; if (tour.on) tourStop('Tour ended because you loaded your own review.', true); }
    reset(); $('linkbox').hidden = true; $('linkbox').value = ''; state = B.analyze(t); render();
    const cut = B.clipWarning(t);
    say((B.unsupportedLang(state).unsupported ? 'Review ready, but the language was not recognised. See the amber notice at the top of step 2.' : 'Review ready.') + (cut ? ' Warning: ' + cut : '')); persist();
    /* With a warning to read, stop at the status line instead of scrolling past it. */
    $(cut ? 'status' : 'results').scrollIntoView({ behavior: 'smooth' });
  };
  const loadExample = (t) => { $('request').value = t; $('go').click(); };
  $('example').onclick = () => loadExample("We need a modern website for our bakery with an order form. We'll send photos. We don't need a blog. Need it ASAP.");
  const HINGLISH = 'Humein apni dukaan ke liye ek simple website chahiye jisme online order form ho. Photos aur logo hum denge. Blog nahi chahiye. Budget 35 hazaar tak hai. Diwali se pehle chahiye. Teen baar changes free rahenge. Hosting aur domain tum sambhal lena. Approval humare manager Rao ji denge.';
  const HINDI = 'हमें अपने कोचिंग सेंटर के लिए एक आकर्षक वेबसाइट चाहिए जिसमें संपर्क फॉर्म हो। सामग्री हम लोग देंगे। गैलरी नहीं चाहिए। बजट 25 हज़ार रुपये है। 20 जनवरी 2027 तक चाहिए। तीन बार बदलाव मुफ़्त। होस्टिंग और डोमेन आप संभाल लेना। अप्रूवल हमारे डायरेक्टर वर्मा जी देंगे।';
  const MARATHI = 'आम्हाला आमच्या व्यवसायासाठी एक साधी वेबसाइट पाहिजे ज्यामध्ये बुकिंग आणि संपर्क फॉर्म असेल. फोटो आम्ही देऊ. ब्लॉग नको. बजेट ३५ हजार रुपये आहे. पुढच्या महिन्यात पाहिजे. दोन वेळा बदल मोफत. होस्टिंग आणि डोमेन तुम्ही सांभाळा. मंजुरी आमचे संचालक पाटील साहेब देतील.';
  const TAMIL = 'எங்களுக்கு ஒரு எளிமையான இணையதளம் வேண்டும், அதில் முன்பதிவு மற்றும் தொடர்பு படிவம் இருக்க வேண்டும். புகைப்படங்கள் நாங்கள் தருவோம். வலைப்பதிவு வேண்டாம். பட்ஜெட் சுமார் 35000 ரூபாய். அடுத்த மாதம் தேவை. இரண்டு முறை மாற்றம் இலவசம். ஹோஸ்டிங் மற்றும் டொமைன் நீங்கள் பார்த்துக்கொள்ளுங்கள்.';
  $('exhi').onclick = () => loadExample(HINGLISH);
  $('exhn').onclick = () => loadExample(HINDI);
  if ($('exmr')) $('exmr').onclick = () => loadExample(MARATHI);
  if ($('exta')) $('exta').onclick = () => loadExample(TAMIL);
  const WHATSAPP = '[10/12/2026, 9:14 PM] Ravi: Website chahiye bakery ke liye with online order form.\n[10/12/2026, 9:15 PM] Me: Should we include a blog and mobile app for Rs 60,000?\n[10/12/2026, 9:16 PM] Ravi: Blog nahi chahiye. Budget is Rs 40,000. 5 pages chahiye.';
  $('exwa').onclick = () => loadExample(WHATSAPP);
  $('clear').onclick = () => { demoSession = false; if (tour.on) tourStop('', true); state = null; reset(); for (const id of ['request', 'reply', 'brief', 'checklist', 'message', 'newval', 'later']) $(id).value = ''; $('save').checked = false; persist(); render(); say('Cleared.'); };
  $('save').onchange = () => { if (demoSession) { say('The tour demo is never saved, and your saved copy was not changed. Review your own request to save it.'); return; } persist(); say($('save').checked ? 'Saved on this device.' : 'Saved copy removed.'); };
  const showStatus = () => $('status').scrollIntoView({ block: 'center', behavior: 'smooth' });
  const REPEAT = 'Nothing added: this is the same message as the last one you added, so no duplicate was made.';
  const applyBox = (asWritten, ev) => {
    const t = $('reply').value.trim();
    /* The second half of a double click finds the box already emptied; keep the first click's message. */
    if (!t) { if (!(ev && ev.detail > 1)) say('Paste the reply first.'); return; }
    if (B.repeatsLast(state, t)) { say(REPEAT); showStatus(); return; }
    hideNumberBox();
    if (!asWritten) {
      const list = numberedAsks(), bare = B.bareAnswers(B.clip(t), list.length);
      if (bare) { offerNumbers(bare, list); return; }
    }
    const cut = B.clipWarning(t);
    const n = B.applyReply(state, t); $('reply').value = cut ? t : ''; edited.message = false; update();
    const note = state.replyNote;
    $('status').textContent += ' Reply applied: ' + n + ' new point(s). Check for conflicts at the top of the review.' + (note ? ' ' + note : '') + (cut ? ' Warning: ' + cut : '');
    /* A clean approval in the reply is carried to step 8, unless a message is already waiting there. The Seal still checks it again. */
    const read = B.clip(t);
    if (S && /approv/i.test(read) && S.checkApproval(read).ok && !$('sealmsg').value.trim()) { $('sealmsg').value = read; $('status').textContent += ' The reply also contains a clear approval; it is ready in step 8 (Approval Seal).'; }
    /* With something left unused, stay beside the reply box, where the same note is shown. */
    if (cut) showStatus(); else if (note) $('replynote').scrollIntoView({ block: 'center', behavior: 'smooth' }); else $('h-rev').scrollIntoView({ behavior: 'smooth' });
  };
  $('apply').onclick = (ev) => applyBox(false, ev);
  $('applyasis').onclick = () => applyBox(true);
  $('add').onclick = () => {
    const v = $('newval').value.trim(); if (!v) return;
    logged('edit', () => state.claims.push({ id: 'u' + Date.now(), category: $('newcat').value, key: 'user:' + Date.now(), field: $('newcat').value, value: v, label: 'Confirmed', origin: 'user', source: null, start: -1, end: -1, quote: '', readings: [], priority: 50, question: '' }));
    $('newval').value = ''; update();
  };
  /* The exact lines each client link shows, kept so a signed reply can be checked later. Only the newest few are kept. */
  function rememberShared(kind, lines) {
    if (!state || !lines.length) return;
    const key = lines.join('\n');
    state.sharedLines = (state.sharedLines || []).filter((x) => !(x.kind === kind && x.lines.join('\n') === key)).concat([{ kind, lines }]).slice(-8);
    persist();
  }
  $('clientlink').onclick = async () => {
    const q = B.questions(state), pick = $('allq').checked ? q : q.slice(0, 5);
    const digest = $('withbrief').checked ? B.briefDigest(state) : [];
    if (!pick.length && !digest.length) { say('There are no open questions to send.'); return; }
    state.sent = pick.map((c) => c.id); persist();
    const url = new URL('client.html', location.href);
    url.hash = B.shareFragment(pick.map((c) => c.question), digest, state.hints ? hintsFor(pick) : null);
    rememberShared('brief', B.parseShareBrief(url.hash));
    const box = $('linkbox'); box.value = url.href; box.hidden = false;
    const warn = B.linkWarning(box.value.length, 'client', { hints: !!state.hints, brief: digest.length > 0 }), tail = warn ? ' ' + warn : '';
    try { await navigator.clipboard.writeText(box.value); say('Client link copied. Send it to the client; paste their reply in step 4.' + tail); }
    catch (e) { box.select(); say((document.execCommand('copy') ? 'Client link copied. Send it to the client; paste their reply in step 4.' : 'Press Ctrl+C to copy the selected link.') + tail); }
    const b = $('clientlink'); b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy client link'; }, 1500);
  };
  $('allq').onchange = () => { edited.message = false; render(); };
  $('hints').onchange = () => { if (!state) return; state.hints = $('hints').checked; $('linkbox').hidden = true; $('linkbox').value = ''; renderHints(); persist(); say(state.hints ? 'Hints on. Copy the client link again to include them.' : 'Hints off. Copy the client link again for English only.'); };
  for (const id of Object.keys(builders)) $(id).oninput = () => { edited[id] = true; if (id === 'brief') showDrift(); persist(); };
  for (const b of document.querySelectorAll('[data-reset]')) b.onclick = () => { edited[b.dataset.reset] = false; render(); persist(); };
  for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
    const box = $(b.dataset.copy);
    if (b.dataset.copy === 'message') { const q = B.questions(state); state.sent = ($('allq').checked ? q : q.slice(0, 5)).map((c) => c.id); persist(); }
    try { await navigator.clipboard.writeText(box.value); say('Copied.'); }
    catch (e) { box.select(); say(document.execCommand('copy') ? 'Copied.' : 'Press Ctrl+C to copy the selected text.'); }
    const old = b.textContent; b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = old; }, 1500);
  };

  const VERDICT = { contradicts: '✗ Contradicts client', invented: '! Not said by client', unsettled: '? Not settled', unchecked: '○ Cannot check, read it yourself', partly: '◐ Partly backed', backed: '✓ Backed' };
  let reportText = '';
  const clearAudit = () => { $('findings').replaceChildren(); $('score').textContent = ''; $('report').hidden = true; };
  function runAudit() {
    const t = $('other').value.trim(); clearAudit();
    if (!t) { $('score').textContent = 'Paste a brief to check first.'; return; }
    const res = B.audit(state, t);
    const bad = res.filter((r) => r.verdict === 'invented' || r.verdict === 'contradicts').length;
    $('score').textContent = res.length + ' line(s) checked: ' + bad + ' with something the client did not say or contradicts, ' + res.filter((r) => r.verdict === 'backed').length + ' backed.';
    $('findings').replaceChildren(...res.map((r) => {
      const box = el('article', { className: 'point audit-' + r.verdict }, el('div', { className: 'head' }, el('span', { className: 'badge', textContent: VERDICT[r.verdict] })), el('p', { textContent: r.line }));
      for (const f of r.findings) {
        box.append(el('p', { className: 'fine', textContent: f.text }));
        if (f.evidence) { const q = el('button', { className: 'quote', textContent: 'Client wrote: "' + f.evidence + '"' }); q.onclick = () => { show(f.source, f.start, f.end); $('h-src').scrollIntoView({ behavior: 'smooth' }); }; box.append(q); }
      }
      if (r.extra.length) box.append(el('p', { className: 'fine', textContent: 'Words not in the client\'s text: ' + r.extra.join(', ') }));
      return box;
    }));
    reportText = 'BRIEF CHECK\n\n' + res.map((r) => VERDICT[r.verdict] + ': ' + r.line + r.findings.map((f) => '\n  - ' + f.text + (f.evidence ? ' Client wrote: "' + f.evidence + '"' : '')).join('')).join('\n');
    $('report').hidden = false;
  }
  /* Scope Change Guard */
  const SC = { added: '+ Added', changed: '~ Changed', removed: '− Removed from scope', open: '? Not settled', same: '✓ Already in the brief' };
  let scopeText = '', scopeItems = [];
  const clearScope = () => { $('scopeout').replaceChildren(); $('scopescore').textContent = ''; $('notewrap').hidden = true; $('note').value = ''; };
  $('compare').onclick = () => {
    const t = $('later').value.trim(); clearScope();
    if (!t) { $('scopescore').textContent = 'Paste the client\'s later message first.'; return; }
    const items = B.compare(state, t); scopeText = t; scopeItems = items; $('chglinkbox').hidden = true;
    const n = items.filter((i) => i.type !== 'same').length;
    const cut = B.clipWarning(t), who = B.unmarkedSpeakers(B.clip(t), state.thread && state.thread.roles);
    $('scopescore').textContent = (items.length ? n + ' point(s) differ from or add to the brief, ' + (items.length - n) + ' already there.' : 'No change found. Read the message yourself before you rely on that.') + (cut ? ' Warning: ' + cut : '') + (who.length ? ' Warning: ' + B.SPEAKER_WARNING + ' (' + who.join(', ') + ').' : '');
    $('scopeout').replaceChildren(...items.map((i) => el('article', { className: 'point sc-' + i.type }, el('div', { className: 'head' }, el('span', { className: 'badge', textContent: SC[i.type] }), el('strong', { textContent: i.field })),
      el('p', { textContent: i.type === 'changed' || i.type === 'removed' ? 'Brief: ' + i.was + '  →  Message: ' + i.now : i.now }), el('p', { className: 'fine', textContent: (i.selfProposed ? 'You wrote in chat: "' : 'Client wrote: "') + i.quote + '"' }), ...(i.cost ? [el('p', { className: 'fine impact', textContent: 'Cost: ' + i.cost })] : []), ...(i.time ? [el('p', { className: 'fine impact', textContent: 'Timeline: ' + i.time })] : []))));
    $('note').value = B.changeNote(items); $('notewrap').hidden = false; $('adopt').hidden = !items.some((i) => i.type !== 'same');
  };
  $('chglink').onclick = async () => {
    if (!B.changeSummary(scopeItems).length) { $('scopescore').textContent = 'There is no added, changed or removed item to send.'; return; }
    const url = new URL('client.html', location.href);
    url.hash = B.changeFragment(scopeItems, { cost: $('chgcost').value, time: $('chgtime').value });
    rememberShared('change', B.changeLines(B.parseChange(url.hash)));
    const box = $('chglinkbox'); box.value = url.href; box.hidden = false;
    const msg = ($('chgcost').value.trim() || $('chgtime').value.trim() ? '' : ' It has no cost or timeline yet: the client will be told to ask.') + (B.linkWarning(box.value.length, 'change') ? ' ' + B.linkWarning(box.value.length, 'change') : '');
    try { await navigator.clipboard.writeText(box.value); $('scopescore').textContent = 'Change approval link copied. Send it to the client.' + msg; }
    catch (e) { box.select(); $('scopescore').textContent = (document.execCommand('copy') ? 'Change approval link copied. Send it to the client.' : 'Press Ctrl+C to copy the selected link.') + msg; }
  };
  $('adopt').onclick = () => {
    if (B.repeatsLast(state, scopeText)) { say(REPEAT); showStatus(); return; }
    const cut = B.clipWarning(scopeText);
    const n = B.applyReply(state, scopeText, { kind: 'change' }); $('later').value = cut ? scopeText : ''; edited.message = false; update();
    say('Added to the brief: ' + n + ' new point(s). Check for conflicts at the top of the review.' + (cut ? ' Warning: ' + cut : ''));
    if (cut) showStatus(); else $('h-rev').scrollIntoView({ behavior: 'smooth' });
  };
  $('sample3').onclick = () => { if (!state) loadExample(HINGLISH); $('later').value = 'Gallery bhi chahiye aur ek WhatsApp button daal dena. Blog bhi chahiye. Budget ab 45 hazaar kar do. Paanch baar changes free rahenge. Ab 8 pages rakhna.'; $('compare').click(); };
  $('sample2').onclick = () => { $('later').value = 'Also add a blog. We do not need the order form any more. Make it 8 pages. Maybe a photo gallery later. Please use a modern website.'; $('compare').click(); };
  $('later').oninput = clearScope;
  $('audit').onclick = runAudit;
  $('other').oninput = clearAudit;
  $('sample').onclick = () => { $('other').value = 'Bakery website with order form\nIncludes a blog for weekly recipes\nOnline payment through Razorpay\n5 pages\nDelivery within 2 weeks\nBudget: ₹40,000\nClient will send photos'; runAudit(); };
  $('report').onclick = async () => { try { await navigator.clipboard.writeText(reportText); say('Report copied.'); $('report').textContent = 'Copied ✓'; } catch (e) { $('other').value = reportText; $('other').select(); } setTimeout(() => { $('report').textContent = 'Copy report'; }, 1500); };

  /* Print / Save Client PDF: a one-page view built from DOM nodes with textContent only, shown by the print stylesheet. */
  function buildPrint() {
    const P = B.printSections(state), pv = $('printview');
    const list = (rows, f) => el('ul', {}, ...rows.map(f));
    const none = (t) => el('p', { className: 'fine', textContent: t });
    const same = (r) => r.value.toLowerCase() === r.field.toLowerCase();
    const row = (r, mark) => el('li', {}, ...(same(r) ? [el('strong', { textContent: mark + r.value })] : [el('strong', { textContent: mark + r.field + ': ' }), r.value]), ...(r.quote ? [el('div', { className: 'q', textContent: 'Client wrote: "' + r.quote + '"' })] : r.manual ? [el('div', { className: 'q', textContent: 'Manually confirmed by the freelancer: requires client check' })] : r.byUser ? [el('div', { className: 'q', textContent: 'Added by the freelancer' })] : []));
    const kids = [
      el('h1', { textContent: 'Project brief' }),
      el('p', { className: 'fine', textContent: 'Prepared with BriefReady. Each confirmed point below shows the client\'s own words unless it is marked otherwise.' }),
      el('h2', { textContent: 'Confirmed scope and deliverables' }), P.confirmed.length ? list(P.confirmed, (r) => row(r, '')) : none('Nothing is confirmed yet.'),
      ...(P.later && P.later.length ? [el('h2', { textContent: 'Phase 2 / Later (excluded from launch quote)' }), list(P.later, (r) => row(r, ''))] : []),
      el('h2', { textContent: 'Explicitly out of scope' }), P.excluded.length ? list(P.excluded, (r) => row(r, 'Not included: ')) : none('Nothing was ruled out.'),
      el('h2', { textContent: 'Open items and assumptions' }), P.open.length ? list(P.open, (t) => el('li', { textContent: t })) : none('Nothing is open.'),
      el('h2', { textContent: 'Approval' })
    ];
    const L = state.lastSeal;
    if (L && L.id) {
      const match = L.text ? S.drift(L.text, $('brief').value) : [];
      kids.push(el('div', { className: 'seal' },
        el('p', {}, el('strong', { textContent: 'SEAL ' + L.id })),
        el('p', { textContent: L.quote ? 'Approval sentence: "' + L.quote + '"' : 'Approval sentence: see the sealed brief.' }),
        el('p', { textContent: 'Sealed on ' + (L.date || 'an unrecorded date') + ' (date from the sender\'s computer clock, not proven).' }),
        ...(match.length ? [el('p', { textContent: 'Note: the brief was changed after this seal. Seal again after the client approves the change.' })] : []),
        ...(() => { const t = sealState().trustLevel; return TRUST_TEXT[t] ? [el('p', { textContent: TRUST_TEXT[t] })] : []; })(),
        el('p', { className: 'fine', textContent: 'The seal number shows the sealed text has not changed since it was sealed. It does not prove who approved it. A client ECDSA signature, where shown, shows the same browser key signed it; it is not an identity check.' })));
    } else kids.push(none('Not sealed yet. No approval has been recorded.'));
    pv.replaceChildren(...kids);
  }
  $('printbtn').onclick = () => {
    if (!state) { $('sealstatus').textContent = 'Review a request first.'; return; }
    buildPrint();
    window.print();
  };

  /* Approval Seal */
  const SEAL_LABELS = { intact: '✓ Seal intact', altered: '✗ Altered after sealing', different: '! Not the seal you entered', malformed: '○ Not a readable seal', 'forged-client-sig': '✗ Client signature does not match' };
  function showDrift() { driftNote(); renderDispute(); showTrust(); }
  function driftNote() {
    if (!$('sealdrift') || !S) return;
    if (!state || !state.lastSeal || !state.lastSeal.text) { $('sealdrift').textContent = ''; $('sealdrift').hidden = true; return; }
    const d = S.drift(state.lastSeal.text, $('brief').value);
    if (!d.length) { $('sealdrift').textContent = ''; $('sealdrift').hidden = true; return; }
    $('sealdrift').textContent = 'Brief changed since seal ' + state.lastSeal.id + ':\n' + d.join('\n') + '\nSeal again after the client approves the change.';
    $('sealdrift').hidden = false;
  }
  $('seal').onclick = () => {
    if (!state) { $('sealstatus').textContent = 'Review a request first.'; return; }
    const chk = S.checkApproval($('sealmsg').value);
    if (!chk.ok) { $('sealstatus').textContent = chk.reason; return; }
    const open = S.openPoints(state);
    $('sealopenlist').replaceChildren(...open.map((x) => el('li', { textContent: x })));
    if (open.length && !$('sealack').checked) {
      $('sealopen').hidden = false;
      $('sealstatus').textContent = 'Some points are still open (' + open.length + '). Resolve them first, or tick the box to write them into the seal.';
      return;
    }
    $('sealopen').hidden = !open.length;
    const now = new Date();
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    /* A reply signed in the client's browser must verify against a summary this app sent; otherwise nothing is sealed. */
    let clientLines;
    if (S.hasClientSig($('sealmsg').value)) {
      clientLines = S.matchClientLines($('sealmsg').value, state.sharedLines);
      if (!clientLines) { $('sealstatus').textContent = S.VERDICT_FORGED + '. It does not match any summary or change list that this app sent from this device. Ask the client to approve again from a fresh link, or delete the CLIENT-TS, CLIENT-DIGEST, CLIENT-SIG and KEY-FP lines to seal it as a plain-text approval.'; return; }
    }
    const res = S.build({ brief: $('brief').value, approval: $('sealmsg').value, open, date, supersedes: state.lastSeal ? state.lastSeal.id : '', clientLines });
    if (!res.ok) { $('sealstatus').textContent = res.reason; return; }
    state.lastSeal = { id: res.id, text: res.text, quote: res.quote, date };
    state.sealHistory = (state.sealHistory || []).filter((x) => x.id !== res.id);
    state.sealHistory.push({ id: res.id, date, supersedes: res.supersedes || '' });
    B.recordSeal(state, { id: res.id, date, supersedes: res.supersedes || '', handEdited: edited.brief });
    renderTimeline();
    $('sealout').value = res.text;
    $('sealwrap').hidden = false;
    $('sealstatus').textContent = 'Sealed: ' + res.id + (/Replaces seal:/.test(res.text) ? ' (replaces the earlier seal)' : '') + '. Send this text (or the seal number) so any later change can be spotted.' + (res.clientSig ? ' The client\'s ECDSA P-256 signature verified (key ' + res.clientSig.keyFp + ').' : ' This was a plain-text approval, so the seal is checksum only.');
    renderSealChain();
    showDrift();
    persist();
  };
  $('sealsample').onclick = () => { $('sealmsg').value = 'Looks good, approved. Please start!'; $('sealstatus').textContent = ''; };
  $('sealnum').onclick = async () => {
    if (!state || !state.lastSeal) return;
    const id = state.lastSeal.id;
    try { await navigator.clipboard.writeText(id); $('sealstatus').textContent = 'Seal number copied: ' + id; }
    catch (e) { $('sealout').select(); $('sealstatus').textContent = document.execCommand('copy') ? 'Seal number copied: ' + id : 'Seal number: ' + id; }
    const b = $('sealnum'); b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy seal number'; }, 1500);
  };
  $('verify').onclick = () => {
    const res = S.verify($('sealcheck').value, $('sealexp').value);
    const box = $('verdict');
    box.className = 'point verdict-' + res.status;
    const kids = [el('div', { className: 'head' }, el('span', { className: 'badge', textContent: SEAL_LABELS[res.status] }), res.id ? el('strong', { textContent: res.id }) : '')];
    const cs = res.clientSig;
    if (res.status === 'intact') {
      kids.push(el('p', { textContent: res.matched ? 'Matches the seal number you entered (' + res.id + '). No character in the sealed text changed after sealing.' : 'This text matches its own seal (' + res.id + '), but anyone can reseal an edited text. Also enter the seal number the client was sent to confirm they match.' }));
      kids.push(el('p', { className: 'trust ' + (res.trustLevel === 'dual-signed-ecdsa' ? 'trust-signed' : 'trust-plain'), textContent: res.trustLevel === 'dual-signed-ecdsa' ? TRUST_TEXT[res.trustLevel] + ' · ' + res.trustLabel : TRUST_TEXT[res.trustLevel] }));
      if (cs && cs.ok) kids.push(el('p', { className: 'fine', textContent: 'Signed ' + cs.signedAt + ' by browser key ' + cs.keyFp + ' for ' + cs.decision + (cs.name ? ', name typed: ' + cs.name : '') + (cs.cost ? ', agreed cost: ' + cs.cost : '') + (cs.time ? ', agreed timeline: ' + cs.time : '') + '. The signature covers the summary lines the client saw, the decision, name, cost, timeline and time.' }));
    } else if (res.status === 'forged-client-sig') {
      kids.push(el('p', { textContent: res.verdict + '. This text matches its own SHA-256, but anyone can recompute that after editing: the client\'s ECDSA signature is what an edit cannot recompute.' }),
        el('p', { className: 'fine', textContent: res.reason }),
        el('p', { className: 'trust trust-forged', textContent: TRUST_TEXT['forged-client-sig'] }));
    } else if (res.status === 'altered') {
      kids.push(el('p', { textContent: 'This text was altered after sealing (text hashes to ' + res.actualId + ', seal says ' + res.id + ').' }));
      if (Array.isArray(res.tamperLines) && res.tamperLines.length) {
        kids.push(el('p', { className: 'fine', textContent: 'Tamper Spotlight (pinpointed without the original copy):' }),
          el('ul', { className: 'readings tamperlist' }, ...res.tamperLines.map((t) => el('li', { textContent: (t.type === 'added' ? '+ Added' : t.type === 'removed' ? '− Removed' : '~ Modified') + ' in ' + t.section + ': ' + t.text }))));
      }
    } else if (res.status === 'different') {
      kids.push(el('p', { textContent: 'This text is consistent on its own (' + res.id + '), but it is not the seal number you entered (' + res.expectedId + ').' }));
    } else {
      kids.push(el('p', { textContent: res.reason || 'Paste the complete sealed brief including the SEAL and SHA-256 lines.' }));
    }
    kids.push(el('p', { className: 'fine', textContent: cs && cs.ok ? 'The ECDSA signature shows that one browser key signed exactly this text and that it was not edited afterwards. The key lives on the client\'s device or link session; it is not a government or Aadhaar identity.' : 'A plain seal only shows the text was not changed after sealing; it does not prove who sent the approval.' }));
    box.replaceChildren(...kids);
    box.hidden = false;
  };

  /* Benchmark: scoring and report text come from bench.js, the same file tests/benchmark.js uses. */
  $('benchrun').onclick = () => {
    const out = $('benchout'), ab = $('benchablation');
    try {
      const res = window.BriefReadyBench.run(B);
      out.value = window.BriefReadyBench.format(res); out.hidden = false; $('benchcopy').hidden = false; $('benchsummary').textContent = window.BriefReadyBench.summary(res);
      if (ab && window.BriefReadyBench.ablation) {
        const rows = window.BriefReadyBench.ablation(B, null, res);
        const tbl = el('table', { className: 'ablation-table' },
          el('thead', {}, el('tr', {}, ...['Configuration', 'Precision', 'Recall', 'F1', 'Overconfident', 'Evidence Lock'].map((h) => el('th', { textContent: h })))),
          el('tbody', {}, ...rows.map((x) => el('tr', {},
            el('td', { textContent: x.system }), el('td', { textContent: window.BriefReadyBench.pct(x.precision) }), el('td', { textContent: window.BriefReadyBench.pct(x.recall) }),
            el('td', { textContent: window.BriefReadyBench.pct(x.f1) }), el('td', { textContent: String(x.overconfident) }), el('td', { textContent: window.BriefReadyBench.pct(x.lockRate) })))));
        ab.replaceChildren(el('p', { className: 'fine', textContent: 'Evidence Gate ablation across the same 50 cases:' }), tbl);
        ab.hidden = false;
      }
    } catch (e) { out.hidden = true; if (ab) ab.hidden = true; $('benchsummary').textContent = 'Benchmark could not run: ' + e.message; }
  };

  /* Guided tour. Every step clicks BriefReady's own buttons and then reads the result back from the page, so nothing shown is a picture or a script
     of fixed output. Text goes in with textContent only. A step is always replayed from step 1, so Next, Restart and double clicks cannot leave a half-built state.
     While the demo is on screen nothing is written to "Save on this device" (demoSession), so a saved copy of your own work is never replaced. */
  const TOUR_N = 6, TOUR_LABEL = 'Watch the 60-second tour';
  const TOUR_REPLY = 'Actually the budget is Rs 55,000.', TOUR_LATER = 'Also add a gallery. Make it 8 pages.';
  const tour = { on: false, step: 0, spots: [], ask: false, timer: 0 };
  const keepBtn = (n) => n && [...n.querySelectorAll('button')].find((b) => b.textContent === 'Conflict: keep this one');
  const conflictCards = () => [...$('points').children].filter(keepBtn);
  const badgeWord = (n) => { const b = n && n.querySelector('.badge'); return b ? b.textContent.replace(/^\S+\s/, '') : ''; };
  const hasWork = () => !!(state || $('request').value.trim()) && !(demoSession && $('request').value === WHATSAPP);
  function tourSpot(...nodes) { for (const n of tour.spots) n.classList.remove('tour-spot'); tour.spots = nodes.filter(Boolean); for (const n of tour.spots) n.classList.add('tour-spot'); }
  function tourAskReset() { clearTimeout(tour.timer); tour.ask = false; $('tourbtn').textContent = TOUR_LABEL; }

  /* Step 5 extra: a client-signed approval is made with a fresh one-time key, sealed, then a signed line is edited and the text re-sealed with a
     new SHA-256 (what a cheater can do). The real verify() is run on it, and the banner shows its verdict. Skipped where crypto.subtle is missing. */
  const CRYPTO_NOTE = ' Re-sealing: if someone also edits a client-signed approval and recomputes the SHA-256, the new seal looks valid but ';
  let cryptoRun = 0;
  const bannerAdd = (run, extra) => { if (run === cryptoRun && tour.on && tour.step === 5) $('tourtext').textContent = $('tourtext').textContent.split(CRYPTO_NOTE)[0] + CRYPTO_NOTE + extra; };
  async function tourCryptoDemo() {
    const run = ++cryptoRun;
    try {
      if (!S || !S.canSign() || !state) return;
      bannerAdd(run, 'the client\'s ECDSA signature is being checked…');
      const lines = B.briefDigest(state), reply = B.formatApproval({ decision: 'yes', name: 'Demo client' });
      const signed = await S.signClientApproval({ reply, brief: lines }, await S.generateClientKeyPair());
      const now = new Date(), date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
      const good = S.build({ brief: $('brief').value, approval: reply + '\n\n' + signed.block, open: [], date, clientLines: lines });
      if (!good.ok) { bannerAdd(run, 'the demo signature could not be sealed here.'); return; }
      /* The cheat: edit a signed summary line (the first money or date, else the first line), then recompute SHA-256 and the seal number. */
      const rows = good.text.split('\n'), head = rows.findIndex((l) => l === 'CLIENT-SIGNED SUMMARY (lines the client saw when signing)');
      let at = rows.findIndex((l, i) => i > head && /^- /.test(l) && /\d/.test(l));
      if (at < 0) at = head + 1;
      rows[at] = /Rs 40,000/.test(rows[at]) ? rows[at].replace('Rs 40,000', 'Rs 99,000') : rows[at] + ' (edited)';
      const body = S.canon(rows.slice(0, rows.findIndex((l) => /^SEAL BR-/.test(l))).join('\n')), h = S.sha256(body);
      const forged = body + '\n\nSEAL ' + S.sealId(h) + '\nSHA-256 ' + h;
      const sha = S.verify(forged), plain = S.verify(good.text);
      bannerAdd(run, sha.status === 'forged-client-sig'
        ? 'the client\'s ECDSA signature does not match: "' + sha.verdict + '". The honest seal shows "' + plain.trustLabel + '" (key ' + plain.clientSig.keyFp + ').'
        : 'the check unexpectedly reported "' + sha.status + '".');
    } catch (e) { bannerAdd(run, 'the live signature demo could not run in this browser (' + (e && e.message ? e.message : 'error') + ').'); }
  }

  /* What each step does to the real page. */
  const TOUR_ACT = [null,
    () => { $('exwa').click(); },
    () => { if ($('riskdetails')) $('riskdetails').open = true; if ($('disputedetails')) $('disputedetails').open = true; },
    () => { $('reply').value = TOUR_REPLY; $('apply').click(); },
    () => {
      const orig = state.claims.find((c) => c.conflict && !c.dropped && /40,000/.test(c.value)), b = orig && keepBtn(claimNodes.get(orig.id));
      if (b) b.click();
      $('sealsample').click(); $('seal').click();
      if (!$('sealopen').hidden && !$('sealack').checked) { $('sealack').checked = true; $('seal').click(); }
      if ($('disputedetails')) $('disputedetails').open = true;
    },
    () => { $('sealcheck').value = $('sealout').value.replace('Rs 40,000', 'Rs 99,000'); $('verify').click(); tourCryptoDemo(); },
    () => { $('later').value = TOUR_LATER; $('compare').click(); buildPrint(); }
  ];
  /* What the banner says and what it points at, always read from the page after the step ran. */
  const TOUR_SHOW = [null,
    () => {
      const c = state.claims.find((x) => x.origin === 'self' && /Mobile app/.test(x.value)), node = c && claimNodes.get(c.id);
      return { title: 'Live Evidence Heatmap + Speaker Lock', spots: [$('sources'), node, $('threadbar')], scroll: () => $('h-src').scrollIntoView({ block: 'start', behavior: 'smooth' }),
        text: 'WhatsApp thread loaded. Live Evidence Heatmap colours each verified phrase. Speaker Lock keeps your "Me:" proposal (' + (c ? c.field : 'Mobile app') + ') ' + (c ? c.label : 'Unclear') + ', not Confirmed.' };
    },
    () => {
      const strong = $('quoterisk').querySelector('strong') || $('risksummary');
      return { title: 'Safe to Quote? + Dispute Stress-Test', spots: [$('quoterisk'), $('disputesim')], scroll: () => $('h-rev').scrollIntoView({ block: 'start', behavior: 'smooth' }),
        text: 'Gaps caught before quoting. Safe to Quote?: "' + (strong ? strong.textContent : '') + '". Dispute Stress-Test \u2014 ' + $('disputescore').textContent + '.' };
    },
    () => {
      const cards = conflictCards();
      return { title: 'Conflict caught', spots: cards, scroll: () => cards[0] && cards[0].scrollIntoView({ block: 'center', behavior: 'smooth' }),
        text: 'Applied a sample client reply in Step 4 ("' + TOUR_REPLY + '"). It contradicts Rs 40,000, so ' + cards.length + ' conflict card(s) now top Step 2, each with "Conflict: keep this one".' };
    },
    () => {
      const L = state.lastSeal, rows = $('disputelist').children, last = rows[rows.length - 1];
      return { title: 'Approve and seal', spots: [$('sealstatus'), $('sealwrap'), last], scroll: () => $('sealstatus').scrollIntoView({ block: 'center', behavior: 'smooth' }),
        text: L ? 'Kept the Rs 40,000 card and sealed in Step 8: ' + L.id + '. Dispute Stress-Test "' + (last ? last.querySelector('strong').textContent : '') + '" flipped to ' + badgeWord(last) + ' (' + $('disputescore').textContent + ').'
          : 'The seal was not made: ' + $('sealstatus').textContent };
    },
    () => {
      const li = $('verdict').querySelector('.tamperlist li');
      return { title: 'Tamper Spotlight + client ECDSA', spots: [$('verdict'), $('sealcheck')], scroll: () => $('verdict').scrollIntoView({ block: 'center', behavior: 'smooth' }),
        text: 'Changed Rs 40,000 to Rs 99,000 in "Check a seal" and ran Check seal: ' + ($('verdict').querySelector('.badge') || { textContent: '' }).textContent + '. Tamper Spotlight: ' + (li ? li.textContent : 'no line pinpointed') + '.' + CRYPTO_NOTE + (S && S.canSign() ? 'a fresh one-time key is signing a demo approval…' : 'this browser has no Web Crypto, so the live signature demo is skipped.') };
    },
    () => ({ title: 'Scope Change Guard + PDF', spots: [$('scopescore'), $('scopeout'), $('printbtn')], scroll: () => $('scopescore').scrollIntoView({ block: 'start', behavior: 'smooth' }),
      text: 'Scope Change Guard: ' + $('scopescore').textContent + ' Each item has Cost: and Timeline: prompts for you to fill in; it never prices. Print / Save Client PDF is ready in Step 8. Exit tour keeps this demo open to explore.' })
  ];

  function tourShow(n) {
    const r = TOUR_SHOW[n]();
    tour.step = n;
    $('tourstep').textContent = 'Step ' + n + ' of ' + TOUR_N; $('tourtext').textContent = r.title + ': ' + r.text;
    $('tournext').disabled = n >= TOUR_N;
    tourSpot(...r.spots);
    document.documentElement.style.setProperty('--tourh', ($('tourbar').offsetHeight + 16) + 'px');
    r.scroll();
  }
  /* Replays steps 1..n from a clean start so the page always matches the step shown. */
  function tourPlay(n) {
    tourDriving = true; demoSession = true;
    try { for (let i = 1; i <= n; i++) TOUR_ACT[i](); tourShow(n); }
    catch (e) { tourStop('The tour hit a problem and stopped. Nothing was sent anywhere. Press Clear all to start fresh.'); }
    finally { tourDriving = false; }
  }
  function tourStart() {
    if (tour.on) { tourPlay(1); return; }
    if (hasWork() && !tour.ask) {
      tour.ask = true; $('tourbtn').textContent = 'Replace my current review? Click again to start';
      say('The tour loads a demo chat and replaces the review on screen. Your saved copy is never changed. Click the button again to continue.');
      tour.timer = setTimeout(tourAskReset, 8000); return;
    }
    tourAskReset(); tour.on = true; $('tourbar').hidden = false; document.documentElement.classList.add('touring');
    tourPlay(1);
    if (tour.on) $('tournext').focus();
  }
  function tourStop(msg, quiet) {
    tour.on = false; tour.step = 0; tourSpot(); tourAskReset();
    $('tourbar').hidden = true; document.documentElement.classList.remove('touring'); document.documentElement.style.removeProperty('--tourh');
    say(msg === undefined ? 'Tour ended. The demo review is still on screen: keep clicking, or press Clear all for a blank page.' : msg);
    if (!quiet) $('tourbtn').focus();
  }
  $('tourbtn').onclick = tourStart;
  $('tournext').onclick = () => { if (tour.on && tour.step < TOUR_N) { tourPlay(tour.step + 1); if (tour.step >= TOUR_N) $('tourexit').focus(); } };
  $('tourrestart').onclick = () => { if (tour.on) tourPlay(1); };
  $('tourexit').onclick = () => tourStop();
  $('tourbar').onkeydown = (e) => { if (e.key === 'Escape') tourStop(); };

  /* Startup restore. Saved data can be corrupted, cut short, written by an older version or edited by hand, so nothing is assigned
     or rendered until its shape is checked; anything off clears the saved copy and starts fresh without throwing. */
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const LABELS = ['Confirmed', 'Unclear', 'Missing'];
  function restorable(saved) {
    if (!isObj(saved) || !isObj(saved.state) || !isObj(saved.edited) || !isObj(saved.text)) return false;
    const st = saved.state;
    if (!Array.isArray(st.sources) || !st.sources.length || !st.sources.every((x) => typeof x === 'string')) return false;
    if (!Array.isArray(st.claims)) return false;
    if (!st.claims.every((c) => isObj(c) && LABELS.includes(c.label) && typeof c.field === 'string' && typeof c.value === 'string' && typeof c.category === 'string' && Array.isArray(c.readings))) return false;
    if (st.thread !== undefined && !(isObj(st.thread) && Array.isArray(st.thread.speakers) && isObj(st.thread.roles))) return false;
    if (st.lastSeal !== undefined && st.lastSeal !== null && !(isObj(st.lastSeal) && typeof st.lastSeal.id === 'string' && typeof st.lastSeal.text === 'string')) return false;
    if (st.sharedLines !== undefined && !(Array.isArray(st.sharedLines) && st.sharedLines.every((x) => isObj(x) && Array.isArray(x.lines) && x.lines.every((l) => typeof l === 'string')))) return false;
    for (const k of Object.keys(edited)) {
      if (saved.edited[k] !== undefined && typeof saved.edited[k] !== 'boolean') return false;
      if (saved.text[k] !== undefined && typeof saved.text[k] !== 'string') return false;
      if (saved.edited[k] === true && typeof saved.text[k] !== 'string') return false;
    }
    return true;
  }
  const startFresh = (why) => { state = null; for (const k in edited) edited[k] = false; store((s) => s.removeItem(KEY)); $('save').checked = false; $('request').value = ''; render(); if (why) say(why); };
  (function restore() {
    const raw = store((s) => s.getItem(KEY));
    if (raw === null || raw === undefined) return;
    let saved = null;
    try { saved = JSON.parse(raw); } catch (e) { saved = null; }
    if (!restorable(saved)) { startFresh('The copy saved on this device was damaged or incomplete, so it was cleared. Paste a request to start again.'); return; }
    try {
      state = saved.state; for (const k of Object.keys(edited)) if (typeof saved.edited[k] === 'boolean') edited[k] = saved.edited[k];
      $('save').checked = true; $('request').value = state.sources[0];
      for (const c of state.claims) c.id = c.id || 'c' + Math.random();
      render(); for (const k in edited) if (edited[k]) $(k).value = saved.text[k];
      showDrift();
    } catch (e) { startFresh('The copy saved on this device could not be opened, so it was cleared. Paste a request to start again.'); }
  })();

  /* Portable case file: Step 8 exports the review as JSON, Step 1 imports one. Both go through restorable(), the same check as the saved
     copy on this device. Nothing is uploaded: the file is made and read in this page only. The Groq key in #aikey is never part of it. */
  const CASE_VERSION = 1, CASE_MAX_BYTES = 2000000, CASE_FILE = 'briefready-case.json';
  const BAD_CASE = 'That file could not be opened. It is not a BriefReady case file, or it is damaged or from a newer version. Your current work was not changed.';
  const caseTexts = () => ({ brief: $('brief').value, checklist: $('checklist').value, message: $('message').value });
  function portable(c) {
    if (!isObj(c) || c.version !== CASE_VERSION || !restorable(c)) return false;
    const st = c.state;
    if (st.claims.length > 5000 || st.sources.length > 200) return false;
    if (st.history !== undefined && !(Array.isArray(st.history) && st.history.length <= 2000 && st.history.every((h) => isObj(h) && typeof h.kind === 'string'))) return false;
    if (st.sent !== undefined && st.sent !== null && !Array.isArray(st.sent)) return false;
    return true;
  }
  $('exportcase').onclick = () => {
    if (!state) { say('Review a request first, then export the case file.'); return; }
    let json;
    try { json = JSON.stringify({ version: CASE_VERSION, exportedAt: new Date().toISOString(), state, edited, text: caseTexts() }, null, 2); }
    catch (e) { say('The case file could not be made. Nothing was downloaded.'); return; }
    const key = $('aikey').value.trim();
    if (key && json.includes(key)) { say('Your Groq key appears inside the case text, so nothing was exported. Remove it from the text first.'); return; }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = el('a', { href: url, download: CASE_FILE }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say('Case file downloaded (' + CASE_FILE + '). It holds the request, the review, hand edits, seals and timeline. It never holds your Groq key.');
    const note = 'Exported case files are not encrypted and may hold client messages. Store and share them securely.', box = $('sealstatus');
    if (!box.textContent.includes(note)) box.textContent = (box.textContent ? box.textContent + ' ' : '') + note;
  };
  /* WhatsApp chat export. The file is read in this browser only; nothing is changed unless it has usable messages. */
  $('chatbtn').onclick = () => $('chatfile').click();
  $('chatfile').onchange = async () => {
    const input = $('chatfile'), file = input.files && input.files[0];
    if (!file) return;
    let raw = null;
    const big = file.size > B.CHAT_MAX_BYTES;
    if (!big) { try { raw = await file.text(); } catch (e) { raw = null; } }
    try { input.value = ''; } catch (e) { /* some browsers refuse; harmless */ }
    if (big) { say('That file is over 2 MB, so it was not read. Export the chat without media and try again.'); return; }
    if (raw === null) { say('That file could not be read. Your current work was not changed.'); return; }
    const chat = B.cleanChatExport(raw);
    if (!chat.text) { say('No usable messages were found in that file. Your current work was not changed.'); return; }
    if (tour.on) tourStop('', true);
    $('request').value = chat.text; $('reply').value = '';
    $('go').click();
    const parts = [];
    if (chat.removedNoise) parts.push('removed ' + chat.removedNoise + ' system/media line(s)');
    if (chat.droppedLines) parts.push('kept the latest 5,000 characters; skipped ' + chat.droppedLines + ' older line(s)');
    const language = B.unsupportedLang(state).unsupported ? ' The language was not recognised: see the amber notice at the top of step 2.' : '';
    say('WhatsApp export loaded' + (parts.length ? ' (' + parts.join('; ') + ')' : '') + '.' + language);
    if (chat.droppedLines) $('status').scrollIntoView({ behavior: 'smooth' });
  };

  $('importcase').onclick = () => $('importfile').click();
  $('importfile').onchange = async () => {
    const input = $('importfile'), file = input.files && input.files[0];
    if (!file) return;
    let saved = null;
    try {
      if (file.size > CASE_MAX_BYTES) throw new Error('too big');
      saved = JSON.parse(await file.text());
    } catch (e) { saved = null; }
    try { input.value = ''; } catch (e) { /* some browsers refuse; harmless */ }
    if (!portable(saved)) { say(BAD_CASE); return; }
    const prev = { state, edited: Object.assign({}, edited), demo: demoSession, request: $('request').value, later: $('later').value, reply: $('reply').value, texts: caseTexts(), save: $('save').checked };
    try {
      if (tour.on) tourStop('', true);
      demoSession = false; reset();
      state = saved.state; for (const k of Object.keys(edited)) edited[k] = saved.edited[k] === true;
      for (const c of state.claims) c.id = c.id || 'c' + Math.random();
      $('request').value = state.sources[0]; $('reply').value = ''; $('later').value = '';
      render(); for (const k in edited) if (edited[k]) $(k).value = saved.text[k];
      showDrift(); persist();
      say('Case file opened: ' + state.claims.filter((c) => !c.dropped).length + ' point(s), ' + (state.lastSeal ? 'sealed as ' + state.lastSeal.id : 'not sealed yet') + '.');
    } catch (e) {
      reset(); state = prev.state; demoSession = prev.demo; for (const k in edited) edited[k] = prev.edited[k];
      $('request').value = prev.request; $('later').value = prev.later; $('reply').value = prev.reply; $('save').checked = prev.save;
      try { render(); for (const k in edited) $(k).value = prev.texts[k]; } catch (e2) { /* keep going: the old state is back in memory */ }
      say(BAD_CASE);
    }
  };
})();
