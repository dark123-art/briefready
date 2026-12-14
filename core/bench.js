/* BriefReady benchmark: 50 hand-labelled requests, the scorer and the report formatter.
   One file, used by Node (tests/benchmark.js, tests/bench.test.js) and by the browser (the "Run benchmark" button),
   so the two can never report different numbers. No network, no AI model, no randomness.

   LABELLING POLICY (written down before the engine was run on these cases)
   A "gold item" is a point a human freelancer would put on a scoping sheet, whether or not this tool has a pattern for it.
   Kinds: Deliverable, Feature, Pages, Platform, Date, Budget, Responsibility, Approval, Reference, Vague, Revisions, Hosting, Done.
   Deliverable and Feature are matched as one group ("Scope"), because a person does not care which of the two lists a word sits in.
   Status of a gold item:
     confirmed  stated plainly: no hedge, no approximation, no question. A polite "can you build X" is a request, so confirmed.
     excluded   the client says they do not want it (also "not yet" / "skip").
     unclear    hedged (maybe, shayad, optional, if budget allows), approximate (around, lagbhag, roughly, a range such as 15-20k),
                relative or festival dates (next week, before Diwali, in 3 months), vague adjectives, references without a link
                (similar to X), and anything the client has not settled.
     conflict   two incompatible statements about one single-valued fact (budget, date, page count) with no word that retracts the first.
   Specific rules: an exact calendar date is confirmed; a ceiling ("up to", "max", "tak") is a confirmed budget; a link or domain given
   as a reference is confirmed; a named platform counts whether it is the source or the target; a statement the client retracts ("not 5
   as I said earlier") is not extracted; follower or view counts are not budgets; company names, cities and background are not extracted.
   A gold quote is the shortest phrase that names the item. A detected item matches a gold item when it is in the same group and its
   character span overlaps the gold span. Matching is one-to-one, largest overlap first. Items the tool reports as Missing are questions,
   not extractions, so they are not scored. */
