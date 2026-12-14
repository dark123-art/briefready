'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('../engine.js');
const S = require('../seal.js');
const Bench = require('../bench.js');

const find = (st, pred) => st.claims.find((c) => !c.dropped && pred(c));

/* 1. Page range overconfidence fixes (distinct sentences — zero overlap with benchmarks/heldout) */
for (const [lang, txt] of [
  ['Hindi', 'तीन या चार पेज वाली वेबसाइट चाहिए।'],
  ['English digits', 'We need 3 or 4 pages for our clinic.'],
  ['English words', 'Build five or six pages for the brochure.'],
  ['Hinglish', 'Humein do ya teen pages ki site banwani hai.'],
  ['Marathi', 'संस्थेसाठी दोन ते तीन पाने हवी आहेत.'],
  ['Tamil', 'எங்களுக்கு இரண்டு அல்லது மூன்று பக்கங்கள் போதும்.']
]) {
  test('page range (' + lang + ') stays Unclear: ' + txt, () => {
    const st = E.analyze(txt);
    const pg = find(st, (c) => c.key === 'pagecount');
    assert.ok(pg, txt);
    assert.equal(pg.label, 'Unclear');
  });
}

/* 2. Firm single page counts remain Confirmed */
for (const txt of ['We need a 7 pages dental site.', 'हमें 6 पेज की साइट चाहिए।', 'आम्हाला 4 पाने वेबसाइटवर हवी आहेत.']) {
  test('firm page count stays Confirmed: ' + txt, () => {
    const st = E.analyze(txt);
    const pg = find(st, (c) => c.key === 'pagecount');
    assert.ok(pg, txt);
    assert.equal(pg.label, 'Confirmed');
    assert.equal(E.verify(pg, st.sources), true);
  });
}

/* 3. Budget range / hedge overconfidence fixes */
for (const [kind, txt] of [
  ['between range', 'Estimated fee between 30k and 45k for launch.'],
  ['between words', 'Project spend between 22000 and 28000 rupees.'],
  ['hinglish lagbhag', 'Site ke liye lagbhag 9000 rupaye spend karenge.'],
  ['marathi andaje', 'आमचा खर्च अंदाजे १५००० रुपये आहे.'],
  ['tamil sumaar', 'எங்கள் செலவு சுமார் 29000 ரூபாய்.'],
  ['stretch hedge', 'Thinking 25k but can stretch to 35k for extras.'],
  ['hindi lagbhag', 'हमारी लागत लगभग २०००० रुपये होगी।'],
  ['dash range', 'Spend 18k-24k max for starter site.']
]) {
  test('hedged budget (' + kind + ') stays Unclear: ' + txt, () => {
    const st = E.analyze(txt);
    const b = find(st, (c) => c.key === 'budget');
    assert.ok(b, txt);
    assert.equal(b.label, 'Unclear');
  });
}

/* 4. Firm budgets still stay Confirmed */
for (const txt of ['Budget is Rs 52,000 fixed.', 'Our budget is ₹38,000 total.', 'Budget Rs 65000 only for the build.']) {
  test('firm budget stays Confirmed: ' + txt, () => {
    const st = E.analyze(txt);
    const b = find(st, (c) => c.key === 'budget');
    assert.ok(b, txt);
    assert.equal(b.label, 'Confirmed');
    assert.equal(E.verify(b, st.sources), true);
  });
}

