/* BriefReady client form. Opens from a link that carries the questions (and, optionally, a short summary of the draft brief).
   Nothing is stored or sent from this page. Every piece of text is inserted with textContent or .value only. */
(function () {
  'use strict';
  const B = window.BriefReady, $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
  const questions = B.parseShare(location.hash), brief = B.parseShareBrief(location.hash);
  const boxes = [];

  const decision = () => { const r = document.querySelector('input[name="decision"]:checked'); return r ? r.value : ''; };
  function reply() { return B.formatAnswers(questions, boxes.map((b) => b.value), { decision: decision(), name: $('apname').value, note: $('apnote').value }); }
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

  if (!questions.length && !brief.length) {
    $('empty').hidden = false;
    $('form').hidden = true;
  } else {
    $('qcard').hidden = !questions.length;
    $('list').replaceChildren(...questions.map((q, i) => {
      const area = el('textarea', { id: 'a' + i, rows: 3, maxLength: 500, placeholder: 'Your answer. For a choice, you can type just a, b or c.' });
      area.setAttribute('enterkeyhint', 'next');
      area.oninput = refresh;
      boxes.push(area);
      return el('div', { className: 'ask' }, el('label', { htmlFor: 'a' + i }, el('strong', { textContent: (i + 1) + '. ' }), q), area);
    }));
    $('briefcard').hidden = !brief.length;
    $('brieflist').replaceChildren(...brief.map((line) => el('li', { textContent: line })));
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
