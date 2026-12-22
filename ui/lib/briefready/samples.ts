export const SAMPLES = {
  english: {
    label: 'English Bakery',
    text: "We need a modern website for our bakery with an order form. We'll send photos. We don't need a blog. Need it ASAP.",
  },
  platform: {
    label: 'Gym Web Portal',
    text: 'We want a web portal for our gym where members can book classes and track their attendance. Trainers should have their own dashboard to update workout plans. Members should get reminders on WhatsApp before each class. Payments might be monthly or quarterly. It should look premium and work well on phones. Need it before the new year.',
  },
  logo: {
    label: 'Logo + Instagram',
    text: "Hi, I'm opening a cafe in Pune next month. I need a logo and some Instagram posts for the launch. Something minimal and warm. Budget around 8k.",
  },
  hinglish: {
    label: 'Hinglish Chat',
    text: 'Bhai humein apni salon ke liye ek accha website chahiye. Booking ka option hona chahiye. Photos hum denge. Blog nahi chahiye. Budget thoda kam hai, jaldi chahiye.',
  },
  hindi: {
    label: 'Hindi Coaching',
    text: 'हमें अपनी कोचिंग के लिए एक सुंदर वेबसाइट चाहिए। रिज़ल्ट और फोटो गैलरी होनी चाहिए। फोटो हम भेज देंगे। ब्लॉग नहीं चाहिए। जल्दी चाहिए।',
  },
  marathi: {
    label: 'Marathi Demo',
    text: 'आम्हाला आमच्या बेकरीसाठी एक छान वेबसाइट हवी आहे. ऑर्डर फॉर्म हवा. फोटो आम्ही देऊ. ब्लॉग नको. गॅलरी पुढच्या टप्प्यात. बजेट कमी आहे.',
  },
  tamil: {
    label: 'Tamil Demo',
    text: 'எங்கள் கடைக்கு ஒரு அழகான இணையதளம் வேண்டும். ஆர்டர் படிவம் வேண்டும். புகைப்படங்கள் நாங்கள் தருவோம். ப்ளாக் வேண்டாம். கேலரி அடுத்த கட்டத்தில். பட்ஜெட் குறைவு.',
  },
  whatsapp: {
    label: 'WhatsApp Thread',
    text: [
      '12/01/26, 10:02 - Priya (Sweet Crumbs): Hi! We want a website for our bakery',
      '12/01/26, 10:03 - Priya (Sweet Crumbs): Something modern, with an order form so people can order cakes',
      '12/01/26, 10:05 - Arjun: Sure! I can do 5 pages and add online payment via UPI. 2 revisions included.',
      '12/01/26, 10:07 - Priya (Sweet Crumbs): We will send photos of all the cakes',
      "12/01/26, 10:08 - Priya (Sweet Crumbs): We don't need a blog",
      '12/01/26, 10:09 - Priya (Sweet Crumbs): Budget is Rs 25,000. Need it before Diwali',
    ].join('\n'),
  },
} as const

export type SampleKey = keyof typeof SAMPLES

export const AUDIT_SAMPLE = `• Modern 5-page bakery website
• Online order form for cakes
• Blog with weekly recipes
• Professional photoshoot included
• Launch in 10 days`

export const CHANGE_SAMPLE = 'Also add a blog. Make it 8 pages. The budget is now Rs 60000.'
export const CHANGE_SAMPLE_HI = 'Bhai blog bhi add kar do. 8 pages kar do. Budget ab Rs 40000 hai.'
export const APPROVAL_SAMPLE = 'Looks good, approved. Please start!'