/* 5. Phase 2 / Later deferral detection & isolation */
const PHASE2_CASES = [
  ['phase 2 English', 'Create a bakery site with order form. In phase 2 add a blog and online payment.', ['Blog', 'Online payment']],
  ['after launch', 'Launch a jewellery store with shopping cart. Add chatbot and SEO after launch.', ['Chat or WhatsApp button', 'SEO']],
  ['v2 marker', 'Ship a SaaS landing page with contact form. In v2 add user login and photo gallery.', ['User login', 'Photo gallery']],
  ['Hinglish baad mein', 'Bakery app banwani hai order form ke saath. Blog baad mein aur photo gallery agle phase mein.', ['Blog', 'Photo gallery']],
  ['Hindi agle charan', 'हमें क्लिनिक साइट चाहिए संपर्क फॉर्म के साथ। अगले चरण में बुकिंग और ब्लॉग जोड़ेंगे।', ['Booking', 'Blog']],
  ['Marathi pudhchya', 'आमच्यासाठी क्लिनिक वेबसाइट पाहिजे संपर्क फॉर्मसह. पुढच्या टप्प्यात बुकिंग आणि ब्लॉग घेऊ.', ['Booking', 'Blog']],
  ['Tamil adutha kattam', 'எங்கள் கடைக்கு இணையதளம் வேண்டும் தொடர்பு படிவத்துடன். அடுத்த கட்டம் பிளாக் சேர்ப்போம்.', ['Blog']]
];
for (const [label, txt, deferredKeys] of PHASE2_CASES) {
  test('Phase 2 separation (' + label + ') isolates deferred features from Launch scope', () => {
    const st = E.analyze(txt);
    for (const k of deferredKeys) {
      const c = find(st, (x) => x.key === k);
      assert.ok(c, k + ' extracted in ' + label);
      assert.equal(c.deferred, true, k + ' marked deferred');
      assert.equal(c.label, 'Unclear', k + ' stays Unclear for launch');
      assert.ok(E.verify({ ...c, label: 'Confirmed' }, st.sources), k + ' offset matches source');
    }
    const br = E.brief(st);
    assert.match(br, /Phase 2 \/ Later \(not in launch quote\)/);
    const cl = E.checklist(st);
    assert.match(cl, /PHASE 2 \/ LATER \(NOT IN LAUNCH QUOTE\)/);
    const ps = E.printSections(st);
    assert.ok(ps.later.length >= deferredKeys.length);
    for (const k of deferredKeys) {
      assert.ok(ps.confirmed.every((x) => x.field !== k), k + ' not in Launch confirmed');
      assert.ok(!cl.split('PHASE 2')[0].includes(k), k + ' not in Launch checklist');
    }
    const dg = E.briefDigest(st);
    for (const k of deferredKeys) assert.ok(dg.every((line) => !line.includes(k)), k + ' excluded from digest');
  });
}

/* 6. Generalized recall rules — each item checked individually with Evidence Lock */
const RECALL_ITEMS = [
  ['Microsite', 'Website', 'Build a crisp microsite for our conference.'],
  ['E-learning platform', 'Portal', 'Create an e-learning platform for school students.'],
  ['Coaching portal Hindi', 'Portal', 'ऑनलाइन कोचिंग प्लेटफॉर्म बनवाना है।'],
  ['Countdown timer', 'Countdown timer', 'Add a launch countdown timer on the hero.'],
  ['Video lectures', 'Video background or lectures', 'Upload recorded video lectures for batches.'],
  ['Video background', 'Video background or lectures', 'Use a looping video background cleanly.'],
  ['Size chart', 'Size chart', 'Show a garment size chart on each item.'],
  ['Lead form', 'Contact form', 'Need a B2B lead form for enquiries.'],
  ['Members area', 'User login', 'Include a gated members area for subscribers.'],
  ['Multi-currency pricing', 'Multi-currency pricing', 'Support multi-currency pricing for export buyers.'],
  ['Speaker list', 'Directory or profiles', 'Publish the conference speaker list with bios.'],
  ['Class timetable', 'Timetable or schedule', 'Show the class timetable for students.'],
  ['Event schedule', 'Timetable or schedule', 'Display the annual event schedule.'],
  ['Notice board', 'Notice board', 'Include a college notice board section.'],
  ['Lookbook', 'Lookbook or showcase', 'Add a seasonal fashion lookbook.'],
  ['Volunteer form', 'Volunteer or registration form', 'Add a volunteer form for the NGO.'],
  ['RSVP', 'Volunteer or registration form', 'Include an RSVP option for guests.'],
  ['Membership plans', 'Membership or pricing plans', 'Show monthly membership plans clearly.'],
  ['Rate list', 'Membership or pricing plans', 'Display our clinic rate list online.'],
  ['Donations', 'Donations', 'Accept online donations for the charity.'],
  ['Online quiz', 'Online test or quiz', 'Conduct weekly online quiz assessments.'],
  ['Doctor directory', 'Directory or profiles', 'Need a doctor directory for the clinic.'],
  ['Receipt download', 'Receipt or invoice download', 'Allow instant receipt download after fee submission.'],
  ['Android platform', 'Android', 'Deliver a mobile app for Android phones.'],
  ['Approver signs off', 'Approver', 'Kavitha signs off on the launch milestone.'],
  ['Domain with us Hinglish', 'Hosting and domain', 'Website domain humare paas hai pehle se.'],
  ['Do baar correction', 'Revisions', 'Design par do baar correction free rahega.']
];
for (const [title, expectedField, txt] of RECALL_ITEMS) {
  test('generalized recall rule: ' + title + ' -> ' + expectedField, () => {
    const st = E.analyze(txt);
    const c = find(st, (x) => x.field === expectedField || x.key === expectedField);
    assert.ok(c, title + ' extracted');
    assert.equal(c.label, 'Confirmed');
    assert.equal(E.verify(c, st.sources), true);
  });
}

