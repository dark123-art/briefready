#!/usr/bin/env node
/* Post-freeze check: 15 requests written after the extraction rules were frozen at 2c46a4d, scored with the benchmark's own
   scorer (../bench.js). No rule was changed for them.
   NOT independent: an AI assistant (Claude) that also wrote parts of the engine wrote these requests and their labels.
   The labels follow the policy at the top of bench.js, plus one rule fixed before the first run: a point only the freelancer
   proposed in a chat is a gold item with status "unclear".
   Usage: node tests/heldout.js   (exit 1 on overlap, a broken label or a failed Evidence Lock check; scores never fail the run) */
'use strict';
const B = require('../engine.js');
const Bench = require('../bench.js');
const Overlap = require('./overlap.js');

const NB = '\u202f';
const CASES = [
  { id: 'H01', lang: 'en', tags: ['budget', 'date'],
    text: 'Hi, I teach violin from home and would like a website with a lesson timetable and an enquiry form. I can spend Rs 22,000. It should be up by 3 May 2027.',
    gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'lesson timetable'], ['Feature', 'confirmed', 'enquiry form'], ['Budget', 'confirmed', 'Rs 22,000'], ['Date', 'confirmed', '3 May 2027']] },
  { id: 'H02', lang: 'en', tags: ['hedge', 'negation'],
    text: 'Our housing society wants a notice board site. Residents should be able to download maintenance receipts. Online payment might come next year, so leave it out for now.',
    gold: [['Deliverable', 'confirmed', 'site'], ['Feature', 'confirmed', 'notice board'], ['Feature', 'confirmed', 'download maintenance receipts'], ['Feature', 'excluded', 'Online payment']] },
  { id: 'H03', lang: 'en', tags: ['vague', 'budget'],
    text: 'Looking for something elegant for my saree boutique, around six pages, with a lookbook. Somewhere between 30k and 45k is fine. Kavitha signs off on the design.',
    gold: [['Vague', 'unclear', 'elegant'], ['Pages', 'unclear', 'around six pages'], ['Feature', 'confirmed', 'lookbook'], ['Budget', 'unclear', 'between 30k and 45k'], ['Approval', 'confirmed', 'Kavitha signs off']] },
  { id: 'H04', lang: 'en', tags: ['platform', 'responsibility'],
    text: 'We run a tiffin service and need an Android app where office staff can book lunch by 10 am. We will give you the weekly menu. No iPhone version needed.',
    gold: [['Platform', 'confirmed', 'Android'], ['Deliverable', 'confirmed', 'app'], ['Feature', 'confirmed', 'book lunch'], ['Responsibility', 'confirmed', 'We will give you the weekly menu'], ['Platform', 'excluded', 'iPhone']] },
  { id: 'H05', lang: 'hinglish', tags: ['budget', 'negation'],
    text: 'Bhai mere salon ke liye website banani hai, appointment booking ke saath. Rate list bhi dikhani hai. 18 hazaar se zyada nahi de paunga. Chatbot mat lagana.',
    gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'appointment booking'], ['Feature', 'confirmed', 'Rate list'], ['Budget', 'unclear', '18 hazaar'], ['Feature', 'excluded', 'Chatbot']] },
  { id: 'H06', lang: 'hinglish', tags: ['date', 'responsibility'],
    text: 'Hamari NGO ko donation wala page aur volunteer form chahiye. Tasveerein hum bhejenge. 2 October 2027 se pehle live karna zaroori hai.',
    gold: [['Feature', 'confirmed', 'donation'], ['Feature', 'confirmed', 'volunteer form'], ['Responsibility', 'confirmed', 'Tasveerein hum bhejenge'], ['Date', 'confirmed', '2 October 2027']] },
  { id: 'H07', lang: 'hinglish', tags: ['hedge', 'revisions'],
    text: 'Coaching class ki site chahiye jisme results aur fees dikhe. Shayad baad mein online test bhi. Do baar correction free rakhna. Domain humare paas hai.',
    gold: [['Deliverable', 'confirmed', 'site'], ['Feature', 'confirmed', 'results'], ['Feature', 'confirmed', 'fees'], ['Feature', 'unclear', 'online test'], ['Revisions', 'confirmed', 'Do baar correction'], ['Hosting', 'confirmed', 'Domain humare paas hai']] },
  { id: 'H08', lang: 'hinglish', tags: ['vague', 'reference'],
    text: 'Mujhe apne dhabe ke liye ek mast landing page chahiye, Zomato jaisa look ho. Location map zaroor dena. Kharcha lagbhag 9000.',
    gold: [['Vague', 'unclear', 'mast'], ['Deliverable', 'confirmed', 'landing page'], ['Reference', 'unclear', 'Zomato jaisa'], ['Feature', 'confirmed', 'Location map'], ['Budget', 'unclear', 'lagbhag 9000']] },
  { id: 'H09', lang: 'hi', tags: ['budget', 'negation'],
    text: 'हमारे अस्पताल की वेबसाइट बनानी है जिसमें डॉक्टरों की सूची और अपॉइंटमेंट बुकिंग हो। बजट 60 हज़ार रुपये है। ब्लॉग की बिलकुल ज़रूरत नहीं है।',
    gold: [['Deliverable', 'confirmed', 'वेबसाइट'], ['Feature', 'confirmed', 'डॉक्टरों की सूची'], ['Feature', 'confirmed', 'अपॉइंटमेंट बुकिंग'], ['Budget', 'confirmed', '60 हज़ार रुपये'], ['Feature', 'excluded', 'ब्लॉग']] },
  { id: 'H10', lang: 'hi', tags: ['date', 'approval'],
    text: 'स्कूल के लिए नया पोर्टल चाहिए। अभिभावक फीस ऑनलाइन भर सकें। 15 अगस्त 2027 तक तैयार हो। अंतिम मंज़ूरी प्राचार्य देंगे।',
    gold: [['Deliverable', 'confirmed', 'पोर्टल'], ['Feature', 'confirmed', 'फीस ऑनलाइन'], ['Date', 'confirmed', '15 अगस्त 2027'], ['Approval', 'confirmed', 'मंज़ूरी प्राचार्य देंगे']] },
  { id: 'H11', lang: 'hi', tags: ['vague', 'pages'],
    text: 'दुकान के लिए सुंदर और सरल साइट बना दीजिए, तीन या चार पेज काफी हैं। सामान की फोटो हम देंगे।',
    gold: [['Vague', 'unclear', 'सुंदर'], ['Vague', 'unclear', 'सरल'], ['Deliverable', 'confirmed', 'साइट'], ['Pages', 'unclear', 'तीन या चार पेज'], ['Responsibility', 'confirmed', 'फोटो हम देंगे']] },
  { id: 'H12', lang: 'en', tags: ['chat', 'negation', 'self'],
    text: '12/02/27, 8:14' + NB + 'pm - Nisha: Need a website for my daycare with a photo gallery\n12/02/27, 8:15' + NB + 'pm - Me: Want me to add a parent login for Rs 8,000 extra?\n12/02/27, 8:20' + NB + 'pm - Nisha: not right now. Budget is Rs 26,500',
    gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'photo gallery'], ['Feature', 'unclear', 'parent login'], ['Budget', 'confirmed', 'Rs 26,500']] },
  { id: 'H13', lang: 'en', tags: ['chat', 'media', 'self'],
    text: '[18/02/27, 10:02:11 AM] Arvind: We want an online shop for our spices\n[18/02/27, 10:02:40 AM] Arvind: <Media omitted>\n[18/02/27, 10:03:05 AM] Me: I can also add a recipe blog\n[18/02/27, 10:05:30 AM] Arvind: yes add the recipe blog. UPI payment is a must',
    gold: [['Deliverable', 'confirmed', 'online shop'], ['Feature', 'confirmed', 'blog', 1], ['Feature', 'confirmed', 'UPI payment']] },
  { id: 'H14', lang: 'hinglish', tags: ['chat', 'self', 'date'],
    text: 'Gurpreet: gym ki website chahiye, membership plans dikhane hain\nMe: Trainer profiles bhi daal doon?\nGurpreet: haan theek hai. 1 June 2027 tak chahiye',
    gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'membership plans'], ['Feature', 'unclear', 'Trainer profiles'], ['Date', 'confirmed', '1 June 2027']] },
  { id: 'H15', lang: 'en', tags: ['conflict', 'date'],
    text: 'We need a wedding invitation site with RSVP. The function is on 9 December 2027. Actually my father says it is 11 December 2027. Please keep it under 7,000 rupees.',
    gold: [['Deliverable', 'confirmed', 'site'], ['Feature', 'confirmed', 'RSVP'], ['Date', 'conflict', '9 December 2027'], ['Date', 'conflict', '11 December 2027'], ['Budget', 'unclear', '7,000 rupees']] }
];

