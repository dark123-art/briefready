/* BriefReady engine: deterministic rules. Runs in the browser and in Node. No network, no AI model. */
(function (root) {
  'use strict';
  const MAX = 5000;
  const re = (s) => new RegExp('\\b(?:' + s + ')\\b', 'gi');

  /* ---- Script support: English, Romanized Hinglish and Devanagari Hindi in one text ----
     JS \b only knows ASCII letters, so it cannot find the edges of Devanagari words (vowel signs are marks, not letters).
     ure() builds the boundary from Unicode lookarounds instead, so one pattern style works for every script. */
  const WB = '[\\p{L}\\p{M}\\p{N}_]';
  const NONASCII = /[^\x00-\x7f]/;
  const SPECIAL = /[\u2018\u2019\u093C\u200C\u200D\u0901\u0958-\u095F\u0966-\u096F]/;
  const BASE = { 0x958: '\u0915', 0x959: '\u0916', 0x95A: '\u0917', 0x95B: '\u091C', 0x95C: '\u0921', 0x95D: '\u0922', 0x95E: '\u092B', 0x95F: '\u092F', 0x901: '\u0902' };
  /* A matching view of a text. Hindi keyboards produce different but equal spellings (nukta as a separate mark or built in,
     chandrabindu or anusvara, Devanagari or ASCII digits), so matching runs on a folded copy: nukta and zero-width joiners dropped,
     chandrabindu -> anusvara, Devanagari digits -> ASCII. from[]/to[] map every folded position back to the ORIGINAL text, so quotes
     and offsets always come from the client's real characters (Evidence Lock depends on that). Plain English text is returned as is. */
  function fold(text) {
    const t = String(text);
    if (!SPECIAL.test(t)) return { f: t, from: null, to: null };
    let f = ''; const from = [], to = [];
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i);
      if (c === 0x93C || c === 0x200C || c === 0x200D) { if (to.length) to[to.length - 1] = i + 1; continue; }
      let ch = t[i];
      if (c === 0x2018 || c === 0x2019) ch = "'"; else if (BASE[c]) ch = BASE[c]; else if (c >= 0x966 && c <= 0x96F) ch = String(c - 0x966);
      from.push(i); to.push(i + 1); f += ch;
    }
    return { f, from, to };
  }
  const folded = (t) => fold(t).f;
  const ucache = new Map();
  /* Unicode-aware word-bounded regex; the pattern is folded the same way as the text. */
  function ure(src, flags) {
    const key = src + '/' + (flags || 'giu');
    let r = ucache.get(key);
    if (!r) { r = new RegExp('(?<!' + WB + ')(?:' + (NONASCII.test(src) ? folded(src) : src) + ')(?!' + WB + ')', flags || 'giu'); ucache.set(key, r); }
    r.lastIndex = 0;
    return r;
  }
  /* When two patterns hit the same words, the longer hit wins. */
  function merge(...lists) {
    const hits = [].concat(...lists).sort((a, b) => a.i - b.i || b.t.length - a.t.length);
    const out = [];
    for (const h of hits) {
      const last = out[out.length - 1];
      if (last && h.i < last.i + last.t.length) { if (h.t.length > last.t.length) out[out.length - 1] = h; continue; }
      out.push(h);
    }
    return out;
  }
  /* Cut text to the limit without leaving half of an emoji or other surrogate pair at the end. */
  function clip(text, max) {
    const t = String(text == null ? '' : text), n = max || MAX;
    if (t.length <= n) return t;
    const last = t.charCodeAt(n - 1);
    return t.slice(0, last >= 0xD800 && last <= 0xDBFF ? n - 1 : n);
  }
  /* A plain sentence saying how much of a too-long text was read, or '' when nothing was cut. */
  function clipWarning(text) {
    const t = String(text == null ? '' : text), read = clip(t).length, cut = t.length - read;
    if (!cut) return '';
    const n = (x) => x.toLocaleString('en-US');
    return 'Only the first ' + n(read) + ' characters were read (trimmed ' + n(cut) + ' character' + (cut === 1 ? '' : 's') + ').';
  }

  const DELIVERABLES = [
    ['Website', 'web ?sites?|web ?pages?(?= for)|micro ?sites?|site', 'वेब ?साइट|वेब ?साईट|साइट|वेब ?पेज|संकेतस्थळ|இணையதளம்|வலைத்தளம்|வெப்சைட்'],
    ['Landing page', 'landing pages?', 'लैंडिंग ?पेज'],
    ['Online store', 'online (?:store|shop)|e-?commerce(?: (?:site|website|store))?|web ?shop', 'online\\s+(?:dukaan|dukan)|ऑनलाइन\\s*(?:दुकान|स्टोर|शॉप)|ई-?कॉमर्स|इ-?कॉमर्स|ஆன்லைன்\\s*(?:கடை|ஸ்டோர்)'],
    ['Mobile app', '(?:mobile|android|ios|phone) app(?:lication)?s?', 'मोबाइल\\s*(?:ऐप्लिकेशन|एप्लीकेशन|ऐप्प|एप्प|ऐप|एप|अॅप|ॲप|अँप)|மொபைல்\\s*(?:ஆப்|செயலி)'],
    ['Web app', 'web app(?:lication)?s?', 'वेब\\s*(?:ऐप्लिकेशन|एप्लीकेशन|ऐप|एप|अॅप|ॲप)'],
    ['Portal', '(?:web |client |member |student |e-?learning |coaching |training )?(?:portals?|platforms?)', 'पोर्टल|(?:ऑनलाइन\\s*)?कोचिंग\\s*प्लेट[फ़फ]?ॉर्म|போர்ட்டல்'],
    ['Logo', 'logo(?: design)?', 'लोगो|லோகோ'],
    /* "app chahiye" does not say mobile or web, so it stays plain "App" and missing() asks which. */
    ['App', '(?!)', 'app(?:lication)?(?=\\s+(?:chahiye|chahie|chaiye|banana|banwana|banwani|banani|bana|banao|banwao|banane|develop|ki\\s+zaroorat|pahije|hava|havi|have))|ऐप्लिकेशन|एप्लीकेशन|ऐप्प|एप्प|ऐप|एप|अॅप|ॲप|अँप']
  ];
  const FEATURES = [
    ['Order form', 'order(?:ing)? (?:forms?|[a-z]+ online)|online order(?:s|ing)?', 'order\\s+(?:lene\\s+ka\\s+|karne\\s+ka\\s+)?form|order\\s+lene\\s+(?:ka|ki)\\s+(?:option|facility|system|suvidha)|ऑर्डर\\s*फॉर्म|ऑनलाइन\\s*ऑर्डर(?:िंग)?|ऑर्डर\\s*लेने\\s*(?:का|की)\\s*(?:फॉर्म|सुविधा|ऑप्शन)|ஆர்டர்\\s*(?:படிவம்|ஃபார்ம்)'],
    ['Contact form', 'contact forms?|enquiry forms?|inquiry forms?|lead forms?', 'contact\\s+karne\\s+ka\\s+form|sampark\\s+form|कॉन्टैक्ट\\s*फॉर्म|कांटेक्ट\\s*फॉर्म|संपर्क\\s*फॉर्म|தொடர்பு\\s*(?:படிவம்|ஃபார்ம்)'],
    ['Booking', 'booking(?: (?:form|system|page))?s?|book\\s+(?:lunch|meals?|tables?|slots?|classes?|sessions?|rooms?)|appointments?(?: (?:form|system|booking))?|reservations?', 'बुकिंग(?:्स)?|आरक्षण|अपॉइंटमेंट|अपॉयंटमेंट|रिज़र्वेशन|appointments?\\s+lene?|முன்பதிவு|புக்கிங்'],
    ['Online payment', '(?:online )?payments?(?: gateway)?|pay (?:[a-z]+ )?online|razorpay|stripe|upi', 'online\\s+(?:paise|paisa)|paise\\s+(?:lene|dene)|payment\\s+(?:lena|lene|dena|karna)|paytm|phonepe|gpay|google\\s?pay|bhim|ऑनलाइन\\s*(?:पेमेंट|पेमेन्ट|भुगतान|पैसे|देयके)|पेमेंट|पेमेन्ट|भुगतान|देयके|यूपीआई|रेज़रपे|पेटीएम|फोनपे|गूगल\\s*पे|ஆன்லைன்\\s*(?:கட்டணம்|பேமெண்ட்)|கட்டணம்'],
    ['Photo gallery', '(?:photo |image )?gallery', '(?:फोटो\\s*|इमेज\\s*)?(?:गैलरी|गॅलरी)|புகைப்பட(?:\\s*தொகுப்பு)?|கேலரி'],
    ['Blog', 'blog', 'ब्लॉग|ब्लोग|வலைப்பதிவு|பிளாக்'],
    ['User login', 'log ?in|sign ?in|(?<!newsletter )sign ?up|user accounts?|members? area', 'लॉगिन|लॉग\\s?इन|साइन\\s?(?:अप|इन)|यूज़र\\s*अकाउंट|अकाउंट\\s*बनाने|नोंदणी|உள்நுழைவு|லாகின்'],
    ['Search', 'search(?: (?:bar|feature|option))?', 'सर्च(?:\\s*(?:बार|ऑप्शन|फीचर))?|शोध|தேடல்|சர்ச்'],
    ['Product catalogue', '(?:product )?catalog(?:ue)?|product list(?:ing)?s?', 'कैटलॉग|कैटलौग|प्रोडक्ट\\s*लिस्ट(?:िंग)?'],
    ['Shopping cart', '(?:shopping )?cart|checkout', 'कार्ट|चेकआउट|चेक\\s*आउट'],
    ['Chat or WhatsApp button', 'whats ?app(?: button)?|live chat|chat ?bot', 'व्हाट्सएप|व्हाट्सऐप|वॉट्सऐप|वाट्सएप|वॉट्सएप|व्हाट्स\\s*ऐप|लाइव\\s*चैट|चैटबॉट|வாட்ஸ்\\s*அப்|வாட்ஸ்அப்'],
    ['Map', '(?:google )?maps?', 'गूगल\\s*मैप्?स?|मैप|नक्शा'],
    ['Newsletter signup', 'newsletter', 'न्यूज़लेटर|न्यूजलेटर'],
    ['Admin panel', 'admin (?:panel|dashboard|page)', 'एडमिन\\s*(?:पैनल|डैशबोर्ड|पेज)|admin\\s+ka\\s+(?:panel|dashboard)'],
    ['Testimonials', 'testimonials|reviews section', 'टेस्टिमोनियल्?स?|रिव्यू\\s*सेक्शन|customer\\s+reviews?'],
    ['SEO', 'seo', 'एसईओ'],
    ['Menu', '(?<!navigation |weekly )menu', 'मेन्यू|मेनू|menu\\s+card'],
    ['Multiple languages', 'multi-?lingual|multiple languages', 'hindi\\s+(?:aur|and)\\s+english|english\\s+(?:aur|and)\\s+hindi|dono\\s+(?:languages?|bhasha(?:on|o)?)|हिंदी\\s*(?:और|व|एवं)\\s*(?:इंग्लिश|अंग्रेजी)|दो\\s*भाषा(?:ओं)?|मराठी|தமிழ்'],
    ['Timetable or schedule', '(?:class |lesson |batch |event )?time ?tables?|(?:class |lesson |batch |event )schedules?', 'टाइम\\s*टेबल|वेळापत्रक'],
    ['Notice board', 'notice ?boards?|announcements?', 'नोटिस\\s*बोर्ड|सूचना\\s*फलक'],
    ['Lookbook or showcase', 'look ?books?|showcases?', 'लुकबुक'],
    ['Volunteer or registration form', 'volunteer(?:ing)? forms?|registration forms?|rsvp', 'स्वयंसेवक\\s*फॉर्म|रजिस्ट्रेशन\\s*फॉर्म'],
    ['Membership or pricing plans', 'membership(?: plans?)?|subscription(?: plans?)?|pricing plans?|rate (?:list|card)|fees?(?: structure)?', 'रेट\\s*लिस्ट|फीस(?:\\s*ऑनलाइन)?|ऑनलाइन\\s*फीस|शुल्क|मेंबरशिप|கட்டண\\s*விவரம்|விலை\\s*பட்டியல்'],
    ['Donations', 'donations?|donate(?: online)?', 'डोनेशन|दान|देणगी'],
    ['Online test or quiz', 'online (?:tests?|exams?|quiz(?:zes)?)|quiz(?:zes)?', 'ऑनलाइन\\s*(?:टेस्ट|परीक्षा|क्विज़)|online\\s+test|क्विज़'],
    ['Directory or profiles', '(?:doctor|staff|trainer|team|member|speaker)s? (?:list|directory|profiles?)', 'डॉक्टरों\\s*की\\s*सूची|डॉक्टरांची\\s*यादी'],
    ['Receipt or invoice download', '(?:download|print) (?:[a-z]+ )?(?:receipts?|invoices?|certificates?)|(?:receipt|invoice|certificate) downloads?', 'पावती\\s*डाउनलोड|रसीद\\s*डाउनलोड|सर्टिफिकेट'],
    ['Countdown timer', 'countdown timers?', 'काउंटडाउन'],
    ['Video background or lectures', 'video backgrounds?|video (?:lectures?|classes?)', 'वीडियो\\s*(?:क्लास|लेक्चर)'],
    ['Size chart', 'size charts?', 'साइज\\s*चार्ट'],
    ['Multi-currency pricing', 'multi-?currency(?: pricing)?', 'मल्टी[- ]?करेंसी']
  ];
  const VAGUE = {
    'modern': ['style', 'Visual style', ['clean and minimal', 'bold and colourful', 'similar to a website you can share']],
    'simple': ['scope', 'Meaning of "simple"', ['very few pages', 'a plain visual design', 'easy for you to update yourself']],
    'professional': ['style', 'Meaning of "professional"', ['formal and corporate', 'polished but friendly', 'similar to a competitor you can name']],
    'clean': ['style', 'Meaning of "clean"', ['lots of empty space', 'few colours', 'similar to a website you can share']],
    'minimal(?:ist)?': ['style', 'Meaning of "minimal"', ['black and white', 'few elements on each page', 'similar to a website you can share']],
    'attractive|beautiful|nice|cool|good[- ]looking|catchy|look great|elegant|stylish|sleek': ['style', 'Meaning of the style wording', ['elegant and quiet', 'bright and playful', 'similar to a website you can share']],
    'look good|good (?:ui(?:\\s*(?:/|and|&)\\s*ux)?|ux)': ['style', 'Meaning of the style wording', ['elegant and quiet', 'bright and playful', 'similar to a website you can share']],
    'premium|luxury|classy': ['style', 'Meaning of "premium"', ['dark and elegant', 'light and spacious', 'similar to a brand you can name']],
    'user[- ]friendly|easy to use|intuitive': ['quality', 'Meaning of "easy to use"', ['works well on phones', 'visitors finish the main task in a few clicks', 'you can update it yourself']],
    'fast': ['quality', 'Meaning of "fast"', ['pages load quickly', 'delivered soon', 'both']],
    'asap|a\\.s\\.a\\.p\\.?|as soon as possible|urgent(?:ly)?|quickly|quick|soon|immediately': ['deadline', 'Deadline wording', ['within one week', 'within one month', 'tied to an event on a date you can give']],
    'cheap|affordable|low[- ]cost|reasonable (?:price|budget)|small budget|tight budget': ['budget', 'Budget wording', ['a fixed maximum amount', 'the lowest-cost version first, extras later', 'open to quotes in a range you can give']],
    'etc\\.?|and so on|and stuff|something like that': ['scope', 'Open-ended list', ['the list is complete', 'there are more items you will name']],
    'basic': ['scope', 'Meaning of "basic"', ['only the essential pages', 'a plain design', 'no extra functions for now']],
    'faster': ['quality', 'Meaning of "faster"', ['pages load faster than today', 'the work is delivered sooner', 'visitors finish a task in fewer steps']],
    'polished': ['style', 'Meaning of "polished"', ['consistent colours and fonts', 'smoother layout on phones', 'similar to a website you can share']],
    'similar': ['scope', 'Meaning of "similar"', ['similar look', 'similar functions', 'both, for a website you can name']],
    'strong|solid': ['quality', 'Meaning of "strong" or "solid"', ['reliable with no errors', 'a more convincing design', 'bringing in more enquiries']],
    'interactive': ['scope', 'Meaning of "interactive"', ['animations', 'forms or tools visitors use', 'accounts or live content']],
    'some|a few|several': ['scope', 'Unspecified quantity', ['an exact number you can give', 'a rough range']],
    "clear vision|i know what i want|you(?:['’]ll| will) know what i mean|i(?:['’]ll| will) know it when i see it|you know the style": ['vision', 'Unstated vision', ['describe the layout and style in a few sentences', 'share 1-2 example websites you like']]
  };
  /* Same shape as VAGUE. Hinglish and Hindi vague wording: each gets a plain-language reason and readings; none is assumed. */
  const STYLE_READINGS = ['elegant and quiet', 'bright and playful', 'similar to a website you can share'];
  const VAGUE_HI = {
    'jaldi\\s+se\\s+jaldi|jaldi\\s+se|jaldi|jldi|jald|turant|fatafat|foran|जल्दी\\s+से\\s+जल्दी|जल्दी|जल्द|तुरंत|फटाफट|तत्काल|लवकर(?:ात\\s+लवकर)?|तातडीने|விரைவில்|வேகமாக|உடனே': ['deadline', 'Deadline wording', ['within one week', 'within one month', 'tied to an event on a date you can give']],
    '(?:zyada|jyada|zyaada|jyaada|ज्यादा)\\s+(?:mehen?g[aie]|mahen?g[aie]|mahanga|महंग[ाीे])\\s+(?:nahi|nahin|nhi|नहीं?)|(?:mehen?g[aie]|mahen?g[aie]|mahanga|महंग[ाीे])\\s+(?:nahi|nahin|nhi|नहीं?)|kam\\s+(?:budget|kharch\\w*|paise)|sasta\\s+sa|sasta|sasti|saste|सस्ता|सस्ती|सस्ते|कम\\s+बजट|कम\\s+खर्च|स्वस्त|कमी\\s+(?:बजेट|खर्चात)|மலிவான': ['budget', 'Budget wording', ['a fixed maximum amount', 'the lowest-cost version first, extras later', 'open to quotes in a range you can give']],
    'badhiya\\s+sa|badhiya|badiya|badhia|acchi\\s+si|achhi\\s+si|achi\\s+si|accha\\s+sa|achha\\s+sa|acha\\s+sa|acchi\\s+sa|mast|zabardast|jabardast|shandar|sundar|khubsurat|dhansu|झकास|बढ़िया\\s+सा|बढ़िया|अच्छी\\s+सी|अच्छा\\s+सा|शानदार|जबरदस्त|सुंदर|खूबसूरत|आकर्षक|akarshak|छान|मस्त|चांगली|चांगला|அழகான|நவீன': ['style', 'Meaning of the style wording', STYLE_READINGS],
    'simple\\s+(?:sa|si|se)|saral\\s+(?:sa|si)|sada\\s+sa|sada|सिंपल\\s+(?:सा|सी)|सिम्पल\\s+(?:सा|सी)|सादा\\s+सा|सादा|सरल\\s+सा|सरल|सिंपल|सिम्पल|साधी|सोपी|साधा|எளிமையான|chhota\\s+sa|chhoti\\s+si|chhote\\s+se|छोटा\\s+सा|छोटी\\s+सी|छोटे\\s+से': ['scope', 'Meaning of \"simple\"', ['very few pages', 'a plain visual design', 'easy for you to update yourself']],
    'wagera(?:\\s+wagera)?|waghera|vagaira|vagairah|wagairah|aadi|ityadi|aur\\s+bhi\\s+kuch|aisa\\s+kuch|वगैरह(?:\\s+वगैरह)?|वगैरा|इत्यादि|आदि': ['scope', 'Open-ended list', ['the list is complete', 'there are more items you will name']],
    'dekh\\s+lenge|dekh\\s+lena|dekh\\s+lete\\s+hain|dekhenge|dekhte\\s+hain|देख\\s+लेंगे|देख\\s+लेना|देखते\\s+हैं|देखेंगे|बघू|पाहू|बघावे\\s+लागेल|பார்க்கலாம்': ['defer', 'Decision left open', ['include it in this project', 'leave it out for now', 'decide later, on a date you can give']],
    'aap\\s+samajh\\s+(?:jao|jaao|jaiye|jaiyega|jaoge|jayenge|jaenge)|samajh\\s+(?:jao|jaao|jaiye|jaiyega|jana)|aap\\s+samajhdar\\s+ho|jaise\\s+aapko\\s+theek\\s+lage|jo\\s+aapko\\s+theek\\s+lage|aap\\s+par\\s+chhod|aapki\\s+marzi|आप\\s+समझ\\s+(?:जाओ|जाइए|जाइये)|समझ\\s+(?:जाओ|जाइए|जाइये)|जैसा\\s+आपको\\s+ठीक\\s+लगे|आप\\s+पर\\s+छोड़|आपकी\\s+मर्जी': ['vision', 'Unstated expectations', ['describe the layout and style in a few sentences', 'share 1-2 example websites you like']],
    'thoda\\s+sa|thodi\\s+si|thode\\s+se|kuch\\s+ek|kuch\\s+kuch|kuch\\s+(?:pages|features|cheezein|cheeze|cheezen)|थोड़ा\\s+सा|थोड़ी\\s+सी|थोड़े\\s+से|कुछ\\s+एक|कुछ\\s+पेज|कुछ\\s+चीज़ें|कुछ\\s+चीजें': ['scope', 'Unspecified quantity', ['an exact number you can give', 'a rough range']],
    'theek[- ]?thaak|thik[- ]?thak|normal\\s+sa|kaam\\s+chalau|kuch\\s+bhi\\s+chalega|jo\\s+bhi\\s+chalega|ठीक[- ]?ठाक|काम\\s+चलाऊ|कुछ\\s+भी\\s+चलेगा': ['quality', 'Meaning of the quality wording', ['a plain version that simply works', 'a good-looking version without extras', 'similar to a website you can share']],
    'aasan(?:\\s+(?:sa|si))?|asaan|easy\\s+(?:sa|si|wala)|आसान(?:\\s+(?:सा|सी))?': ['quality', 'Meaning of \"easy\"', ['works well on phones', 'visitors finish the main task in a few clicks', 'you can update it yourself']],
    'tez|tezi\\s+se|तेज़|तेज': ['quality', 'Meaning of \"fast\"', ['pages load quickly', 'delivered soon', 'both']],
    '(?:acchi|achhi|achi|accha|achha|acha)\\s+quality|अच्छी\\s+क्वालिटी|अच्छा\\s+क्वालिटी': ['quality', 'Meaning of \"good quality\"', ['reliable with no errors', 'a more convincing design', 'similar to a website you can share']]
  };
  /* Plain-language reason shown with each vague-word flag. */
  const WHY = { defer: 'It postpones the decision without saying what was decided.', style: 'It describes taste, so two people can picture different designs.', scope: 'It does not say how much work is included.', quality: 'There is no way to test whether it has been achieved.', deadline: 'It is not a calendar date.', budget: 'It is not an amount.', vision: 'The client says a vision exists, but has not stated it.' };
  const PLATFORMS = [['Framer', 'framer'], ['WordPress', 'word ?press', 'वर्डप्रेस'], ['Shopify', 'shopify', 'शॉपिफाई'], ['Wix', 'wix'], ['Webflow', 'webflow'], ['React', 'react(?:\\.?js)?(?= (?:(?:web |mobile )?app|website|site|front|developer|native)|[.,;]|$)'], ['Android', 'android', 'एंड्रॉयड|एंड्रॉइड|अँड्रॉइड'], ['iOS', 'ios|i ?phone', 'आईफोन|आईओएस|आयफोन']];
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const EXACT_DATE = new RegExp('\\b(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ' + MONTH + '(?:,? \\d{4})?|' + MONTH + ' \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4})(?![\\w/])', 'gi');
  const LOOSE_DATE = re('(?:by|before|on|until) (?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|diwali|christmas|new year|month[- ]end|end of (?:the )?(?:week|month|year))|(?:in|within) (?:\\d+|a|one|two|three|four|a few) (?:days?|weeks?|months?)|next (?:week|month|year)|this (?:week|month)|tomorrow|(?:by|before|in) ' + MONTH);
  /* Hindi and Hinglish dates. Festivals have no fixed date, so they always stay Unclear and ask for a calendar date. */
  const MONTH_HI = '(?:' + MONTH + '|janvari|farvari|julai|agast|sitambar|aktubar|navambar|disambar|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)';
  const EXACT_DATE_HI = '\\d{1,2}(?:st|nd|rd|th)?\\s*(?:tarikh\\s+|tareekh\\s+|तारीख\\s+)?(?:ko\\s+|को\\s+)?' + MONTH_HI + '(?:\\s*,?\\s*\\d{4})?';
  const DAYNAME = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|somvar|somwar|mangalvar|mangalwar|budhvar|budhwar|guruvar|guruwar|brihaspativar|shukravar|shukrawar|shanivar|shaniwar|ravivar|raviwar|itwar|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार|इतवार';
  const FESTIVAL = 'diwali|deepawali|dipawali|दिवाली|दीवाली|दीपावली|eid|ईद|holi|होली|dussehra|dasara|दशहरा|navratri|नवरात्रि|नवरात्र|raksha\\s?bandhan|rakhi|राखी|ganesh\\s+chaturthi|गणेश\\s+चतुर्थी|durga\\s+puja|chhath|छठ|baisakhi|pongal|onam|christmas|new\\s+year|navvarsh|नया\\s+साल|shaadi|vivah|शादी|विवाह|wedding|birthday|janamdin|जन्मदिन|anniversary';
  const NUMW = '\\d+|ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|bees|kuch|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|बीस|कुछ';
  const LOOSE_HI = '(?:agle|agla|agli)\\s+(?:hafte|hafta|week|mahine|mahina|month|saal|year)(?:\\s+(?:tak|ke\\s+andar|se\\s+pehle|mein|me))?|(?:is|iss)\\s+(?:hafte|hafta|mahine|mahina|saal)(?:\\s+(?:tak|ke\\s+end\\s+tak|ke\\s+andar))?|(?:' + NUMW + ')\\s+(?:din|dino|hafte|hafta|mahine|mahina|saal|दिन|हफ्ते|महीने|साल|आठवडे|महिने)(?:\\s+(?:mein|me|ke\\s+andar|tak|se\\s+pehle|में|के\\s+अंदर|तक|मध्ये|पर्यंत))?|(?:aaj|kal|parso|narso|parson|आज|कल|परसों|उद्या)(?:\\s+(?:raat|subah|shaam))?\\s*(?:tak|se\\s+pehle|hi|तक|से\\s+पहले|पर्यंत)|(?:' + DAYNAME + ')\\s+(?:tak|se\\s+pehle|ko|तक|से\\s+पहले|को)|(?:mahine|month|महीने|महिन्या)\\s+(?:ke\\s+|के\\s+|च्या\\s+)?(?:end|aakhir|ant|अंत|आखिर|शेवट)\\s*(?:tak|se\\s+pehle|तक|पर्यंत)?|(?:' + FESTIVAL + ')\\s+(?:se\\s+pehle|se\\s+phle|se\\s+pahle|tak|ke\\s+pehle|ke\\s+baad|ke\\s+liye|ke\\s+time|ke\\s+aaspaas|ke\\s+aas\\s+paas|ke\\s+dauran|से\\s+पहले|तक|के\\s+बाद|के\\s+लिए|के\\s+आसपास|पूर्वी|पर्यंत)|\\d{1,2}\\s*(?:tarikh|tareekh|तारीख)(?:\\s+(?:tak|se\\s+pehle|ko|तक|से\\s+पहले|को))?|(?:अगले|अगली|पुढच्या)\\s+(?:हफ्ते|महीने|साल|हफ़्ते|आठवड्यात|महिन्यात|वर्षी)|इस\\s+(?:हफ्ते|महीने)|(?:महीने\\s+के\\s+अंत)(?:\\s+तक)?|அடுத்த\\s+(?:வாரம்|மாதம்|வருடம்)|நாளை|பொங்கல்(?:க்கு\\s+முன்)?|பொங்கலுக்கு(?:\\s+முன்)?';
  const UNIT = '(?:k|lakhs?|lacs?|crores?|cr)\\b';
  const UNIT_HI = '(?:k|hazaar|hazar|hajar|hajaar|thousand|lakhs?|lacs?|lac|crores?|cr|हज़ार|हजार|लाख|करोड़|करोड|ஆயிரம்|லட்சம்)';
  const CUR_HI = '(?:₹|rs\\.?|inr|रु\\.?|रुपये|रुपए|ரூ\\.?|ரூபாய்)';
  const RUPEE_WORD = '(?:rupaye|rupay|rupaiye|rupees?|rs|रुपये|रुपए|रुपया|रु|ரூபாய்)';
  const CAP_WORD = '(?:tak|तक|पर्यंत|ke\\s+andar|ke\\s+ander|के\\s+अंदर|se\\s+kam|से\\s+कम|च्या\\s+आत|அளவில்|உள்)';
  const NUM_HI = '\\d[\\d,]*(?:\\.\\d+)?';
  /* Bare "20k" is only read as money next to a Hinglish cue, so English "20k followers" is not a budget. */
  const K_CUE = '(?=\\s+(?:tak|ke|ka|ki|mein|me|se|hai|ho|rupaye|rs|rupees|budget|तक|के|का|की|में|से|है|पर्यंत|but|can\\s+stretch)(?![\\p{L}\\p{M}\\p{N}_]))';
  const MONEY_HI = CUR_HI + '\\s?' + NUM_HI + '(?:\\s?(?:-|–|to|se|ते|அல்லது)\\s?(?:' + CUR_HI + '\\s?)?' + NUM_HI + ')?(?:\\s?' + UNIT_HI + ')?(?:\\s+' + CAP_WORD + ')?'
    + '|' + NUM_HI + '(?:\\s?(?:-|–|to|se|से|ते|அல்லது)\\s?' + NUM_HI + ')?\\s?(?:hazaar|hazar|hajar|hajaar|thousand|lakhs?|lacs?|lac|crores?|हज़ार|हजार|लाख|करोड़|करोड|ஆயிரம்|லட்சம்)(?:\\s+' + RUPEE_WORD + ')?(?:\\s+' + CAP_WORD + ')?'
    + '|' + NUM_HI + '\\s?k(?:\\s?(?:-|–|to|se|ते)\\s?' + NUM_HI + '\\s?k)?' + K_CUE + '(?:\\s+' + RUPEE_WORD + ')?(?:\\s+' + CAP_WORD + ')?'
    + '|' + NUM_HI + '\\s?' + RUPEE_WORD + '(?:\\s+' + CAP_WORD + ')?'
    + '|' + NUM_HI + '\\s?k?\\s?(?:-|–|to|ते)\\s?' + NUM_HI + '\\s?k(?:\\s+' + CAP_WORD + ')?'
    + '|(?:lagbhag|karib|qareeb|takriban|लगभग|करीब|अंदाजे|जवळपास|சுமார்)\\s+(?:' + CUR_HI + '\\s?)?\\d[\\d,]{2,}(?:\\.\\d+)?(?:\\s?' + UNIT_HI + ')?'
    + '|\\bbetween\\s+(?:' + CUR_HI + '\\s?)?' + NUM_HI + '(?:\\s?' + UNIT_HI + ')?\\s+(?:and|to)\\s+(?:' + CUR_HI + '\\s?)?' + NUM_HI + '(?:\\s?' + UNIT_HI + ')?';
  const CAP_AFTER = '^\\s*(?:' + RUPEE_WORD + '\\s+)?(?:' + CAP_WORD + '|ke\\s+aaspaas|के\\s+आसपास|ke\\s+around|lagbhag|ke\\s+karib)';
  /* "12k se upar nahi jayega", "12k se zyada nahi", "not above 12k": a limit, not an agreed figure. */
  const OVER_AFTER = '^\\s*(?:' + RUPEE_WORD + '\\s+)?(?:se|ke|से|के)\\s+(?:upar|uper|oopar|zyada|jyada|zyaada|jyaada|jada|bahar|ऊपर|ज्यादा|बाहर)|^[\\s,]*(?:(?:is\\s+)?(?:the\\s+)?(?:upper\\s+)?(?:limit|cap|ceiling)\\b|(?:and\\s+)?(?:not|no)\\s+(?:above|over|more\\s+than|beyond)\\b)';
  const OVER_BEFORE = '(?:(?:not|never|no)\\s+(?:(?:go|going)\\s+)?(?:above|over|beyond|more\\s+than|higher\\s+than)|(?:not|can\'?t|cannot)\\s+(?:exceed(?:ing)?|cross)|at\\s+most|less\\s+than|below|within|ceiling(?:\\s+is|\\s+of)?|cap(?:\\s+is|\\s+of))\\s*(?:₹|rs\\.?)?\\s*$';
  const CAP_BEFORE = '(?:between|thinking|stretch\\s+to|lagbhag|takriban|karib\\s+karib|karib|qareeb|aaspaas|aas\\s+paas|zyada\\s+se\\s+zyada|jyada\\s+se\\s+jyada|kam\\s+se\\s+kam|maximum|minimum|max|min|at\\s+least|adhiktam|लगभग|करीब|अंदाजे|जवळपास|ज्यादा\\s+से\\s+ज्यादा|कम\\s+से\\s+कम|अधिकतम|न्यूनतम|சுமார்)\\s*$';
  const UNIT_B = '(?:k|hazaar|hazar|hajar|hajaar|thousand|lakhs?|lacs?|crores?|cr)\\b';
  const MONEY = new RegExp('(?:(?<=\\bfor\\s(?:(?:around|about|under)\\s)?)(?<!(?:screen|video|display|resolution|monitor|tv)[^.\\n]{0,30})\\d+(?:\\.\\d+)?k\\b(?=\\s*(?:$|[.,!?;)\\n]|only\\b|max\\b|budget\\b|/-))|(?:₹|\\$|€|£|\\brs\\.?|\\binr\\b|\\busd\\b)\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?' + UNIT + ')?|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:lakhs?|lacs?|crores?)\\b|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k\\s)?(?:rupees|dollars|inr|usd)\\b|\\bbudget(?:\\s+(?:is|of|now|will be|should be|around|about|under|up to|max(?:imum)?|only|just|at|to|not above|not over|not more than|no more than|below|within)|:)*\\s?(?:₹|rs\\.?\\s?)?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?' + UNIT_B + ')?)', 'gi');
  /* Amounts compare by value, so "Rs 40,000" and "₹40000" are the same and "1.5 lakh" is 150000. */
  /* A range such as "15-20 hazaar" is returned as the text "15000-20000", so it never equals a single amount. */
  const mult = (u) => !u ? 1 : u === 'k' || /^(?:haz|haj|thou|हज)/.test(u) ? 1e3 : /^(?:lakh|lac|लाख)/.test(u) ? 1e5 : /^(?:cr|करोड)/.test(u) ? 1e7 : 1;
  const AMT = '(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k|hazaar|hazar|hajar|hajaar|thousand|हजार|lakhs?|lacs?|lac|लाख|crores?|cr|करोड़|करोड)?(?![a-z])';
  /* ---- Spoken Indian numbers and fractions: "sawa do lakh", "saadhe teen lakh", "डेढ़ लाख", "pachas hazaar" ----
     Number words (Romanized and Devanagari) before hazaar / lakh / crore, plus the colloquial fractions dedh (1.5), dhai (2.5),
     sawa (+0.25), saadhe (+0.5) and paune (-0.25). Spellings are listed folded, so nukta and chandrabindu variants match too.
     A chain such as "do lakh pachas hazaar" is one amount (units must fall in order), and two bare numbers such as "do teen lakh" are a range.
     Matching runs on the folded text and hits are mapped back by all(), so every quote keeps its exact UTF-16 offsets. */
  const NUMWORDS = [
    [1, 'ek ik एक'], [2, 'do दो'], [3, 'teen tin तीन'], [4, 'char chaar चार'], [5, 'paanch panch paach पांच पाँच'], [6, 'chhe chhah chhah chah छह छः छे'],
    [7, 'saat सात'], [8, 'aath aat आठ'], [9, 'nau नौ'], [10, 'das dus दस'], [11, 'gyarah gyaarah ग्यारह'], [12, 'barah baarah बारह'], [13, 'terah तेरह'],
    [14, 'chaudah chaudha चौदह'], [15, 'pandrah pandra पंद्रह पन्द्रह'], [16, 'solah सोलह'], [17, 'satrah सत्रह'], [18, 'atharah athaarah अठारह'],
    [19, 'unnees unnis उन्नीस'], [20, 'bees बीस'], [25, 'pachees pacchis pachchis पच्चीस'], [30, 'tees tis तीस'], [40, 'chalis chaalis चालीस'],
    [50, 'pachas pachaas पचास'], [60, 'saath साठ'], [70, 'sattar सत्तर'], [75, 'pachattar pachhattar पचहत्तर'], [80, 'assi अस्सी'], [90, 'nabbe nabbay नब्बे']
  ];
  const NUMVAL = {};
  for (const [v, ws] of NUMWORDS) for (const w of ws.split(' ')) NUMVAL[folded(w)] = v;
  const SAU = 'sau|sao|सौ';
  const FRACVAL = { dedh: 1.5, derh: 1.5, 'डेढ': 1.5, dhai: 2.5, dhaai: 2.5, adhai: 2.5, adhaai: 2.5, 'ढाई': 2.5, 'अढाई': 2.5 };
  const FRAC_ADD = { sawa: 0.25, sava: 0.25, 'सवा': 0.25, saadhe: 0.5, sadhe: 0.5, saade: 0.5, sade: 0.5, 'साढे': 0.5, paune: -0.25, poune: -0.25, pone: -0.25, 'पौने': -0.25 };
  const alt = (words) => words.slice().sort((a, b) => b.length - a.length).join('|');
  const SW = '(?:' + alt(Object.keys(NUMVAL)) + ')';
  const SNUM = '(?:' + SW + '|' + NUM_HI + ')';
  /* A number: "50", "pachas", "sau", "do sau", "ek sau pachas". */
  const SNT = '(?:' + SNUM + '\\s+(?:' + SAU + ')(?:\\s+' + SW + ')?|(?:' + SAU + ')(?:\\s+' + SW + ')?|' + SW + '|' + NUM_HI + ')';
  const SNTW = '(?:' + SW + '\\s+(?:' + SAU + ')(?:\\s+' + SW + ')?|(?:' + SAU + ')(?:\\s+' + SW + ')?|' + SW + ')';
  const FR_WHOLE = '(?:' + alt(Object.keys(FRACVAL).concat(['sawa', 'sava', 'सवा'])) + ')';
  const FR_NEEDS = '(?:' + alt(Object.keys(FRAC_ADD)) + ')';
  const S_CR = '(?:crores?|करोड़|करोड)', S_LK = '(?:lakhs?|lacs?|लाख)', S_HZ = '(?:hazaar|hazar|hajar|hajaar|thousand|हज़ार|हजार)';
  const sFirst = (u) => '(?:' + FR_WHOLE + '\\s+' + u + '|' + FR_NEEDS + '\\s+' + SNT + '\\s+' + u
    + '|' + SNT + '(?:\\s*(?:-|–|to|se|से)\\s*' + SNT + ')?\\s+' + u + '|' + SNTW + '\\s+' + SNTW + '\\s+' + u + ')';
  const sTail = (u) => '(?:\\s+(?:(?:aur|और|plus)\\s+)?' + SNT + '\\s+' + u + ')?';
  const SPOKEN = '(?:(?:₹|rs\\.?|inr|रु\\.?)\\s?)?(?<!(?:' + SW + '|' + FR_WHOLE + '|' + FR_NEEDS + '|' + SAU + ')\\s+)(?:'
    + sFirst(S_CR) + sTail(S_LK) + sTail(S_HZ) + '|' + sFirst(S_LK) + sTail(S_HZ) + '|' + sFirst(S_HZ) + ')'
    + '(?:\\s+' + RUPEE_WORD + ')?(?:\\s+' + CAP_WORD + ')?';
  const TRAIL = new Set('rupaye rupay rupaiye rupee rupees rs tak ke andar ander se kam रुपये रुपए रुपया रु तक के अंदर से कम'.split(' ').map(folded));
  const SEP = new Set(['-', '–', 'to', 'se', 'से']);
  const rankOf = (u) => mult(u) === 1e7 ? 3 : mult(u) === 1e5 ? 2 : 1;
  const round6 = (n) => Math.round(n * 1e6) / 1e6;
  /* Parse text that SPOKEN matched. Returns { value (number, or "lo-hi" for a range), words, groups } or null when it is not a clean amount. */
  function spokenParse(text) {
    const toks = folded(String(text)).toLowerCase().match(/\d[\d,]*(?:\.\d+)?|[-–]|[^\s\d\-–]+/g) || [];
    while (toks.length && /^(?:₹|rs\.?|inr|रु\.?)$/.test(toks[0])) toks.shift();
    while (toks.length && TRAIL.has(toks[toks.length - 1])) toks.pop();
    let i = 0, words = false;
    const isNum = (t) => t !== undefined && /^\d/.test(t), isWord = (t) => t !== undefined && Object.prototype.hasOwnProperty.call(NUMVAL, t);
    const isUnit = (t) => t !== undefined && /^(?:hazaar|hazar|hajar|hajaar|thousand|हजार|lakhs?|lacs?|लाख|crores?|करोड)$/.test(t);
    const isSau = (t) => t === 'sau' || t === 'sao' || t === 'सौ';
    const one = (t) => isNum(t) ? parseFloat(t.replace(/,/g, '')) : NUMVAL[t];
    /* One number: "50", "pachas", "sau", "do sau", "ek sau pachas". Returns null when there is none. */
    const nt = () => {
      let v;
      if (isSau(toks[i])) { v = 100; i++; words = true; } else if (isNum(toks[i]) || isWord(toks[i])) { v = one(toks[i]); if (!isNum(toks[i])) words = true; i++; if (isSau(toks[i])) { v *= 100; i++; words = true; } else return v; } else return null;
      if (isWord(toks[i])) { v += NUMVAL[toks[i]]; i++; }
      return v;
    };
    const groups = []; let value = null, range = false;
    while (i < toks.length) {
      if (groups.length) { if (toks[i] === 'aur' || toks[i] === 'और' || toks[i] === 'plus') i++; }
      let n, n2 = null;
      const t = toks[i];
      if (!groups.length && Object.prototype.hasOwnProperty.call(FRACVAL, t)) { n = FRACVAL[t]; i++; words = true; }
      else if (!groups.length && Object.prototype.hasOwnProperty.call(FRAC_ADD, t)) {
        const d = FRAC_ADD[t]; i++; words = true;
        if (isUnit(toks[i])) { if (d < 0) return null; n = 1 + d; } else { const b = nt(); if (b === null || b >= 100) return null; n = b + d; }
      } else {
        n = nt(); if (n === null) return null;
        if (!isUnit(toks[i]) && !groups.length) {
          const bare = isNum(toks[i - 1]) || isNum(toks[i]);
          if (SEP.has(toks[i])) { i++; n2 = nt(); } else if (!isNum(toks[i]) && isWord(toks[i]) && !bare) { n2 = nt(); }
          if (n2 === null) return null;
          range = true;
        }
      }
      const u = toks[i];
      if (!isUnit(u)) return null;
      i++;
      const k = mult(u);
      groups.push({ lo: round6(n * k), hi: n2 === null ? null : round6(n2 * k), rank: rankOf(u) });
    }
    if (!groups.length) return null;
    for (let g = 1; g < groups.length; g++) if (groups[g].rank >= groups[g - 1].rank) return null;
    if (range) { if (groups.length !== 1) return null; value = groups[0].lo + '-' + groups[0].hi; } else value = round6(groups.reduce((a, g) => a + g.lo, 0));
    return { value, words, groups: groups.length };
  }
  /* Hits that are new to the digit patterns: anything with a number word or fraction, or a chain such as "2 lakh 50 hazaar". */
  const spokenHits = (text) => all(ure(SPOKEN), text).filter((h) => { const r = spokenParse(h.t); return r && (r.words || r.groups > 1); });
  const amount = (v) => {
    const sp = spokenHits(String(v))[0];
    if (sp) { const r = spokenParse(sp.t); if (r) return r.value; }
    const t = folded(String(v)).toLowerCase();
    const m = new RegExp(AMT + '(?:\\s?(?:-|–|to|se|से)\\s?(?:₹|rs\\.?)?\\s?' + AMT + ')?', 'i').exec(t);
    if (!m) return null;
    const n1 = parseFloat(m[1].replace(/,/g, '')), n2 = m[3] ? parseFloat(m[3].replace(/,/g, '')) : null;
    const u1 = (m[2] || '').toLowerCase(), u2 = (m[4] || '').toLowerCase();
    if (n2 === null) return n1 * mult(u1);
    return n1 * mult(u1 || u2) + '-' + n2 * mult(u2 || u1);
  };
  const PAGECOUNT = re('(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?');
  const NAMEDPAGE = re('(?:home|about(?: us)?|contact(?: us)?|pricing|services|products|faq|portfolio|team) pages?');
  const PAGECOUNT_HI = '(?:\\d+|ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau|das|एक|दो|तीन|चार|पांच|पाँच|छह|छः|सात|आठ|नौ|दस|दोन|இரண்டு|மூன்று|நான்கு|ஐந்து|ஆறு)[- ]?(?:pages?|पेज(?:ेस|ों)?|पन्ने|पाने|பக்கங்கள்|பக்கம்)';
  const NAMEDPAGE_HI = '(?:होम|अबाउट(?:\\s*अस)?|कॉन्टैक्ट(?:\\s*अस)?|कांटेक्ट|प्राइसिंग|सर्विसेज|सर्विसेस|प्रोडक्ट(?:्स)?|एफएक्यू|पोर्टफोलियो|टीम)\\s?पेज';
  const RESP = re("(?:we|i|our team|the client|you)(?:'ll| will| can| shall| need to| have to| must| should| are going to) (?:also )?(?:send|provide|share|write|give|supply|upload|create|arrange|handle|manage|host|design)(?: (?!and\\b|but\\b)[\\w'’-]+){0,5}");
  const APPROVER = re("(?:[A-Z]?[\\w'’]+ ){0,3}(?:will|must|should|has to) (?:approve|sign off)(?: (?!and\\b|but\\b)[\\w'’]+){0,4}|[A-Z][\\w'’-]+ signs off|(?:approval|sign[- ]off) (?:from|by) (?:the |our |my )?[\\w'’]+");
  const DONE = re("(?:definition of done|done when|complete when|success (?:means|is when))[^.!?\\n]*");
  const REF_URL = /(?:https?:\/\/[^\s<>"')]+|www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"')]*)?|\b[a-z0-9-]+\.(?:com|org|net|io|co|in|dev|app|ai|shop|store|site|design|uk|us|ca|au)(?:\.[a-z]{2})?(?:\/[^\s<>"')]*)?)/gi;
  const REF_PHRASE = /(?:\b(?:similar to|inspired by)\s+[^\s.!?,;]+(?:\s+[^\s.!?,;]+){0,3}|\b(?:like|follow)\s+(?:our|my)\s+(?:instagram|facebook|linkedin|youtube|twitter|x|behance|dribbble)\b|\b(?<!would |'d |’d |something )like\s+(?:(?:the|this|that|a)\s+)?[a-z0-9][\w'’.-]*\s+(?:site|website|page|app|store|brand)\b|\bas a reference\b|\bcheck out\s+[^\s.!?,;]+(?:\s+[^\s.!?,;]+){0,3}|\bsee this(?:\s+(?:site|website|page|link|example))?\b)/gi;
  const REF_LIKE_NAME = /\b(?<!would |'d |’d |something )like\s+(?!Home\b|About\b|Contact\b|Blog\b|Shop\b|Gallery\b|Services\b|Pricing\b|Products\b|FAQ\b|Portfolio\b|Team\b|Login\b|Signup\b|Checkout\b|Cart\b|Menu\b|Search\b|Testimonials\b|Reviews\b|News\b)[A-Z][a-zA-Z0-9'’.-]*(?:\s+[A-Z][a-zA-Z0-9'’.-]*)?\b(?!\s*(?:,|and\b))/g;
  const REF_HI = '(?:(?!(?:us|is|in|ke|ki|ka|ko|se|aur|ya|the|and|for|our|my)\\b)[A-Za-z][\\w.-]{2,}\\s+(?:jaisa|jaise|jaisi)|[\\p{Script=Devanagari}\\p{Script=Tamil}\\p{M}]{2,}\\s+(?:जैसा|जैसी|जैसे|सारखे|सारखी|सारखा|போல))';
  const OWN_SITE_BEFORE = /\b(?:my|our|your|the|client'?s?)\s+(?:own|current|existing|old|present|live)\s+(?:web ?site|site|domain|url|page)\b|\b(?:current|existing|own|present|live)\s+(?:web ?site|site|domain|url|page)\b|\b(?:already\s+have|currently\s+(?:at|on)|live\s+at)\b/i;
  const LIST_BEFORE_LIKE = /\b(?:pages?|features?|sections?|items?|elements?|things?|options?|examples?)\s+$/i;

  const HEDGE = /\b(?:maybe|might|may be|possibly|perhaps|not sure|unsure|if possible|if budget allows|later|could|probably|optional(?:ly)?|thinking (?:of|about)|not decided|either)\b/i;
  const NEG_BEFORE = /\b(?:no|not|don'?t|do not|doesn'?t|does not|won'?t|will not|without|skip|exclude|never|no need (?:for|of))\b/i;
  const NEG_AFTER = /^\s*(?:is |are )?(?:not (?:needed|required|wanted|necessary)|isn'?t (?:needed|required)|aren'?t (?:needed|required))/i;

  /* Hindi and Hinglish put the negation AFTER the thing ("blog nahi chahiye", "order form hata do"); "bina" goes before it.
     The gap rule stops a later "nahi" from reaching back across a verb that already said "yes" ("website chahiye jo slow nahi ho"). */
  const STOP = 'chahiye|chahie|chaiye|hai|hain|ho|hona|hoga|hogi|aur|ya|पाहिजे|हवे|हवा|हवी|आहे|आहेत|आणि|किंवा|और|या|है|हैं|चाहिए|चाहिये|होना|होगा|வேண்டும்|மற்றும்|அல்லது';
  const W1 = '[^\\s,;.!?]+';
  const NEG_TERM = '(?:nahi|nahin|nhi|नहीं?|नको(?:य)?|नाही\\s+पाहिजे|mat|मत|hata(?:o|iye|iyega|na|ana)?|hatao|हटा[\\p{L}\\p{M}]*|हटाओ|काढून\\s+टाका|वगळा|nikaa?l[a-z]*|निकाल[\\p{L}\\p{M}]*|band(?:h)?\\s+kar[a-z]*|बंद\\s+कर[\\p{L}\\p{M}]*|bina|बिना|शिवाय|வேண்டாம்|தேவையில்லை|(?:skip|drop|remove|delete|exclude)\\s+(?:kar|kijiye|karo)[a-z]*|chhod(?:o|\\s?do|\\s?den|\\s?dena)|rehne\\s+do|rahne\\s+do)';
  const NEG_AFTER_HI = ure('^(?:\\s+(?:aur|ya|किंवा|आणि|और|या|மற்றும்|அல்லது)(?:\\s+' + W1 + '){1,3}|(?:\\s+(?!(?:' + STOP + ')(?![\\p{L}\\p{M}\\p{N}_]))' + W1 + '){0,3})\\s+' + NEG_TERM, 'iu');
  const NEG_BEFORE_HI = ure('(?:bina|बिना)\\s+(?:(?!(?:ke|ki|ka|के|की|का)(?![\\p{L}\\p{M}\\p{N}_]))[^\\s,;.!?]+\\s+){0,2}$', 'iu');
  const HEDGE_HI = ure('shayad|shaayad|shayd|sayad|ho\\s+sakta(?:\\s+hai)?|ho\\s+sakti(?:\\s+hai)?|soch\\s*(?:rah|rh)[\\p{L}]*|soch(?:te|ta|ti)\\s+(?:hain?|hoon|hun|hu)|soch(?:na|ne)\\s+(?:padega|hoga)|dekhna\\s+(?:padega|hoga)|agar\\s+(?:budget|bajat|paise|paisa|samay|time|ho\\s+sake|ho\\s+jaye|ho\\s+jaaye|ho\\s+paye|possible|sambhav)|(?:ho|mil|aa|chal|ban|lag)\\s+(?:jaye|jaaye|jae|sake|paye|jayega)\\s+(?:to|toh)|baad\\s+(?:mein|me|main)|abhi\\s+(?:nahi|nahin|nhi|decide|tay|tai)|filhaal|filhal|(?:decide|tay|tai|pakka|final|confirm)\\s+nahi|pata\\s+nahi|nahi\\s+pata|शायद|कदाचित|हो\\s+सकता\\s+है|हो\\s+सकती\\s+है|सोच\\s+रह[\\p{L}\\p{M}]*|देखना\\s+पड़ेगा|देखना\\s+होगा|बघावे\\s+लागेल|अगर\\s+(?:बजट|पैसे|समय|हो\\s+सके|संभव)|बाद\\s+में|नंतर|पता\\s+नहीं|माहिती\\s+नाही|तय\\s+नहीं|पक्का\\s+नहीं|ठरलेले\\s+नाही|पक्के\\s+नाही|अभी\\s+नहीं|फिलहाल|सध्या\\s+नाही|ஒருவேளை|பார்க்கலாம்|தெரியாது', 'iu');
  const WEAK_HI = ure('pata\\s+nahi|nahi\\s+pata|bataunga|bataungi|batayenge|bata\\s+dunga|bata\\s+dungi|batata\\s+hoon|batati\\s+hoon|tay\\s+nahi|decide\\s+nahi|नहीं\\s+पता|पता\\s+नहीं|बताऊंगा|बताऊंगी|बताएंगे|ठरलेले\\s+नाही|नंतर\\s+सांगतो|தெரியாது', 'iu');
  const NO_ANSWER = ure('^(?:no|nahi|nahin|nhi|नहीं?|नाही|नको|இல்லை|வேண்டாம்)', 'iu');
  const hedgy = (t) => { const f = folded(t); return HEDGE.test(f) || HEDGE_HI.test(f); };
  /* "iski zaroorat nahi" points back at the item named just before it, so the negation is found after the fact (see extract). */
  const NEG_PHRASE = '(?:(?:zaroorat|zarurat|jarurat|ज़रूरत|जरूरत|गरज)\\s+(?:nahi|nahin|nhi|नहीं?|नाही)|(?:nahi|nahin|nhi|नहीं?)\\s+(?:chahiye|chahie|chaiye|banana|banwana|karna|rakhna|daalna|चाहिए|चाहिये)|(?:नाही\\s+)?नको(?:य)?|வேண்டாம்|தேவையில்லை|(?:mat|मत)\\s+(?:daalo|dalo|rakho|rakhna|banao|banana|lagao|karo|डालो|रखो|बनाओ)|hata\\s?(?:do|dena|dijiye|o)|hatao|nikal\\s?(?:do|dena)|हटा\\s?(?:दो|दें|दीजिए)|हटाओ|निकाल\\s?(?:दो|दें)|काढून\\s+टाका|बंद\\s+करा)';
  const ANAPH_NEG = '(?:(?:iski|iske|isko|ise|isse|inki|inko|unki|uski|इसकी|इसके|इसको|इसे|इनकी|इनको|उसकी|याची|त्याची)|(?:ye|yeh|wo|woh|यह|ये|वो|वह|हे|ते)(?:\\s+sab)?)\\s+' + NEG_PHRASE;
  const RESP_HI = '(?:content|text|matter|photos?|images?|pictures?|tasveer(?:ein|en)?|logo|videos?|domain|hosting|details|data|material|फोटो|इमेज|तस्वीरें|कंटेंट|टेक्स्ट|लोगो|वीडियो|डोमेन|होस्टिंग|मजकूर|புகைப்படங்கள்|லோகோ)\\s+(?:bhi\\s+|भी\\s+)?(?:sab\\s+|sara\\s+|saara\\s+|सब\\s+|सर्व\\s+)?(?:hum\\s+log|ham\\s+log|हम\\s+लोग|hum|ham|main|mai|mein|aap|tum|client|हम|मैं|मै|आप|तुम|आम्ही|मी|तुम्ही|நாங்கள்|நீங்கள்)\\s+(?:khud\\s+|hi\\s+|खुद\\s+|स्वतः\\s+)?(?:de(?!kh)|bhej|likh|provide|upload|share|arrange|handle|manage|host|laa|दे(?!ख)|भेज|लिख|पाठव|देऊ|தருவோம்|அனுப்புவோம்)[\\p{L}\\p{M}]*|(?:hum\\s+log|ham\\s+log|हम\\s+लोग|hum|ham|main|mai|aap|हम|मैं|आप|आम्ही|मी|तुम्ही|நாங்கள்|நீங்கள்)\\s+(?:khud\\s+|hi\\s+)?(?:content|text|matter|photos?|images?|pictures?|tasveer(?:ein|en)?|logo|videos?|domain|hosting|details|data|material|फोटो|इमेज|कंटेंट|टेक्स्ट|लोगो|वीडियो|मजकूर|புகைப்படங்கள்|லோகோ)\\s+(?:de|bhej|likh|provide|upload|share|arrange|handle|manage|host|laa|दे|भेज|लिख|पाठव|தருவோம்|அனுப்புவோம்)[\\p{L}\\p{M}]*';

  /* "logo bhej dunga", "photos de denge", "content supply karenge": the client supplies it, with or without "hum". Only listed
     filler words may sit between the thing and the verb, so "logo aap banao, content bhej dunga" leaves the logo as work for you. */
  const ASSET = '(?:content|text|matter|photos?|images?|pictures?|tasveer(?:ein|en)?|logo|videos?|details|data|material|फोटो|इमेज|तस्वीरें|कंटेंट|टेक्स्ट|लोगो|वीडियो|मजकूर|புகைப்படங்கள்|லோகோ)';
  const SUPPLY = '(?:bhej\\s*(?:d[uo]+ng[ai]|denge|dengi)|bhej(?:u|oo)ng[ai]|bhejenge|de\\s*(?:d[uo]+ng[ai]|denge|dengi)|supply\\s+(?:karenge|karung[ai]|kar\\s*(?:d[uo]+ng[ai]|denge))|भेज\\s*(?:दूंगा|दूंगी|देंगे|देंगी)|भेजूंगा|भेजूंगी|भेजेंगे|दे\\s*(?:दूंगा|दूंगी|देंगे|देंगी)|सप्लाई\\s+करेंगे|पाठवू|देऊ|पाठवेन|தருவோம்|அனுப்புவோம்)';
  const SUPPLY_HI = ASSET + '(?:\\s*(?:,|aur|and|&|और|आणि|மற்றும்)\\s*' + ASSET + ')*\\s+(?:(?:bhi|sab|sara|saara|main|mai|mein|hum|hum\\s+log|khud|hi|aapko|apko|apna|apni|kal|jaldi|baad\\s+(?:mein|me)|whatsapp\\s+(?:pe|par)|भी|सब|मैं|हम|आम्ही|मी|நாங்கள்|खुद|स्वतः|आपको|कल)\\s+){0,4}' + SUPPLY;

  /* "will be sharing some photos", "sharing photos" at the start: the client supplies them. "an app for sharing photos" is a feature. */
  const SHARING = /(?:\b(?:we|i)(?:\s*'(?:ll|m|re)|\s+will|\s+shall|\s+am|\s+are)?(?:\s+be)?(?:\s+also)?\s+|^(?:(?:and|also|so)\s+)?(?:(?:will\s+be|am)\s+)?)sharing(?:\s+(?:you|some|a few|the|our|my|all|more))*\s+(?:photos?|pictures?|images?|logo|content|videos?)\b/gi;

  /* Hosting and domain: "my own domain", "hosting and the domain", "Hosting aur domain aap dekh lena", "होस्टिंग और डोमेन आप देख लेना".
     The trailing "you handle it" phrase is part of the hit, so "dekh lena" is read as WHO handles it, never as vague wording. */
  const HOST_HANDLER = '(?:\\s+(?:humare|hamare|mere|our|my)\\s+paas\\s+(?:hai|hain|आहे)|\\s+(?:आमच्याकडे|माझ्याकडे)\\s+(?:आहे|आहेत)|\\s+(?:hum\\s+log|ham\\s+log|hum|ham|हम\\s+लोग|हम|आम्ही)\\s+(?:denge|dengi|karenge|dekh\\s+lenge|sambhal\\s+lenge|sambhaal\\s+lenge|handle\\s+karenge|arrange\\s+karenge|देंगे|करेंगे|देख\\s+लेंगे|संभाल\\s+लेंगे|बघू|सांभाळू)|\\s+(?:aap|tum|aap\\s+log|you|आप|तुम|तुम्ही|நீங்கள்)\\s+(?:dekh\\s+lena|dekh\\s+lo|dekh\\s+lijiye|dekh\\s+lijiyega|sambhal\\s+lena|sambhaal\\s+lena|handle\\s+kar\\s+lena|handle\\s+karna|देख\\s+लेना|देख\\s+लो|देख\\s+लीजिए|संभाल\\s+लेना|हैंडल\\s+कर\\s+लेना|बघा|सांभाळा|பார்த்துக்கொள்ளுங்கள்))?';
  const AND_W = '(?:and|aur|&|plus|ya|or|va|और|व|एवं|या|आणि|किंवा|மற்றும்)';
  const HOSTING = '(?:(?:my|our|your|the\\s+client[\'’]?s)\\s+own\\s+domain(?:\\s+name)?|custom\\s+domain|domain\\s+name|(?:domain|hosting)\\s+(?:(?:humare|hamare|mere|our|my)\\s+paas\\s+(?:hai|hain)|(?:is|are)\\s+with\\s+(?:us|me))|(?:web\\s?)?hosting\\s+' + AND_W + '\\s+(?:the\\s+)?domain(?:\\s+name)?|domain(?:\\s+name)?\\s+' + AND_W + '\\s+(?:the\\s+)?(?:web\\s?)?hosting|(?:web\\s?)?hosting|होस्टिंग\\s*' + AND_W + '\\s*डोमेन|डोमेन\\s*' + AND_W + '\\s*होस्टिंग|होस्टिंग|डोमेन(?:\\s*नेम)?|अपना\\s+(?:खुद\\s+का\\s+)?डोमेन|आमचे\\s+डोमेन|apna\\s+(?:khud\\s+ka\\s+)?domain|ஹோஸ்டிங்(?:\\s*' + AND_W + '\\s*டொமைன்)?|டொமைன்)' + HOST_HANDLER;
  /* "Do baar changes free", "दो बार बदलाव मुफ़्त", "दोन वेळा बदल मोफत": a count of rounds in Hinglish, Hindi, Marathi, or Tamil. */
  const REV_NUM = '\\d+|ek|do|teen|char|chaar|paanch|panch|एक|दो|तीन|चार|पांच|पाँच|दोन|तीन|चार|இரண்டு|மூன்று';
  const REVISIONS_HI = '(?:' + REV_NUM + ')\\s+(?:baar|bar|rounds?|बार|राउंड|वेळा|முறை)\\s+(?:ke\\s+|के\\s+)?(?:changes?|revisions?|corrections?|badlav|badlaav|edits?|बदलाव|बदल|चेंज(?:ेस|es)?|रिविज़न|एडिट|மாற்ற(?:ம்|ங்கள்)|திருத்த(?:ம்|ங்கள்))(?:\\s+(?:free|muft|mufat|included|shamil|मुफ़्त|मुफ्त|मोफत|फ्री|शामिल|இலவசம்))?';
  /* "Approval humare director Mehta ji denge", "अप्रूवल हमारे मैनेजर शर्मा जी देंगे", "Mehta ji approve karenge". */
  const GIVE_V = '(?:denge|dengi|dega|degi|dete\\s+hain|karenge|karega|karegi|देंगे|देगा|देगी|देते\\s+हैं|करेंगे|करेगा|करेगी|देतील|करतील|देईल|தருவார்|கொடுப்பார்)';
  const APPROVER_HI = '(?:approval|final\\s+approval|sign[- ]?off|अप्रूवल|फाइनल\\s+अप्रूवल|मंज़ूरी|मंजूरी|मंजुरी|संमती|ஒப்புதல்)\\s+(?:[^\\s,;.!?।]+\\s+){1,5}?' + GIVE_V + '|(?:[^\\s,;.!?।]+\\s+){1,3}?(?:ji|जी|sir|सर)\\s+(?:approve|sign\\s?off|अप्रूव)\\s+' + GIVE_V;
  /* A sentence that already has a client subject ("We will write the text and send the logo by Friday") carries it into "and send ...". */
  const RESP_CONT = re("(?<=\\b(?:and|then|also) )(?:send|provide|share|upload|supply|give)(?: (?!and\\b|but\\b)[\\w'’-]+){0,5}");
  const RESP_SUBJECT = /\b(?:we|i|our team|the client)(?:'ll|’ll| will| can| shall| must| need to| have to| are going to)\b/i;
  /* "20 हज़ार फॉलोअर्स" and "20k followers" count people, not rupees. */
  const COUNT_AFTER = '^\\s*(?:followers?|subscribers?|likes?|views?|visitors?|users?|downloads?|members?|customers?|fans?|people|फॉलोअर्स?|फ़ॉलोअर्स?|फॉलोवर्स?|सब्सक्राइबर्स?|सब्सक्राइबर|लाइक्स?|व्यूज़?|व्यूज|विज़िटर्स?|यूज़र्स?|ग्राहक|लोग|फैन्स?)';
  const HAS_CURRENCY = /[₹$€£]|\b(?:rs|inr|usd|rupees?|rupaye|rupay|rupaiye|dollars?)\b|रु(?:पये|पए|पया)?\b/i;

  /* Split into sentences, keeping character positions in the original text. */
  function sentences(text) {
    const out = [];
    /* The danda (।) ends a Hindi sentence the way a full stop does. */
    const rx = /(?:[^.!?\n।॥]|\.(?=\w)|(?<=\b(?:rs|e\.g|i\.e))\.)+[.!?।॥]*/gi;
    let m;
    while ((m = rx.exec(text))) {
      const lead = m[0].length - m[0].trimStart().length;
      const t = m[0].trim();
      /* \p{L}\p{N}, not \w: Devanagari letters are not \w, so a Hindi sentence would otherwise be dropped. */
      if (/[\p{L}\p{N}]/u.test(t) && !/^\d{1,2}[.)]$/.test(t)) out.push({ start: m.index + lead, end: m.index + lead + t.length, text: t });
    }
    return out;
  }
  /* The clause around a match limits how far negation and hedging reach. */
  function clauseAround(s, from, to) {
    /* Hinglish "lekin" ends a clause like "but"; "aur" starts a new clause only after a finished verb ("... chahiye aur blog shayad"),
       because "blog aur gallery nahi chahiye" shares one negation. */
    const cut = /[;:()।॥]|,(?!\d)|\bbut\b|\bhowever\b|\band (?=(?:we|i|you|please|also|want|need)\b)|(?<![\p{L}\p{M}\p{N}_])(?:lekin|magar|parantu|kintu|jabki|लेकिन|मगर|परंतु|किंतु|जबकि)(?![\p{L}\p{M}\p{N}_])|(?<=(?<![\p{L}\p{M}\p{N}_])(?:hai|hain|chahiye|chahie|chaiye|hoga|hogi|karna|banana|banwana|do|है|हैं|चाहिए|चाहिये|होगा)\s+)(?:aur|और)(?![\p{L}\p{M}\p{N}_])/giu;
    let a = 0, b = s.length, m;
    while ((m = cut.exec(s))) {
      if (m.index + m[0].length <= from) a = m.index + m[0].length;
      else if (m.index >= to) { b = m.index; break; }
    }
    return { before: s.slice(a, from), after: s.slice(to, b), whole: s.slice(a, b), a, b };
  }
  /* "We are not asking for SEO, hosting, or a mobile app": the commas cut the clauses, so "hosting" and "mobile app" would look
     plain. An item that STARTS its own clause (only "or", "and" or an article before it) and has no verb of its own continues the
     list of the clause before it, so it inherits a negation found there. A tail with a verb ("a gallery is needed") is a new statement. */
  const LIST_LEAD = /^[\s]*(?:(?:or|nor|and)\s+)?(?:(?:a|an|the|any)\s+)?$/i;
  const LIST_VERB = /\b(?:is|are|was|were|will|must|should|need|needs|needed|want|wants|wanted|required|include|included|please|do|does)\b/i;
  /* Friendly wording that contains a "no" word but asks FOR the thing: "don't forget the form", "can't launch without payment",
     "gallery bhoolna mat". It is taken out before looking for a refusal. */
  const WANT_IDIOM_EN = /\b(?:(?:do not|don'?t|never)\s+(?:(?:want\s+(?:you\s+|us\s+)?to)\s+)?(?:forget|miss|skip|leave out|omit)(?:\s+(?:out on|about|to (?:add|include)))?|(?:can'?t|cannot|can not|won'?t)\s+(?:(?:launch|go live|open|start|run|work|manage|do|sell|operate|function)(?:\s+(?:the |our )?(?:site|website|app|shop|store|business|it))?\s+)?without|why (?:not|don'?t (?:we|you)) (?:also )?(?:add|have|include|put))\b/gi;
  const WANT_IDIOM_HI = ure('(?:nahi|nahin|nhi|mat|नहीं?|मत)\\s+(?:bhool[a-z]*|भूल[\\p{L}\\p{M}]*)|(?:bhool[a-z]*|भूल[\\p{L}\\p{M}]*)\\s+(?:mat|nahi|nahin|मत|नहीं?)');
  const unidiom = (t) => t.replace(WANT_IDIOM_EN, ' ').replace(WANT_IDIOM_HI, ' ');
  /* "Why not add a blog" is a suggestion, so it stays undecided. */
  const SUGGESTION = /\bwhy (?:not|don'?t (?:we|you))\b/i;
  function listCarry(sentence, c, to) {
    if (c.a === 0 || sentence[c.a - 1] !== ',') return null;
    if (!LIST_LEAD.test(c.before) || LIST_VERB.test(sentence.slice(to, c.b))) return null;
    let end = c.a - 1;
    for (let hops = 0; hops < 6 && end > 0; hops++) {
      const p = clauseAround(sentence, end, end);
      const chunk = sentence.slice(p.a, end);
      const f = unidiom(folded(chunk));
      if (SUGGESTION.test(folded(chunk))) return 'hedged';
      if (NEG_BEFORE.test(f.replace(/\bnot only\b/gi, ''))) return 'negated';
      if (HEDGE.test(f) || HEDGE_HI.test(f)) return 'hedged';
      const shortItem = chunk.trim().split(/\s+/).length <= 4 && !LIST_VERB.test(chunk);
      if (!shortItem || p.a === 0 || sentence[p.a - 1] !== ',') return null;
      end = p.a - 1;
    }
    return null;
  }
  /* "Abhi tak koi website nahi hai" and "we don't have a website yet" describe today, not what to leave out. Such a mention adds no
     point at all: it is neither wanted nor "Not wanted". "nahi chahiye", "mat daalo", "hata do", "bina ... ke" and "don't want" are untouched. */
  const ABSENT_AFTER_HI = ure('^(?:\\s+(?:abhi|filhaal|filhal|bhi|अभी|भी)(?:\\s+(?:tak|तक))?)?\\s+(?:nahi|nahin|nhi|नहीं?)\\s+(?:hai|hain|tha|thi|है|हैं|था|थी)', 'iu');
  const NOW_HI = ure('abhi|ab\\s+tak|filhaal|filhal|koi|proper|paas|pehle\\s+se|hamari|humari|meri|apni|अभी|कोई|प्रॉपर|पास|हमारी|मेरी', 'iu');
  const ABSENT_BEFORE_EN = /\b(?:(?:do\s?n[o'’]?t|does\s?n[o'’]?t|do not|does not)\s+(?:(?:currently|yet|even|actually)\s+)?have|(?:haven|hasn)['’]?t\s+got|(?:currently|right now|as of now)\b[^,;]{0,20}?\b(?:have|has|there(?:'s| is))\s+no)\s+(?:(?:a|an|any|our own)\s+)?(?:(?:proper|real|working)\s+)?$/i;
  function absent(sentence, from, to) {
    const c = clauseAround(sentence, from, to);
    const before = folded(c.before), after = folded(c.after);
    if (ABSENT_BEFORE_EN.test(before)) return true;
    if (/\bno\s+(?:(?:proper|real|working)\s+)?$/i.test(before) && /^\s+yet\b/i.test(after)) return true;
    const m = ABSENT_AFTER_HI.exec(after);
    return !!m && (NOW_HI.test(before) || NOW_HI.test(after.slice(0, m[0].length + 12)));
  }
  function polarity(sentence, from, to) {
    const c = clauseAround(sentence, from, to);
    const whole = folded(c.whole), after = unidiom(folded(c.after)), before = unidiom(folded(c.before));
    if (SUGGESTION.test(folded(c.before))) return 'hedged';
    /* Hedging is checked first: "payment abhi nahi" means "not now", which is undecided, not excluded. */
    if (HEDGE.test(whole) || HEDGE_HI.test(whole) || /[?？]\s*$/.test(sentence) || /\bnot sure\b/i.test(sentence.slice(0, from))) return 'hedged';
    if (NEG_AFTER.test(after) || NEG_AFTER_HI.test(after) || NEG_BEFORE.test(before.replace(/\bnot only\b/gi, '')) || NEG_BEFORE_HI.test(before)) return 'negated';
    const carry = listCarry(sentence, c, to);
    if (carry) return carry;
    return 'plain';
  }
  /* Hits are reported in the ORIGINAL text (position i, original characters t), even when matching ran on the folded view. */
  function all(rx, s) {
    rx.lastIndex = 0;
    const v = fold(s), out = []; let m;
    while ((m = rx.exec(v.f))) {
      if (!m[0]) { rx.lastIndex++; continue; }
      const a = v.from ? v.from[m.index] : m.index, b = v.to ? v.to[m.index + m[0].length - 1] : m.index + m[0].length;
      out.push({ i: a, t: s.slice(a, b) });
    }
    return out;
  }

  const DEFERRED_PHASE = ure('phase\\s*2|second\\s+phase|after\\s+launch|post[- ]?launch|future\\s+phase|next\\s+(?:phase|version|release)|v2|baad\\s+mein|agle\\s+phase|अगले\\s+चरण|बाद\\s+में|पुढच्या\\s+टप्प्यात|அடுத்த\\s+கட்டம்', 'iu');
  const PAGECOUNT_RANGE = ure('(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|दोन|இரண்டு|மூன்று|நான்கு|ஐந்து)\\s+(?:or|ya|या|ते|அல்லது)\\s+(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|दोन|இரண்டு|மூன்று|நான்கு|ஐந்து)\\s+(?:pages?|पेज(?:ेस|ों)?|पन्ने|पाने|பக்கங்கள்|பக்கம்)', 'iu');

  function extract(text, src) {
    const claims = [];
    const add = (c) => claims.push(Object.assign({ source: src, label: 'Confirmed', origin: 'tool', question: '', readings: [], priority: 50 }, c));
    let lastStart = 0;
    for (const s of sentences(text)) {
      const prevStart = lastStart; lastStart = s.start;
      const taken = [];
      const refSpans = [], hostSpans = [], respSpans = [];
      const free = (i, n) => !taken.some(([a, b]) => i < b && i + n > a);
      const inRef = (i, n) => refSpans.some(([a, b]) => i < b && i + n > a) || hostSpans.some(([a, b]) => i < b && i + n > a);
      const at = (h) => ({ start: s.start + h.i, end: s.start + h.i + h.t.length, quote: h.t });
      const item = (category, key, name, h, priority) => {
        const p = polarity(s.text, h.i, h.i + h.t.length);
        const cWhole = folded(clauseAround(s.text, h.i, h.i + h.t.length).whole);
        const deferred = p !== 'negated' && DEFERRED_PHASE.test(cWhole);
        const base = Object.assign({ category, key, field: name, priority }, at(h));
        if (deferred) add(Object.assign(base, { deferred: true, priority: Math.max(priority, 49), value: name + ' (Phase 2 / later)', label: 'Unclear', question: 'Should ' + name.toLowerCase() + ' wait for Phase 2 / after launch, or is it needed for launch? You wrote "' + s.text + '"' }));
        else if (p === 'plain') add(Object.assign(base, { value: name }));
        else if (p === 'negated') add(Object.assign(base, { value: 'Not wanted: ' + name, excluded: true }));
        else add(Object.assign(base, { value: name + ' (not decided)', label: 'Unclear', question: 'Should ' + name.toLowerCase() + ' be part of this project? You wrote "' + s.text + '"' }));
      };
      const cont = all(RESP_CONT, s.text).filter((h) => RESP_SUBJECT.test(s.text.slice(0, h.i)));
      const contAt = new Set(cont.map((h) => h.i));
      const supply = merge(all(ure(SUPPLY_HI), s.text), all(SHARING, s.text));
      for (const h of merge(all(RESP, s.text), all(ure(RESP_HI), s.text), supply, cont)) {
        const p = polarity(s.text, h.i, h.i + h.t.length);
        if (contAt.has(h.i) || supply.some((x) => x.i < h.i + h.t.length && h.i < x.i + x.t.length) || /^(?:we|i|our team|the client)\b/i.test(h.t) || ure('hum|ham|main|mai|हम|मैं|मै').test(folded(h.t))) respSpans.push([h.i, h.i + h.t.length]);
        add(Object.assign({ category: 'Responsibility', key: 'resp:' + h.t.toLowerCase(), field: 'Responsibility', value: h.t, priority: 40 }, at(h),
          p === 'plain' ? {} : { label: 'Unclear', question: 'Please confirm who is responsible here: "' + s.text + '"' }));
      }
      for (const h of merge(all(APPROVER, s.text), all(ure(APPROVER_HI), s.text))) add(Object.assign({ category: 'Approval', key: 'approver', field: 'Approver', value: h.t, priority: 45 }, at(h),
        polarity(s.text, h.i, h.i + h.t.length) === 'plain' ? {} : { label: 'Unclear', question: 'Who gives final approval? You wrote "' + s.text + '"' }));
      for (const h of all(/\b(?:(?:\d+|one|two|three|four|five) (?:rounds?(?: of (?:revisions?|changes?|edits?))?|revisions?)\b|revisions? (?:included|rounds?)[^.!?\n]*|(?:domain|hosting)(?: and (?:domain|hosting))?(?: is| are)? (?:ready|already [\w ]+|provided by [\w ]+))/gi, s.text)) {
        const rev = /revision|round/i.test(h.t);
        if (!rev) hostSpans.push([h.i, h.i + h.t.length]);
        add(Object.assign({ category: rev ? 'Revisions' : 'Hosting and domain', key: rev ? 'm:revisions' : 'm:hosting', field: rev ? 'Revisions' : 'Hosting and domain', value: h.t, priority: 44 }, at(h),
          polarity(s.text, h.i, h.i + h.t.length) === 'plain' ? {} : { label: 'Unclear', question: 'Please confirm: "' + s.text + '"' }));
      }
      for (const h of all(ure(REVISIONS_HI), s.text)) add(Object.assign({ category: 'Revisions', key: 'm:revisions', field: 'Revisions', value: h.t, priority: 44 }, at(h),
        polarity(s.text, h.i, h.i + h.t.length) === 'plain' ? {} : { label: 'Unclear', question: 'Please confirm: "' + s.text + '"' }));
      /* Hosting and domain that the old patterns did not cover. A "no hosting" is a Confirmed exclusion, like "no blog". */
      for (const h of all(ure(HOSTING), s.text)) {
        if (hostSpans.some(([a, b]) => h.i < b && h.i + h.t.length > a) || absent(s.text, h.i, h.i + h.t.length)) continue;
        hostSpans.push([h.i, h.i + h.t.length]);
        const p = polarity(s.text, h.i, h.i + h.t.length);
        const base = Object.assign({ category: 'Hosting and domain', key: 'm:hosting', field: 'Hosting and domain', priority: 44 }, at(h));
        if (p === 'plain') add(Object.assign(base, { value: h.t }));
        else if (p === 'negated') add(Object.assign(base, { value: 'Not wanted: Hosting and domain', excluded: true }));
        else add(Object.assign(base, { value: h.t, label: 'Unclear', question: 'Please confirm who arranges and pays for the hosting and domain: "' + s.text + '"' }));
      }
      for (const h of all(DONE, s.text)) add(Object.assign({ category: 'Definition of done', key: 'done', field: 'Definition of done', value: h.t, priority: 30 }, at(h)));
      for (const h of all(REF_URL, s.text)) {
        const clean = h.t.replace(/[.,;!?)]+$/, '');
        if (!clean || !free(h.i, clean.length)) continue;
        if (h.i > 0 && s.text[h.i - 1] === '@') continue;
        taken.push([h.i, h.i + clean.length]);
        refSpans.push([h.i, h.i + clean.length]);
        const before = clauseAround(s.text, h.i, h.i + clean.length).before;
        if (OWN_SITE_BEFORE.test(before) && !/\b(?:as a reference|similar to|inspired by|like)\b/i.test(before)) {
          add({ category: 'Design', key: 'refunclear:' + clean.toLowerCase(), field: 'Reference link', value: '"' + clean + '" may be your current site', label: 'Unclear', priority: 36, start: s.start + h.i, end: s.start + h.i + clean.length, quote: clean, question: 'Is this your current site or a reference?' });
        } else {
          add({ category: 'Design', key: 'ref:' + clean.toLowerCase(), field: 'Reference link', value: 'Link mentioned', priority: 36, start: s.start + h.i, end: s.start + h.i + clean.length, quote: clean });
        }
      }
      for (const h of all(REF_PHRASE, s.text)) {
        const clean = h.t.replace(/[.,;!?)]+$/, '');
        if (!clean || !free(h.i, clean.length)) continue;
        taken.push([h.i, h.i + clean.length]);
        refSpans.push([h.i, h.i + clean.length]);
        add({ category: 'Design', key: 'refphrase:' + clean.toLowerCase(), field: 'Reference example', value: '"' + clean + '" needs a link and clear scope', label: 'Unclear', priority: 36, start: s.start + h.i, end: s.start + h.i + clean.length, quote: clean, question: 'For "' + clean + '", can you share the exact link and tell us which parts to follow (layout, colours, features, or tone)?' });
      }
      for (const h of merge(all(REF_LIKE_NAME, s.text).filter((x) => !LIST_BEFORE_LIKE.test(s.text.slice(0, x.i))), all(ure(REF_HI), s.text))) {
        const clean = h.t.replace(/[.,;!?)]+$/, '');
        if (!clean || !free(h.i, clean.length)) continue;
        taken.push([h.i, h.i + clean.length]);
        refSpans.push([h.i, h.i + clean.length]);
        add({ category: 'Design', key: 'refphrase:' + clean.toLowerCase(), field: 'Reference example', value: '"' + clean + '" needs a link and clear scope', label: 'Unclear', priority: 36, start: s.start + h.i, end: s.start + h.i + clean.length, quote: clean, question: 'For "' + clean + '", can you share the exact link and tell us which parts to follow (layout, colours, features, or tone)?' });
      }
      for (const list of [[DELIVERABLES, 'Deliverable', 10], [FEATURES, 'Feature', 15], [PLATFORMS, 'Platform', 26]]) {
        for (const [name, pat, hi] of list[0]) {
          const hits = merge(all(re(pat), s.text), hi ? all(ure(hi), s.text) : []).filter((h) => (list[1] === 'Platform' ? !inRef(h.i, h.t.length) : free(h.i, h.t.length)) && !absent(s.text, h.i, h.i + h.t.length) && !(name === 'Logo' && respSpans.some(([a, b]) => h.i < b && h.i + h.t.length > a)));
          if (!hits.length) continue;
          const h = hits[0];
          if (list[1] === 'Deliverable') taken.push([h.i, h.i + h.t.length]);
          item(list[1], name, name, h, list[2]);
        }
      }
      for (const h of merge(all(PAGECOUNT, s.text), all(ure(PAGECOUNT_HI), s.text))) {
        const p = polarity(s.text, h.i, h.i + h.t.length);
        const pageRange = PAGECOUNT_RANGE.test(folded(s.text)) || /\b(?:around|about|roughly|or so|\d\s?(?:-|to|se)\s?\d)\b/i.test(folded(s.text));
        add(Object.assign({ category: 'Pages', key: 'pagecount', field: 'Number of pages', value: h.t.replace('-', ' '), priority: 12 }, at(h),
          p === 'plain' && !pageRange ? {} : { label: 'Unclear', question: 'How many pages exactly? You wrote "' + s.text + '"' }));
      }
      for (const h of merge(all(NAMEDPAGE, s.text), all(ure(NAMEDPAGE_HI), s.text))) item('Pages', 'page:' + h.t.toLowerCase().replace(/ pages?$/, ''), h.t.replace(/^./, (x) => x.toUpperCase()), h, 13);
      for (const h of merge(all(EXACT_DATE, s.text), all(ure(EXACT_DATE_HI), s.text))) {
        taken.push([h.i, h.i + h.t.length]);
        const p = polarity(s.text, h.i, h.i + h.t.length);
        const hasYear = /\d{4}|\/\d{2}$/.test(folded(h.t));
        add(Object.assign({ category: 'Date', key: 'date', field: 'Date', value: h.t + (hasYear ? '' : ' (year not stated)'), priority: 20 }, at(h),
          p === 'plain' ? {} : { label: 'Unclear', question: 'Is "' + h.t + '" a firm date? You wrote "' + s.text + '"' }));
      }
      for (const h of merge(all(LOOSE_DATE, s.text), all(ure(LOOSE_HI), s.text))) {
        if (!free(h.i, h.t.length)) continue;
        taken.push([h.i, h.i + h.t.length]);
        add(Object.assign({ category: 'Date', key: 'looseDate', field: 'Relative date', value: h.t, label: 'Unclear', priority: 20, question: 'What exact calendar date do you mean by "' + h.t + '"?' }, at(h)));
      }
      for (const h of merge(all(MONEY, s.text), all(ure(MONEY_HI), s.text), spokenHits(s.text))) {
        if (!HAS_CURRENCY.test(h.t) && ure(COUNT_AFTER, 'iu').test(folded(s.text.slice(h.i + h.t.length)))) continue;
        /* "20k tak" is a ceiling and "15-20 hazaar" a range, so neither is a firm budget. The cap word must touch the amount:
           in "kal tak 20000" the "tak" belongs to the date. */
        const soft = /\b(?:around|about|roughly|approx\w*|under|up to|max\w*|between|thinking|stretch)\b|\d\s?(?:k|hazaar|hazar|hajar|thousand|lakhs?|lacs?)?\s?(?:-|–|to|se|ते|அல்லது)\s?(?:₹|\$|rs\.?)?\s?\d/i.test(folded(s.text))
          || ure('^(?:between|lagbhag|karib|qareeb|takriban|लगभग|करीब|अंदाजे|जवळपास|சுமார்)', 'iu').test(folded(h.t))
          || ure(CAP_AFTER, 'iu').test(folded(s.text.slice(h.i + h.t.length))) || ure(OVER_AFTER, 'iu').test(folded(s.text.slice(h.i + h.t.length))) || ure(OVER_BEFORE, 'iu').test(folded(s.text.slice(0, h.i))) || ure(OVER_BEFORE, 'iu').test(folded(h.t).replace(/[\d].*$/, '')) || ure(CAP_BEFORE, 'iu').test(folded(s.text.slice(0, h.i))) || ure(CAP_WORD, 'iu').test(folded(h.t)) || typeof amount(h.t) === 'string';
        const firm = polarity(s.text, h.i, h.i + h.t.length) === 'plain' && !soft;
        add(Object.assign({ category: 'Budget', key: 'budget', field: 'Budget', value: h.t, priority: 22 }, at(h),
          firm ? {} : { label: 'Unclear', question: 'What is the firm budget? You wrote "' + s.text + '"' }));
      }
      const vagueClaim = (pat, topic, field, readings, h) => {
        const lead = topic === 'vision' ? 'You mentioned "' + h.t + '" — could you share what you picture: ' : 'When you say "' + h.t + '", do you mean: ';
        add(Object.assign({ category: 'Vague wording', key: 'vague:' + pat, topic, why: WHY[topic], field, value: '"' + h.t + '" can be read in more than one way', label: 'Unclear', readings, priority: { deadline: 18, scope: 25, budget: 24, quality: 42, style: 35, vision: 34, defer: 33 }[topic], question: topic === 'deadline' ? 'You wrote "' + h.t + '". What exact calendar date must this be live?' : lead + readings.map((r, i) => '(' + 'abc'[i] + ') ' + r).join(', ') + '?' }, at(h)));
      };
      /* Hinglish and Hindi vague wording first; an English word inside the same words ("simple" in "simple sa") is then not flagged twice. */
      const hiSpans = [];
      for (const pat of Object.keys(VAGUE_HI)) {
        for (const h of all(ure(pat), s.text)) {
          if (inRef(h.i, h.t.length)) continue;
          hiSpans.push([h.i, h.i + h.t.length]);
          const [topic, field, readings] = VAGUE_HI[pat];
          vagueClaim(pat, topic, field, readings, h);
        }
      }
      for (const pat of Object.keys(VAGUE)) {
        const h = all(re(pat), s.text)[0] || (pat.startsWith('etc') ? all(/\betc\b\.?/gi, s.text)[0] : null);
        if (!h) continue;
        const [topic, field, readings] = VAGUE[pat];
        if ((topic === 'vision' && !free(h.i, h.t.length)) || inRef(h.i, h.t.length) || hiSpans.some(([a, b]) => h.i < b && h.i + h.t.length > a)) continue;
        vagueClaim(pat, topic, field, readings, h);
      }
      /* "Blog chahiye. Iski zaroorat nahi." The pronoun points back at the last item named, so that item becomes Not wanted.
         The quote is stretched to cover the pronoun clause, so the evidence for the exclusion is inside the quote. */
      for (const h of all(ure(ANAPH_NEG), s.text)) {
        const upto = s.start + h.i;
        const t = claims.slice().reverse().find((c) => c.source === src && c.origin === 'tool' && (c.category === 'Deliverable' || c.category === 'Feature') && c.end <= upto && c.start >= prevStart
          && ((c.label === 'Confirmed' && !c.excluded) || (c.label === 'Unclear' && /\(not decided\)$/.test(c.value))));
        if (!t) continue;
        const end = s.start + h.i + h.t.length;
        Object.assign(t, { value: 'Not wanted: ' + t.field, label: 'Confirmed', excluded: true, question: '', end, quote: text.slice(t.start, end) });
      }
    }
    return claims;
  }

  function missing(claims) {
    const has = (f) => claims.some(f);
    const cat = (c) => has((x) => x.category === c);
    const vague = (t) => has((x) => x.topic === t);
    const out = [];
    const need = (cond, key, category, field, priority, question) => { if (cond) out.push({ category, key, field, value: 'To be confirmed', label: 'Missing', source: null, start: -1, end: -1, quote: '', origin: 'tool', readings: [], priority, question }); };
    need(!cat('Deliverable'), 'm:deliverable', 'Deliverable', 'Main deliverable', 1, 'What exactly should we build (for example a website, an app or a logo)?');
    need(!cat('Pages'), 'pagecount', 'Pages', 'Pages', 12, 'Which pages do you need, and how many?');
    need(!cat('Feature'), 'm:features', 'Feature', 'Main functions', 14, 'What must visitors be able to do on it?');
    need(has((x) => ['Order form', 'Booking', 'Shopping cart', 'Online store'].includes(x.key) && !x.excluded) && !has((x) => x.key === 'Online payment'), 'm:payment', 'Feature', 'Payment handling', 16, 'Should customers pay online, or only send a request?');
    need(has((x) => x.key === 'App' && !x.excluded) && !has((x) => ['Mobile app', 'Web app'].includes(x.key) || x.category === 'Platform'), 'm:apptype', 'Deliverable', 'App type', 15, 'Should the app run on Android, on iPhone, in a web browser, or on more than one of these?');
    need(!has((x) => x.category === 'Responsibility' && /text|content|copy|writ|matter|टेक्स्ट|कंटेंट|लिख/i.test(x.quote)), 'm:text', 'Content', 'Who writes the text', 28, 'Who will write the text for each page?');
    need(!has((x) => x.category === 'Responsibility' && /photo|image|picture|video|content|logo|फोटो|इमेज|तस्वीर|वीडियो|कंटेंट|लोगो/i.test(x.quote)), 'm:images', 'Content', 'Who provides images', 32, 'Who will provide the photos, logo and other images?');
    need(!cat('Date') && !vague('deadline'), 'date', 'Date', 'Deadline', 19, 'What date must this be finished?');
    need(!cat('Budget') && !vague('budget'), 'budget', 'Budget', 'Budget', 23, 'What is your budget?');
    need(!has((x) => x.category === 'Revisions' || /revision|round/i.test(x.quote)), 'm:revisions', 'Revisions', 'Revisions', 48, 'How many rounds of changes should be included?');
    need(!has((x) => x.category === 'Hosting and domain' || /hosting|domain|होस्टिंग|डोमेन/i.test(x.quote)), 'm:hosting', 'Hosting and domain', 'Hosting and domain', 44, 'Do you already have a domain and hosting, and who will pay for them?');
    need(!cat('Definition of done'), 'done', 'Definition of done', 'Definition of done', 30, 'How will we both know the work is finished?');
    need(!cat('Approval'), 'approver', 'Approval', 'Approver', 46, 'Who gives final approval?');
    need(!vague('style') && !has((x) => x.category === 'Deliverable' && x.key === 'Logo') && !has((x) => x.key.startsWith('ref:')), 'm:style', 'Design', 'Visual style', 38, 'What visual style do you want? An example link would help.');
    need(has((x) => x.key.startsWith('ref:')) && !has((x) => /\b(?:layout|colou?rs?|features?|tone)\b/i.test(x.quote || '')), 'm:refparts', 'Design', 'Reference scope', 37, 'What should we follow from that reference (layout, colours, features, or tone)?');
    return out;
  }

  /* Evidence Lock: a Confirmed claim must point at the exact words in its source. */
  function verify(claim, sources) {
    const s = claim.source === null ? undefined : sources[claim.source];
    if (typeof s !== 'string' || !claim.quote || !Number.isInteger(claim.start) || !Number.isInteger(claim.end) || claim.start < 0 || claim.end <= claim.start || claim.end > s.length) return false;
    if (s.slice(claim.start, claim.end) !== claim.quote) return false;
    /* UTF-16 offsets must never land inside an emoji or other surrogate pair, or the highlight would show half a character. */
    const hi = (c) => c >= 0xD800 && c <= 0xDBFF, lo = (c) => c >= 0xDC00 && c <= 0xDFFF;
    if (lo(s.charCodeAt(claim.start)) && hi(s.charCodeAt(claim.start - 1))) return false;
    if (hi(s.charCodeAt(claim.end - 1)) && lo(s.charCodeAt(claim.end))) return false;
    return true;
  }
  function lock(claims, sources) {
    for (const c of claims) if (c.label === 'Confirmed' && (c.origin === 'tool' || c.origin === 'ai') && !verify(c, sources)) { c.label = 'Unclear'; c.question = c.question || 'Please confirm: ' + c.field; }
    return claims;
  }

  const SINGLE = ['date', 'budget', 'pagecount', 'approver', 'm:revisions'];
  const norm = (v) => folded(String(v)).toLowerCase().replace(/\(.*?\)|[,\s]|(?:st|nd|rd|th)\b/g, '');
  const conflictKey = (c) => {
    if (c.key === 'm:revisions') { const n = countOf(c.value); if (n !== null) return 'n:' + n; }
    /* "5 pages", "five pages" and "paanch pages" are one count. A value with two numbers ("twenty five") is left as written. */
    if (c.key === 'pagecount' && numbersIn(c.value) === 1) return 'n:' + countOf(c.value);
    if (c.key === 'budget' && amount(c.value) !== null) return 'a:' + amount(c.value);
    return SINGLE.includes(c.key) ? norm(c.value) : String(!!c.excluded);
  };
  /* Two different confirmed statements about the same thing are a conflict the user must resolve. */
  function conflicts(claims) {
    const groups = {};
    for (const c of claims) {
      if (c.label === 'Missing' || c.dropped) continue;
      if (!(SINGLE.includes(c.key) || c.category === 'Feature' || c.category === 'Deliverable')) continue;
      if (c.label !== 'Confirmed' && !c.conflict) continue;
      (groups[c.key] = groups[c.key] || []).push(c);
    }
    for (const list of Object.values(groups)) {
      const distinct = new Set(list.map(conflictKey));
      if (distinct.size < 2) continue;
      const q = 'You gave different answers about ' + list[0].field.toLowerCase() + ': ' + list.map((c) => '"' + c.quote + '"').join(' and ') + '. Which is correct?';
      for (const c of list) { c.label = 'Unclear'; c.conflict = list[0].key; c.question = q; c.priority = 2; }
    }
    return claims;
  }

  function dedupe(claims) {
    const seen = new Set();
    return claims.filter((c) => { const k = c.key + '|' + c.label + '|' + c.value.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  let counter = 0;
  const number = (list) => { for (const c of list) if (!c.id) c.id = 'c' + Date.now().toString(36) + '-' + (++counter); return list; };

  /* Speaker-aware WhatsApp / chat thread parser: preserves exact UTF-16 offsets into original text. */
  const NON_SPEAKER = /^(?:budget|cost|price|timeline|deadline|date|pages?|features?|deliverables?|scope|note|name|changes?|revisions?|hosting|domain|approval|approved|agreed cost|agreed timeline|replaces seal|seal|sha-256|project brief|original request|client reply(?:\s+\d+)?|status|summary|http|https)$/i;
  const SELF_SPEAKER = /^(?:me|you|freelancer|self|developer|designer|agency|team|us|our team|my self|myself|main|hum|मैं|हम)$/i;
  /* A WhatsApp timestamp header: Android "d/m/y, h:mm pm - ", iOS "[d/m/y, h:mm:ss PM] " or a copied "[h:mm pm, d/m/y] ", with an
     optional left-to-right mark in front. */
  /* The day may be numeric or name the month ("12 Dec 2026", "Dec 12, 2026"). Only the header pattern uses this, and only at the start of a line. */
  const DAY = '(?:\\d{1,4}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{1,2}[ -]' + MONTH + '\\.?,?[ -]\\d{2,4}|' + MONTH + '\\.? \\d{1,2},? \\d{4})', CLOCK = '\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?[ap]\\.?\\s?m\\.?)?';
  const STAMP = '[\\u200e\\u200f\\ufeff]*(?:\\[(?:' + DAY + ',?\\s+' + CLOCK + '|' + CLOCK + ',\\s*' + DAY + ')\\]\\s*|' + DAY + ',?\\s+' + CLOCK + '\\s+[-\\u2013]\\s+)';
  const STAMP_AT = new RegExp('^' + STAMP, 'i'), TS_CHAT = new RegExp('^(' + STAMP + ')([^:\\n]{1,40}):\\s*', 'i');
  /* What WhatsApp itself writes after a timestamp: nobody said it, so the whole line is ignored. */
  const SYSTEM_LINE = /^[\u200e\u200f]*(?:messages and calls are end-to-end encrypted|[^:]*\b(?:created (?:this )?group|changed (?:the|this) (?:subject|group)|security code changed|joined using)\b)/i;
  const isSystem = (line) => { const m = STAMP_AT.exec(line); return !!m && SYSTEM_LINE.test(line.slice(m[0].length)); };
  /* The same text with every chat header turned into spaces, so a timestamp or a sender's phone number is never read as a date or a
     number. The length and every offset are unchanged, which is what keeps quotes verifiable against the original. */
  /* The client's ECDSA signature lines (CLIENT-TS, CLIENT-DIGEST, CLIENT-SIG, KEY-FP) are random characters, not a request: blanked, same length, so offsets stay exact. */
  const CLIENT_SIG_LINE = /^\s*(?:CLIENT-(?:TS|DIGEST|SIG)|KEY-FP):/i;
  function maskHeaders(text) {
    const lines = String(text == null ? '' : text).split('\n');
    const heads = lines.map((l) => (isSystem(l) ? null : TS_CHAT.exec(l)));
    const senders = heads.filter(Boolean).length;
    return lines.map((raw, i) => {
      const line = raw.replace(/\r$/, ''), end = raw.slice(line.length), stamp = STAMP_AT.exec(line), head = heads[i];
      let n = 0;
      if (isSystem(line) || CLIENT_SIG_LINE.test(line)) n = line.length;
      /* A lone "date, time - Deadline: ..." is something a person typed, not a chat header. */
      else if (head) n = senders === 1 && NON_SPEAKER.test(head[2].trim()) ? 0 : head[0].length;
      else if (stamp && senders) n = stamp[0].length;
      return ' '.repeat(n) + line.slice(n) + end;
    }).join('\n');
  }
  const PLAIN_CHAT = /^([^\s:\n][^:\n]{0,30}):\s+(?=\S)/;
  function parseThread(text) {
    const raw = String(text == null ? '' : text);
    const lines = raw.split('\n');
    let offset = 0;
    const rawTurns = [];
    for (const rawLine of lines) {
      const lineLen = rawLine.length;
      const line = rawLine.replace(/\r$/, '');
      const ts = isSystem(line) ? null : TS_CHAT.exec(line);
      const pl = !ts ? PLAIN_CHAT.exec(line) : null;
      if (ts) {
        const speaker = ts[2].trim(), bodyStart = offset + ts[0].length, lineEnd = offset + line.length;
        rawTurns.push({ speaker, start: bodyStart, end: lineEnd, timestamped: true });
      } else if (pl && !NON_SPEAKER.test(pl[1].trim()) && pl[1].trim().split(/\s+/).length <= 4) {
        const speaker = pl[1].trim(), bodyStart = offset + pl[0].length, lineEnd = offset + line.length;
        rawTurns.push({ speaker, start: bodyStart, end: lineEnd, timestamped: false });
      } else if (rawTurns.length) {
        const cur = rawTurns[rawTurns.length - 1];
        if (!/^Messages and calls are end-to-end encrypted/i.test(line)) cur.end = offset + line.length;
      }
      offset += lineLen + 1;
    }
    const speakers = [...new Set(rawTurns.map((t) => t.speaker))];
    const hasTs = rawTurns.filter((t) => t.timestamped).length >= 2;
    const hasPlainChat = rawTurns.length >= 2 && speakers.length >= 2 && rawTurns.every((t) => t.speaker.length <= 28);
    if (!hasTs && !hasPlainChat) return { isThread: false, speakers: [], turns: [] };
    const turns = rawTurns.map((t) => ({ speaker: t.speaker, start: t.start, end: t.end, text: raw.slice(t.start, t.end) })).filter((t) => t.text.trim());
    const turnSpeakers = [...new Set(turns.map((t) => t.speaker))];
    return { isThread: turns.length >= 2 || hasTs, speakers: turnSpeakers, turns };
  }
  const CLIENT_SPEAKER = /^(?:the\s+)?(?:client|customer)(?:\s*\d+|\s*\([^)]*\))?$/i;
  /* "Requirement:" or "Website:" at the start of a line looks like a sender to the parser but is a form field, not a person. */
  const FIELD_LABEL = /^(?:project|project name|requirements?|details|description|website|company|business|work|task|goal|phone|mobile|email|address|location|colou?rs?|platform|payment|design|content|features? needed)$/i;
  /* A sender literally named Client or Customer settles the others: in that chat every other named sender is you. */
  function defaultRoles(speakers) {
    const roles = {}, named = speakers.some((s) => CLIENT_SPEAKER.test(s));
    for (const s of speakers) roles[s] = SELF_SPEAKER.test(s) || (named && !CLIENT_SPEAKER.test(s) && !FIELD_LABEL.test(s)) ? 'self' : 'client';
    return roles;
  }
  /* Senders of a chat with two or more people and nobody marked as you; [] when there is nothing to resolve. */
  function unmarkedSpeakers(text, saved) {
    const parsed = parseThread(text);
    if (!parsed.isThread) return [];
    const people = parsed.speakers.filter((s) => !FIELD_LABEL.test(s));
    if (people.length < 2) return [];
    const roles = Object.assign(defaultRoles(parsed.speakers), saved || {});
    return parsed.speakers.some((s) => roles[s] === 'self') ? [] : people;
  }
  /* The same check over the request and every later message in a review. */
  function unresolvedSpeakers(state) {
    const saved = state && state.thread && state.thread.roles;
    return [...new Set(((state && state.sources) || []).flatMap((t) => unmarkedSpeakers(t, saved)))];
  }
  /* True when the request is a chat and every sender in the review is marked as you, so no words can be the client's. A plain
     (non-chat) request is the client's own text, so your own pasted follow-ups do not count against it. */
  function noClient(state) {
    const sources = (state && state.sources) || [];
    if (!sources.length || !parseThread(sources[0]).isThread) return false;
    const speakers = [...new Set(sources.flatMap((t) => { const p = parseThread(t); return p.isThread ? p.speakers : []; }))];
    const roles = Object.assign(defaultRoles(speakers), (state.thread && state.thread.roles) || {});
    return speakers.length > 0 && speakers.every((s) => roles[s] === 'self');
  }
  const NO_CLIENT_WARNING = 'Nobody in this chat is marked as Client \u2014 mark the client\'s name so their words can be confirmed.';
  const SPEAKER_WARNING = 'Multiple speakers detected \u2014 mark who is You vs Client before quoting';


  /* Thread-Aware Speaker Lock for later messages (Reply Loop and Scope Change Guard). A pasted chat is read turn by turn, and
     anything found only in a "Me:" (or other self) turn stays origin 'self', label 'Unclear'. Text with no self speaker is read
     as a plain message; if it has several senders, unmarkedSpeakers() raises the warning until one is marked as you. */
  function threadExtract(text, src, state) {
    const parsed = parseThread(text), masked = maskHeaders(text);
    if (!parsed.isThread) return extract(masked, src);
    const roles = Object.assign(defaultRoles(parsed.speakers), (state && state.thread && state.thread.roles) || {});
    const hasSelf = parsed.turns.some((t) => (roles[t.speaker] || 'client') === 'self');
    if (!hasSelf) return extract(masked, src);
    const found = [];
    for (const turn of parsed.turns) {
      const role = roles[turn.speaker] || 'client';
      for (const c of extract(masked.slice(turn.start, turn.end), src)) {
        c.start += turn.start; c.end += turn.start;
        c.speaker = turn.speaker; c.speakerRole = role;
        if (role === 'self') {
          c.origin = 'self'; c.selfProposed = true; c.label = 'Unclear'; c.excluded = false;
          c.priority = Math.min(c.priority || 30, 15);
          c.question = 'We suggested "' + c.quote + '" in chat — do you want to include ' + c.field.toLowerCase() + '?';
        }
        found.push(c);
      }
    }
    /* A self proposal is dropped only when a later client turn confirmed the same point in the client's own words. */
    return found.filter((c) => !c.selfProposed || !found.some((o) => o.speakerRole === 'client' && o.label === 'Confirmed' && o.key === c.key && o.start > c.start));
  }

  function analyze(request, opts) {
    const st = review(request, opts);
    record(st, 'request', new Map(), { source: 0 });
    return st;
  }
  function review(request, opts) {
    const text = clip(request);
    const parsed = parseThread(text);
    const roles = parsed.isThread ? Object.assign(defaultRoles(parsed.speakers), (opts && opts.roles) || {}) : null;
    /* Any sender marked as you means the chat is read turn by turn, even when no sender is left as the client. */
    const hasSelf = parsed.isThread && parsed.speakers.some((s) => roles[s] === 'self');
    const masked = maskHeaders(text);
    if (!hasSelf) {
      const found = dedupe(extract(masked, 0));
      const claims = number(conflicts(lock(found, [text])).concat(missing(found)));
      const st = { sources: [text], claims, sent: null };
      if (parsed.isThread) st.thread = { isThread: true, speakers: parsed.speakers, roles };
      return st;
    }
    const extracted = [];
    const ACK = /^(?:yes|yeah|yep|ok|okay|sure|haan|haa|han|theek hai|thik hai|chalega|sounds good|agreed|हाँ|ठीक है|जी)\b[.!]?$/i;
    for (let idx = 0; idx < parsed.turns.length; idx++) {
      const turn = parsed.turns[idx], role = roles[turn.speaker] || 'client';
      const turnClaims = extract(masked.slice(turn.start, turn.end), 0);
      for (const c of turnClaims) {
        c.start += turn.start; c.end += turn.start;
        c.speaker = turn.speaker; c.speakerRole = role;
        if (role === 'self') {
          c.origin = 'self'; c.selfProposed = true; c.label = 'Unclear'; c.excluded = false;
          c.priority = Math.min(c.priority || 30, 15);
          c.question = 'We suggested "' + c.quote + '" in chat — do you want to include ' + c.field.toLowerCase() + '?';
          const next = parsed.turns.slice(idx + 1).find((t) => (roles[t.speaker] || 'client') === 'client');
          if (next && ACK.test(next.text.trim())) c.note = 'Client replied "' + next.text.trim() + '" right after, without naming ' + c.field.toLowerCase() + '. Double-check before locking scope.';
        }
        extracted.push(c);
      }
    }
    /* Drop self-proposed prompts only when a later client turn extracted & confirmed the same point from client words. */
    const filtered = extracted.filter((c) => !c.selfProposed || !extracted.some((o) => o.speakerRole === 'client' && o.label === 'Confirmed' && o.key === c.key && o.start > c.start));
    const found = dedupe(filtered);
    const claims = number(conflicts(lock(found, [text])).concat(missing(found)));
    return { sources: [text], claims, sent: null, thread: { isThread: true, speakers: parsed.speakers, roles } };
  }

  function questions(state) {
    const seen = new Set();
    return state.claims.filter((c) => !c.dropped && c.label !== 'Confirmed' && c.question)
      .sort((a, b) => a.priority - b.priority)
      .filter((c) => !seen.has(c.question) && seen.add(c.question));
  }

  /* ---- Reply Loop answer checks ---- */
  const plainAnswer = (v) => folded(String(v)).toLowerCase().replace(/colou?r/g, 'colour').replace(/[.!\s]+$/, '').trim();
  const stripFiller = (v) => v.replace(/^(?:(?:(?:i|we) (?:want|like|prefer)|go with|option|please|just|only|mostly|very|more|a lot of|lots of|plenty of|a|an|the)\s+)+/, '').replace(/(?:\s+(?:please|style|look|design))+$/, '').replace(/\bwhite space\b/, 'empty space').trim();
  /* True when the words are BriefReady's own wording for this vague point: a reading (or its client hint), part of one, or several
     joined ("clean and minimal with lots of empty space"). Words from outside that wording make it false. */
  function ownWording(text, claim) {
    const t = plainAnswer(text).replace(/^(?:option\s+)?(?:\([a-c]\)|[a-c][).:])\s*(?=\S)/, '');
    const readings = claim.readings || [];
    if (!t || !readings.length) return false;
    if (readings.some((r) => [r].concat(HINT_READINGS[r] || []).some((x) => plainAnswer(x) === t))) return true;
    /* "clean" offers its own readings too, so "clean and minimal" may be narrowed with them. Same topic only. */
    const all_ = readings.slice();
    for (const p of Object.keys(VAGUE)) if (VAGUE[p][0] === claim.topic && p !== 'similar' && readings.some((r) => all(re(p), r).length)) all_.push(...VAGUE[p][2]);
    const parts = new Set(all_.flatMap((r) => [r, ...r.split(/\s+(?:and|or|but)\s+|,\s*/)]).map((r) => stripFiller(plainAnswer(r))));
    if (parts.has(stripFiller(t))) return true;
    const said = t.split(/\s*(?:,|\+|&|;|\band\b|\bwith\b|\bbut\b|\bplus\b)\s*/).map(stripFiller).filter(Boolean);
    return said.length > 0 && said.every((x) => parts.has(x));
  }
  /* Questions that ask who, what or how. A bare yes, no or ok does not answer them. */
  const OPEN_ASK = {
    'm:text': 'say who writes the text', 'm:images': 'say who provides the photos, logo and images', approver: 'name who gives final approval',
    done: 'say how you will both know the work is finished', 'm:hosting': 'say who has or pays for the domain and hosting', 'm:revisions': 'give a number of rounds of changes'
  };
  const BARE = new Set('yes yeah yep yup no nope ok okay k sure fine done haan haa han hanji ha ji nahi nahin nhi please sir thanks theek thik hai हाँ हां जी नहीं नही ठीक है'.split(' ').map((w) => folded(w)));
  const tokens = (v) => folded(String(v)).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const isBare = (quote) => tokens(quote).every((w) => BARE.has(w)); /* also true for an emoji on its own */
  function isCount(quote) {
    /* "do" is also Hindi for two; it counts only on its own or before a counting word. */
    const t = tokens(quote).join(' ').replace(/\bdo (?!(?:baar|bar|rounds?|times|changes?|edits?|revisions?)\b)/g, '');
    return countOf(t) !== null || /\d|\b(?:unlimited|infinite|zero|once|twice|thrice|couple|eleven|twelve)\b|^(?:no|none|nahi|koi nahi)$|\b(?:no|none) (?:more )?(?:limit|revisions?|changes?|rounds?|edits?)\b/.test(t);
  }
  const HOSTING_ANSWER = /(?:^| )(?:owner|client|me|my|mine|i|we|us|our|you|your|freelancer|developer|agency|team|company|already|have|has|got|need|buy|bought|pay|pays|paid|purchased?|arranged?|handled?|manages?|managed|take care|domain|hosting|server|godaddy|hostinger|bluehost|namecheap|aws|vercel|netlify|cloudflare|wix|shopify|wordpress|squarespace|hum|ham|hamara|humara|hamare|humare|mera|mere|meri|aap|tum|paas|sambhal\S*|lenge|lega|legi|denge|dega|हम|हमारा|हमारे|मेरा|मेरे|आप|तुम|पास)(?= |$)/;
  const isHosting = (quote, inner) => inner.some((c) => c.key === 'm:hosting' || c.category === 'Responsibility') || /\w\.(?:com|in|org|net|co)\b/i.test(quote) || HOSTING_ANSWER.test(tokens(quote).join(' '));
  /* In a who/how answer, a feature is only new scope when the client asks for it: "discord or whatsapp" names a channel. */
  const ASKS_FOR = /\b(?:add|also|need|want|include|plus|remove|without|no|not|don'?t)\b|chahiye|चाहिए|जोड़/i;
  /* Why this answer cannot settle the question; '' when it can. */
  function nonAnswer(target, quote, inner) {
    const what = OPEN_ASK[target.key] || (target.category === 'Vague wording' ? 'say which meaning you want' : '');
    const letter = /^\(?([a-f])\)?[.)]?$/i.exec(quote);
    if (letter && !(target.readings || [])[letter[1].toLowerCase().charCodeAt(0) - 97]) return 'does not match a choice for this question';
    if (what && isBare(quote) && !(target.key === 'm:revisions' && isCount(quote))) return 'does not ' + what;
    if (target.key === 'm:revisions' && !isCount(quote)) return 'does not ' + what;
    if (target.key === 'm:hosting' && !isHosting(quote, inner)) return 'does not ' + what;
    return '';
  }
  /* What Apply reply could not use, in plain words; '' when every line was used. */
  function replyNote(unnumbered, letters, stale, open) {
    const n = (k, one, many) => k + ' ' + (k === 1 ? one : many);
    const out = [];
    if (unnumbered) out.push('Note: ' + n(unnumbered, 'line', 'lines') + ' had no question number (1., 2., ...), so BriefReady could not match ' + (unnumbered === 1 ? 'it to a specific question' : 'them to specific questions') + '. Use the question numbers now shown in Step 3, or use Copy client link.');
    if (letters) out.push('A letter on its own, such as "a)", does not say which question it answers. For a question that offers (a), (b), (c), put its number first, for example "2. a".');
    if (stale) out.push('Note: ' + n(stale, 'line', 'lines') + ' used a number that matches no open question, so nothing was applied from ' + (stale === 1 ? 'it' : 'them') + '.');
    if (open) out.push('Note: ' + n(open, 'answer', 'answers') + ' did not settle the question. See the note under each open point.');
    return out.join(' ');
  }

  /* A line that starts with a question number. The space after the number is optional. "1.5 lakh" is not answer 1, but "2.20 November"
     is answer 2. Devanagari digits read like Western ones (same length, so offsets hold). */
  const NUMBERED = new RegExp('^(\\s*(?:q\\s*)?(\\d{1,2})\\s*[.):\\-](?:\\s+|(?=[^\\d\\s])|(?=\\d{1,2}(?:st|nd|rd|th)?\\s*' + MONTH + '\\b)|(?=\\d+(?![\\d.]|\\s*(?:lakhs?|k|crores?|%|rupees|dollars)\\b))))(.*\\S)\\s*$', 'i');
  const numberedLine = (line) => NUMBERED.exec(line.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)));
  const COURTESY = /^(?:(?:hi|hello|hey|thanks|thank you|regards|good (?:morning|afternoon|evening))[\s!.,]*)+$|^(?:(?:looks good|ok|okay|yes)[,.!]?\s*)?(?:i )?approved?\b/i;

  /* Short answers pasted one per line with no question numbers. Returns { lines, text } when there are 2 to `max` such lines (max is the
     number of questions Step 3 lists), else null. `text` is the same message with 1., 2., ... added in order. Nothing is applied here:
     the pairing is a proposal the user has to check. Chat threads, approval forms and anything already numbered are left alone. */
  function bareAnswers(reply, max) {
    const text = String(reply == null ? '' : reply).trim();
    if (parseThread(text).isThread || /^\s*(?:CHANGE )?APPROVAL:/im.test(text)) return null;
    const lines = [];
    let numbered = false;
    const out = text.split(/\r?\n/).map((raw) => {
      const line = raw.trim();
      if (!line || COURTESY.test(line)) return raw;
      /* "2-3 weeks" is a range, not answer 2. */
      if (numberedLine(line) && !/^\d{1,2}\s*-\s*\d/.test(line)) numbered = true;
      const answer = line.replace(/^[-*•–]\s+/, '');
      lines.push(answer);
      return lines.length + '. ' + answer;
    });
    return !numbered && lines.length >= 2 && lines.length <= max ? { lines, text: out.join('\n') } : null;
  }

  /* Reply Loop: numbered lines answer the numbered questions; other lines are read like a request. */
  function applyReply(state, reply, opts) {
    const before = snapshot(state);
    const text = clip(reply);
    const src = state.sources.length;
    const asked = state.sent || questions(state).map((c) => c.id);
    state.sources.push(text);
    const fresh = [];
    const lineRx = /[^\n]+/g; let m; const answered = [], stale = new Set(); let stillOpen = 0;
    while ((m = lineRx.exec(text))) {
      const n = numberedLine(m[0]);
      if (!n || STAMP_AT.test(m[0])) continue;
      const target = state.claims.find((c) => c.id === asked[Number(n[2]) - 1]);
      if (!target || target.dropped) { stale.add(m.index); continue; }
      const start = m.index + n[1].length, end = start + n[3].length, quote = text.slice(start, end);
      answered.push([m.index, m.index + m[0].length]);
      const plain = (v) => v.toLowerCase().replace(/[.!]+$/, '').trim();
      const stays = (why) => { target.note = why; stillOpen++; };
      const offered = target.topic !== 'deadline' && (target.readings.some((r) => plain(r) === plain(quote)) || ownWording(quote, target));
      const inner = offered ? [] : extract(quote, src);
      const weak = hedgy(quote) || WEAK_HI.test(folded(quote)) || /\?\s*$|\b(?:don'?t know|no idea|will (?:tell|confirm|let you know)|tbd|to be (?:decided|confirmed))\b/i.test(folded(quote)) || inner.some((c) => c.category === 'Vague wording' || c.key === 'looseDate');
      const loose = inner.find((c) => c.key === 'looseDate');
      if (loose && target.topic === 'deadline' && !hedgy(quote)) { target.dropped = true; fresh.push(Object.assign(loose, { start: loose.start + start, end: loose.end + start })); continue; }
      if (weak) { stays('Client replied "' + quote + '" but this is still open.'); continue; }
      const why = nonAnswer(target, quote, inner);
      if (why) { stays('Reply "' + quote + '" ' + why + ', so this is still open.'); continue; }
      /* A date, budget or page question is only settled by an answer of that kind. */
      const kind = target.topic === 'deadline' ? 'date' : target.topic === 'budget' ? 'budget' : target.key;
      const isDate = inner.some((c) => c.key === 'date');
      const wrong = (kind === 'date' && !isDate) || (kind === 'budget' && (isDate || !/\d/.test(quote))) || (kind === 'pagecount' && (isDate || !/\d|\bpages?\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b|home|about|contact/i.test(quote)));
      if (wrong) { stays('Reply "' + quote + '" does not look like an answer to this question, so it is still open.'); for (const c of inner) if (c.category !== 'Vague wording') fresh.push(Object.assign(c, { start: c.start + start, end: c.end + start })); continue; }
      const same = inner.filter((c) => c.key === target.key);
      const letter = /^\(?([abc])\)?[.)]?$/i.exec(quote);
      const picked = letter && target.readings[letter[1].toLowerCase().charCodeAt(0) - 97];
      if (target.conflict) for (const c of state.claims) if (c.conflict === target.conflict) { c.dropped = true; }
      target.dropped = true;
      fresh.push({ category: target.category === 'Vague wording' ? (target.topic === 'deadline' ? 'Date' : target.topic === 'budget' ? 'Budget' : 'Clarification') : target.category,
        key: target.category === 'Vague wording' ? (target.topic === 'deadline' ? 'date' : target.topic === 'budget' ? 'budget' : 'answer:' + target.key) : target.key,
        field: target.topic === 'deadline' ? 'Deadline' : target.topic === 'budget' ? 'Budget' : target.field, value: picked || (same.length === 1 && SINGLE.includes(target.key) ? same[0].value : quote),
        label: 'Confirmed', source: src, start, end, quote, origin: 'tool', readings: [], priority: target.priority, question: '', answers: target.question, excluded: (same.length === 1 && !!same[0].excluded) || (['Feature', 'Deliverable'].includes(target.category) && NO_ANSWER.test(folded(quote))) });
      const channel = (c) => OPEN_ASK[target.key] && ['Feature', 'Deliverable'].includes(c.category) && !ASKS_FOR.test(quote);
      for (const c of inner) if (c.key !== target.key && c.category !== 'Vague wording' && !channel(c) && !(target.category === 'Pages' && c.category === 'Pages')) fresh.push(Object.assign(c, { start: c.start + start, end: c.end + start }));
    }
    /* Every other line: keep what the rules find in it, and count the lines that gave nothing so they are never dropped silently. */
    const found = threadExtract(text, src, state), asks = state.claims.filter((c) => (c.readings || []).length);
    const parsed = parseThread(text), roles = parsed.isThread ? Object.assign(defaultRoles(parsed.speakers), (state.thread && state.thread.roles) || {}) : {};
    const masked = maskHeaders(text), approval = /^\s*(?:CHANGE )?APPROVAL:/im.test(text);
    const FORM = /^(?:(?:CHANGE )?APPROVAL:|Name:|Note:|Changes:|I approve these scope changes|Agreed (?:cost|timeline):)/i;
    let unnumbered = 0, letters = 0, unmatched = 0, row;
    const used = new Set(); /* found claims that are kept */
    lineRx.lastIndex = 0;
    while ((row = lineRx.exec(masked))) {
      const a = row.index, b = a + row[0].length, line = row[0].trim();
      if (!line || answered.some(([x]) => x === a)) continue;
      /* BriefReady's own option wording typed back must not raise a new vague question. */
      const bare = line.replace(/^(?:q\s*)?\d{1,2}\s*[.):\-]\s*/i, '');
      const echo = asks.some((c) => ownWording(bare, c));
      const here = found.filter((c) => c.start >= a && c.start < b && !(echo && c.category === 'Vague wording'));
      for (const c of here) used.add(c);
      if (here.length || COURTESY.test(line) || (approval && FORM.test(line))) continue;
      if (parsed.turns.some((t) => roles[t.speaker] === 'self' && a < t.end && b > t.start)) continue;
      if (stale.has(a)) { unmatched++; continue; }
      unnumbered++;
      if (/^\(?[a-c]\)?[.)]?$/i.test(line)) letters++;
    }
    for (const c of found) if (used.has(c)) fresh.push(c);
    state.replyNote = opts && opts.kind === 'change' ? '' : replyNote(unnumbered, letters, unmatched, stillOpen);
    /* A reply that settles a missing item removes the placeholder. A suggestion of your own never settles it. */
    for (const f of fresh) if (f.origin !== 'self') for (const c of state.claims) if (c.label === 'Missing' && (c.key === f.key || (c.key === 'm:features' && f.category === 'Feature') || (c.key === 'm:deliverable' && f.category === 'Deliverable') || (c.key === 'm:payment' && f.key === 'Online payment') || (c.key === 'pagecount' && f.category === 'Pages'))) c.dropped = true;
    const added = number(dedupe(fresh).filter((f) => !state.claims.some((c) => !c.dropped && c.key === f.key && c.label === f.label && c.value.toLowerCase() === f.value.toLowerCase())));
    state.claims.push(...added);
    if (state.claims.some((c) => !c.dropped && c.key === 'date' && c.label === 'Confirmed')) for (const c of state.claims) if (c.topic === 'deadline' || c.key === 'looseDate') c.dropped = true;
    lock(state.claims, state.sources);
    conflicts(state.claims);
    state.sent = null;
    record(state, opts && opts.kind === 'change' ? 'change' : 'reply', before, { source: src });
    return added.length;
  }

  /* True when this text is the same trimmed message as the latest reply or change already added (a double click or a second paste).
     Questions copied since then (state.sent) make an identical short answer such as "1. Yes" a new one. */
  function repeatsLast(state, message) {
    const src = state && state.sources;
    if (!src || src.length < 2 || state.sent) return false;
    return src[src.length - 1].trim() === clip(String(message == null ? '' : message).trim()).trim();
  }

  /* Resolve a conflict: the user picks the statement that stands. */
  function resolve(state, id) {
    const win = state.claims.find((c) => c.id === id);
    if (!win || !win.conflict) return;
    const before = snapshot(state);
    for (const c of state.claims) if (c.conflict === win.conflict && c !== win) c.dropped = true;
    delete win.conflict; win.label = 'Confirmed'; win.question = ''; win.resolved = true;
    record(state, 'resolve', before);
  }

  /* Chat headers are masked (same length), so a listed line shows only the message and its offsets still fit the original. */
  function unused(state) {
    const out = [];
    state.sources.forEach((text, i) => { for (const s of sentences(maskHeaders(text))) if (!state.claims.some((c) => c.source === i && c.start < s.end && c.end > s.start)) out.push(Object.assign({ source: i }, s)); });
    return out;
  }

  /* A point proposed by the freelancer that the freelancer then marked Confirmed by hand. The client has not confirmed it. */
  const manual = (c) => !!c.selfProposed && c.origin !== 'user' && c.label === 'Confirmed';
  const from = (c) => manual(c) ? ' (manually confirmed by you, requires client check: "' + c.quote + '")' : c.origin === 'ai' ? ' (AI-suggested, quote found in the request: "' + c.quote + '")' : c.origin === 'user' ? ' (added or edited by you)' : c.source === null ? ' (set by you)' : ' (' + (c.source === 0 ? 'request' : 'reply ' + c.source) + ': "' + c.quote + '")';
  const SECTIONS = [['Deliverables', ['Deliverable']], ['Pages', ['Pages']], ['Features', ['Feature']], ['Platform', ['Platform']], ['Revisions', ['Revisions']], ['Hosting and domain', ['Hosting and domain']], ['Content and responsibilities', ['Responsibility', 'Content']], ['Design and clarifications', ['Design', 'Clarification']], ['Dates', ['Date']], ['Budget', ['Budget']], ['Definition of done', ['Definition of done']], ['Approval', ['Approval']]];
  function brief(state) {
    const live = state.claims.filter((c) => !c.dropped);
    const lines = ['PROJECT BRIEF (draft)', ''];
    for (const [title, cats] of SECTIONS) {
      lines.push(title);
      const here = live.filter((c) => cats.includes(c.category) && !c.deferred);
      const ok = here.filter((c) => c.label === 'Confirmed');
      for (const c of ok) lines.push('- ' + (c.answers ? c.field + ': ' : '') + c.value + from(c));
      const open = [...new Set(here.filter((c) => c.label !== 'Confirmed').map((c) => c.field))];
      for (const f of open) lines.push('- ' + f + ': To be confirmed');
      if (!ok.length && !open.length) lines.push('- To be confirmed');
      lines.push('');
    }
    const later = live.filter((c) => c.deferred);
    if (later.length) {
      lines.push('Phase 2 / Later (not in launch quote)');
      for (const c of later) lines.push('- ' + c.value + from(c));
      lines.push('');
    }
    const vague = live.filter((c) => c.category === 'Vague wording' && c.label !== 'Confirmed');
    if (vague.length) { lines.push('Wording still open'); for (const c of vague) lines.push('- "' + c.quote + '": To be confirmed'); lines.push(''); }
    state.sources.forEach((s, i) => lines.push(i === 0 ? 'Original request' : 'Client reply ' + i, '"' + s.trim() + '"', ''));
    return lines.join('\n').trim();
  }
  function checklist(state) {
    const live = state.claims.filter((c) => !c.dropped && !c.excluded);
    const work = ['Deliverable', 'Pages', 'Feature', 'Content'];
    const ok = live.filter((c) => c.label === 'Confirmed' && !c.deferred && work.includes(c.category)).map((c) => '[ ] ' + (c.answers ? c.field + ': ' : '') + c.value + (manual(c) ? ' (manually confirmed, check with client)' : ''));
    const open = [...new Set(live.filter((c) => c.label !== 'Confirmed' && !c.deferred && work.includes(c.category)).map((c) => '[ ] To be confirmed: ' + c.field))];
    const later = live.filter((c) => c.deferred).map((c) => '- ' + c.value);
    const respOk = live.filter((c) => c.label === 'Confirmed' && c.category === 'Responsibility').map((c) => '[ ] ' + (c.answers ? c.field + ': ' : '') + c.value);
    const respOpen = [...new Set(live.filter((c) => c.label !== 'Confirmed' && c.category === 'Responsibility').map((c) => '[ ] To be confirmed: ' + c.value))];
    const resp = respOk.length || respOpen.length ? ['', 'CLIENT RESPONSIBILITIES', ...respOk, ...respOpen] : [];
    const no = state.claims.filter((c) => !c.dropped && c.excluded && c.label === 'Confirmed').map((c) => '- ' + (c.answers ? c.field + ': ' : '') + c.value);
    return ['DELIVERABLES CHECKLIST', ...(ok.length ? ok : ['(nothing confirmed yet)']), ...open, ...resp, ...(later.length ? ['', 'PHASE 2 / LATER (NOT IN LAUNCH QUOTE)', ...later] : []), ...(no.length ? ['', 'OUT OF SCOPE (stated by client)', ...no] : [])].join('\n');
  }
  function message(state, all_) {
    const q = questions(state);
    const pick = all_ ? q : q.slice(0, 5);
    if (!pick.length) return 'No open questions found. Please still review the brief with the client.';
    return 'Before we start, could you answer these? Please reply using the same numbers.\n\n' + pick.map((c, i) => (i + 1) + '. ' + c.question).join('\n');
  }

  /* Invention Detector: check someone else's brief against what the client actually wrote. */
  const COMMON = new Set('a an the and or of to for with in on at by from is are be will shall should must can we our you your their it its this that as project brief website site include includes including included feature features page pages deliverable deliverables client need needs needed require requires required requirement requirements want wanted add build create provide provides provided send sends budget date deadline scope not no out request reply'.split(' '));
  /* \p{M} keeps Devanagari vowel signs inside the word; digits are folded so "५००००" is read as 50000. */
  const words = (t) => (folded(t).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).map((w) => w.length > 3 ? w.replace(/s$/, '') : w);
  const RANK = { contradicts: 5, invented: 4, unsettled: 3, unchecked: 2, partly: 1, backed: 0 };
  function audit(state, draft) {
    const said = state.claims.filter((c) => c.source !== null && !c.dropped && c.category !== 'Vague wording');
    const source = state.sources.map(maskHeaders).join('\n');
    const known = new Set(words(source));
    const out = []; let outOfScope = false;
    for (const raw of String(draft).slice(0, MAX * 2).split('\n')) {
      let line = raw.replace(/^\s*(?:#{1,6}|[-*•]|\d{1,2}[.)]|\[[ x]?\])\s*/i, '').replace(/\*\*|__/g, '').trim();
      if (/^(?:original request|client reply \d+)$/i.test(line)) break; /* quoted source text is not a claim */
      line = line.replace(/\s*\((?:request|reply \d+|manually confirmed by you, requires client check): ".*"\)$/, '');
      if (!/[\p{L}\p{N}]/u.test(line) || /\bto be confirmed\b/i.test(line)) continue; /* open items claim nothing */
      if (SECTIONS.some(([t]) => t.toLowerCase() === line.toLowerCase()) || /^wording still open$/i.test(line)) continue;
      if (/^[^.!?]{0,40}:$/.test(line) || /^#/.test(raw.trim()) || /^(?:project brief|deliverables|features|pages|budget|timeline|dates|scope|out of scope|not included)(?: \(draft\))?$/i.test(line)) { outOfScope = /out of scope|not included|exclu/i.test(line); continue; }
      const excludedLine = outOfScope || /^(?:out of scope|not included|excluded|not wanted)\b/i.test(line);
      const findings = [];
      const items = extract(line, 0).filter((c) => c.category !== 'Vague wording' && c.category !== 'Responsibility');
      for (const it of items) {
        const same = said.filter((c) => c.key === it.key);
        const ok = same.filter((c) => c.label === 'Confirmed');
        const name = it.field + ' "' + it.quote + '"';
        const add = (verdict, text, c) => findings.push({ verdict, text, evidence: c && !manual(c) ? c.quote : '', source: c ? c.source : null, start: c ? c.start : -1, end: c ? c.end : -1 });
        if (!same.length) add('invented', name + ' was not found in the client\'s words.');
        else if (!ok.length) add('unsettled', name + ' is not settled by the client.', same[0]);
        else if (SINGLE.includes(it.key)) {
          const m = ok.find((c) => it.key === 'budget' && amount(c.value) !== null && amount(it.value) !== null ? amount(c.value) === amount(it.value) : norm(c.value) === norm(it.value));
          if (m) add('backed', name + ' matches.', m); else add('contradicts', name + ' differs from what the client wrote.', ok[0]);
        } else if (it.category === 'Feature' || it.category === 'Deliverable') {
          const no = excludedLine || !!it.excluded;
          const m = ok.find((c) => !!c.excluded === no);
          if (m) add('backed', name + ' matches.', m); else add('contradicts', name + (no ? ' is excluded here, but the client asked for it.' : ' is included here, but the client said no.'), ok[0]);
        } else add('backed', name + ' matches.', ok[0]);
      }
      const amounts = said.filter((c) => c.key === 'budget').map((c) => amount(c.value)).filter((a) => typeof a === 'number');
      const nums = (folded(line).match(/\d[\d,]*/g) || []).filter((n) => !amounts.includes(Number(n.replace(/,/g, ''))) && !known.has(n) && !words(source.replace(/,/g, '')).includes(n.replace(/,/g, '')));
      if (nums.length) findings.push({ verdict: 'invented', text: 'Number(s) the client never wrote: ' + nums.join(', '), evidence: '', source: null });
      const extra = [...new Set(words(line))].filter((w) => !known.has(w) && !COMMON.has(w) && !/^\d+$/.test(w));
      let verdict = findings.reduce((v, f) => RANK[f.verdict] > RANK[v] ? f.verdict : v, 'backed');
      if (!findings.length) {
        const at = source.toLowerCase().indexOf(line.toLowerCase().replace(/[.]+$/, ''));
        if (at < 0) verdict = 'unchecked';
      } else if (verdict === 'backed' && extra.length) verdict = 'partly';
      out.push({ line, verdict, findings, extra });
    }
    return out;
  }

  /* "(a) clean and minimal, (b) bold and colourful, (c) both?" -> [{key:'a', text:'clean and minimal'}, ...]. Only a clean a, b, c... run counts. */
  function parseChoices(question) {
    const q = String(question == null ? '' : question);
    const marks = [...q.matchAll(/\(([a-z])\)\s+/g)];
    if (marks.length < 2 || marks.length > 6) return [];
    const out = [];
    for (let i = 0; i < marks.length; i++) {
      if (marks[i][1] !== String.fromCharCode(97 + i)) return [];
      const end = i + 1 < marks.length ? marks[i + 1].index : q.length;
      const text = q.slice(marks[i].index + marks[i][0].length, end).replace(/[\s,;]+$/, '').replace(/[?.!]+$/, '').trim();
      if (!text || text.length > 140) return [];
      out.push({ key: marks[i][1], text });
    }
    return out;
  }
  /* Change Approval Link: the added, changed and removed items of a Scope Change Guard comparison, plus the cost and timeline the
     freelancer typed, travel in `#chg=` and are capped and validated like `q=` and `b=`. Nothing is stored or sent anywhere. */
  const CHG_ITEMS = 12, CHG_TEXT = 160, CHG_IMPACT = 60, CHG_TYPES = ['added', 'changed', 'removed'];
  function changeSummary(items) {
    return (items || []).filter((i) => CHG_TYPES.includes(i.type)).map((i) => ({
      type: i.type,
      text: flat(i.type === 'changed' ? i.field + ': ' + i.was + ' -> ' + i.now : i.type === 'removed' ? i.field + ' is now out of scope' : i.now, CHG_TEXT)
    })).filter((i) => i.text).slice(0, CHG_ITEMS);
  }
  function changeFragment(items, impact) {
    const list = changeSummary(items).map((i) => [i.type, i.text]);
    return 'chg=' + encodeURIComponent(JSON.stringify({ i: list, c: flat(impact && impact.cost, CHG_IMPACT), t: flat(impact && impact.time, CHG_IMPACT) }));
  }
  function parseChange(fragment) {
    try {
      const m = /(?:^|[#&])chg=([^&]*)/.exec(String(fragment));
      if (!m) return null;
      const o = JSON.parse(decodeURIComponent(m[1]));
      if (!o || typeof o !== 'object' || !Array.isArray(o.i)) return null;
      const items = [];
      for (const r of o.i) {
        if (!Array.isArray(r) || r.length !== 2 || !CHG_TYPES.includes(r[0]) || typeof r[1] !== 'string' || !r[1].trim()) return null;
        items.push({ type: r[0], text: flat(r[1], CHG_TEXT) });
      }
      if (!items.length) return null;
      return { items: items.slice(0, CHG_ITEMS), cost: typeof o.c === 'string' ? flat(o.c, CHG_IMPACT) : '', time: typeof o.t === 'string' ? flat(o.t, CHG_IMPACT) : '' };
    } catch (e) { return null; }
  }
  /* The change items exactly as the client page lists them, so the client's signature and the freelancer's copy are the same text. */
  const CHG_LABEL = { added: 'Added', changed: 'Changed', removed: 'Removed from scope' };
  const changeLines = (chg) => (chg && Array.isArray(chg.items) ? chg.items : []).map((it) => CHG_LABEL[it.type] + ': ' + it.text);
  /* "yes" is a clean approval the Approval Seal accepts; "no" says "not approved", which the Seal refuses. */
  function formatChangeApproval(a) {
    const d = a && a.decision, name = flat(a && a.name, NAME_MAX), note = flat(a && a.note, NOTE_MAX);
    const tail = [name ? 'Name: ' + name : '', note ? 'Note: ' + note : ''].filter(Boolean);
    if (d === 'yes') {
      const agreed = [a.cost ? 'Agreed cost: ' + flat(a.cost, CHG_IMPACT) + '.' : '', a.time ? 'Agreed timeline: ' + flat(a.time, CHG_IMPACT) + '.' : ''].filter(Boolean);
      return ['CHANGE APPROVAL: Approved.', 'I approve these scope changes.', ...agreed, ...tail].join('\n');
    }
    if (d === 'no') return ['CHANGE APPROVAL: Not approved. Please keep the original brief and do not add these changes.', ...tail].join('\n');
    return '';
  }

  /* Safe to Quote? Five common traps to check BEFORE a price is given. It never estimates a cost or a timeline. */
  const LOOKALIKE = /\b(?:like|similar to|same as)\s+(?:the\s+)?[A-Z][\p{L}\p{N}]+|\b[A-Z][\w]+\s+(?:jaisa|jaise|jaisi)\b|[\p{L}\p{M}]+\s+(?:जैसा|जैसी|जैसे)(?![\p{L}\p{M}])/u;
  function snippet(state, c) {
    const raw = state.sources[c.source];
    if (typeof raw !== 'string' || typeof c.start !== 'number') return flat(c.quote, 120);
    const src = maskHeaders(raw); /* display only: same length, so c.start and c.end still apply */
    let a = c.start, b = c.end;
    while (a > 0 && !/[.!?\n।]/.test(src[a - 1])) a--;
    while (b < src.length && !/[.!?\n।]/.test(src[b])) b++;
    return flat(src.slice(a, b), 120);
  }
  function quoteRisk(state) {
    const live = state.claims.filter((c) => !c.dropped), traps = [];
    if (noClient(state)) traps.push({ id: 'noclient', title: NO_CLIENT_WARNING, detail: 'Every sender is marked as you, so nothing in this chat counts as the client\'s own words.', ask: 'Which of these names is the client? Click it above the points to flip it.' });
    const unmarked = unresolvedSpeakers(state);
    if (unmarked.length) traps.push({ id: 'speakers', title: SPEAKER_WARNING, detail: 'Nobody in this chat is marked as you (' + unmarked.join(', ') + '), so your own messages may be counted as the client\'s words.', ask: 'Which of these names is you? Click it above the points to flip it.' });
    const settled = (k) => live.some((c) => c.key === k && c.label === 'Confirmed' && !c.conflict);
    if (!settled('m:revisions')) traps.push({ id: 'revisions', title: 'No limit on rounds of changes', detail: 'Nothing says how many rounds of changes are included, so changes could go on without end.', ask: 'How many rounds of changes should be included?' });
    if (!settled('m:hosting')) traps.push({ id: 'hosting', title: 'Nobody owns hosting and the domain', detail: 'It is not settled who arranges and pays for hosting and the domain.', ask: 'Do you already have a domain and hosting, and who will pay for them?' });
    const bud = live.filter((c) => c.category === 'Budget' && c.label !== 'Missing');
    if (!bud.length) traps.push({ id: 'budget', title: 'No budget stated', detail: 'The client has not said how much they can spend, so any price you give is a guess.', ask: 'What is the firm budget?' });
    else if (bud.some((c) => c.conflict)) traps.push({ id: 'budget', title: 'Two different budgets', detail: 'The client gave budgets that disagree. Resolve the conflict at the top of the review first.', ask: 'Which budget is correct?' });
    else if (!bud.some((c) => c.label === 'Confirmed')) traps.push({ id: 'budget', title: 'Budget is a ceiling or a range, not a firm figure', detail: 'The client wrote "' + snippet(state, bud[0]) + '". A ceiling or a range is not an agreed amount.', ask: 'What is the firm budget?' });
    if (!live.some((c) => c.key === 'date' && c.label === 'Confirmed' && !c.conflict)) {
      const loose = live.find((c) => c.key === 'looseDate' || (c.category === 'Vague wording' && c.topic === 'deadline'));
      traps.push({ id: 'deadline', title: loose ? 'Deadline is not a calendar date' : 'No deadline date', detail: loose ? 'The client wrote "' + snippet(state, loose) + '", which is not a calendar date.' : 'No calendar date is given for delivery.', ask: 'What exact calendar date must this be live?' });
    }
    const hasLink = live.some((c) => /^ref:/.test(c.key));
    const vague = live.find((c) => (/^refunclear:/.test(c.key) && c.label === 'Unclear') || (!hasLink && /^refphrase:/.test(c.key) && c.label === 'Unclear') || (c.category === 'Vague wording' && c.topic === 'vision'));
    const like = hasLink ? null : state.sources.map((t) => LOOKALIKE.exec(t)).find(Boolean);
    if (vague || like) traps.push({ id: 'reference', title: 'Reference or vision is not spelled out', detail: 'The client wrote "' + (vague ? snippet(state, vague) : flat(like[0], 80)) + '" without saying exactly what to copy or build.', ask: 'Which parts of it do you want, and can you share a link?' });
    const n = traps.length;
    return { ready: !n, count: n, traps, headline: n ? 'Wait before quoting: ' + n + ' budget trap' + (n === 1 ? '' : 's') : 'Ready to quote: none of the 5 traps checked is open' };
  }

  /* Dispute Stress-Test: the parsed brief against 6 common freelance scope disputes. Deterministic; it reads only claims and
     source text, so every reason quotes the client's or your own words and nothing is priced or dated by the tool.
     "shielded" needs an active Confirmed claim that passes verify() (the Evidence Lock), is not part of a conflict and is not your own
     proposal; the post-approval dispute also needs hasSeal === true. Everything else is "exposed" with the exact gap. */
  const UNLIMITED = '(?:unlimited|infinite|endless|unlimit\\w*)\\s+(?:\\w+\\s+)?(?:revisions?|changes?|edits?|rounds?|tweaks?|modifications?|amends?)|(?:revisions?|changes?|edits?|rounds?|tweaks?)\\s+(?:are\\s+|is\\s+)?(?:unlimited|infinite|endless)|as\\s+many\\s+(?:revisions?|changes?|edits?|rounds?|tweaks?)|(?:revisions?|changes?|edits?|rounds?|tweaks?)\\s+as\\s+(?:many|often)\\s+as|any\\s+number\\s+of\\s+(?:revisions?|changes?|edits?|rounds?)|no\\s+limit\\s+(?:on|to)\\s+(?:revisions?|changes?|edits?|rounds?)|(?:until|till)\\s+(?:i\\s+am|i\\s*[\'’]?m|im|we\\s+are|we\\s*[\'’]?re)\\s+(?:happy|satisfied|satisfy)|jitne\\s+(?:baar|bar|round|rounds|revision|revisions|changes?)|jab\\s+tak\\s+(?:main\\s+|mai\\s+|hum\\s+)?(?:khush|santusht|satisfied|happy)|अनलिमिटेड|जितने\\s+बार|जब\\s+तक\\s+(?:मैं\\s+|हम\\s+)?(?:खुश|संतुष्ट)';
  const HOST_OWNER = '(?:my|our|your|own|already|ready|provide[sd]?|providing|arrange[sd]?|arranging|buy|bought|purchase[sd]?|pay|pays|paid|paying|cost|costs|charge[sd]?|extra|separate\\w*|included|excluded|handle[sd]?|handling|manage[sd]?|managing|client[\'’]?s|denge|dengi|karenge|sambhal|sambhaal|dekh|khud|apna|apni|mera|meri|hamara|hamari|tumhara|aapka|aapki|pehle\\s+se|paisa|kharcha|alag|shamil|aap|hum|ham|देंगे|करेंगे|संभाल|देख|खुद|अपना|अपनी|मेरा|मेरी|हमारा|आपका|पहले\\s+से|अलग|शामिल|आप|हम|तुम)';
  function disputeSim(state, hasSeal) {
    const claims = state && Array.isArray(state.claims) ? state.claims : [], sources = state && Array.isArray(state.sources) ? state.sources : [];
    /* hasSeal: true/false (older callers) or { intact, trustLevel: 'dual-signed-ecdsa' | 'checksum-only' | 'forged-client-sig' }. */
    const live = claims.filter((c) => c && !c.dropped), trust = hasSeal && typeof hasSeal === 'object' ? hasSeal.trustLevel || '' : '';
    const forged = trust === 'forged-client-sig', sealed = hasSeal === true || (!!hasSeal && typeof hasSeal === 'object' && hasSeal.intact === true && !forged);
    const proof = (c) => c.label === 'Confirmed' && !c.conflict && c.origin !== 'self' && !c.selfProposed && verify(c, sources);
    const ev = (c, extra) => {
      if (!c) return null;
      const ok = verify(c, sources);
      return Object.assign({ claimId: c.id || null, source: ok ? c.source : null, start: ok ? c.start : -1, end: ok ? c.end : -1, quote: ok ? c.quote : '', field: c.field, label: c.label }, extra || {});
    };
    const said = (c) => '"' + (c.source !== null && typeof sources[c.source] === 'string' && verify(c, sources) ? snippet(state, c) : flat(c.quote || c.value, 120)) + '"';
    const phrase = (c) => '"' + flat(c.quote || c.value, 80) + '"';
    const both = (list) => [...new Set(list.map(said))].join(' and ');
    /* A point marked Confirmed that fails the Evidence Lock (typed in by you, or its quote no longer matches) is a gap with its own reason. */
    const unbacked = (list) => list.find((c) => c.label === 'Confirmed' && !proof(c));
    const whyNot = (c) => c.origin === 'user' || c.source === null ? 'was added or edited by you, not taken from the client\'s words' : 'is marked confirmed but its quote no longer matches the client\'s text';
    const miss = (key) => live.find((c) => c.key === key && c.label === 'Missing');
    const out = [];
    const add = (id, attack, status, reason, evidence) => out.push({ id, attack, status, reason: /[.!?]$/.test(reason) ? reason : reason + '.', evidence: evidence || null });

    /* 1. Unlimited revision rounds */
    {
      const atk = 'Client demands 4th free edit', rx = ure(UNLIMITED, 'giu'); let hit = null;
      for (let i = 0; i < sources.length && !hit; i++) {
        if (typeof sources[i] !== 'string') continue;
        for (const h of all(rx, sources[i])) { if (polarityAt(sources[i], h.i, h.i + h.t.length) !== 'negated') { hit = { source: i, start: h.i, end: h.i + h.t.length, quote: h.t }; break; } }
      }
      const revs = live.filter((c) => c.key === 'm:revisions' && c.label !== 'Missing');
      const good = revs.find(proof), limit = (c) => { const m = ure('(' + ['\\d+'].concat(Object.keys(NUMWORD)).join('|') + ')\\s+(?:rounds?|revisions?|changes?|edits?|baar|bar|बार|राउंड)', 'iu').exec(folded(c.quote || '')); return m ? countOf(m[1]) : null; };
      if (hit) add('revisions', atk, 'exposed', 'The wording "' + flat(hit.quote, 80) + '" says changes have no end, so a 4th free edit can be demanded' + (good ? ' even though ' + said(good) + ' is on record' : '') + '. Settle one number of rounds.', Object.assign({ claimId: null, field: 'Revisions', label: 'Unclear' }, hit));
      else if (good && limit(good) !== null) { const n = limit(good); add('revisions', atk, 'shielded', 'The client\'s wording sets ' + n + ' round' + (n === 1 ? '' : 's') + ' of changes: ' + said(good) + '.' + (n >= 4 ? ' A 4th edit is already inside that number; the protection starts after round ' + n + '.' : ' Edit 4 is outside it.'), ev(good)); }
      else if (good) add('revisions', atk, 'exposed', 'Changes are mentioned (' + said(good) + ') but no number of rounds is written down.', ev(good));
      else {
        const bad = revs.find((c) => c.conflict) || revs.find((c) => c.label === 'Unclear');
        if (bad) add('revisions', atk, 'exposed', bad.conflict ? 'Different answers about rounds of changes are on record: ' + both(revs.filter((c) => c.conflict)) + '. Pick one.' : 'The wording ' + said(bad) + ' does not fix a number of rounds.', ev(bad));
        else if (unbacked(revs)) add('revisions', atk, 'exposed', 'The point about rounds of changes ' + whyNot(unbacked(revs)) + '.', ev(unbacked(revs)));
        else add('revisions', atk, 'exposed', 'No limit on rounds of changes is written down anywhere.', ev(miss('m:revisions')));
      }
    }

    /* 2. Hosting and domain surprise bill */
    {
      const atk = 'Client assumes hosting is included', host = live.filter((c) => c.key === 'm:hosting' && c.label !== 'Missing');
      /* The sender label is not part of the message: "Our team: hosting" says nothing about who owns the hosting. */
      const unlabelled = (t) => t.replace(/^([^\s:\n][^:\n]{0,39}):\s+/, (all_, label) => label.trim().split(/\s+/).length <= 4 && !/hosting|domain|होस्टिंग|डोमेन/i.test(label) ? '' : all_);
      const sentenceOf = (c) => { const t = sources[c.source]; if (typeof t !== 'string') return c.quote || ''; const x = sentences(maskHeaders(t)).find((z) => z.start <= c.start && c.start < z.end); return x ? unlabelled(x.text) : c.quote; };
      const owned = (c) => c.excluded || ure(HOST_OWNER, 'iu').test(folded(sentenceOf(c)));
      const good = host.find((c) => proof(c) && owned(c)), bare = host.find((c) => proof(c));
      if (good) add('hosting', atk, 'shielded', good.excluded ? 'The client said hosting and domain are not wanted: ' + said(good) : 'Who handles hosting and the domain is on record: ' + said(good), ev(good));
      else if (bare) add('hosting', atk, 'exposed', 'Hosting or domain is mentioned (' + said(bare) + ') but nothing says who arranges and pays for it.', ev(bare));
      else {
        const bad = host.find((c) => c.conflict) || host.find((c) => c.label === 'Unclear');
        if (bad) add('hosting', atk, 'exposed', bad.conflict ? 'Different answers about hosting and the domain are on record: ' + both(host.filter((c) => c.conflict)) + '. Pick one.' : 'The wording ' + said(bad) + ' does not settle who arranges and pays for hosting and the domain.', ev(bad));
        else if (unbacked(host)) add('hosting', atk, 'exposed', 'The point about hosting and the domain ' + whyNot(unbacked(host)) + '.', ev(unbacked(host)));
        else add('hosting', atk, 'exposed', 'Hosting and the domain are never mentioned, so nobody owns them.', ev(miss('m:hosting')));
      }
    }

    /* 3. Budget ceiling squeeze */
    {
      const atk = 'Client claims price was a maximum cap or undefined';
      const bud = live.filter((c) => (c.category === 'Budget' || (c.category === 'Vague wording' && c.topic === 'budget')) && c.label !== 'Missing');
      const good = bud.find(proof), soft = bud.find((c) => c.label === 'Unclear' && !c.conflict), clash = bud.find((c) => c.conflict);
      if (clash) add('budget', atk, 'exposed', 'The client gave budgets that disagree: ' + both(bud.filter((c) => c.conflict)) + '. Resolve the conflict first.', ev(clash));
      else if (good && soft) add('budget', atk, 'exposed', 'A firm figure is on record (' + phrase(good) + ') but the client also wrote ' + phrase(soft) + ', which they can call the real limit.', ev(soft));
      else if (good) add('budget', atk, 'shielded', 'The client\'s own firm figure is on record: ' + said(good), ev(good));
      else if (soft) add('budget', atk, 'exposed', 'The client wrote ' + said(soft) + ', which is a ceiling, a range or a hedge, not a firm figure.', ev(soft));
      else if (unbacked(bud)) add('budget', atk, 'exposed', 'The budget point ' + whyNot(unbacked(bud)) + '.', ev(unbacked(bud)));
      else add('budget', atk, 'exposed', 'The client never gave a budget figure, so the price is undefined.', ev(miss('budget')));
    }

    /* 4. Relative or festival deadline */
    {
      const atk = 'Client demands early launch';
      const dates = live.filter((c) => c.key === 'date'), rel = live.find((c) => c.label === 'Unclear' && (c.key === 'looseDate' || (c.category === 'Vague wording' && c.topic === 'deadline')));
      const good = dates.find(proof), clash = dates.find((c) => c.conflict), soft = dates.find((c) => c.label === 'Unclear' && !c.conflict);
      if (clash) add('deadline', atk, 'exposed', 'Different dates are on record: ' + both(dates.filter((c) => c.conflict)) + '. Resolve the conflict first.', ev(clash));
      else if (good && rel) add('deadline', atk, 'exposed', 'A calendar date is on record (' + phrase(good) + ') but the client also wrote ' + phrase(rel) + ', which they can use to ask for an earlier launch.', ev(rel));
      else if (good) add('deadline', atk, 'shielded', 'A firm calendar date is on record: ' + said(good), ev(good));
      else if (soft) add('deadline', atk, 'exposed', 'The client wrote ' + said(soft) + ', which is not yet a firm date.', ev(soft));
      else if (rel) add('deadline', atk, 'exposed', 'The client wrote ' + said(rel) + ', a relative or festival deadline, not a calendar date.', ev(rel));
      else if (unbacked(dates)) add('deadline', atk, 'exposed', 'The date point ' + whyNot(unbacked(dates)) + '.', ev(unbacked(dates)));
      else add('deadline', atk, 'exposed', 'No delivery date from the client is on record.', ev(miss('date')));
    }

    /* 5. Unconfirmed self-proposal */
    {
      const atk = 'Client denies asking for an item you proposed in chat';
      const mine = live.filter((c) => (c.origin === 'self' || c.selfProposed) && c.label !== 'Missing');
      const backing = (c) => live.find((o) => o !== c && o.key === c.key && o.origin !== 'self' && !o.selfProposed && proof(o));
      const open = mine.filter((c) => !backing(c));
      if (open.length) {
        const c = open[0];
        add('self', atk, 'exposed', 'You proposed ' + said(c) + (c.speaker ? ' (' + c.speaker + ')' : '') + ' and the client has not confirmed it in their own words.' + (c.note ? ' ' + c.note : '') + (open.length > 1 ? ' ' + (open.length - 1) + ' more proposed item' + (open.length === 2 ? '' : 's') + ' also lack the client\'s confirmation.' : ''), ev(c));
      } else {
        const anchor = mine.length ? backing(mine[0]) : live.find((c) => proof(c) && (c.category === 'Deliverable' || c.category === 'Feature'));
        if (anchor) add('self', atk, 'shielded', mine.length ? 'Every item you proposed is backed by the client\'s own words: ' + said(anchor) : 'Nothing you proposed is waiting for confirmation, and the scope rests on the client\'s own words: ' + said(anchor), ev(anchor));
        else add('self', atk, 'exposed', 'No deliverable or feature in the client\'s own words is confirmed, so there is nothing to show they asked for the work.', ev(miss('m:deliverable') || miss('m:features')));
      }
    }

    /* 6. Post-approval scope or silent edit */
    {
      const atk = 'Client claims agreed brief never said that';
      const anchor = live.find((c) => proof(c) && (c.category === 'Deliverable' || c.category === 'Feature')) || live.find(proof);
      const sid = state && state.lastSeal && state.lastSeal.id ? state.lastSeal.id : null;
      const kind = trust === 'dual-signed-ecdsa' ? 'Dual-Signed (ECDSA P-256)' : 'Checksum only (plain-text approval)';
      if (forged) add('postapproval', atk, 'exposed', 'The client\'s ECDSA signature on this seal fails verification: Client ECDSA signature does not match this brief. Someone changed the approved summary, decision, cost or timeline after the client signed, or the seal was rebuilt. Do not rely on it.', null);
      else if (!sealed) add('postapproval', atk, 'exposed', 'No intact Approval Seal covers this brief, so nothing proves what the client approved. Seal it in step 8 after they approve.', null);
      else if (!anchor) add('postapproval', atk, 'exposed', 'The brief is sealed but no point in it is confirmed in the client\'s own words.', null);
      else add('postapproval', atk, 'shielded', 'The brief is sealed' + (sid ? ' (' + sid + ')' : '') + ' and its points rest on the client\'s own words, for example ' + said(anchor) + (trust ? ' Seal trust: ' + kind + '.' : ''), ev(anchor, { sealId: sid, trustLevel: trust || null }));
    }
    return out;
  }
  function disputeScore(results) {
    const list = Array.isArray(results) ? results : [], n = list.filter((r) => r.status === 'shielded').length;
    return { shielded: n, total: list.length, headline: 'Dispute checks: ' + n + ' / ' + list.length + ' backed' };
  }

  /* What the one-page client print shows, as plain data (the page turns it into DOM nodes with textContent). */
  function printSections(state) {
    const live = state.claims.filter((c) => !c.dropped && c.category !== 'Vague wording');
    const seen = new Set(), line = (c) => ({ field: c.field, value: c.excluded ? c.value.replace(/^Not wanted:\s*/i, '') : c.value, quote: c.origin === 'user' || manual(c) ? '' : flat(c.quote, 200), byUser: c.origin === 'user', manual: manual(c) });
    const uniq = (arr) => arr.filter((x) => { const k = x.field + '|' + x.value; if (seen.has(k)) return false; seen.add(k); return true; });
    const confirmed = uniq(live.filter((c) => c.label === 'Confirmed' && !c.excluded && !c.conflict && !c.deferred).map(line));
    const later = uniq(live.filter((c) => c.deferred).map(line));
    const out = uniq(live.filter((c) => c.label === 'Confirmed' && c.excluded).map(line));
    const open = [...new Set(state.claims.filter((c) => !c.dropped && !c.deferred && (c.label !== 'Confirmed' || c.conflict)).map((c) => (c.conflict ? 'Conflict, not resolved: ' : '') + c.field + (c.question ? ' - ' + flat(c.question, 140) : '')))];
    return { confirmed, later, excluded: out, open };
  }

  /* Client Answer Link v2: the questions (and, if the sender chooses, a short summary of the draft brief) travel inside the link text;
     nothing is stored or sent anywhere. The answers and the client's approval come back as plain numbered text. */
  const SHARE_MAX = 20, SHARE_Q = 400, SHARE_A = 500, SHARE_B = 14, SHARE_BL = 140, SHARE_H = 260, NAME_MAX = 60, NOTE_MAX = 500;
  const flat = (x, n) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  /* Compact on purpose: whitespace is collapsed, blank questions are dropped together with their hint slot, repeated summary lines are
     sent once, and the hints list is left out entirely when no question has a hint. Links made before this still parse the same way. */
  function shareFragment(list, brief, hints) {
    const rows = (Array.isArray(list) ? list : []).slice(0, SHARE_MAX).map((x, i) => ({ q: flat(x, SHARE_Q), h: Array.isArray(hints) ? flat(hints[i], SHARE_H) : '' })).filter((r) => r.q);
    let f = 'q=' + encodeURIComponent(JSON.stringify(rows.map((r) => r.q)));
    const b = Array.isArray(brief) ? [...new Set(brief.map((x) => flat(x, SHARE_BL)).filter(Boolean))].slice(0, SHARE_B) : [];
    if (b.length) f += '&b=' + encodeURIComponent(JSON.stringify(b));
    if (rows.some((r) => r.h)) f += '&h=' + encodeURIComponent(JSON.stringify(rows.map((r) => r.h)));
    return f;
  }
  /* Links longer than this tend to wrap or break in WhatsApp and SMS. The warning never blocks: the link is still made and copied. */
  const LINK_WARN = 1800;
  function linkWarning(length, kind, parts) {
    const n = Number(length);
    if (!Number.isFinite(n) || n <= LINK_WARN) return '';
    const p = parts || {};
    if (kind === 'change') return 'Warning: this change approval link is ' + n + ' characters (over ' + LINK_WARN + ') and may wrap or break in WhatsApp or SMS. Leave out some items or shorten the Cost and Timeline notes, then copy again. The link still works.';
    const cause = p.hints && p.brief ? 'Long Hindi or Hinglish hints plus the brief summary' : p.hints ? 'Long Hindi or Hinglish hints' : p.brief ? 'The brief summary' : 'Many or long questions';
    const tips = [p.hints ? 'untick the Hinglish/Hindi hints' : '', p.brief ? 'untick the draft brief summary' : '', 'send fewer questions'].filter(Boolean);
    return 'Warning: this link is ' + n + ' characters (over ' + LINK_WARN + '). ' + cause + ' can make a link that wraps or breaks in WhatsApp or SMS. To shorten it, ' + tips.join(', or ') + ', then copy again. The link still works.';
  }
  function parseList(fragment, key, max, len) {
    try {
      const m = new RegExp('(?:^|[#&])' + key + '=([^&]*)').exec(String(fragment));
      if (!m) return [];
      const a = JSON.parse(decodeURIComponent(m[1]));
      if (!Array.isArray(a) || a.some((x) => typeof x !== 'string' || !x.trim())) return [];
      return a.slice(0, max).map((x) => x.slice(0, len));
    } catch (e) { return []; }
  }
  const parseShare = (fragment) => parseList(fragment, 'q', SHARE_MAX, SHARE_Q);
  const parseShareBrief = (fragment) => parseList(fragment, 'b', SHARE_B, SHARE_BL);
  /* One hint per question, in order; '' means no hint. A list of the wrong length is ignored, so a hint never sits under the wrong question. */
  function parseShareHints(fragment) {
    try {
      const m = /(?:^|[#&])h=([^&]*)/.exec(String(fragment));
      if (!m) return [];
      const a = JSON.parse(decodeURIComponent(m[1]));
      if (!Array.isArray(a) || a.length !== parseShare(fragment).length || a.some((x) => typeof x !== 'string')) return [];
      return a.map((x) => flat(x, SHARE_H));
    } catch (e) { return []; }
  }
  /* One short line per confirmed point, in brief order, for the client to read before approving. */
  function briefDigest(state) {
    const out = [];
    for (const [, cats] of SECTIONS) for (const c of state.claims.filter((x) => !x.dropped && !x.deferred && x.label === 'Confirmed' && cats.includes(x.category))) {
      const note = manual(c) ? ' (our suggestion, please confirm)' : '';
      out.push(flat(c.excluded || c.value.toLowerCase().startsWith(c.field.toLowerCase()) ? c.value : c.field + ': ' + c.value, SHARE_BL - note.length) + note);
    }
    return [...new Set(out)].slice(0, SHARE_B);
  }
  /* The client's decision, written so the Approval Seal can read it: a yes is one clean sentence, anything else says "not approved"
     or "wait", which the Seal refuses. "Please change" text also reaches the Reply Loop as ordinary request text. */
  function formatApproval(a) {
    const d = a && a.decision, name = flat(a && a.name, NAME_MAX), note = flat(a && a.note, NOTE_MAX);
    if (d === 'yes') return ['APPROVAL: I approve this draft brief.', name ? 'Name: ' + name : '', note ? 'Note: ' + note : ''].filter(Boolean).join('\n');
    if (d === 'changes') return ['APPROVAL: Not approved yet. I want these changes.', name ? 'Name: ' + name : '', note ? 'Changes: ' + note : ''].filter(Boolean).join('\n');
    if (d === 'wait') return ['APPROVAL: Please wait. I am not ready to approve this draft brief yet.', name ? 'Name: ' + name : '', note ? 'Note: ' + note : ''].filter(Boolean).join('\n');
    return '';
  }
  /* Numbered like the questions, so Apply reply can match each answer to its question. Blank answers are left out. */
  function formatAnswers(list, answers, approval) {
    const lines = [];
    list.forEach((_, i) => {
      const a = String(answers[i] || '').replace(/\s+/g, ' ').trim().slice(0, SHARE_A);
      if (a) lines.push((i + 1) + '. ' + a);
    });
    const ap = approval ? formatApproval(approval) : '';
    return lines.join('\n') + (lines.length && ap ? '\n\n' : '') + ap;
  }

  /* Scope Change Guard v2: compare a later client message with what the brief already confirms. Nothing is changed.
     Hindi, Hinglish and Devanagari messages share their keys with English ("blog hata do" and "Remove the blog" are the same item),
     and values are compared as FACTS, not as strings: "Do baar changes free" equals "Two rounds of revisions", "५ पेज" equals "5 pages",
     "15 मार्च 2027" equals "15 March 2027", "50 hazaar" equals "50k". */
  const showClaim = (c) => c.excluded ? c.value : (c.value === c.field || c.category === 'Vague wording' ? c.field : c.field + ': ' + c.value);
  const NUMWORD = { one: 1, ek: 1, 'एक': 1, two: 2, do: 2, 'दो': 2, three: 3, teen: 3, 'तीन': 3, four: 4, char: 4, chaar: 4, 'चार': 4, five: 5, paanch: 5, panch: 5, 'पांच': 5, six: 6, chhe: 6, chhah: 6, 'छह': 6, 'छः': 6, seven: 7, saat: 7, 'सात': 7, eight: 8, aath: 8, 'आठ': 8, nine: 9, nau: 9, 'नौ': 9, ten: 10, das: 10, 'दस': 10 };
  const numbersIn = (v) => (folded(String(v)).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter((w) => /^\d+$/.test(w) || Object.prototype.hasOwnProperty.call(NUMWORD, w)).length;
  const countOf = (v) => {
    for (const w of folded(String(v)).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []) {
      if (/^\d+$/.test(w)) return Number(w);
      if (Object.prototype.hasOwnProperty.call(NUMWORD, w)) return NUMWORD[w];
    }
    return null;
  };
  const MON = { janvari: 1, farvari: 2, julai: 7, agast: 8, sitambar: 9, aktubar: 10, navambar: 11, disambar: 12, 'जनवरी': 1, 'फरवरी': 2, 'मार्च': 3, 'अप्रैल': 4, 'मई': 5, 'जून': 6, 'जुलाई': 7, 'अगस्त': 8, 'सितंबर': 9, 'सितम्बर': 9, 'अक्टूबर': 10, 'अक्तूबर': 10, 'नवंबर': 11, 'नवम्बर': 11, 'दिसंबर': 12, 'दिसम्बर': 12 };
  const MONTH_ONLY = new RegExp('^' + MONTH + '$', 'i');
  const dateParts = (v) => {
    const t = folded(String(v)).toLowerCase();
    let m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
    if (m) return { d: +m[3], m: +m[2], y: +m[1] };
    m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t);
    if (m) return { d: +m[1], m: +m[2], y: m[3].length === 2 ? 2000 + Number(m[3]) : +m[3] };
    let mo = 0;
    for (const w of t.match(/[\p{L}\p{M}]+/gu) || []) {
      if (Object.prototype.hasOwnProperty.call(MON, w)) { mo = MON[w]; break; }
      if (MONTH_ONLY.test(w)) { mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(w.slice(0, 3)) + 1; break; }
    }
    const day = /(?<!\d)(\d{1,2})(?!\d)/.exec(t), yr = /(?<!\d)(\d{4})(?!\d)/.exec(t);
    return mo && day ? { d: +day[1], m: mo, y: yr ? +yr[1] : null } : null;
  };
  /* Same fact? A date without a year is not the same as a dated year: the difference is shown, never hidden. */
  function sameFact(old, c) {
    if (c.category === 'Budget' && amount(old.value) !== null && amount(c.value) !== null) return amount(old.value) === amount(c.value);
    if (c.key === 'date') { const a = dateParts(old.value), b = dateParts(c.value); if (a && b) return a.d === b.d && a.m === b.m && a.y === b.y; }
    if (c.key === 'pagecount' || c.key === 'm:revisions') { const a = countOf(old.value), b = countOf(c.value); if (a !== null && b !== null) return a === b; }
    return norm(old.value) === norm(c.value);
  }
  /* What a change can do to price and delivery date. These are PROMPTS for the freelancer to fill in, never a guess at an amount. */
  function impactOf(type, c) {
    const money = '[amount, or "no change"]', days = '[extra days or a new date, or "no change"]';
    if (type === 'removed') return { cost: 'Does the price go down? ' + money + ' Say if finished work on this item is still billable.', time: 'Does the delivery date move earlier? ' + days };
    if (c.key === 'budget') return { cost: 'Is the new amount the total budget, or extra on top of the earlier amount? [total / extra]', time: 'Does the agreed scope still fit this amount? [yes / no, and what changes]' };
    if (c.key === 'date' || c.key === 'looseDate') return { cost: 'Is a rush fee needed for this date? [amount, or "none"]', time: 'Can this date be met? [yes / the date you can commit to]' };
    if (c.key === 'm:revisions') return { cost: 'Are the extra rounds free or charged? [free / amount per round]', time: 'Do extra rounds move the delivery date? ' + days };
    if (c.key === 'm:hosting') return { cost: 'Who pays for hosting and the domain? [client / you / included in the price]', time: 'Must it be set up before launch? [yes / no, and by when]' };
    if (c.key === 'approver') return { cost: '', time: 'Work waits for this person\'s approval. Do they know? [yes / no]' };
    if (c.category === 'Responsibility') return { cost: 'Does this change the price? ' + money, time: 'By what date must the client supply it? [date]' };
    return { cost: 'Extra cost for this? ' + money, time: 'Does it move the delivery date? ' + days };
  }
  function compare(state, message) {
    const text = clip(message);
    const have = state.claims.filter((c) => !c.dropped && c.label === 'Confirmed');
    const seen = new Set(), items = [];
    for (const c of threadExtract(text, state.sources.length, state)) {
      if (c.label === 'Missing') continue;
      let it;
      if (c.origin === 'self') it = { type: 'open', field: c.field, was: '', now: 'Proposed by you in chat, not confirmed by the client: ' + (c.category === 'Vague wording' ? c.field : c.value.toLowerCase().includes(c.field.toLowerCase()) ? c.value : c.field + ': ' + c.value), selfProposed: true };
      else if (c.label !== 'Confirmed') it = { type: 'open', field: c.field, was: '', now: c.category === 'Vague wording' ? c.field : c.value };
      else {
        const old = have.find((x) => x.key === c.key);
        if (!old) it = { type: 'added', field: c.field, was: '', now: showClaim(c) };
        else if (c.category === 'Feature' || c.category === 'Deliverable') {
          if (!!old.excluded === !!c.excluded) it = { type: 'same', field: c.field, was: showClaim(old), now: showClaim(c) };
          else it = c.excluded ? { type: 'removed', field: c.field, was: 'in the brief', now: 'out of scope' } : { type: 'changed', field: c.field, was: 'out of scope', now: 'now wanted' };
        } else it = sameFact(old, c) && !!old.excluded === !!c.excluded ? { type: 'same', field: c.field, was: old.value, now: showClaim(c) } : { type: 'changed', field: c.field, was: old.value, now: c.value };
      }
      const id = it.type + '|' + it.field + '|' + it.now;
      if (seen.has(id)) continue;
      seen.add(id);
      const imp = it.type === 'added' || it.type === 'changed' || it.type === 'removed' ? impactOf(it.type, c) : { cost: '', time: '' };
      items.push(Object.assign(it, { quote: c.quote, cost: imp.cost, time: imp.time }));
    }
    const rank = { removed: 0, changed: 1, added: 2, open: 3, same: 4 };
    return items.sort((a, b) => rank[a.type] - rank[b.type]);
  }
  function changeNote(items) {
    if (!items.length) return 'No change found in the latest message. Please read it yourself.';
    const part = (title, type, fmt) => {
      const l = items.filter((i) => i.type === type);
      if (!l.length) return [];
      const rows = [];
      for (const i of l) {
        rows.push('- ' + fmt(i) + ' (you wrote: "' + i.quote + '")');
        if (i.cost) rows.push('    Cost: ' + i.cost);
        if (i.time) rows.push('    Timeline: ' + i.time);
      }
      return [title, ...rows, ''];
    };
    const lines = ['CHANGE NOTE (draft, for approval)', 'Your latest message changes the brief. Please check each item.', '',
      ...part('Added', 'added', (i) => i.now), ...part('Changed', 'changed', (i) => i.field + ': ' + i.was + ' -> ' + i.now),
      ...part('Removed from scope', 'removed', (i) => i.field + ' is now out of scope'), ...part('Not settled yet, please answer', 'open', (i) => i.now),
      ...part('Already in the brief, no change', 'same', (i) => i.now)];
    if (items.some((i) => i.type !== 'same' && i.type !== 'open')) lines.push('Added or changed items can affect the price and the delivery date. Please reply "approved", or tell me which items to leave out. Work on these items starts only after you approve.');
    return lines.join('\n').trim();
  }

  /* Source coverage spans for UI highlighting: non-dropped verified claims mapped to priority highlight kinds. */
  function sourceSpans(state, sourceIdx) {
    if (!state || !Array.isArray(state.claims) || !Array.isArray(state.sources)) return [];
    const text = state.sources[sourceIdx];
    if (typeof text !== 'string') return [];
    const out = [];
    for (const c of state.claims) {
      if (c.dropped || c.source !== sourceIdx) continue;
      if (typeof c.start !== 'number' || typeof c.end !== 'number' || c.start < 0 || c.end <= c.start || c.end > text.length) continue;
      if (c.origin !== 'self' && !verify(c, state.sources)) continue;
      const kind = c.origin === 'self' ? 'self' : c.label === 'Confirmed' ? (c.excluded ? 'excl' : 'ok') : 'unclear';
      out.push({ start: c.start, end: c.end, kind, id: c.id, field: c.field, label: c.label });
    }
    return out;
  }

  /* Hooks for the optional AI Second Read gate (ai.js). The rules, not the AI, decide polarity and vagueness. */
  function polarityAt(text, start, end) {
    const s = sentences(text).find((x) => x.start <= start && start < x.end);
    return s ? polarity(s.text, start - s.start, Math.min(end, s.end) - s.start) : 'plain';
  }
  function isVague(t) {
    return Object.keys(VAGUE).some((p) => all(re(p), t).length > 0) || Object.keys(VAGUE_HI).some((p) => all(ure(p), t).length > 0);
  }
  /* ---- Language-aware client hints ----
     A short Hinglish or Hindi line shown beside each English question on the client's form. The English question is never changed.
     Hints are fixed translations of this file's own question templates; a question that matches no template gets no hint. */
  const DEVA = /[ऄ-हक़-ॡ]/;
  const HINGLISH_STRONG = /\b(?:chahiye|chahie|chaiye|humein|hamein|mujhe|banwana|banwani|zaroorat|zarurat|hazaar|nahi|nahin)\b/i;
  const HINGLISH_WEAK = ['hai', 'hain', 'aur', 'bhi', 'mein', 'liye', 'karna', 'karo', 'hoga', 'hogi', 'wala', 'wali', 'apna', 'apni', 'aap', 'hum', 'hamara', 'humare', 'tak', 'lekin', 'kya', 'sakta', 'dena', 'denge', 'pehle', 'jaldi'];
  /* Which hint script suits what the client wrote: 'hindi' (Devanagari), 'hinglish' (Romanized) or '' (no suggestion). */
  function hintLang(state) {
    const text = ((state && state.sources) || []).join('\n');
    if (DEVA.test(text)) return 'hindi';
    if (HINGLISH_STRONG.test(text)) return 'hinglish';
    const found = new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter((w) => HINGLISH_WEAK.includes(w)));
    return found.size >= 2 ? 'hinglish' : '';
  }
  /* [Hinglish, Hindi] */
  const HINT_READINGS = {
    'clean and minimal': ['saaf aur sada', 'साफ़ और सादा'],
    'bold and colourful': ['gehre rang, rangeen', 'गहरे रंग, रंगीन'],
    'similar to a website you can share': ['aapki bheji kisi website jaisa', 'आपकी भेजी किसी वेबसाइट जैसा'],
    'very few pages': ['bahut kam pages', 'बहुत कम पेज'],
    'a plain visual design': ['sada design', 'सादा डिज़ाइन'],
    'easy for you to update yourself': ['aap khud aasani se update kar sakein', 'आप खुद आसानी से अपडेट कर सकें'],
    'formal and corporate': ['formal, office jaisa', 'औपचारिक, ऑफ़िस जैसा'],
    'polished but friendly': ['saleeke wala par apnapan', 'सलीकेदार पर अपनापन वाला'],
    'similar to a competitor you can name': ['kisi competitor jaisa (naam batayein)', 'किसी प्रतिस्पर्धी जैसा (नाम बताएं)'],
    'lots of empty space': ['kaafi khali jagah', 'काफ़ी खाली जगह'],
    'few colours': ['kam rang', 'कम रंग'],
    'black and white': ['kaala aur safed', 'काला और सफ़ेद'],
    'few elements on each page': ['har page par kam cheezein', 'हर पेज पर कम चीज़ें'],
    'elegant and quiet': ['shaant aur sundar', 'शांत और सुंदर'],
    'bright and playful': ['chamakdar aur mazedaar', 'चमकीला और मज़ेदार'],
    'dark and elegant': ['gehra aur shaandaar', 'गहरा और शानदार'],
    'light and spacious': ['halka aur khula-khula', 'हल्का और खुला-खुला'],
    'similar to a brand you can name': ['kisi brand jaisa (naam batayein)', 'किसी ब्रांड जैसा (नाम बताएं)'],
    'works well on phones': ['phone par achha chale', 'फ़ोन पर अच्छा चले'],
    'visitors finish the main task in a few clicks': ['kuch hi clicks mein mukhya kaam ho jaye', 'कुछ ही क्लिक में मुख्य काम हो जाए'],
    'you can update it yourself': ['aap khud update kar sakein', 'आप खुद अपडेट कर सकें'],
    'pages load quickly': ['pages jaldi khulein', 'पेज जल्दी खुलें'],
    'delivered soon': ['kaam jaldi mile', 'काम जल्दी मिले'],
    'both': ['dono', 'दोनों'],
    'within one week': ['ek hafte ke andar', 'एक हफ़्ते के अंदर'],
    'within one month': ['ek mahine ke andar', 'एक महीने के अंदर'],
    'tied to an event on a date you can give': ['kisi event se juda (tareekh batayein)', 'किसी आयोजन से जुड़ा (तारीख बताएं)'],
    'a fixed maximum amount': ['ek tay adhiktam rakam', 'एक तय अधिकतम रकम'],
    'the lowest-cost version first, extras later': ['pehle sabse sasta version, baaki baad mein', 'पहले सबसे सस्ता रूप, बाकी बाद में'],
    'open to quotes in a range you can give': ['ek range batayein, usmein quote lenge', 'एक सीमा बताएं, उसमें कोटेशन लेंगे'],
    'the list is complete': ['list poori hai', 'सूची पूरी है'],
    'there are more items you will name': ['aur cheezein hain, aap batayenge', 'और चीज़ें हैं, आप बताएंगे'],
    'only the essential pages': ['sirf zaroori pages', 'सिर्फ़ ज़रूरी पेज'],
    'a plain design': ['sada design', 'सादा डिज़ाइन'],
    'no extra functions for now': ['abhi koi extra feature nahi', 'अभी कोई अतिरिक्त सुविधा नहीं'],
    'pages load faster than today': ['pages aaj se tez khulein', 'पेज आज से तेज़ खुलें'],
    'the work is delivered sooner': ['kaam pehle mil jaye', 'काम पहले मिल जाए'],
    'visitors finish a task in fewer steps': ['kam steps mein kaam ho', 'कम चरणों में काम हो'],
    'consistent colours and fonts': ['har jagah ek jaise rang aur font', 'हर जगह एक जैसे रंग और फ़ॉन्ट'],
    'smoother layout on phones': ['phone par behtar layout', 'फ़ोन पर बेहतर लेआउट'],
    'similar look': ['dikhne mein waisa', 'दिखने में वैसा'],
    'similar functions': ['kaam waise hi', 'काम वैसे ही'],
    'both, for a website you can name': ['dono (website ka naam batayein)', 'दोनों (वेबसाइट का नाम बताएं)'],
    'reliable with no errors': ['bharosemand, bina galti ke', 'भरोसेमंद, बिना गलती के'],
    'a more convincing design': ['zyada asardaar design', 'ज़्यादा असरदार डिज़ाइन'],
    'bringing in more enquiries': ['zyada enquiries aayein', 'ज़्यादा पूछताछ आए'],
    'animations': ['animation', 'एनिमेशन'],
    'forms or tools visitors use': ['form ya tool jo log istemal karein', 'फ़ॉर्म या टूल जो लोग इस्तेमाल करें'],
    'accounts or live content': ['user account ya live content', 'यूज़र अकाउंट या लाइव कंटेंट'],
    'an exact number you can give': ['sahi ginti batayein', 'सही गिनती बताएं'],
    'a rough range': ['andaazan range', 'अनुमानित सीमा'],
    'describe the layout and style in a few sentences': ['layout aur style kuch lines mein likhein', 'लेआउट और स्टाइल कुछ पंक्तियों में लिखें'],
    'share 1-2 example websites you like': ['pasand ki 1-2 websites bhejein', 'पसंद की 1-2 वेबसाइट भेजें'],
    'include it in this project': ['is project mein shamil karein', 'इस प्रोजेक्ट में शामिल करें'],
    'leave it out for now': ['abhi chhod dein', 'अभी छोड़ दें'],
    'decide later, on a date you can give': ['baad mein tay karein (tareekh batayein)', 'बाद में तय करें (तारीख बताएं)'],
    'a plain version that simply works': ['sada version jo bas theek chale', 'सादा रूप जो बस ठीक चले'],
    'a good-looking version without extras': ['dikhne mein achha, bina extra ke', 'दिखने में अच्छा, बिना अतिरिक्त चीज़ों के']
  };
  /* Every reading the rules can offer; the tests use it to check that each one has a translation. */
  const vagueReadings = () => [...new Set(Object.values(VAGUE).concat(Object.values(VAGUE_HI)).flatMap((v) => v[2]))];
  const HINT_FIXED = {
    'What exactly should we build (for example a website, an app or a logo)?': ['Humein kya banana hai (website, app ya logo)?', 'हमें क्या बनाना है (वेबसाइट, ऐप या लोगो)?'],
    'Which pages do you need, and how many?': ['Kaun-kaun se pages chahiye, aur kitne?', 'कौन-कौन से पेज चाहिए, और कितने?'],
    'What must visitors be able to do on it?': ['Aane wale log ismein kya-kya kar sakein?', 'आने वाले लोग इसमें क्या-क्या कर सकें?'],
    'Should customers pay online, or only send a request?': ['Customer online payment karein, ya sirf request bhejein?', 'ग्राहक ऑनलाइन भुगतान करें, या सिर्फ़ अनुरोध भेजें?'],
    'Should the app run on Android, on iPhone, in a web browser, or on more than one of these?': ['App kahan chale: Android, iPhone, browser, ya ek se zyada?', 'ऐप कहाँ चले: एंड्रॉइड, आईफ़ोन, ब्राउज़र, या एक से ज़्यादा?'],
    'Who will write the text for each page?': ['Har page ka text kaun likhega?', 'हर पेज का टेक्स्ट कौन लिखेगा?'],
    'Who will provide the photos, logo and other images?': ['Photos, logo aur baaki images kaun dega?', 'फ़ोटो, लोगो और बाकी तस्वीरें कौन देगा?'],
    'What date must this be finished?': ['Kaam kis tareekh tak poora hona chahiye?', 'काम किस तारीख तक पूरा होना चाहिए?'],
    'What is your budget?': ['Aapka budget kitna hai?', 'आपका बजट कितना है?'],
    'How many rounds of changes should be included?': ['Kitni baar badlav shamil hon?', 'कितनी बार बदलाव शामिल हों?'],
    'Do you already have a domain and hosting, and who will pay for them?': ['Domain aur hosting pehle se hai? Uska paisa kaun dega?', 'डोमेन और होस्टिंग पहले से है? उसका पैसा कौन देगा?'],
    'How will we both know the work is finished?': ['Kaam poora hua, yeh hum dono kaise maanenge?', 'काम पूरा हुआ, यह हम दोनों कैसे मानेंगे?'],
    'Who gives final approval?': ['Aakhri approval kaun dega?', 'आखिरी मंज़ूरी कौन देगा?'],
    'What visual style do you want? An example link would help.': ['Design kaisa chahiye? Koi example link bhejein.', 'डिज़ाइन कैसा चाहिए? कोई उदाहरण लिंक भेजें।'],
    'What should we follow from that reference (layout, colours, features, or tone)?': ['Us example se kya lena hai: layout, rang, features ya andaaz?', 'उस उदाहरण से क्या लेना है: लेआउट, रंग, सुविधाएँ या अंदाज़?'],
    'Is this your current site or a reference?': ['Yeh aapki abhi wali site hai ya sirf example?', 'यह आपकी मौजूदा साइट है या सिर्फ़ उदाहरण?']
  };
  const FIELD_HINT = { 'budget': ['budget', 'बजट'], 'date': ['tareekh', 'तारीख'], 'deadline': ['deadline', 'समय-सीमा'], 'number of pages': ['pages ki ginti', 'पेजों की गिनती'], 'approver': ['approval dene wale', 'मंज़ूरी देने वाले'], 'revisions': ['badlav ki ginti', 'बदलाव की गिनती'] };
  /* Templates that carry a word of the client's own, or a name. Each entry: [pattern on the English question, (match, lang index) => hint]. */
  const HINT_PATTERNS = [
    [/^What exact calendar date do you mean by "(.+)"\?$/, (m, i) => ['"' + m[1] + '" se kaunsi pakki tareekh?', '"' + m[1] + '" से कौन-सी पक्की तारीख?'][i]],
    [/^You wrote "(.+)"\. What exact calendar date must this be live\?$/, (m, i) => ['Aapne "' + m[1] + '" likha. Kis pakki tareekh tak live karna hai?', 'आपने "' + m[1] + '" लिखा। किस पक्की तारीख तक लाइव करना है?'][i]],
    [/^Should (.+) be part of this project\? You wrote /, (m, i) => ['Kya "' + m[1] + '" is project mein chahiye?', 'क्या "' + m[1] + '" इस प्रोजेक्ट में चाहिए?'][i]],
    [/^How many pages exactly\? You wrote /, (m, i) => ['Theek-theek kitne pages?', 'ठीक-ठीक कितने पेज?'][i]],
    [/^Is "(.+)" a firm date\? You wrote /, (m, i) => ['Kya "' + m[1] + '" pakki tareekh hai?', 'क्या "' + m[1] + '" पक्की तारीख है?'][i]],
    [/^What is the firm budget\? You wrote /, (m, i) => ['Pakka budget kitna hai?', 'पक्का बजट कितना है?'][i]],
    [/^Please confirm who is responsible here: /, (m, i) => ['Yeh kaam kiski zimmedari hai, confirm karein.', 'यह काम किसकी ज़िम्मेदारी है, पुष्टि करें।'][i]],
    [/^Who gives final approval\? You wrote /, (m, i) => ['Aakhri approval kaun dega?', 'आखिरी मंज़ूरी कौन देगा?'][i]],
    [/^Please confirm who arranges and pays for the hosting and domain: /, (m, i) => ['Hosting aur domain kaun lega aur paisa kaun dega?', 'होस्टिंग और डोमेन कौन लेगा और पैसा कौन देगा?'][i]],
    [/^For "(.+)", can you share the exact link /, (m, i) => ['"' + m[1] + '" ka link bhejein aur batayein kya lena hai: layout, rang, features ya andaaz.', '"' + m[1] + '" का लिंक भेजें और बताएं क्या लेना है: लेआउट, रंग, सुविधाएँ या अंदाज़।'][i]],
    [/^(?:You proposed|We suggested) "(.+?)"(?: in chat)? (?:—|-)/, (m, i) => ['Humne "' + m[1] + '" suggest kiya tha. Kya aap ise pakka karte hain?', 'हमने "' + m[1] + '" सुझाया था। क्या आप इसे पक्का करते हैं?'][i]],
    [/^You gave different answers about (.+?): "[\s\S]*Which is correct\?$/, (m, i) => { const f = FIELD_HINT[m[1]] ? FIELD_HINT[m[1]][i] : '"' + m[1] + '"'; return [f + ' ke baare mein do alag jawab mile hain. Kaunsa sahi hai?', f + ' के बारे में दो अलग जवाब मिले हैं। कौन-सा सही है?'][i]; }],
    [/^Please confirm[:.] /, (m, i) => ['Kripya ise confirm karein.', 'कृपया इसकी पुष्टि करें।'][i]]
  ];
  /* The (a), (b), (c) of a vague-word question, translated under the same letters, so "b" means the same in both lines. */
  function choiceHint(question, i) {
    const m = /^(?:When you say "(.+?)", do you mean: |You mentioned "(.+?)" — could you share what you picture: )/.exec(question);
    if (!m) return null;
    const word = m[1] || m[2];
    const opts = parseChoices(question);
    const list = opts.length && opts.every((o) => HINT_READINGS[o.text]) ? ' ' + opts.map((o) => '(' + o.key + ') ' + HINT_READINGS[o.text][i]).join(', ') : '';
    return ['"' + word + '" se aapka kya matlab hai?', '"' + word + '" से आपका क्या मतलब है?'][i] + list;
  }
  /* claim: a question claim (or the question string). lang: 'hindi' or 'hinglish'. Returns '' when there is no translation. */
  function questionHint(claim, lang) {
    const q = String((claim && claim.question !== undefined ? claim.question : claim) || ''), i = lang === 'hindi' ? 1 : 0;
    if (Object.prototype.hasOwnProperty.call(HINT_FIXED, q)) return HINT_FIXED[q][i];
    const choice = choiceHint(q, i);
    if (choice) return choice;
    for (const [rx, make] of HINT_PATTERNS) { const m = rx.exec(q); if (m) return make(m, i); }
    return '';
  }

  /* ---- Scope Evolution Timeline ----
     Replies and conflict choices change claims in place, so each step is recorded when it happens: take snapshot(state) before a
     change and call record(state, kind, before) after it. state.history is plain data and is saved with the review. */
  const statusOf = (c) => c.dropped || c.label === 'Missing' ? 'gone' : c.conflict ? 'conflict' : c.label === 'Confirmed' ? (c.excluded ? 'excluded' : 'confirmed') : 'open';
  function snapshot(state) {
    return new Map(state.claims.map((c) => [c, { s: statusOf(c), key: c.key, value: c.value, excluded: !!c.excluded, conflict: c.conflict || '' }]));
  }
  const where = (c) => c.source === null || c.source === undefined || c.origin === 'user' ? 'added or edited by you' : c.source === 0 ? 'request' : 'reply ' + c.source;
  /* A history item keeps the quote position only for the client's own words, so a user's edit never looks like a quote. */
  const entry = (type, c, extra) => Object.assign({ type, field: c.field, text: c.excluded && !/^Not wanted/.test(c.value) ? 'Not wanted: ' + c.field + ' (' + c.value + ')' : showClaim(c), by: c.origin === 'user' || c.source === null ? 'you' : '' },
    c.origin !== 'user' && c.source !== null && c.quote ? { source: c.source, start: c.start, end: c.end, quote: c.quote } : { source: null, start: -1, end: -1, quote: '' }, extra || {});
  function changesSince(state, before) {
    const items = [], now = state.claims, old = [...before.values()];
    for (const c of now) {
      const s = statusOf(c), b = before.get(c), was = b ? b.s : 'gone';
      if (s === 'confirmed' || s === 'excluded') {
        if (was === s && b.value === c.value) continue;
        const flipped = old.some((o) => o.key === c.key && o.excluded !== !!c.excluded && (o.s === 'confirmed' || o.s === 'excluded' || o.s === 'conflict'));
        items.push(entry(s, c, { flipped }));
      } else if (was === 'confirmed' || was === 'excluded') {
        if (s === 'open') items.push(entry('reopened', c));
        else if (s === 'gone') items.push(entry('removed', c));
      }
    }
    const keys = new Set(now.filter((c) => statusOf(c) === 'conflict').map((c) => c.conflict));
    for (const k of keys) {
      const group = now.filter((c) => statusOf(c) === 'conflict' && c.conflict === k);
      if (group.every((c) => before.has(c) && before.get(c).s === 'conflict')) continue;
      const newest = group.reduce((a, b) => (b.source || 0) >= (a.source || 0) ? b : a);
      items.push(entry('conflict', newest, { text: group.map((c) => (c.category === 'Feature' || c.category === 'Deliverable' ? (c.excluded ? 'not wanted ' : 'wanted ') : '') + '"' + (c.quote || c.value) + '" (' + where(c) + ')').join(' vs ') }));
    }
    for (const k of new Set(old.filter((o) => o.s === 'conflict').map((o) => o.conflict))) {
      if (keys.has(k)) continue;
      const kept = now.find((c) => c.key === k && (statusOf(c) === 'confirmed' || statusOf(c) === 'excluded'));
      const any = kept || now.find((c) => c.key === k);
      if (any) items.push(entry('resolved', any, kept ? { text: 'Kept: ' + showClaim(kept) } : { text: 'No statement was kept', source: null, start: -1, end: -1, quote: '' }));
    }
    return items;
  }
  const openCount = (state) => state.claims.filter((c) => !c.dropped && (c.label !== 'Confirmed' || c.conflict)).length;
  /* kind: 'request' | 'reply' | 'change' (adopted scope change) | 'resolve' | 'edit' (yours) | 'ai'. */
  function record(state, kind, before, extra) {
    const items = changesSince(state, before);
    const history = state.history || (state.history = []);
    if (!items.length && (kind === 'edit' || kind === 'resolve' || kind === 'ai')) return;
    const last = history[history.length - 1];
    if (kind === 'edit' && last && last.kind === 'edit') { last.items.push(...items); last.open = openCount(state); return; }
    history.push(Object.assign({ kind, items, open: openCount(state) }, extra || {}));
  }
  /* A seal step lists what differs from the previous seal. handEdited: the sealed text was typed over, so it may differ from the points. */
  function recordSeal(state, seal) {
    const history = (state.history || (state.history = [])).filter((h) => !(h.kind === 'seal' && h.id === seal.id));
    const frozen = state.claims.filter((c) => statusOf(c) === 'confirmed' || statusOf(c) === 'excluded').map((c) => entry(statusOf(c), c, { key: c.key }));
    /* Points that are in conflict or reopened at this seal were not removed, so the timeline must not call them that. */
    const unsettled = {};
    for (const c of state.claims) if (statusOf(c) === 'conflict' || statusOf(c) === 'open') unsettled[c.key] = statusOf(c) === 'conflict' ? 'conflict' : unsettled[c.key] || 'reopened';
    history.push({ unsettled, kind: 'seal', id: seal.id, date: seal.date || '', supersedes: seal.supersedes || '', handEdited: !!seal.handEdited, frozen, items: [], open: openCount(state) });
    state.history = history;
  }
  /* Display data, oldest first. Nothing here changes the state. */
  function timeline(state) {
    if (!state || !Array.isArray(state.claims)) return [];
    const history = state.history || [], out = [];
    if (!history.length || history[0].kind !== 'request') out.push({ kind: 'unrecorded', title: 'Earlier steps', note: 'This review was saved before the timeline existed, so its earlier steps were not recorded.', items: [], open: null });
    let seals = 0, previous = null;
    for (const h of history) {
      const step = { kind: h.kind, title: '', note: '', items: h.items, open: h.open };
      if (h.kind === 'request') step.title = state.thread && state.thread.isThread ? 'Original chat' : 'Original request';
      else if (h.kind === 'reply') step.title = 'Client reply ' + h.source;
      else if (h.kind === 'change') step.title = 'Scope change adopted (client reply ' + h.source + ')';
      else if (h.kind === 'resolve') step.title = 'Conflict resolved by you';
      else if (h.kind === 'edit') { step.title = 'Your edits'; step.note = 'Made by you, not said by the client.'; }
      else if (h.kind === 'ai') step.title = 'AI Second Read';
      else if (h.kind === 'seal') {
        seals++;
        step.title = 'Seal #' + seals + ': ' + h.id;
        const id = (x) => x.type + '|' + x.field + '|' + x.text;
        const had = new Set((previous || []).map(id)), has = new Set(h.frozen.map(id));
        step.items = previous ? h.frozen.filter((x) => !had.has(id(x))).concat(previous.filter((x) => !has.has(id(x))).map((x) => {
          const now = (h.unsettled || {})[x.key];
          return Object.assign({}, x, now ? { type: now, text: x.text + ' (settled at the last seal, ' + (now === 'conflict' ? 'in conflict' : 'open') + ' at this one)' } : { type: 'removed' });
        })) : h.frozen;
        step.note = [previous ? 'Changes since Seal #' + (seals - 1) + '.' : 'Points settled at the first seal.', h.date ? 'Dated ' + h.date + '.' : '', h.supersedes ? 'Replaces ' + h.supersedes + '.' : '',
          h.handEdited ? 'The brief text had been edited by hand, so read the sealed text: it may differ from this list.' : ''].filter(Boolean).join(' ');
        previous = h.frozen;
      }
      out.push(step);
    }
    return out;
  }

  /* ---- Unsupported-language notice ----
     The rules read English, Romanized Hinglish and Devanagari Hindi only. When a pasted request is clearly in something else and the rules
     found nothing in it, the page says so instead of showing an empty review that looks like "the client asked for nothing".
     This never adds a claim: analyze() is not touched, and unsupportedLang() only reads the finished state.
     Two cases, both conservative (a false alarm on a supported request is worse than a missed notice):
       1. Another script (Tamil, Telugu, Kannada, Malayalam, Bengali, Arabic, Cyrillic, CJK ...) holds more of the letters than Latin and
          Devanagari together, and no point was extracted from the request.
       2. Latin script with no English or Hinglish word from the lists below, no Devanagari, no point extracted, and at least two common
          words of Spanish, French, German, Portuguese or Italian. A bare "Hello" or a made-up word is NOT flagged. */
  const UNSUPPORTED_MESSAGE = 'Language not recognised. Rules support English, Romanized Hinglish, Devanagari Hindi, Marathi and Tamil only; other languages are not parsed so nothing is guessed. You can try the optional AI Second Read below with your own Groq key (untested against the live API).';
  const FOREIGN_SCRIPTS = [['Telugu', 'Telugu'], ['Kannada', 'Kannada'], ['Malayalam', 'Malayalam'], ['Bengali', 'Bengali'], ['Gujarati', 'Gujarati'], ['Gurmukhi', 'Gurmukhi (Punjabi)'], ['Oriya', 'Odia'], ['Sinhala', 'Sinhala'], ['Arabic', 'Arabic'], ['Cyrillic', 'Cyrillic'], ['Greek', 'Greek'], ['Hebrew', 'Hebrew'], ['Thai', 'Thai'], ['Han', 'CJK'], ['Hiragana', 'CJK'], ['Katakana', 'CJK'], ['Hangul', 'CJK'], ['Georgian', 'Georgian'], ['Armenian', 'Armenian']]
    .map(([sc, label]) => ({ label, re: new RegExp('\\p{Script=' + sc + '}', 'gu') }));
  const LATIN_RE = /\p{Script=Latin}/gu, DEVA_RE = /\p{Script=Devanagari}/gu;
  /* Function words only, and none that is also common in Spanish, French, German, Portuguese or Italian (so no "a", "no", "on", "was", "die"). */
  const EN_WORDS = new Set('the and we our need needs want wants wanted with for is are were please would should could have has had this that these those from you your it its not but be been can my to of by if they their there what which who how when where about into just some any each more'.split(' '));
  const FOREIGN_WORDS = new Set(('el los las una unos unas para con por que necesitamos necesito queremos quiero nuestro nuestra sitio presupuesto pedidos formulario panadería tienda está son del muy más sin como también pero ' +
    'les des du pour avec sans besoin nous notre nos votre vos formulaire commande boulangerie est pas ou mais très aussi une ' +
    'wir brauchen eine einen einem ein der das und ist nicht für mit unsere unser webseite bäckerei bestellformular haben möchten bitte auch aber sehr ohne ' +
    'nós precisamos uma não orçamento padaria são muito também mas ' +
    'noi abbiamo bisogno per non gli sito panetteria sono molto anche ma ' +
    'de la le un').split(' '));
  function unsupportedLang(state) {
    const none = { unsupported: false, script: '', message: '' };
    const text = state && Array.isArray(state.sources) && typeof state.sources[0] === 'string' ? state.sources[0] : '';
    if (!text.trim() || !Array.isArray(state.claims)) return none;
    /* Anything the rules extracted from the request itself (not the Missing checklist, not your own or the AI's additions) means the text was read. */
    if (state.claims.some((c) => c && !c.dropped && c.source === 0 && c.label !== 'Missing' && c.origin !== 'user' && c.origin !== 'ai')) return none;
    const count = (r) => (text.match(r) || []).length;
    const latin = count(LATIN_RE), deva = count(DEVA_RE);
    const other = FOREIGN_SCRIPTS.reduce((m, f) => { m[f.label] = (m[f.label] || 0) + count(f.re); return m; }, {});
    const top = Object.keys(other).sort((a, b) => other[b] - other[a])[0], foreign = other[top] ? Object.values(other).reduce((a, b) => a + b, 0) : 0;
    const yes = (script) => ({ unsupported: true, script, message: UNSUPPORTED_MESSAGE });
    if (foreign > 0 && foreign > latin + deva) return yes(top);
    if (foreign === 0 && deva === 0 && latin > 0) {
      const words = (text.toLowerCase().match(/[\p{L}\p{M}]+/gu) || []);
      if (HINGLISH_STRONG.test(text) || words.some((w) => EN_WORDS.has(w) || HINGLISH_WEAK.includes(w))) return none;
      if (words.filter((w) => FOREIGN_WORDS.has(w)).length >= 2) return yes('Latin');
    }
    return none;
  }
  /* WhatsApp .txt export cleanup. It only prepares the text that goes into the request box; the review then reads that text as if it
     had been pasted, so every quote is checked against it. */
  const CHAT_MAX_BYTES = 2 * 1024 * 1024;
  const INVISIBLE = /[\ufeff\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
  /* A whole message that WhatsApp wrote in place of words. A person's sentence that only mentions one of these is kept. */
  const CHAT_NOISE = [
    /^messages (?:and calls )?are end-to-end encrypted(?:\.(?:\s+(?:no one|only people|nobody|tap|click|learn)\b.*)?)?$/i,
    /^<?(?:media|image|video|audio|sticker|document|gif|contact card) omitted>?$/i,
    /^.*\.[a-z0-9]{2,5}\b.*\bdocument omitted$/i,
    /^(?:this message was deleted|you deleted this message)\.?$/i,
    /^missed (?:group )?(?:voice|video) call(?:[.,].*)?$/i
  ];
  /* "Asha changed the subject ..." has no "name:" in front on Android. iOS puts the group name there and marks the text with U+200E. */
  const CHAT_RENAMED = /^[^:]{0,60}?\bchanged (?:the|this) (?:subject|group description)\b/i;
  function cleanChatExport(raw, maxLen) {
    const limit = maxLen || MAX;
    const lines = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n').split('\n');
    const stamped = lines.some((l) => TS_CHAT.test(l.replace(INVISIBLE, '')));
    const messages = [];
    let removedNoise = 0;
    for (const original of lines) {
      const line = original.replace(INVISIBLE, '').replace(/\s+$/, '');
      const stamp = STAMP_AT.exec(line), sender = TS_CHAT.exec(line);
      let head = sender ? sender[0] : stamp ? stamp[0] : '';
      if (!stamped) {
        const plain = PLAIN_CHAT.exec(line);
        if (plain && !NON_SPEAKER.test(plain[1].trim())) head = plain[0];
      }
      const body = line.slice(head.length).trim();
      const marked = /[:\]-]\s*\u200e[^:]*$/.test(original);
      const noise = CHAT_NOISE.some((re) => re.test(body)) || (CHAT_RENAMED.test(body) && !!stamp && (!sender || marked));
      if (noise) removedNoise++;
      if (head || (noise && !messages.length)) messages.push({ head: noise && !sender ? '' : head, lines: noise ? [] : [line], noise });
      else if (noise) continue;
      else if (!messages.length) messages.push({ head: '', lines: [line], noise: false });
      else {
        const last = messages[messages.length - 1];
        /* A caption under "<Media omitted>" keeps its own sender, so it is never credited to the person who spoke before. */
        if (last.noise && line.trim()) { last.lines.push(last.head + line); last.noise = false; }
        else if (!last.noise) last.lines.push(line);
      }
    }
    const kept = messages.filter((m) => !m.noise && m.lines.join('').slice(m.head.length).trim() && !isSystem(m.lines[0]));
    const whole = kept.map((m) => m.lines.join('\n')).join('\n').trim();
    const usable = /[\p{L}\p{N}]/u.test(whole) && whole.indexOf('\u0000') === -1;
    if (!usable) return { text: '', droppedLines: 0, removedNoise, totalChars: 0 };
    if (whole.length <= limit) return { text: whole, droppedLines: 0, removedNoise, totalChars: whole.length };
    /* Too long: keep the newest whole messages, because final decisions are at the bottom of a chat. */
    const out = [];
    let size = 0, i = kept.length - 1;
    for (; i >= 0; i--) {
      const block = kept[i].lines.join('\n'), add = block.length + (out.length ? 1 : 0);
      if (size + add > limit) break;
      out.unshift(block); size += add;
    }
    if (!out.length) {
      /* The newest message alone is too long: keep its sender and as many of its last lines, or last words, as fit. */
      const m = kept[i], room = limit - m.head.length, tail = [];
      const body = [m.lines[0].slice(m.head.length)].concat(m.lines.slice(1));
      let used = 0;
      for (let k = body.length - 1; k >= 0 && used + body[k].length + (tail.length ? 1 : 0) <= room; k--) { used += body[k].length + (tail.length ? 1 : 0); tail.unshift(body[k]); }
      if (!tail.join('').trim() && room > 0) {
        const end = body[body.length - 1].slice(-room), space = end.indexOf(' ');
        tail.length = 0; tail.push(space > -1 && space < end.length - 1 ? end.slice(space + 1) : end.replace(/^[\udc00-\udfff]/, ''));
      }
      out.push(m.head + tail.join('\n').replace(/^\n+/, ''));
    }
    const text = out.join('\n').trim();
    return { text, droppedLines: Math.max(0, whole.split('\n').length - text.split('\n').length), removedNoise, totalChars: whole.length };
  }

  const api = { cleanChatExport, CHAT_MAX_BYTES, unsupportedLang, UNSUPPORTED_MESSAGE, hintLang, questionHint, vagueReadings, snapshot, record, recordSeal, timeline, parseShareHints, disputeSim, disputeScore, polarityAt, isVague, sourceSpans, parseThread, clip, clipWarning, defaultRoles, maskHeaders, noClient, NO_CLIENT_WARNING, unmarkedSpeakers, unresolvedSpeakers, SPEAKER_WARNING, repeatsLast, fold: folded, compare, changeNote, shareFragment, linkWarning, LINK_WARN, parseShare, parseShareBrief, parseChoices, bareAnswers, changeSummary, changeFragment, parseChange, changeLines, formatChangeApproval, quoteRisk, printSections, briefDigest, formatApproval, formatAnswers, audit, MAX, sentences, analyze, applyReply, resolve, questions, verify, unused, brief, checklist, message };
  if (typeof module !== 'undefined') module.exports = api; else root.BriefReady = api;
})(this);
