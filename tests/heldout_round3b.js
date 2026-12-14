/* Post-upgrade fresh validation set (15 requests across English, Hinglish, Hindi, Marathi and Tamil, including Phase 2 scope).
   None of these inputs appear in tests/*.test.js, bench.js or heldout.js. */
'use strict';
const E = require('../engine.js');
const B = require('../bench.js');
const O = require('./overlap.js');

const CASES = [
  { id: 'B01', lang: 'en', tags: ['phase2'], text: 'Build a clean website for our dental clinic with appointment booking and contact form. In phase 2 we will add online payment and a blog. Budget is Rs 45,000 by 10 February 2027.',
    gold: [['Deliverable', 'confirmed', 'website'], ['Vague', 'unclear', 'clean'], ['Feature', 'confirmed', 'appointment booking'], ['Feature', 'confirmed', 'contact form'], ['Feature', 'unclear', 'online payment'], ['Feature', 'unclear', 'blog'], ['Budget', 'confirmed', 'Rs 45,000'], ['Date', 'confirmed', '10 February 2027']] },
  { id: 'B02', lang: 'en', tags: ['range'], text: 'We want an online store on Shopify with 6 or 8 pages, product catalogue and shopping cart. Budget between 50k and 70k. Arjun signs off.',
    gold: [['Deliverable', 'confirmed', 'online store'], ['Platform', 'confirmed', 'Shopify'], ['Pages', 'unclear', '8 pages'], ['Feature', 'confirmed', 'product catalogue'], ['Feature', 'confirmed', 'shopping cart'], ['Budget', 'unclear', 'between 50k and 70k'], ['Approval', 'confirmed', 'Arjun signs off']] },
  { id: 'B03', lang: 'en', tags: ['features'], text: 'Need a web portal for our alumni club with RSVP, event schedule, donations and newsletter signup. No mobile app.',
    gold: [['Deliverable', 'confirmed', 'web portal'], ['Feature', 'confirmed', 'RSVP'], ['Feature', 'confirmed', 'event schedule'], ['Feature', 'confirmed', 'donations'], ['Feature', 'confirmed', 'newsletter signup'], ['Deliverable', 'excluded', 'mobile app']] },
  { id: 'B04', lang: 'hi-latn', tags: ['budget'], text: 'Humein apni coaching class ke liye website chahiye jisme timetable aur notice board ho. Budget lagbhag 18000 hai. Photos hum bhejenge.',
    gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'timetable'], ['Feature', 'confirmed', 'notice board'], ['Budget', 'unclear', 'lagbhag 18000'], ['Responsibility', 'confirmed', 'Photos hum bhejenge']] },
  { id: 'B05', lang: 'hi-latn', tags: ['hosting'], text: 'Ek ecommerce site banwani hai order form aur WhatsApp button ke saath. Domain humare paas hai. Do baar correction free chahiye.',
    gold: [['Deliverable', 'confirmed', 'site'], ['Feature', 'confirmed', 'order form'], ['Feature', 'confirmed', 'WhatsApp button'], ['Hosting', 'confirmed', 'Domain humare paas hai'], ['Revisions', 'confirmed', 'Do baar correction free']] },
  { id: 'B06', lang: 'hi-latn', tags: ['ref'], text: 'Gym ke liye modern website chahiye membership plans aur map ke saath. Cultfit jaisa look ho. Baad mein maybe blog add karenge.',
    gold: [['Deliverable', 'confirmed', 'website'], ['Vague', 'unclear', 'modern'], ['Feature', 'confirmed', 'membership plans'], ['Feature', 'confirmed', 'map'], ['Reference', 'unclear', 'Cultfit jaisa'], ['Feature', 'unclear', 'blog']] },
  { id: 'B07', lang: 'hi', tags: ['range'], text: 'हमें स्कूल के लिए वेबसाइट चाहिए जिसमें नोटिस बोर्ड और संपर्क फॉर्म हो। पाँच या छह पेज चाहिए। बजट लगभग २५००० रुपये है।',
    gold: [['Deliverable', 'confirmed', 'वेबसाइट'], ['Feature', 'confirmed', 'नोटिस बोर्ड'], ['Feature', 'confirmed', 'संपर्क फॉर्म'], ['Pages', 'unclear', 'छह पेज'], ['Budget', 'unclear', 'लगभग २५००० रुपये']] },
  { id: 'B08', lang: 'hi', tags: ['approval'], text: 'अस्पताल के लिए पोर्टल बनवाना है जिसमें डॉक्टरों की सूची और बुकिंग हो। लॉगिन नहीं चाहिए। मंज़ूरी निदेशक शर्मा जी देंगे।',
    gold: [['Deliverable', 'confirmed', 'पोर्टल'], ['Feature', 'confirmed', 'डॉक्टरों की सूची'], ['Feature', 'confirmed', 'बुकिंग'], ['Feature', 'excluded', 'लॉगिन'], ['Approval', 'confirmed', 'मंज़ूरी निदेशक शर्मा जी देंगे']] },
  { id: 'B09', lang: 'hi', tags: ['phase2'], text: 'हमारी दुकान के लिए ऑनलाइन स्टोर चाहिए कार्ट और यूपीआई के साथ। अगले चरण में मोबाइल ऐप भी सोच रहे हैं। बजट 40 हज़ार है।',
    gold: [['Deliverable', 'confirmed', 'ऑनलाइन स्टोर'], ['Feature', 'confirmed', 'कार्ट'], ['Feature', 'confirmed', 'यूपीआई'], ['Deliverable', 'unclear', 'मोबाइल ऐप'], ['Budget', 'confirmed', 'बजट 40 हज़ार']] },
  { id: 'B10', lang: 'mr', tags: ['marathi'], text: 'आम्हाला आमच्या क्लिनिकसाठी वेबसाइट पाहिजे ज्यामध्ये बुकिंग आणि संपर्क फॉर्म असेल. ब्लॉग नको. फोटो आम्ही देऊ.',
    gold: [['Deliverable', 'confirmed', 'वेबसाइट'], ['Feature', 'confirmed', 'बुकिंग'], ['Feature', 'confirmed', 'संपर्क फॉर्म'], ['Feature', 'excluded', 'ब्लॉग'], ['Responsibility', 'confirmed', 'फोटो आम्ही देऊ']] },
  { id: 'B11', lang: 'mr', tags: ['marathi'], text: 'आमच्या संस्थेसाठी पोर्टल पाहिजे देणगी आणि वेळापत्रक यासह. बजेट २० ते २५ हजार रुपये आहे. पुढच्या महिन्यात पाहिजे.',
    gold: [['Deliverable', 'confirmed', 'पोर्टल'], ['Feature', 'confirmed', 'देणगी'], ['Feature', 'confirmed', 'वेळापत्रक'], ['Budget', 'unclear', '२० ते २५ हजार रुपये'], ['Date', 'unclear', 'पुढच्या महिन्यात']] },
  { id: 'B12', lang: 'mr', tags: ['marathi'], text: 'व्यायामाच्या वर्गासाठी साधी वेबसाइट पाहिजे. तीन ते चार पाने हवी आहेत. दोन वेळा बदल मोफत. होस्टिंग आणि डोमेन तुम्ही सांभाळा. मंजुरी आमचे प्रमुख जोशी देतील.',
    gold: [['Vague', 'unclear', 'साधी'], ['Deliverable', 'confirmed', 'वेबसाइट'], ['Pages', 'unclear', 'चार पाने'], ['Revisions', 'confirmed', 'दोन वेळा बदल मोफत'], ['Hosting', 'confirmed', 'होस्टिंग आणि डोमेन तुम्ही सांभाळा'], ['Approval', 'confirmed', 'मंजुरी आमचे प्रमुख जोशी देतील']] },
  { id: 'B13', lang: 'ta', tags: ['tamil'], text: 'எங்கள் பேக்கரிக்கு இணையதளம் வேண்டும், அதில் ஆர்டர் படிவம் மற்றும் வாட்ஸ்அப் இருக்கும். வலைப்பதிவு வேண்டாம். புகைப்படங்கள் நாங்கள் தருவோம்.',
    gold: [['Deliverable', 'confirmed', 'இணையதளம்'], ['Feature', 'confirmed', 'ஆர்டர் படிவம்'], ['Feature', 'confirmed', 'வாட்ஸ்அப்'], ['Feature', 'excluded', 'வலைப்பதிவு'], ['Responsibility', 'confirmed', 'புகைப்படங்கள் நாங்கள் தருவோம்']] },
  { id: 'B14', lang: 'ta', tags: ['tamil'], text: 'எங்களுக்கு எளிமையான இணையதளம் வேண்டும், அதில் முன்பதிவு மற்றும் தொடர்பு படிவம் இருக்க வேண்டும். பட்ஜெட் சுமார் 28000 ரூபாய். அடுத்த மாதம் தேவை.',
    gold: [['Vague', 'unclear', 'எளிமையான'], ['Deliverable', 'confirmed', 'இணையதளம்'], ['Feature', 'confirmed', 'முன்பதிவு'], ['Feature', 'confirmed', 'தொடர்பு படிவம்'], ['Budget', 'unclear', 'சுமார் 28000 ரூபாய்'], ['Date', 'unclear', 'அடுத்த மாதம்']] },
  { id: 'B15', lang: 'ta', tags: ['tamil', 'phase2'], text: 'போர்ட்டல் வேண்டும் தேடல் மற்றும் கட்டண விவரம் உடன். மூன்று அல்லது நான்கு பக்கங்கள் போதும். அடுத்த கட்டம் பிளாக் சேர்க்கலாம். இரண்டு முறை மாற்றம் இலவசம். ஹோஸ்டிங் மற்றும் டொமைன் நீங்கள் பார்த்துக்கொள்ளுங்கள்.',
    gold: [['Deliverable', 'confirmed', 'போர்ட்டல்'], ['Feature', 'confirmed', 'தேடல்'], ['Feature', 'confirmed', 'கட்டண விவரம்'], ['Pages', 'unclear', 'நான்கு பக்கங்கள்'], ['Feature', 'unclear', 'பிளாக்'], ['Revisions', 'confirmed', 'இரண்டு முறை மாற்றம் இலவசம்'], ['Hosting', 'confirmed', 'ஹோஸ்டிங் மற்றும் டொமைன் நீங்கள் பார்த்துக்கொள்ளுங்கள்']] }
];