(function (root) {
  'use strict';

  /* Genuine labelling mistakes fixed after the first scored run. Empty means no label was changed after seeing results.
     Each entry: { id, was, now, why }. The first-run numbers are kept in README.md. */
  const LABEL_FIXES = [];
  /* Wording changed after the first scored run, only because the overlap check found a whole sentence equal to a unit-test input.
     The gold labels did not change. The new wording was not tried on the engine before it was chosen. */
  const TEXT_REWRITES = [
    { id: 'HG01', was: 'Blog nahi chahiye.', now: 'Blog bilkul nahi chahiye.', why: 'sentence was identical to an input in tests/hinglish.test.js' },
    { id: 'HG14', was: 'Nahi nahi, iski zaroorat nahi.', now: 'Nahi nahi, uski koi zaroorat nahi.', why: 'sentence was identical to an input in tests/hinglish.test.js' }
  ];

  /* [kind, status, quote, which occurrence of the quote (0 = first, optional)] */
  const CASES = [
    /* ---------------- English (20) ---------------- */
    { id: 'EN01', lang: 'en', tags: ['budget', 'date', 'outside'],
      text: "Hello! I run a small bakery in Pune and want a website where people can see our menu and order cakes online. Budget is Rs 40,000. Need it live by 15 March 2027. I'll send photos of the cakes.",
      gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'menu'], ['Feature', 'confirmed', 'order cakes online'], ['Budget', 'confirmed', 'Rs 40,000'], ['Date', 'confirmed', '15 March 2027'], ['Responsibility', 'confirmed', "I'll send photos of the cakes"]] },
    { id: 'EN02', lang: 'en', tags: ['vague', 'negation', 'hedge', 'budget', 'date'],
      text: "We're a yoga studio. Need a simple site, maybe 4-5 pages, with class booking and a WhatsApp button. We don't want any blog. Roughly 30k budget. Launch before Christmas would be ideal.",
      gold: [['Deliverable', 'confirmed', 'site'], ['Vague', 'unclear', 'simple'], ['Pages', 'unclear', 'maybe 4-5 pages'], ['Feature', 'confirmed', 'class booking'], ['Feature', 'confirmed', 'WhatsApp button'], ['Feature', 'excluded', 'blog'], ['Budget', 'unclear', 'Roughly 30k'], ['Date', 'unclear', 'before Christmas']] },
    { id: 'EN03', lang: 'en', tags: ['conflict', 'budget'],
      text: "Raj's message says the budget is $800, but Meera's note says the budget is $1,200. We need an online store for handmade candles with a shopping cart and Stripe payments, live by 1 June 2027.",
      gold: [['Budget', 'conflict', 'budget is $800'], ['Budget', 'conflict', 'budget is $1,200'], ['Deliverable', 'confirmed', 'online store'], ['Feature', 'confirmed', 'shopping cart'], ['Feature', 'confirmed', 'Stripe payments'], ['Date', 'confirmed', '1 June 2027']] },
    { id: 'EN04', lang: 'en', tags: ['reference'],
      text: 'We like how airbnb.com feels but with our own colours. Also something similar to the Calm app for the onboarding. It is a mobile app for iOS and Android for a meditation studio.',
      gold: [['Reference', 'confirmed', 'airbnb.com'], ['Reference', 'unclear', 'similar to the Calm app'], ['Deliverable', 'confirmed', 'mobile app'], ['Platform', 'confirmed', 'iOS'], ['Platform', 'confirmed', 'Android']] },
    { id: 'EN05', lang: 'en', tags: ['negation', 'date', 'outside'],
      text: 'We need a portfolio site for my photography. Pages: Home, About, Contact. No online shop and no login please, and skip the blog too. It will run on my own domain. Please deliver within three weeks.',
      gold: [['Deliverable', 'confirmed', 'portfolio site'], ['Pages', 'confirmed', 'Pages: Home, About, Contact'], ['Deliverable', 'excluded', 'online shop'], ['Feature', 'excluded', 'login'], ['Feature', 'excluded', 'blog'], ['Hosting', 'confirmed', 'my own domain'], ['Date', 'unclear', 'within three weeks']] },
    { id: 'EN06', lang: 'en', tags: ['hedge', 'budget', 'outside'],
      text: 'Could we maybe add a chatbot later? Not sure about payments yet. The core is a booking website for our dental clinic with appointment reminders by SMS. Budget up to Rs 1.5 lakh.',
      gold: [['Feature', 'unclear', 'chatbot'], ['Feature', 'unclear', 'payments'], ['Feature', 'confirmed', 'booking'], ['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'appointment reminders by SMS'], ['Budget', 'confirmed', 'up to Rs 1.5 lakh']] },
    { id: 'EN07', lang: 'en', tags: ['vague', 'outside'],
      text: 'I want a modern, clean and professional website that feels premium and loads fast. Something user-friendly, you know, nothing too complicated. It needs to look great on phones.',
      gold: [['Deliverable', 'confirmed', 'website'], ['Vague', 'unclear', 'modern'], ['Vague', 'unclear', 'clean'], ['Vague', 'unclear', 'professional'], ['Vague', 'unclear', 'premium'], ['Vague', 'unclear', 'fast'], ['Vague', 'unclear', 'user-friendly'], ['Vague', 'unclear', 'nothing too complicated'], ['Vague', 'unclear', 'look great']] },
    { id: 'EN08', lang: 'en', tags: ['date', 'vague', 'outside'],
      text: 'The conference starts on 12 October 2027, so the event microsite has to be ready two weeks before. It needs a speaker list, a schedule and a ticket purchase page. ASAP for the first draft.',
      gold: [['Date', 'confirmed', '12 October 2027'], ['Deliverable', 'confirmed', 'microsite'], ['Date', 'unclear', 'two weeks before'], ['Feature', 'confirmed', 'speaker list'], ['Feature', 'confirmed', 'schedule'], ['Feature', 'confirmed', 'ticket purchase page'], ['Vague', 'unclear', 'ASAP']] },
    { id: 'EN09', lang: 'en', tags: ['outside'],
      text: 'Our marketing head Priya will approve every design. We will write all the text and send the logo by Friday. You handle hosting and the domain. Two rounds of revisions please.',
      gold: [['Approval', 'confirmed', 'Priya will approve every design'], ['Responsibility', 'confirmed', 'We will write all the text'], ['Responsibility', 'confirmed', 'send the logo by Friday'], ['Date', 'unclear', 'by Friday'], ['Hosting', 'confirmed', 'hosting and the domain'], ['Revisions', 'confirmed', 'Two rounds of revisions']] },
    { id: 'EN10', lang: 'en', tags: ['budget', 'date', 'outside'],
      text: "We need an app for our delivery drivers. Drivers log in, see today's orders on a map and mark them delivered. Android only. An admin dashboard for the manager too. Budget 3 lakh, delivery in 3 months.",
      gold: [['Deliverable', 'confirmed', 'app'], ['Feature', 'confirmed', 'log in'], ['Feature', 'confirmed', 'map'], ['Feature', 'confirmed', 'mark them delivered'], ['Platform', 'confirmed', 'Android'], ['Feature', 'confirmed', 'admin dashboard'], ['Budget', 'confirmed', 'Budget 3 lakh'], ['Date', 'unclear', 'in 3 months']] },
    { id: 'EN11', lang: 'en', tags: ['reference', 'vague', 'outside'],
      text: 'Can you build a landing page for our webinar? Include a countdown timer, an email signup and a video background. Layout like https://example-saas.io/ please. Quick turnaround needed.',
      gold: [['Deliverable', 'confirmed', 'landing page'], ['Feature', 'confirmed', 'countdown timer'], ['Feature', 'confirmed', 'email signup'], ['Feature', 'confirmed', 'video background'], ['Reference', 'confirmed', 'https://example-saas.io/'], ['Vague', 'unclear', 'Quick']] },
    { id: 'EN12', lang: 'en', tags: ['vague', 'budget'],
      text: 'Five pages in total: home, services, pricing, team and contact. Make the services page interactive. We offer around 20 services. Our budget is fixed at 50000 rupees.',
      gold: [['Pages', 'confirmed', 'Five pages'], ['Pages', 'confirmed', 'home, services, pricing, team and contact'], ['Vague', 'unclear', 'interactive'], ['Budget', 'confirmed', 'fixed at 50000 rupees']] },
    { id: 'EN13', lang: 'en', tags: ['conflict', 'date', 'outside'],
      text: 'Please launch on 5 April 2027. The shop owner is travelling, so 20 April 2027 may work better. We need an online store for saris with a product catalogue and a size chart.',
      gold: [['Date', 'conflict', '5 April 2027'], ['Date', 'conflict', '20 April 2027'], ['Deliverable', 'confirmed', 'online store'], ['Feature', 'confirmed', 'product catalogue'], ['Feature', 'confirmed', 'size chart']] },
    { id: 'EN14', lang: 'en', tags: ['negation', 'outside'],
      text: 'Scope: website only. We are not asking for SEO, hosting, or a mobile app at this stage. Do include a gallery, testimonials and a newsletter signup.',
      gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'excluded', 'SEO'], ['Hosting', 'excluded', 'hosting'], ['Deliverable', 'excluded', 'mobile app'], ['Feature', 'confirmed', 'gallery'], ['Feature', 'confirmed', 'testimonials'], ['Feature', 'confirmed', 'newsletter signup']] },
    { id: 'EN15', lang: 'en', tags: ['reference', 'vague'],
      text: "I have a clear vision for how it should look. You'll know what I mean once you see our Instagram. Please build the site for our restaurant, similar to Sweetgreen but more Indian.",
      gold: [['Vague', 'unclear', 'clear vision'], ['Vague', 'unclear', "You'll know what I mean"], ['Reference', 'unclear', 'our Instagram'], ['Deliverable', 'confirmed', 'site'], ['Reference', 'unclear', 'similar to Sweetgreen'], ['Vague', 'unclear', 'more Indian']] },
    { id: 'EN16', lang: 'en', tags: ['budget'],
      text: 'We have 20k followers on Instagram and want a link-in-bio page. Three sections: shop, about, contact. Honestly we can spend 10k-15k.',
      gold: [['Deliverable', 'confirmed', 'link-in-bio page'], ['Budget', 'unclear', '10k-15k']] },
    { id: 'EN17', lang: 'en', tags: ['negation', 'hedge'],
      text: 'Do not build the app yet. The website must come first, and a blog is optional. Payment is definitely needed though, via Razorpay.',
      gold: [['Deliverable', 'excluded', 'app'], ['Deliverable', 'confirmed', 'website'], ['Feature', 'unclear', 'blog'], ['Feature', 'confirmed', 'Payment is definitely needed']] },
    { id: 'EN18', lang: 'en', tags: ['negation', 'budget', 'date', 'outside'],
      text: 'hi bro. need a site for my gym. members login, class timetable, trainer profiles, pay monthly fee online. also whatsapp chat button. dont need blog or shop. thinking 25k but can stretch to 35k if its good. want it by end of month',
      gold: [['Deliverable', 'confirmed', 'site'], ['Feature', 'confirmed', 'login'], ['Feature', 'confirmed', 'class timetable'], ['Feature', 'confirmed', 'trainer profiles'], ['Feature', 'confirmed', 'pay monthly fee online'], ['Feature', 'confirmed', 'whatsapp chat button'], ['Feature', 'excluded', 'blog'], ['Deliverable', 'excluded', 'shop'], ['Budget', 'unclear', 'thinking 25k but can stretch to 35k'], ['Date', 'unclear', 'end of month']] },
    { id: 'EN19', lang: 'en', tags: ['outside'],
      text: 'Following up on our call: the site will have 8 pages, not 5 as I said earlier. Please also add a members area. Everything else stays the same as the proposal you sent.',
      gold: [['Deliverable', 'confirmed', 'site'], ['Pages', 'confirmed', '8 pages'], ['Feature', 'confirmed', 'members area']] },
    { id: 'EN20', lang: 'en', tags: ['budget', 'date', 'outside'],
      text: 'We want to migrate our store from Wix to Shopify and add multi-currency pricing. Please do it in the first week of November 2027. Budget: $2,500 maximum. I can give you admin access, no problem.',
      gold: [['Deliverable', 'confirmed', 'store'], ['Platform', 'confirmed', 'Wix'], ['Platform', 'confirmed', 'Shopify'], ['Feature', 'confirmed', 'multi-currency pricing'], ['Date', 'unclear', 'first week of November 2027'], ['Budget', 'confirmed', '$2,500 maximum'], ['Responsibility', 'confirmed', 'I can give you admin access']] },

    /* ---------------- Romanized Hinglish (16) ---------------- */
    { id: 'HG01', lang: 'hinglish', tags: ['negation', 'budget'],
      text: 'Namaste, hamari kapde ki dukaan hai Jaipur mein. Ek website banwani hai jisme catalogue aur WhatsApp button ho. Budget 40k tak hai. Photos hum bhejenge. Blog bilkul nahi chahiye.',
      gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'catalogue'], ['Feature', 'confirmed', 'WhatsApp button'], ['Budget', 'confirmed', '40k tak'], ['Responsibility', 'confirmed', 'Photos hum bhejenge'], ['Feature', 'excluded', 'Blog']] },
    { id: 'HG02', lang: 'hinglish', tags: ['date', 'outside'],
      text: 'Sir ek app banana hai taxi booking ka, Android aur iPhone dono pe. Payment UPI se hona chahiye. Kaam 2 mahine mein khatam ho jaye. Kitna kharcha hoga bataiye.',
      gold: [['Deliverable', 'confirmed', 'app'], ['Feature', 'confirmed', 'booking'], ['Platform', 'confirmed', 'Android'], ['Platform', 'confirmed', 'iPhone'], ['Feature', 'confirmed', 'Payment UPI se hona chahiye'], ['Date', 'unclear', '2 mahine mein']] },
    { id: 'HG03', lang: 'hinglish', tags: ['vague'],
      text: 'Website thodi simple si honi chahiye, badhiya sa design aur jaldi se jaldi chahiye. Pages kuch hi rakhna. Cheezein zyada mehengi nahi honi chahiye.',
      gold: [['Deliverable', 'confirmed', 'Website'], ['Vague', 'unclear', 'simple si'], ['Vague', 'unclear', 'badhiya sa'], ['Vague', 'unclear', 'jaldi se jaldi'], ['Vague', 'unclear', 'kuch hi'], ['Vague', 'unclear', 'zyada mehengi nahi']] },
    { id: 'HG04', lang: 'hinglish', tags: ['date', 'vague', 'hedge'],
      text: 'Diwali se pehle site live honi chahiye. Shayad 28 October tak ho sake toh best hai. Order form aur gallery chahiye, aur ek chhota sa about page.',
      gold: [['Date', 'unclear', 'Diwali se pehle'], ['Deliverable', 'confirmed', 'site'], ['Date', 'unclear', '28 October tak'], ['Feature', 'confirmed', 'Order form'], ['Feature', 'confirmed', 'gallery'], ['Pages', 'confirmed', 'about page'], ['Vague', 'unclear', 'chhota sa']] },
    { id: 'HG05', lang: 'hinglish', tags: ['negation'],
      text: 'Humein online store chahiye. Shopping cart aur payment chahiye, lekin login ki zaroorat nahi hai. Search bar mat daalna. Admin panel chahiye taaki hum khud products add kar sakein.',
      gold: [['Deliverable', 'confirmed', 'online store'], ['Feature', 'confirmed', 'Shopping cart'], ['Feature', 'confirmed', 'payment'], ['Feature', 'excluded', 'login'], ['Feature', 'excluded', 'Search bar'], ['Feature', 'confirmed', 'Admin panel']] },
    { id: 'HG06', lang: 'hinglish', tags: ['budget', 'vague'],
      text: 'Mera budget 1.5 lakh hai. Agar acchi quality mile toh 2 lakh tak ja sakte hain. Website 10 pages ki honi chahiye.',
      gold: [['Budget', 'confirmed', 'budget 1.5 lakh'], ['Budget', 'unclear', '2 lakh tak'], ['Vague', 'unclear', 'acchi quality'], ['Deliverable', 'confirmed', 'Website'], ['Pages', 'confirmed', '10 pages']] },
    { id: 'HG07', lang: 'hinglish', tags: ['reference', 'vague'],
      text: 'Bilkul Zomato jaisa dikhna chahiye. Mujhe pata hai kya chahiye, aap samajh jao. Restaurant website banani hai, reservation ke saath.',
      gold: [['Reference', 'unclear', 'Zomato jaisa'], ['Vague', 'unclear', 'aap samajh jao'], ['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'reservation']] },
    { id: 'HG08', lang: 'hinglish', tags: ['conflict', 'date'],
      text: 'Launch 10 January ko karna hai. Phir socha, 25 January ko karte hain. Landing page chahiye lead form ke saath.',
      gold: [['Date', 'conflict', '10 January'], ['Date', 'conflict', '25 January'], ['Deliverable', 'confirmed', 'Landing page'], ['Feature', 'confirmed', 'lead form']] },
    { id: 'HG09', lang: 'hinglish', tags: ['hedge', 'budget', 'vague'],
      text: 'Chatbot shayad baad mein dekhenge. Abhi sirf ek simple landing page chahiye with newsletter signup. Cost 15-20 hazaar ke beech rakhna.',
      gold: [['Feature', 'unclear', 'Chatbot'], ['Vague', 'unclear', 'simple'], ['Deliverable', 'confirmed', 'landing page'], ['Feature', 'confirmed', 'newsletter signup'], ['Budget', 'unclear', '15-20 hazaar']] },
    { id: 'HG10', lang: 'hinglish', tags: ['outside'],
      text: 'Content hum khud likhenge aur logo bhi hum denge. Hosting aur domain aap dekh lena. Approval humare director Mehta ji denge. Do baar changes free honge.',
      gold: [['Responsibility', 'confirmed', 'Content hum khud likhenge'], ['Responsibility', 'confirmed', 'logo bhi hum denge'], ['Hosting', 'confirmed', 'Hosting aur domain aap dekh lena'], ['Approval', 'confirmed', 'Approval humare director Mehta ji denge'], ['Revisions', 'confirmed', 'Do baar changes free']] },
    { id: 'HG11', lang: 'hinglish', tags: ['vague', 'budget'],
      text: 'Ek mobile app chahiye fitness ke liye, tez chalna chahiye aur use karne mein aasan. Budget lagbhag 2 lakh hai. Users ko login karna padega.',
      gold: [['Deliverable', 'confirmed', 'mobile app'], ['Vague', 'unclear', 'tez'], ['Vague', 'unclear', 'aasan'], ['Budget', 'unclear', 'lagbhag 2 lakh'], ['Feature', 'confirmed', 'login']] },
    { id: 'HG12', lang: 'hinglish', tags: ['date', 'budget'],
      text: 'Kal tak ek logo chahiye aur uske baad website bhi. Pehle logo ka design dikhao, 3 options. Paise 5000 rupaye honge.',
      gold: [['Date', 'unclear', 'Kal tak'], ['Deliverable', 'confirmed', 'logo'], ['Deliverable', 'confirmed', 'website'], ['Budget', 'confirmed', '5000 rupaye']] },
    { id: 'HG13', lang: 'hinglish', tags: ['outside', 'date', 'budget'],
      text: 'Hamein ek e-learning platform chahiye jisme video lectures, quiz aur certificate download ho. Students ka progress track hona chahiye. 4 mahine mein delivery, budget 6 lakh.',
      gold: [['Deliverable', 'confirmed', 'e-learning platform'], ['Feature', 'confirmed', 'video lectures'], ['Feature', 'confirmed', 'quiz'], ['Feature', 'confirmed', 'certificate download'], ['Feature', 'confirmed', 'progress track'], ['Date', 'unclear', '4 mahine mein'], ['Budget', 'confirmed', 'budget 6 lakh']] },
    { id: 'HG14', lang: 'hinglish', tags: ['negation'],
      text: 'Blog daalna hai? Nahi nahi, uski koi zaroorat nahi. Gallery chahiye aur map bhi. Site Hindi aur English dono mein honi chahiye.',
      gold: [['Feature', 'excluded', 'Blog'], ['Feature', 'confirmed', 'Gallery'], ['Feature', 'confirmed', 'map'], ['Deliverable', 'confirmed', 'Site'], ['Feature', 'confirmed', 'Hindi aur English dono']] },
    { id: 'HG15', lang: 'hinglish', tags: ['negation', 'budget', 'date', 'outside'],
      text: 'WordPress pe banana hai, Shopify nahi. 7 pages, product list ke saath. 30 November tak final delivery. Budget 35 hazaar.',
      gold: [['Platform', 'confirmed', 'WordPress'], ['Platform', 'excluded', 'Shopify'], ['Pages', 'confirmed', '7 pages'], ['Feature', 'confirmed', 'product list'], ['Date', 'confirmed', '30 November tak'], ['Budget', 'confirmed', 'Budget 35 hazaar']] },
    { id: 'HG16', lang: 'hinglish', tags: ['vague', 'budget'],
      text: 'Humare 20k followers hain Instagram pe, toh ek link page chahiye jo professional lage. 12k views roz aate hain. Booking form daalna.',
      gold: [['Deliverable', 'confirmed', 'link page'], ['Vague', 'unclear', 'professional'], ['Feature', 'confirmed', 'Booking form']] },

    /* ---------------- Devanagari Hindi (14) ---------------- */
    { id: 'HI01', lang: 'hi', tags: ['budget'],
      text: 'हमें अपनी दुकान के लिए एक वेबसाइट चाहिए जिसमें गैलरी और संपर्क फॉर्म हो। बजट 30 हज़ार तक है। फोटो हम भेजेंगे।',
      gold: [['Deliverable', 'confirmed', 'वेबसाइट'], ['Feature', 'confirmed', 'गैलरी'], ['Feature', 'confirmed', 'संपर्क फॉर्म'], ['Budget', 'confirmed', '30 हज़ार तक'], ['Responsibility', 'confirmed', 'फोटो हम भेजेंगे']] },
    { id: 'HI02', lang: 'hi', tags: ['negation', 'vague'],
      text: 'ब्लॉग नहीं चाहिए और लॉगिन भी मत रखना। बस एक सिंपल लैंडिंग पेज बना दो, जल्दी से जल्दी।',
      gold: [['Feature', 'excluded', 'ब्लॉग'], ['Feature', 'excluded', 'लॉगिन'], ['Vague', 'unclear', 'सिंपल'], ['Deliverable', 'confirmed', 'लैंडिंग पेज'], ['Vague', 'unclear', 'जल्दी से जल्दी']] },
    { id: 'HI03', lang: 'hi', tags: ['date', 'hedge'],
      text: 'दिवाली से पहले साइट चालू होनी चाहिए। शायद 25 अक्टूबर तक हो जाए तो अच्छा रहेगा। बुकिंग और व्हाट्सएप बटन चाहिए।',
      gold: [['Date', 'unclear', 'दिवाली से पहले'], ['Deliverable', 'confirmed', 'साइट'], ['Date', 'unclear', '25 अक्टूबर तक'], ['Feature', 'confirmed', 'बुकिंग'], ['Feature', 'confirmed', 'व्हाट्सएप बटन']] },
    { id: 'HI04', lang: 'hi', tags: ['budget', 'outside'],
      text: 'मेरा बजट डेढ़ लाख रुपये है। एक ऑनलाइन स्टोर चाहिए जिसमें कार्ट और पेमेंट हो। 10 पेज रखना।',
      gold: [['Budget', 'confirmed', 'बजट डेढ़ लाख रुपये'], ['Deliverable', 'confirmed', 'ऑनलाइन स्टोर'], ['Feature', 'confirmed', 'कार्ट'], ['Feature', 'confirmed', 'पेमेंट'], ['Pages', 'confirmed', '10 पेज']] },
    { id: 'HI05', lang: 'hi', tags: ['budget', 'date', 'outside'],
      text: 'मोबाइल ऐप बनवाना है, एंड्रॉयड के लिए। लगभग 2 लाख का बजट है। 3 महीने में तैयार हो जाए।',
      gold: [['Deliverable', 'confirmed', 'मोबाइल ऐप'], ['Platform', 'confirmed', 'एंड्रॉयड'], ['Budget', 'unclear', 'लगभग 2 लाख'], ['Date', 'unclear', '3 महीने में']] },
    { id: 'HI06', lang: 'hi', tags: ['reference', 'vague'],
      text: 'वेबसाइट बहुत बढ़िया और शानदार दिखनी चाहिए, बिल्कुल ज़ोमैटो जैसी। मुझे पता है मुझे क्या चाहिए, आप समझ जाओ।',
      gold: [['Deliverable', 'confirmed', 'वेबसाइट'], ['Vague', 'unclear', 'बढ़िया'], ['Vague', 'unclear', 'शानदार'], ['Reference', 'unclear', 'ज़ोमैटो जैसी'], ['Vague', 'unclear', 'आप समझ जाओ']] },
    { id: 'HI07', lang: 'hi', tags: ['outside'],
      text: 'कंटेंट हम खुद लिखेंगे और लोगो भी हम देंगे। होस्टिंग और डोमेन आप देख लेना। अप्रूवल हमारे मैनेजर शर्मा जी देंगे। दो बार बदलाव मुफ़्त।',
      gold: [['Responsibility', 'confirmed', 'कंटेंट हम खुद लिखेंगे'], ['Responsibility', 'confirmed', 'लोगो भी हम देंगे'], ['Hosting', 'confirmed', 'होस्टिंग और डोमेन आप देख लेना'], ['Approval', 'confirmed', 'अप्रूवल हमारे मैनेजर शर्मा जी देंगे'], ['Revisions', 'confirmed', 'दो बार बदलाव मुफ़्त']] },
    { id: 'HI08', lang: 'hi', tags: ['conflict', 'date'],
      text: 'लॉन्च 5 जनवरी को करना है। फिर सोचा, 20 जनवरी को करेंगे। हमें एक वेबसाइट चाहिए जिसमें न्यूज़लेटर हो।',
      gold: [['Date', 'conflict', '5 जनवरी'], ['Date', 'conflict', '20 जनवरी'], ['Deliverable', 'confirmed', 'वेबसाइट'], ['Feature', 'confirmed', 'न्यूज़लेटर']] },
    { id: 'HI09', lang: 'hi', tags: ['hedge', 'budget'],
      text: 'चैटबॉट शायद बाद में देखेंगे। अभी सिर्फ़ गैलरी और टेस्टिमोनियल्स चाहिए। बजट 15-20 हज़ार के बीच रखना।',
      gold: [['Feature', 'unclear', 'चैटबॉट'], ['Feature', 'confirmed', 'गैलरी'], ['Feature', 'confirmed', 'टेस्टिमोनियल्स'], ['Budget', 'unclear', '15-20 हज़ार']] },
    { id: 'HI10', lang: 'hi', tags: ['outside', 'budget', 'date'],
      text: 'हमें एक ऑनलाइन कोचिंग प्लेटफ़ॉर्म चाहिए जिसमें वीडियो क्लास, क्विज़ और सर्टिफिकेट मिले। बजट 5 लाख, समय 4 महीने।',
      gold: [['Deliverable', 'confirmed', 'ऑनलाइन कोचिंग प्लेटफ़ॉर्म'], ['Feature', 'confirmed', 'वीडियो क्लास'], ['Feature', 'confirmed', 'क्विज़'], ['Feature', 'confirmed', 'सर्टिफिकेट'], ['Budget', 'confirmed', 'बजट 5 लाख'], ['Date', 'unclear', '4 महीने']] },
    { id: 'HI11', lang: 'hi', tags: ['negation'],
      text: 'ब्लॉग चाहिए क्या? नहीं नहीं, इसकी ज़रूरत नहीं। मैप और एडमिन पैनल चाहिए। साइट हिंदी और इंग्लिश दोनों में हो।',
      gold: [['Feature', 'excluded', 'ब्लॉग'], ['Feature', 'confirmed', 'मैप'], ['Feature', 'confirmed', 'एडमिन पैनल'], ['Deliverable', 'confirmed', 'साइट'], ['Feature', 'confirmed', 'हिंदी और इंग्लिश दोनों']] },
    { id: 'HI12', lang: 'hi', tags: ['vague', 'budget'],
      text: 'हमारे इंस्टाग्राम पर 20 हज़ार फॉलोअर्स हैं। उसके लिए एक लिंक पेज चाहिए, थोड़ा सा आकर्षक। बुकिंग फॉर्म ज़रूर रखना।',
      gold: [['Deliverable', 'confirmed', 'लिंक पेज'], ['Vague', 'unclear', 'थोड़ा सा'], ['Vague', 'unclear', 'आकर्षक'], ['Feature', 'confirmed', 'बुकिंग फॉर्म']] },
    { id: 'HI13', lang: 'hi', tags: ['negation', 'budget', 'date', 'outside'],
      text: 'वर्डप्रेस पर बनाना है, शॉपिफाई पर नहीं। 7 पेज चाहिए। अंतिम डिलीवरी 30 नवंबर तक। बजट 35 हज़ार।',
      gold: [['Platform', 'confirmed', 'वर्डप्रेस'], ['Platform', 'excluded', 'शॉपिफाई'], ['Pages', 'confirmed', '7 पेज'], ['Date', 'confirmed', '30 नवंबर तक'], ['Budget', 'confirmed', 'बजट 35 हज़ार']] },
    { id: 'HI14', lang: 'hi', tags: ['mixed', 'vague', 'budget', 'date'],
      text: 'हमारी कंपनी की website चाहिए, SEO और contact form के साथ। कुछ पेज चाहिए, ज़्यादा नहीं। Budget 50k तक। Launch next week.',
      gold: [['Deliverable', 'confirmed', 'website'], ['Feature', 'confirmed', 'SEO'], ['Feature', 'confirmed', 'contact form'], ['Vague', 'unclear', 'कुछ पेज'], ['Budget', 'confirmed', 'Budget 50k तक'], ['Date', 'unclear', 'next week']] }
  ];

  const KINDS = ['Deliverable', 'Feature', 'Pages', 'Platform', 'Date', 'Budget', 'Responsibility', 'Approval', 'Reference', 'Vague', 'Revisions', 'Hosting', 'Done'];
  const STATUSES = ['confirmed', 'excluded', 'unclear', 'conflict'];
  const LANGS = { en: 'English', hinglish: 'Romanized Hinglish', hi: 'Devanagari Hindi' };
  /* Matching groups. Deliverable and Feature are one group; every other kind is its own group. */
  const GROUPS = ['Scope', 'Pages', 'Platform', 'Date', 'Budget', 'Responsibility', 'Approval', 'Reference', 'Vague', 'Revisions', 'Hosting', 'Done'];
  const goldGroup = (k) => k === 'Deliverable' || k === 'Feature' ? 'Scope' : k;
  const ENGINE_GROUP = { Deliverable: 'Scope', Feature: 'Scope', Pages: 'Pages', Platform: 'Platform', Date: 'Date', Budget: 'Budget', Responsibility: 'Responsibility', Approval: 'Approval', Design: 'Reference', 'Vague wording': 'Vague', Revisions: 'Revisions', 'Hosting and domain': 'Hosting', 'Definition of done': 'Done' };

  /* Position of the nth (0-based) occurrence of quote in text, or -1. */
  function locate(text, quote, nth) {
    let at = -1;
    for (let i = 0; i <= (nth || 0); i++) { at = text.indexOf(quote, at + 1); if (at < 0) return -1; }
    return at;
  }
  const WORD = /[\p{L}\p{M}\p{N}_]/u;
  /* True when the quote sits on word edges (so "site" is not read from inside "website"). */
  function wordEdges(text, start, end) {
    const before = start > 0 ? text[start - 1] : '', after = end < text.length ? text[end] : '';
    return !(before && WORD.test(before) && WORD.test(text[start])) && !(after && WORD.test(after) && WORD.test(text[end - 1]));
  }
  /* Gold items of one case with their character positions. A quote that cannot be found throws, so a typo can never hide. */
  function goldOf(c) {
    return c.gold.map(([kind, status, quote, nth]) => {
      const start = locate(c.text, quote, nth);
      if (start < 0) throw new Error(c.id + ': gold quote not found in text: ' + quote);
      return { kind, group: goldGroup(kind), status, quote, start, end: start + quote.length };
    });
  }

  const statusOf = (c) => c.conflict ? 'conflict' : c.label === 'Confirmed' ? (c.excluded ? 'excluded' : 'confirmed') : 'unclear';
  function foundOf(analysis) {
    return analysis.claims.filter((c) => c.label !== 'Missing' && !c.dropped && c.source === 0).map((c) => ({
      group: ENGINE_GROUP[c.category] || 'Other', category: c.category, key: c.key, label: c.label, status: statusOf(c), quote: c.quote, start: c.start, end: c.end, claim: c }));
  }

  /* One-to-one matching: same group, overlapping spans, biggest overlap first (ties: the engine's own order). */
  function match(gold, found) {
    const pairs = [];
    gold.forEach((g, gi) => found.forEach((f, fi) => {
      if (g.group !== f.group) return;
      const o = Math.min(g.end, f.end) - Math.max(g.start, f.start);
      if (o > 0) pairs.push({ gi, fi, o });
    }));
    pairs.sort((a, b) => b.o - a.o || a.fi - b.fi || a.gi - b.gi);
    const gUsed = new Set(), fUsed = new Set(), hits = [];
    for (const p of pairs) if (!gUsed.has(p.gi) && !fUsed.has(p.fi)) { gUsed.add(p.gi); fUsed.add(p.fi); hits.push({ gold: gold[p.gi], found: found[p.fi] }); }
    return { hits, missed: gold.filter((_, i) => !gUsed.has(i)), extra: found.filter((_, i) => !fUsed.has(i)) };
  }

  const ratio = (a, b) => b === 0 ? null : a / b;
  function metrics(tp, fn, fp) {
    const precision = ratio(tp, tp + fp), recall = ratio(tp, tp + fn);
    const f1 = precision === null || recall === null || precision + recall === 0 ? (tp + fn + fp === 0 ? null : 0) : 2 * precision * recall / (precision + recall);
    return { tp, fn, fp, gold: tp + fn, found: tp + fp, precision, recall, f1 };
  }

  /* Classify what the tool said about an item that a human also found. */
  function judge(hit) {
    const g = hit.gold.status, e = hit.found.status;
    if (g === e) return 'correct';
    if ((g === 'excluded' && e === 'confirmed') || (g === 'confirmed' && e === 'excluded')) return 'polarity';
    if (e === 'confirmed' && (g === 'unclear' || g === 'conflict')) return 'overconfident';
    if (e === 'unclear' && (g === 'confirmed' || g === 'excluded')) return 'underconfident';
    return 'other';
  }

  /* Run the benchmark with the given engine (the BriefReady object). Pure: same engine, same numbers. */
  function run(B, cases) {
    const list = cases || CASES;
    const per = [], lock = { total: 0, passed: 0, failed: [] };
    const sums = { all: [0, 0, 0] }, byLang = {}, byGroup = {};
    const add = (obj, key, tp, fn, fp) => { const a = obj[key] || (obj[key] = [0, 0, 0]); a[0] += tp; a[1] += fn; a[2] += fp; };
    const label = { correct: 0, polarity: 0, overconfident: 0, underconfident: 0, other: 0 };
    const errors = [], confirmedFalse = [];
    for (const c of list) {
      const gold = goldOf(c), analysis = B.analyze(c.text), found = foundOf(analysis), m = match(gold, found);
      for (const f of found) if (f.claim.label === 'Confirmed' && f.claim.origin === 'tool') {
        lock.total++;
        if (B.verify(f.claim, analysis.sources)) lock.passed++; else lock.failed.push({ id: c.id, quote: f.quote });
      }
      add(sums, 'all', m.hits.length, m.missed.length, m.extra.length);
      add(byLang, c.lang, m.hits.length, m.missed.length, m.extra.length);
      for (const h of m.hits) { add(byGroup, h.gold.group, 1, 0, 0); const j = judge(h); label[j]++; if (j !== 'correct') errors.push({ id: c.id, j, kind: h.gold.kind, quote: h.gold.quote, expected: h.gold.status, got: h.found.status, found: h.found.quote }); }
      for (const g of m.missed) add(byGroup, g.group, 0, 1, 0);
      for (const f of m.extra) { add(byGroup, f.group, 0, 0, 1); if (f.status === 'confirmed' || f.status === 'excluded') confirmedFalse.push({ id: c.id, group: f.group, quote: f.quote, status: f.status }); }
      per.push({ id: c.id, lang: c.lang, tags: c.tags, gold: gold.length, hits: m.hits.length, missed: m.missed, extra: m.extra.map((f) => ({ group: f.group, category: f.category, status: f.status, quote: f.quote })) });
    }
    const pack = (a) => metrics(a[0], a[1], a[2]);
    const hits = sums.all[0];
    return {
      cases: list.length, gold: sums.all[0] + sums.all[1], found: sums.all[0] + sums.all[2],
      overall: pack(sums.all),
      byLang: Object.fromEntries(Object.keys(LANGS).map((k) => [k, Object.assign({ cases: list.filter((c) => c.lang === k).length }, pack(byLang[k] || [0, 0, 0]))])),
      byGroup: Object.fromEntries(GROUPS.map((k) => [k, pack(byGroup[k] || [0, 0, 0])])),
      label: Object.assign({ detected: hits }, label),
      errors, confirmedFalse,
      lock: { total: lock.total, passed: lock.passed, invented: lock.total - lock.passed, rate: ratio(lock.passed, lock.total), failed: lock.failed },
      per,
      fixes: LABEL_FIXES.slice(), rewrites: TEXT_REWRITES.slice()
    };
  }

  const pct = (x) => x === null ? 'n/a' : (x * 100).toFixed(1) + '%';
  const pad = (s, n) => String(s).padEnd(n);
  const row = (name, m) => pad(name, 24) + pad(m.gold, 7) + pad(m.tp, 6) + pad(m.fn, 8) + pad(m.fp, 6) + pad(pct(m.precision), 11) + pad(pct(m.recall), 9) + pct(m.f1);
  const HEAD = pad('', 24) + pad('Gold', 7) + pad('Found', 6) + pad('Missed', 8) + pad('FP', 6) + pad('Precision', 11) + pad('Recall', 9) + 'F1';
  function summary(r) {
    return r.cases + ' cases, ' + r.gold + ' gold items. Precision ' + pct(r.overall.precision) + ', recall ' + pct(r.overall.recall) + ', F1 ' + pct(r.overall.f1) + '. Evidence Lock ' + r.lock.passed + '/' + r.lock.total + ' Confirmed claims verified (' + r.lock.invented + ' invented).';
  }
  /* Plain-text report. The same text is printed by Node and shown in the browser. */
  function format(r) {
    const o = r.overall, L = [];
    L.push('BRIEFREADY BENCHMARK (rules engine only, no AI)', '');
    L.push(r.cases + ' hand-labelled requests, ' + r.gold + ' gold items, ' + r.found + ' items found by the tool (Missing questions are not counted).', '');
    L.push('OVERALL');
    L.push('Precision ' + pct(o.precision) + ' (' + o.tp + ' of ' + o.found + ' found items match a gold item)');
    L.push('Recall    ' + pct(o.recall) + ' (' + o.tp + ' of ' + o.gold + ' gold items found)');
    L.push('F1        ' + pct(o.f1));
    L.push('Missed ' + o.fn + ', false positives ' + o.fp + ', matched ' + o.tp, '');
    L.push('LABEL CHECK (only for the ' + r.label.detected + ' items a human also found)');
    L.push('Same status as the human label: ' + r.label.correct + ' (' + pct(ratio(r.label.correct, r.label.detected)) + ')');
    L.push('Said Confirmed where the human label is unclear or conflict (overconfident): ' + r.label.overconfident);
    L.push('Wrong polarity (wanted vs not wanted): ' + r.label.polarity);
    L.push('Said Unclear where the human label is confirmed or excluded (cautious): ' + r.label.underconfident);
    L.push('Other status differences: ' + r.label.other);
    L.push('Confirmed or not-wanted items with no matching gold item: ' + r.confirmedFalse.length, '');
    L.push('EVIDENCE LOCK');
    L.push(r.lock.passed + ' of ' + r.lock.total + ' tool-made Confirmed claims pass B.verify (' + pct(r.lock.rate) + '). Invented Confirmed claims: ' + r.lock.invented + '.');
    for (const f of r.lock.failed) L.push('  FAILED ' + f.id + ': "' + f.quote + '"');
    L.push('A passing quote proves the words exist in the request, not that the item is right; see the false positives below.', '');
    L.push('BY LANGUAGE', HEAD);
    for (const k of Object.keys(LANGS)) L.push(row(LANGS[k] + ' (' + r.byLang[k].cases + ')', r.byLang[k]));
    L.push('', 'BY KIND', HEAD);
    for (const k of GROUPS) L.push(row(k, r.byGroup[k]));
    L.push('');
    const missed = r.per.flatMap((p) => p.missed.map((g) => ({ id: p.id, g })));
    L.push('MISSED GOLD ITEMS (' + missed.length + ')');
    for (const m of missed) L.push('[' + m.id + ' ' + m.g.kind + '] expected ' + m.g.status + ': "' + m.g.quote + '"');
    L.push('');
    const fps = r.per.flatMap((p) => p.extra.map((e) => ({ id: p.id, e })));
    L.push('FALSE POSITIVES (' + fps.length + ')');
    for (const f of fps) L.push('[' + f.id + ' ' + f.e.category + '] tool found "' + f.e.quote + '" as ' + f.e.status + ', no gold item there');
    L.push('');
    L.push('STATUS DIFFERENCES (' + r.errors.length + ')');
    for (const e of r.errors) L.push('[' + e.id + ' ' + e.kind + '] "' + e.quote + '": human ' + e.expected + ', tool ' + e.got + ' (' + e.j + ')');
    L.push('');
    L.push('LABEL FIXES AFTER THE FIRST RUN: ' + (r.fixes.length ? r.fixes.length : 'none'));
    for (const f of r.fixes) L.push('[' + f.id + '] ' + f.was + ' -> ' + f.now + ': ' + f.why);
    L.push('TEXT REWRITES AFTER THE FIRST RUN (overlap with unit-test inputs): ' + (r.rewrites.length ? r.rewrites.length : 'none'));
    for (const f of r.rewrites) L.push('[' + f.id + '] "' + f.was + '" -> "' + f.now + '": ' + f.why);
    L.push('', 'Labels were written down before the first run and follow the policy at the top of bench.js. The engine rules were not changed to fit these cases.');
    return L.join('\n');
  }

  function ablation(B, cases, cachedRun) {
    const r = cachedRun || run(B, cases);
    const list = cases || CASES;
    let naiveTp = 0, naiveFp = 0, naiveFn = 0, naiveOverconf = 0, naiveConfirmed = 0;
    for (const c of list) {
      const gold = goldOf(c), analysis = B.analyze(c.text), raw = foundOf(analysis);
      const ungated = raw.map((f) => Object.assign({}, f, { status: f.status === 'unclear' && f.group !== 'Vague' ? 'confirmed' : f.status }));
      const m = match(gold, ungated);
      naiveTp += m.hits.length; naiveFn += m.missed.length; naiveFp += m.extra.length;
      for (const h of m.hits) if (h.found.status === 'confirmed' && (h.gold.status === 'unclear' || h.gold.status === 'conflict')) naiveOverconf++;
      for (const f of ungated) if (f.status === 'confirmed') naiveConfirmed++;
    }
    const nm = metrics(naiveTp, naiveFn, naiveFp);
    return [
      { system: 'Ungated extraction (no uncertainty/evidence guards)', precision: nm.precision, recall: nm.recall, f1: nm.f1, overconfident: naiveOverconf, lockRate: ratio(r.lock.passed, naiveConfirmed || 1) },
      { system: 'BriefReady (Evidence Lock + uncertainty guards)', precision: r.overall.precision, recall: r.overall.recall, f1: r.overall.f1, overconfident: r.label.overconfident, lockRate: r.lock.rate }
    ];
  }

  const api = { CASES, KINDS, STATUSES, LANGS, GROUPS, LABEL_FIXES, TEXT_REWRITES, goldOf, locate, wordEdges, foundOf, match, metrics, judge, run, ablation, format, summary, pct };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BriefReadyBench = api;
})(typeof self !== 'undefined' ? self : this);