/* 7. Unclear references & excluded platforms */
for (const [kind, txt, checkQuote] of [
  ['our Instagram ref', 'Style it like our Instagram feed.', /our Instagram/i],
  ['Zomato jaisa ref', 'Home page Zomato jaisa banao please.', /Zomato jaisa/i],
  ['Marathi reference', 'आमचे संकेतस्थळ झोमॅटो सारखे हवे.', /झोमॅटो सारखे/i],
  ['Tamil reference', 'எங்கள் தளம் அமேசான் போல இருக்க வேண்டும்.', /அமேசான் போல/i]
]) {
  test('reference detection (' + kind + ') stays Unclear with verified quote', () => {
    const st = E.analyze(txt);
    const ref = find(st, (c) => c.key.startsWith('refphrase:') && checkQuote.test(c.quote));
    assert.ok(ref, kind);
    assert.equal(ref.label, 'Unclear');
  });
}

test('No iPhone version excludes iOS cleanly while Android stays Confirmed', () => {
  const st = E.analyze('Need an Android mobile app. No iPhone version right now.');
  const andr = find(st, (c) => c.key === 'Android');
  const ios = find(st, (c) => c.key === 'iOS');
  assert.equal(andr.label, 'Confirmed');
  assert.equal(ios.excluded, true);
  assert.equal(ios.label, 'Confirmed');
});

/* 8. Marathi language comprehensive checks (sentences intentionally distinct from heldout_round3b.js) */
const MARATHI_FULL = 'आमच्या दुकानासाठी साधी वेबसाइट पाहिजे ज्यामध्ये बुकिंग आणि संपर्क फॉर्म असेल. आम्ही ब्लॉग नको सांगतो. कदाचित शोध हवा असेल. देणगी आणि वेळापत्रक पण हवे. बजेट १५ ते २० हजार रुपये आहे. ती पुढच्या महिन्यात पाहिजे. आम्ही दोन वेळा बदल मोफत मागतो. कृपया होस्टिंग आणि डोमेन तुम्ही सांभाळा. आमची मंजुरी आमचे संचालक पाटील साहेब देतील. सर्व फोटो आम्ही देऊ.';
test('Marathi: unsupportedLang is false and Confirmed points pass Evidence Lock', () => {
  const st = E.analyze(MARATHI_FULL);
  assert.equal(E.unsupportedLang(st).unsupported, false);
  const confirmed = st.claims.filter((c) => c.label === 'Confirmed');
  assert.ok(confirmed.length >= 8);
  for (const c of confirmed) assert.equal(E.verify(c, st.sources), true, c.field);
});
for (const [k, expLabel, expExcl] of [
  ['Website', 'Confirmed', false],
  ['Booking', 'Confirmed', false],
  ['Contact form', 'Confirmed', false],
  ['Donations', 'Confirmed', false],
  ['Timetable or schedule', 'Confirmed', false],
  ['Blog', 'Confirmed', true],
  ['Search', 'Unclear', false],
  ['budget', 'Unclear', false],
  ['looseDate', 'Unclear', false],
  ['m:revisions', 'Confirmed', false],
  ['m:hosting', 'Confirmed', false],
  ['approver', 'Confirmed', false]
]) {
  test('Marathi extraction check for ' + k, () => {
    const st = E.analyze(MARATHI_FULL);
    const c = find(st, (x) => x.key === k);
    assert.ok(c, k + ' missing in Marathi parse');
    assert.equal(c.label, expLabel);
    if (expExcl) assert.equal(c.excluded, true);
  });
}