const r = B.run(E, CASES);
console.log('FRESH 15-CASE CHECK (EN / Hinglish / Hindi / Marathi / Tamil + Phase 2)');
console.log('Precision: ' + B.pct(r.overall.precision) + ' (' + r.overall.tp + '/' + r.found + ')');
console.log('Recall:    ' + B.pct(r.overall.recall) + ' (' + r.overall.tp + '/' + r.gold + ')');
console.log('F1:        ' + B.pct(r.overall.f1));
console.log('Overconfident: ' + r.label.overconfident + ' | Evidence Lock: ' + r.lock.passed + '/' + r.lock.total + ' (' + B.pct(r.lock.rate) + ')');
const missed = r.per.flatMap((p) => p.missed.map((g) => p.id + ': ' + g.quote));
if (missed.length) console.log('Missed:', missed.join(' | '));
const errs = r.errors.map((e) => e.id + ' ' + e.quote + ' (' + e.expected + ' vs ' + e.got + ')');
if (errs.length) console.log('Status diffs:', errs.join(' | '));
const ov = O.check(CASES.map((c) => ({ id: c.id, text: c.text })));
console.log('OVERLAP: ' + CASES.length + ' fresh requests against tests/*.test.js: ' + ov.found.length + ' duplicates.');
if (ov.found.length) process.exit(1);
