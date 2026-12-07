/* BriefReady client form. Opens from a link that carries the questions. Nothing is stored or sent from this page. */
(function () {
  'use strict';
  const B = window.BriefReady, $ = (id) => document.getElementById(id);
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
  const questions = B.parseShare(location.hash);
  const boxes = [];

  function reply() { return B.formatAnswers(questions, boxes.map((b) => b.value)); }
  function refresh() {
    const text = reply();
    $('out').value = text;
    $('wa').href = text ? 'https://wa.me/?text=' + encodeURIComponent(text) : '#';
    $('mail').href = text ? 'mailto:?subject=' + encodeURIComponent('My answers') + '&body=' + encodeURIComponent(text) : '#';
    for (const id of ['wa', 'mail']) $(id).setAttribute('aria-disabled', text ? 'false' : 'true');
    $('copy').disabled = !text;
  }

  if (!questions.length) {
    $('empty').hidden = false;
    $('form').hidden = true;
  } else {
    $('list').replaceChildren(...questions.map((q, i) => {
      const area = el('textarea', { id: 'a' + i, rows: 2, maxLength: 500, placeholder: 'Your answer. For a choice, you can type just a, b or c.' });
      area.oninput = refresh;
      boxes.push(area);
      return el('div', { className: 'ask' }, el('label', { htmlFor: 'a' + i }, el('strong', { textContent: (i + 1) + '. ' }), q), area);
    }));
    refresh();
  }

  for (const id of ['wa', 'mail']) $(id).onclick = (e) => { if ($(id).getAttribute('aria-disabled') === 'true') e.preventDefault(); };
  $('copy').onclick = async () => {
    const box = $('out');
    try { await navigator.clipboard.writeText(box.value); $('msg').textContent = 'Copied. Paste it into a message to your freelancer.'; }
    catch (e) { box.select(); $('msg').textContent = document.execCommand('copy') ? 'Copied. Paste it into a message to your freelancer.' : 'Press Ctrl+C to copy the selected text.'; }
  };
})();