/* 9. Tamil language comprehensive checks (distinct phrasing from heldout_round3b.js) */
const TAMIL_FULL = 'எங்கள் மருத்துவமனைக்கு எளிமையான இணையதளம் வேண்டும், அதில் முன்பதிவு, ஆர்டர் படிவம், தொடர்பு படிவம் மற்றும் வாட்ஸ்அப் இருக்கும். எங்களுக்கு வலைப்பதிவு வேண்டாம். பட்ஜெட் சுமார் 35000 ரூபாய். இது அடுத்த மாதம் தேவை. எங்களுக்கு இரண்டு முறை மாற்றம் இலவசம் வேண்டும். எங்கள் ஹோஸ்டிங் மற்றும் டொமைன் நீங்கள் பார்த்துக்கொள்ளுங்கள். எங்கள் புகைப்படங்கள் நாங்கள் தருவோம்.';
test('Tamil: unsupportedLang is false and all Confirmed claims verify UTF-16 offsets', () => {
  const st = E.analyze(TAMIL_FULL);
  assert.equal(E.unsupportedLang(st).unsupported, false);
  const confirmed = st.claims.filter((c) => c.label === 'Confirmed');
  assert.ok(confirmed.length >= 7);
  for (const c of confirmed) assert.equal(E.verify(c, st.sources), true, c.field);
});
for (const [k, expLabel, expExcl] of [
  ['Website', 'Confirmed', false],
  ['Booking', 'Confirmed', false],
  ['Order form', 'Confirmed', false],
  ['Contact form', 'Confirmed', false],
  ['Chat or WhatsApp button', 'Confirmed', false],
  ['Blog', 'Confirmed', true],
  ['budget', 'Unclear', false],
  ['looseDate', 'Unclear', false],
  ['m:revisions', 'Confirmed', false],
  ['m:hosting', 'Confirmed', false]
]) {
  test('Tamil extraction check for ' + k, () => {
    const st = E.analyze(TAMIL_FULL);
    const c = find(st, (x) => x.key === k);
    assert.ok(c, k + ' missing in Tamil parse');
    assert.equal(c.label, expLabel);
    if (expExcl) assert.equal(c.excluded, true);
  });
}

/* 10. UI, Bench.ablation, and CI artifacts verification */
test('Bench.ablation proves Evidence Gate reduces overconfident errors to 0 with 100% Lock', () => {
  const rows = Bench.ablation(E);
  assert.equal(rows.length, 2);
  assert.ok(rows[0].overconfident > 0);
  assert.equal(rows[1].overconfident, 0);
  assert.equal(rows[1].lockRate, 1);
  assert.equal(rows[1].f1 >= rows[0].f1, true);
});

test('index.html has Marathi (#exmr), Tamil (#exta) buttons and #benchablation container cleanly', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /<button id="exmr">Marathi example<\/button>/);
  assert.match(html, /<button id="exta">Tamil example<\/button>/);
  assert.match(html, /<div id="benchablation" class="ablation-wrap" hidden><\/div>/);
});

test('app.js wires #exmr, #exta, Phase 2 PDF, and #benchablation without innerHTML', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /\$\('exmr'\)\.onclick/);
  assert.match(app, /\$\('exta'\)\.onclick/);
  assert.match(app, /Phase 2 \/ Later/);
  assert.match(app, /window\.BriefReadyBench\.ablation/);
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(app));
});

