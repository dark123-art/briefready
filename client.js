/* BriefReady client form. Opens from a link that carries the questions (and, optionally, a short summary of the draft brief).
   Nothing is stored or sent from this page. Every piece of text is inserted with textContent or .value only. */
(function () {
  'use strict';
  const B = window.BriefReady, $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
  const hints = B.parseShareHints(location.hash);
  const questions = B.parseShare(location.hash), brief = B.parseShareBrief(location.hash), chg = B.parseChange(location.hash);
  let chgDecision = '';
  const TYPE = { added: 'Added', changed: 'Changed', removed: 'Removed from scope' };
  const boxes = [];

  const decision = () => { const r = document.querySelector('input[name="decision"]:checked'); return r ? r.value : ''; };
  function reply() {
    const answers = B.formatAnswers(questions, boxes.map((b) => b.value), { decision: decision(), name: $('apname').value, note: $('apnote').value });
    const change = chg ? B.formatChangeApproval({ decision: chgDecision, name: $('chgname').value, cost: chg.cost, time: chg.time }) : '';
    return [answers, change].filter(Boolean).join('\n\n');
  }
  /* Tappable (a)/(b)/(c) choices above the answer box. A tap fills the box with the option's words; typing is still allowed. */
  function pills(i, area) {
    const opts = B.parseChoices(questions[i]);
    if (!opts.length) return null;
    const row = el('div', { className: 'pills', role: 'group' });
    row.setAttribute('aria-label', 'Quick answers for question ' + (i + 1));
    const btns = opts.map((o) => {
      const b = el('button', { type: 'button', className: 'choice', textContent: '(' + o.key + ') ' + o.text });
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => { area.value = b.getAttribute('aria-pressed') === 'true' ? '' : o.text; sync(); refresh(); };
      row.append(b); return b;
    });
    const sync = () => btns.forEach((b, k) => b.setAttribute('aria-pressed', String(area.value.trim() === opts[k].text)));
    area.addEventListener('input', sync);
    return row;
  }
  function refresh() {
    const d = decision();
    $('apextra').hidden = !d;
    $('apnotelabel').textContent = d === 'changes' ? 'What should change? (required for a clear reply)' : 'Note (optional)';
    const text = reply();
    $('out').value = text;
    $('wa').href = text ? 'https://wa.me/?text=' + encodeURIComponent(text) : '#';
    $('mail').href = text ? 'mailto:?subject=' + encodeURIComponent('My reply') + '&body=' + encodeURIComponent(text) : '#';
    for (const id of ['wa', 'mail']) $(id).setAttribute('aria-disabled', text ? 'false' : 'true');
    $('copy').disabled = !text;
    if (questions.length) { const n = boxes.filter((b) => b.value.trim()).length; $('progress').textContent = n + ' of ' + questions.length + ' answered'; }
  }

  if (!questions.length && !brief.length && !chg) {
    $('empty').hidden = false;
    $('form').hidden = true;
  } else {
    $('qcard').hidden = !questions.length;
    $('list').replaceChildren(...questions.map((q, i) => {
      const area = el('textarea', { id: 'a' + i, rows: 3, maxLength: 500, placeholder: B.parseChoices(q).length ? 'Your answer. For a choice, you can type just a, b or c.' : 'Your answer, in your own words.' });
      area.setAttribute('enterkeyhint', 'next');
      area.oninput = refresh;
      boxes.push(area);
      const pr = pills(i, area);
      const label = el('label', { htmlFor: 'a' + i }, el('strong', { textContent: (i + 1) + '. ' }), q);
      if (hints[i]) label.append(el('span', { className: 'qhint', lang: /[\u0900-\u097F]/.test(hints[i]) ? 'hi' : 'hi-Latn', textContent: hints[i] }));
      return el('div', { className: 'ask' }, label, ...(pr ? [pr] : []), area);
    }));
    $('approvecard').hidden = !!chg && !questions.length && !brief.length;
    $('briefcard').hidden = !brief.length;
    $('brieflist').replaceChildren(...brief.map((line) => el('li', { textContent: line })));
    if (chg) {
      $('chgcard').hidden = false;
      $('chglist').replaceChildren(...chg.items.map((it) => el('li', { textContent: TYPE[it.type] + ': ' + it.text })));
      $('chgimpact').textContent = chg.cost || chg.time ? [chg.cost ? 'Cost: ' + chg.cost : '', chg.time ? 'Timeline: ' + chg.time : ''].filter(Boolean).join('   ') : 'Your freelancer has not written a cost or timeline for these changes. Ask before you approve.';
      const set = (d) => { chgDecision = chgDecision === d ? '' : d; $('chgyes').setAttribute('aria-pressed', String(chgDecision === 'yes')); $('chgno').setAttribute('aria-pressed', String(chgDecision === 'no')); refresh(); };
      $('chgyes').onclick = () => set('yes'); $('chgno').onclick = () => set('no'); $('chgname').oninput = refresh;
    }
    for (const r of document.querySelectorAll('input[name="decision"]')) r.onchange = refresh;
    $('apname').oninput = refresh; $('apnote').oninput = refresh;
    refresh();
  }

  for (const id of ['wa', 'mail']) $(id).onclick = (e) => { if ($(id).getAttribute('aria-disabled') === 'true') e.preventDefault(); };
  $('copy').onclick = async () => {
    const box = $('out');
    try { await navigator.clipboard.writeText(box.value); $('msg').textContent = 'Copied. Paste it into a message to your freelancer.'; }
    catch (e) { box.select(); $('msg').textContent = document.execCommand('copy') ? 'Copied. Paste it into a message to your freelancer.' : 'Press Ctrl+C to copy the selected text.'; }
  };
})();
