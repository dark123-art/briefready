import { analyze, FULL_GATES, parseSource, type Gates, type Status } from './engine'

export type Lang = 'EN' | 'HI-Latn' | 'HI' | 'MR' | 'TA'

interface Case {
  lang: Lang
  text: string
  expect: Record<string, Status>
  heldOut?: boolean
}

const WA_THREAD = [
  '12/01/26, 10:02 - Priya: Hi! We want a website for our bakery',
  '12/01/26, 10:03 - Priya: With an order form so people can order cakes',
  '12/01/26, 10:05 - Arjun: Sure! I can do 5 pages and add online payment via UPI. 2 revisions included.',
  "12/01/26, 10:07 - Priya: We will send photos. We don't need a blog",
].join('\n')

export const CASES: Case[] = [
  { lang: 'EN', text: "We need a modern website for our bakery with an order form. We'll send photos. We don't need a blog. Need it ASAP.",
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:order-form': 'confirmed', 'feature:blog': 'excluded', 'content:photos': 'confirmed', timeline: 'unclear', pages: 'missing', budget: 'missing' } },
  { lang: 'EN', text: 'Build a 5 page website for my clinic. Budget Rs 30,000. Launch by 20 January.',
    expect: { deliverable: 'confirmed', pages: 'confirmed', budget: 'confirmed', timeline: 'confirmed' } },
  { lang: 'EN', text: 'Looking for a landing page with a contact form. Something clean and cheap.',
    expect: { deliverable: 'confirmed', 'feature:contact': 'confirmed', design: 'unclear', budget: 'unclear' } },
  { lang: 'EN', text: 'We need an online store with online payment and user login. 3 revisions max. 50% advance is fine.',
    expect: { deliverable: 'confirmed', 'feature:payment': 'confirmed', 'feature:login': 'confirmed', revisions: 'confirmed', payment: 'confirmed' } },
  { lang: 'EN', text: 'A few pages for our gym website, with a photo gallery. No booking needed.',
    expect: { deliverable: 'confirmed', pages: 'unclear', 'feature:gallery': 'confirmed', 'feature:booking': 'excluded' } },
  { lang: 'EN', text: WA_THREAD,
    expect: { deliverable: 'confirmed', 'feature:order-form': 'confirmed', pages: 'unclear', 'feature:payment': 'unclear', revisions: 'unclear', 'content:photos': 'confirmed', 'feature:blog': 'excluded' } },
  { lang: 'HI-Latn', text: 'Bhai humein apni salon ke liye ek accha website chahiye. Booking ka option hona chahiye. Photos hum denge. Blog nahi chahiye. Budget thoda kam hai, jaldi chahiye.',
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:booking': 'confirmed', 'content:photos': 'confirmed', 'feature:blog': 'excluded', budget: 'unclear', timeline: 'unclear' } },
  { lang: 'HI-Latn', text: 'Mujhe restaurant ka website chahiye, 4 pages, budget 20k. 10 din mein chahiye.',
    expect: { deliverable: 'confirmed', pages: 'confirmed', budget: 'confirmed', timeline: 'confirmed' } },
  { lang: 'HI-Latn', text: 'Ek simple website banana hai, login nahi chahiye, whatsapp button chahiye.',
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:login': 'excluded', 'feature:whatsapp': 'confirmed' } },
  { lang: 'HI', text: 'हमें अपनी कोचिंग के लिए एक सुंदर वेबसाइट चाहिए। रिज़ल्ट और फोटो गैलरी होनी चाहिए। फोटो हम भेज देंगे। ब्लॉग नहीं चाहिए। जल्दी चाहिए।',
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:results': 'confirmed', 'feature:gallery': 'confirmed', 'content:photos': 'confirmed', 'feature:blog': 'excluded', timeline: 'unclear' } },
  { lang: 'HI', text: 'दुकान के लिए वेबसाइट चाहिए। बजट कम है। डोमेन हमारे पास है।',
    expect: { deliverable: 'confirmed', budget: 'unclear', hosting: 'unclear' } },
  { lang: 'MR', text: 'आम्हाला आमच्या बेकरीसाठी एक छान वेबसाइट हवी आहे. ऑर्डर फॉर्म हवा. फोटो आम्ही देऊ. ब्लॉग नको. गॅलरी पुढच्या टप्प्यात. बजेट कमी आहे.',
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:order-form': 'confirmed', 'content:photos': 'confirmed', 'feature:blog': 'excluded', 'feature:gallery': 'confirmed', budget: 'unclear' } },
  { lang: 'TA', text: 'எங்கள் கடைக்கு ஒரு அழகான இணையதளம் வேண்டும். ஆர்டர் படிவம் வேண்டும். புகைப்படங்கள் நாங்கள் தருவோம். ப்ளாக் வேண்டாம். கேலரி அடுத்த கட்டத்தில். பட்ஜெட் குறைவு.',
    expect: { deliverable: 'confirmed', design: 'unclear', 'feature:order-form': 'confirmed', 'content:photos': 'confirmed', 'feature:blog': 'excluded', 'feature:gallery': 'confirmed', budget: 'unclear' } },
  { lang: 'EN', heldOut: true, text: 'Need a website for my yoga studio with booking. Blog can come in phase 2. Budget is affordable please.',
    expect: { deliverable: 'confirmed', 'feature:booking': 'confirmed', 'feature:blog': 'confirmed', budget: 'unclear' } },
  { lang: 'HI-Latn', heldOut: true, text: 'Dukaan ke liye website chahiye, gallery nahi chahiye. Budget Rs 15,000 hai.',
    expect: { deliverable: 'confirmed', 'feature:gallery': 'excluded', budget: 'confirmed' } },
  { lang: 'MR', heldOut: true, text: 'क्लासेससाठी वेबसाइट हवी. लॉगिन नको. बजेट कमी आहे.',
    expect: { deliverable: 'confirmed', 'feature:login': 'excluded', budget: 'unclear' } },
  { lang: 'TA', heldOut: true, text: 'உணவகத்துக்கு ஒரு இணையதளம் வேண்டும். முன்பதிவு வேண்டும். பட்ஜெட் குறைவு.',
    expect: { deliverable: 'confirmed', 'feature:booking': 'confirmed', budget: 'unclear' } },
]

interface Score {
  tp: number
  fp: number
  fn: number
  overconfident: number
  precision: number
  recall: number
}

export interface BenchResult extends Score {
  cases: number
  rows: { i: number; lang: Lang; heldOut: boolean; hit: number; miss: string[]; wrong: string[] }[]
  groups: ({ label: string; cases: number } & Score)[]
}

function finish(s: Omit<Score, 'precision' | 'recall'>): Score {
  return { ...s, precision: s.tp / (s.tp + s.fp || 1), recall: s.tp / (s.tp + s.fn || 1) }
}

function scoreCase(c: Case, gates: Gates) {
  const got = analyze(parseSource(c.text), gates)
  const miss: string[] = []
  const wrong: string[] = []
  let tp = 0
  let fp = 0
  let fn = 0
  let overconfident = 0
  for (const [key, status] of Object.entries(c.expect)) {
    const p = got.find((g) => g.key === key)
    if (p && p.status === status) tp++
    else {
      fn++
      miss.push(`${key}=${status}${p ? ` (got ${p.status})` : ''}`)
    }
  }
  for (const p of got) {
    const want = c.expect[p.key]
    const claimsAgreement = p.status === 'confirmed' || p.status === 'excluded'
    if (claimsAgreement && want !== p.status && want !== undefined) overconfident++
    if (claimsAgreement && want === undefined) overconfident++
    if (p.status === 'missing') continue
    if (want === undefined) {
      fp++
      wrong.push(`${p.key}=${p.status}`)
    }
  }
  return { tp, fp, fn, overconfident, miss, wrong }
}

export function runBench(gates: Gates = FULL_GATES): BenchResult {
  const rows: BenchResult['rows'] = []
  const total = { tp: 0, fp: 0, fn: 0, overconfident: 0 }
  const buckets = new Map<string, { cases: number; tp: number; fp: number; fn: number; overconfident: number }>()
  const bump = (label: string, r: ReturnType<typeof scoreCase>) => {
    const b = buckets.get(label) ?? { cases: 0, tp: 0, fp: 0, fn: 0, overconfident: 0 }
    b.cases++
    b.tp += r.tp
    b.fp += r.fp
    b.fn += r.fn
    b.overconfident += r.overconfident
    buckets.set(label, b)
  }
  CASES.forEach((c, i) => {
    const r = scoreCase(c, gates)
    total.tp += r.tp
    total.fp += r.fp
    total.fn += r.fn
    total.overconfident += r.overconfident
    bump(LANG_LABEL[c.lang], r)
    if (c.heldOut) bump('Held-out', r)
    rows.push({ i: i + 1, lang: c.lang, heldOut: Boolean(c.heldOut), hit: r.tp, miss: r.miss, wrong: r.wrong })
  })
  const order = [...Object.values(LANG_LABEL), 'Held-out']
  const groups = order
    .filter((l) => buckets.has(l))
    .map((label) => {
      const b = buckets.get(label)!
      return { label, cases: b.cases, ...finish(b) }
    })
  return { cases: CASES.length, rows, groups, ...finish(total) }
}

const LANG_LABEL: Record<Lang, string> = {
  EN: 'English',
  'HI-Latn': 'Hinglish',
  HI: 'Hindi',
  MR: 'Marathi',
  TA: 'Tamil',
}

export const ABLATIONS: { label: string; gates: Gates }[] = [
  { label: 'Full Engine', gates: FULL_GATES },
  { label: 'No Speaker Lock', gates: { ...FULL_GATES, speakerLock: false } },
  { label: 'No Vague Gate', gates: { ...FULL_GATES, vagueGate: false } },
  { label: 'No Evidence Lock', gates: { ...FULL_GATES, evidenceLock: false } },
]

export function runAblation() {
  return ABLATIONS.map((a) => ({ label: a.label, ...runBench(a.gates) }))
}