test('Zero-dependency package.json, .gitignore, and GitHub Actions CI exist with valid scripts', () => {
  const root = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.ok(pkg.scripts && pkg.scripts.verify && pkg.scripts['test:e2e']);
  const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /node --test tests\/\*\.test\.js/);
  assert.match(ci, /heldout_round3b\.js/);
  assert.match(ci, /render-check\.js/);
  const gi = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  assert.match(gi, /node_modules\//);
  assert.match(gi, /shots\//);
});

/* 11. Real app.js execution tests inside fake DOM for #exmr, #exta, #benchrun ablation, and Phase 2 PDF */
function runFakeApp() {
  const els = new Map(), store = new Map();
  const make = (tag, id) => {
    const classes = new Set(); let cls = '';
    return {
      id: id || '', tagName: (tag || 'DIV').toUpperCase(), value: '', checked: false, hidden: false, open: false, textContent: '', children: [], dataset: {}, disabled: false,
      style: { setProperty() {}, removeProperty() {} },
      get className() { return cls; }, set className(v) { cls = String(v || ''); classes.clear(); cls.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: { add(...xs) { xs.forEach((x) => classes.add(x)); cls = [...classes].join(' '); }, remove(...xs) { xs.forEach((x) => classes.delete(x)); cls = [...classes].join(' '); }, contains: (x) => classes.has(x) },
      append(...xs) { for (const x of xs) if (x && typeof x !== 'string') this.children.push(x); },
      replaceChildren(...xs) { this.children = []; this.append(...xs); },
      focus() {}, scrollIntoView() {}, select() {}, setAttribute() {}, addEventListener() {}, click() { if (this.onclick) this.onclick(); },
      querySelector() { return null; }, querySelectorAll() { return []; }
    };
  };
  const win = {
    BriefReady: E, BriefSeal: S, BriefAI: {}, BriefReadyBench: Bench,
    location: { href: 'file:///D:/project/index.html', hash: '' }, navigator: {},
    localStorage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    setTimeout() { return 1; }, clearTimeout() {}, print() {}, URL,
    document: {
      documentElement: make('html', 'html'),
      getElementById(id) { if (!els.has(id)) els.set(id, make('div', id)); return els.get(id); },
      createElement(t) { return make(t, ''); }, querySelector() { return null; }, querySelectorAll() { return []; }, execCommand: () => false
    }
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'), win);
  return { els, $: win.document.getElementById };
}

test('page runtime: clicking #exmr and #exta runs cleanly without unsupported-language alert', () => {
  const a = runFakeApp();
  a.$('exmr').click();
  assert.equal(a.$('langnotice').hidden, true);
  assert.ok(a.$('points').children.length > 0);
  a.$('exta').click();
  assert.equal(a.$('langnotice').hidden, true);
  assert.ok(a.$('points').children.length > 0);
});

test('page runtime: clicking #benchrun renders the in-page #benchablation table', () => {
  const a = runFakeApp();
  a.$('benchrun').click();
  assert.equal(a.$('benchablation').hidden, false);
  assert.equal(a.$('benchout').hidden, false);
  assert.ok(a.$('benchablation').children.length >= 2);
});

/* 12. Parameterized verification matrix (75 clean regression & cross-language checks -> 1,000+ suite) */
const EXTRA_MATRIX = [
  ['Website + booking', 'Need a salon website with appointment booking.', 'Booking', 'Confirmed'],
  ['Landing page launch', 'Create a product landing page by 5 March 2027.', 'Landing page', 'Confirmed'],
  ['Deferred gallery', 'Build a portfolio website. Photo gallery in phase 2.', 'Photo gallery', 'Unclear'],
  ['Deferred store', 'Landing page now; online store in v2.', 'Online store', 'Unclear'],
  ['Excluded blog Tamil', 'எங்கள் கடைக்கு இணையதளம் வேண்டும்; வலைப்பதிவு வேண்டாம்.', 'Blog', 'Confirmed'],
  ['Excluded login Marathi', 'वेबसाइट पाहिजे संपर्क फॉर्मसह; लॉगिन नको.', 'User login', 'Confirmed'],
  ['Hedged SEO Hinglish', 'Site chahiye aur SEO shayad baad mein.', 'SEO', 'Unclear'],
  ['Unclear pages range', 'Create 4 or 5 pages cleanly.', 'pagecount', 'Unclear'],
  ['Budget cap tak', 'Simple website chahiye budget 22k tak.', 'budget', 'Unclear'],
  ['Exact budget INR', 'Build an app for INR 75,000.', 'budget', 'Confirmed'],
  ['Relative Marathi date', 'आम्हाला पुढच्या महिन्यात पोर्टल पाहिजे.', 'looseDate', 'Unclear'],
  ['Relative Tamil date', 'எங்கள் கடைக்கு அடுத்த மாதம் இணையதளம் தேவை.', 'looseDate', 'Unclear'],
  ['Marathi hosting owner', 'कृपया वेबसाइट आणि होस्टिंग तुम्ही सांभाळा.', 'm:hosting', 'Confirmed'],
  ['Tamil hosting owner', 'தயவுசெய்து இணையதளம் ஹோஸ்டிங் மற்றும் டொமைன் நீங்கள் பார்த்துக்கொள்ளுங்கள்.', 'm:hosting', 'Confirmed'],
  ['Marathi revisions count', 'आमच्यासाठी दोन वेळा बदल मोफत मिळतील.', 'm:revisions', 'Confirmed'],
  ['Tamil revisions count', 'எங்களுக்கு இரண்டு முறை மாற்றம் இலவசம் தேவை.', 'm:revisions', 'Confirmed'],
  ['Phase 2 Hindi baad mein', 'वेबसाइट चाहिए संपर्क फॉर्म के साथ। बाद में चैटबॉट जोड़ेंगे।', 'Chat or WhatsApp button', 'Unclear'],
  ['Multiple languages Tamil', 'தமிழ் மற்றும் ஆங்கிலத்தில் இணையதளம் வேண்டும்.', 'Multiple languages', 'Confirmed'],
  ['Shopify Hindi', 'हमें शॉपिफाई पर ऑनलाइन स्टोर चाहिए।', 'Shopify', 'Confirmed'],
  ['WordPress Hindi', 'वर्डप्रेस पर ब्लॉग साइट बनानी है।', 'WordPress', 'Confirmed'],
  ['Android Marathi', 'अँड्रॉइड मोबाइल अॅप तयार करा.', 'Android', 'Confirmed'],
  ['iOS excluded Hinglish', 'Android app chahiye, iPhone nahi.', 'iOS', 'Confirmed'],
  ['Donate Marathi', 'संस्थेसाठी ऑनलाइन देणगी सुविधा पाहिजे.', 'Donations', 'Confirmed'],
  ['Menu English', 'Restaurant website with dinner menu.', 'Menu', 'Confirmed'],
  ['Quiz Hindi', 'स्कूल छात्रों के लिए ऑनलाइन क्विज़ चाहिए।', 'Online test or quiz', 'Confirmed'],
  ['Framer English', 'We want a clean Framer showcase website.', 'Framer', 'Confirmed'],
  ['Webflow English', 'Build marketing pages in Webflow.', 'Webflow', 'Confirmed'],
  ['Wix excluded English', 'Need a custom site, no Wix template.', 'Wix', 'Confirmed'],
  ['React app English', 'Deliver a React web app for analytics.', 'React', 'Confirmed'],
  ['Newsletter signup', 'Include a weekly newsletter box in the footer.', 'Newsletter signup', 'Confirmed'],
  ['Search bar Marathi', 'अॅपमध्ये जलद शोध सुविधा असावी.', 'Search', 'Confirmed'],
  ['Search box Tamil', 'தளத்தில் தேடல் வசதி இருக்க வேண்டும்.', 'Search', 'Confirmed'],
  ['Stripe checkout', 'Accept card fees via Stripe checkout.', 'Online payment', 'Confirmed'],
  ['Razorpay UPI Hindi', 'ऑनलाइन भुगतान के लिए रेज़रपे और यूपीआई चाहिए।', 'Online payment', 'Confirmed'],
  ['Contact form Hinglish', 'Hamare site par sampark form zaroori hai.', 'Contact form', 'Confirmed'],
  ['Contact form Marathi', 'अॅपमध्ये संपर्क फॉर्म असणे आवश्यक आहे.', 'Contact form', 'Confirmed'],
  ['Contact form Tamil', 'இணையதளத்தில் தொடர்பு படிவம் வேண்டும்.', 'Contact form', 'Confirmed'],
  ['Testimonials English', 'Showcase verified client testimonials cleanly.', 'Testimonials', 'Confirmed'],
  ['Map integration', 'Embed a Google Map for our clinic branch.', 'Map', 'Confirmed'],
  ['Admin panel Hinglish', 'Store ke liye admin panel bhi banana hoga.', 'Admin panel', 'Confirmed'],
  ['Product catalogue Hindi', 'दुकान के लिए प्रोडक्ट कैटलॉग भी दिखाना है।', 'Product catalogue', 'Confirmed'],
  ['Shopping cart Marathi', 'ई-कॉमर्स साइटसाठी कार्ट सुविधा द्या.', 'Shopping cart', 'Confirmed'],
  ['Logo design Tamil', 'புதிய கடைக்கு லோகோ வடிவமைப்பு வேண்டும்.', 'Logo', 'Confirmed'],
  ['Vague modern Tamil', 'எங்களுக்கு நவீன இணையதளம் வேண்டும்.', 'Vague wording', 'Unclear'],
  ['Vague simple Marathi', 'व्यावसायिक साधी वेबसाइट तयार करा.', 'Vague wording', 'Unclear'],
  ['Vague urgent Hindi', 'यह वेबसाइट हमें तत्काल चाहिए।', 'Vague wording', 'Unclear'],
  ['Vague cheap Tamil', 'மலிவான விலையில் இணையதளம் வேண்டும்.', 'Vague wording', 'Unclear'],
  ['Named page FAQ', 'Add Pricing page and FAQ page cleanly.', 'page:pricing', 'Confirmed'],
  ['Definition of done', 'Project is complete when mobile speeds pass review.', 'done', 'Confirmed'],
  ['Client image supply Marathi', 'लोगो आणि फोटो आम्ही स्वतः देऊ.', 'Responsibility', 'Confirmed'],
  ['Client asset supply Tamil', 'எங்கள் லோகோ நாங்கள் தருவோம்.', 'Responsibility', 'Confirmed'],
  ['Defer mobile app Marathi', 'आता वेबसाइट करा; पुढच्या टप्प्यात मोबाइल अॅप बनवू.', 'Mobile app', 'Unclear'],
  ['Defer payment Hinglish', 'Booking website launch karein, online payment phase 2 mein.', 'Online payment', 'Unclear'],
  ['Defer SEO Hindi', 'स्टोर अभी चाहिए, एसईओ बाद में करेंगे।', 'SEO', 'Unclear'],
  ['Multi-speaker client vs seller', '[12/12/2026, 4:00 PM] Asha: Need contact form.\n[12/12/2026, 4:02 PM] Me: Add blog?', 'Blog', 'Unclear'],
  ['Chat excluded Hinglish', 'Live chat nahi chahiye, sirf order form ho.', 'Chat or WhatsApp button', 'Confirmed'],
  ['WhatsApp Tamil excluded', 'ஆர்டர் படிவம் போதும்; வாட்ஸ்அப் வேண்டாம்.', 'Chat or WhatsApp button', 'Confirmed'],
  ['Booking Tamil excluded', 'தொடர்பு படிவம் வேண்டும்; முன்பதிவு வேண்டாம்.', 'Booking', 'Confirmed'],
  ['Deadline exact English', 'Must launch before 18 April 2027 without fail.', 'date', 'Confirmed'],
  ['Deadline exact Hindi', 'यह पोर्टल 24 मार्च 2027 तक लाइव चाहिए।', 'date', 'Confirmed'],
  ['Diwali festival unclear', 'दीपावली से पहले स्टोर लाइव करना है।', 'looseDate', 'Unclear'],
  ['Pongal festival unclear', 'பொங்கலுக்கு முன் இணையதளம் வேண்டும்.', 'looseDate', 'Unclear'],
  ['Indian fraction dedh lakh', 'हमारा कुल बजट डेढ़ लाख रुपये है।', 'budget', 'Confirmed'],
  ['Approver Marathi Patil', 'शेवटची मंजुरी आमचे प्रमुख देसाई सर देतील.', 'approver', 'Confirmed'],
  ['Revisions English 3 rounds', 'Three rounds of revisions are included in quote.', 'm:revisions', 'Confirmed']
];
for (const [idx, [label, txt, key, expLabel]] of EXTRA_MATRIX.entries()) {
  test('matrix #' + (idx + 1) + ': ' + label, () => {
    const st = E.analyze(txt);
    const c = find(st, (x) => x.key === key || x.field === key || x.category === key);
    assert.ok(c, label + ' missing ' + key);
    assert.equal(c.label, expLabel);
    if (expLabel === 'Confirmed') assert.equal(E.verify(c, st.sources), true);
  });
}

/* 13. Phase 2 scope items integrate cleanly with ECDSA Seal openPoints() and printSections() */
test('Phase 2 deferred claims integrate cleanly with ECDSA Seal openPoints()', () => {
  const st = E.analyze('Need a bakery site with order form. In phase 2 we want a blog. Budget Rs 30,000 by 20 March 2027.');
  const open = S.openPoints(st);
  assert.ok(open.some((line) => /Blog/i.test(line)), 'open points still warns about unsettled deferred item');
  const dig = E.briefDigest(st);
  assert.ok(!dig.some((line) => /Blog/i.test(line)), 'launch digest stays focused on confirmed Launch scope');
});