function overlap() {
  const items = CASES.map((c) => ({ id: c.id, text: c.text }));
  const found = Overlap.check(items, __dirname).found.slice();
  /* The same three tests against the 50 benchmark requests. */
  const { norm } = Overlap;
  const words = (t) => norm(t).match(/[\p{L}\p{M}\p{N}'_-]+/gu) || [];
  const sentences = (t) => String(t).split(/(?<=[.!?।])\s+|\n+/).map(norm).filter((s) => s.length >= 8);
  const benchWhole = new Set(Bench.CASES.map((c) => norm(c.text)));
  const benchSent = new Set(Bench.CASES.flatMap((c) => sentences(c.text)));
  for (const it of items) {
    if (benchWhole.has(norm(it.text))) found.push({ id: it.id, file: 'bench.js', why: 'whole request', with: it.text });
    for (const s of sentences(it.text)) if (benchSent.has(s)) found.push({ id: it.id, file: 'bench.js', why: 'sentence', with: s });
  }
  return { found, words };
}

function main() {
  const r = Bench.run(B, CASES);
  const ov = overlap();
  const text = Bench.format(r);
  /* The benchmark's report ends with a note about its own labels; this run states its own limits instead. */
  console.log(text.slice(0, text.indexOf('LABEL FIXES AFTER THE FIRST RUN')).replace('BRIEFREADY BENCHMARK', 'BRIEFREADY POST-FREEZE CHECK'));
  console.log('OVERLAP: ' + CASES.length + ' requests against tests/*.test.js and bench.js: ' + ov.found.length + ' duplicates.');
  for (const f of ov.found) console.log('  DUPLICATE ' + f.id + ' (' + f.file + '): ' + f.why + ': ' + f.with);
  console.log('Written after the rule freeze by an AI that also worked on the engine: not an independent or real-user test.');
  if (ov.found.length || r.lock.invented) process.exit(1);
}
if (require.main === module) main();
module.exports = { CASES };
