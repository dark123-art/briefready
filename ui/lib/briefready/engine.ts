export type Speaker = 'client' | 'you'
export type Status = 'confirmed' | 'excluded' | 'unclear' | 'missing' | 'assumed'
export type Category =
  | 'Deliverable'
  | 'Pages'
  | 'Feature'
  | 'Content'
  | 'Design'
  | 'Timeline'
  | 'Budget'
  | 'Revisions'
  | 'Hosting'
  | 'Payment terms'

export interface SourceLine {
  id: string
  speaker: Speaker
  sender?: string
  time?: string
  text: string
  origin: 'request' | 'reply'
}

export interface Evidence {
  lineId: string
  quote: string
}

export interface Point {
  id: string
  key: string
  category: Category
  label: string
  value: string
  status: Status
  evidence?: Evidence
  why: string
  question: string
  presets: string[]
  trap: boolean
  proposedByYou?: boolean
  answerSource?: 'client-reply' | 'working' | 'manual'
  phase?: 'launch' | 'later'
  /** Snapshot taken the first time the user edits this point in the brief, so the edit can be undone. */
  original?: Pick<Point, 'value' | 'status' | 'evidence' | 'why' | 'answerSource' | 'proposedByYou'>
}

export interface Gates {
  speakerLock: boolean
  vagueGate: boolean
  evidenceLock: boolean
}

export const FULL_GATES: Gates = { speakerLock: true, vagueGate: true, evidenceLock: true }

const WA_LINE =
  /^\[?(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?)\]?\s*[-–]?\s*([^:]{1,40}):\s*(.*)$/i

export function isWhatsApp(text: string) {
  return text.split('\n').filter((l) => WA_LINE.test(l.trim())).length >= 2
}

export function senders(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const m = raw.trim().match(WA_LINE)
    if (m && !out.includes(m[3].trim())) out.push(m[3].trim())
  }
  return out
}

export function parseSource(text: string, roles: Record<string, Speaker> = {}): SourceLine[] {
  const cleanText = text.replace(/[\ufeff\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  const lines: SourceLine[] = []
  if (isWhatsApp(cleanText)) {
    const names = senders(cleanText)
    for (const raw of cleanText.split('\n')) {
      const t = raw.trim()
      if (!t) continue
      const m = t.match(WA_LINE)
      if (m) {
        const sender = m[3].trim()
        if (/<media omitted>|messages and calls are end-to-end/i.test(m[4])) continue
        lines.push({
          id: `L${lines.length + 1}`,
          speaker: roles[sender] ?? (sender === names[0] ? 'client' : 'you'),
          sender,
          time: `${m[1]} ${m[2]}`,
          text: m[4],
          origin: 'request',
        })
      } else if (lines.length) {
        lines[lines.length - 1].text += ` ${t}`
      }
    }
    return lines
  }
  const sentences = cleanText
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  sentences.forEach((s, i) => lines.push({ id: `L${i + 1}`, speaker: 'client', text: s, origin: 'request' }))
  return lines
}

const NEGATION =
  /\b(don'?t|do not|doesn'?t|no|not|without|skip|nahi|nahin|mat|remove|cancel|hata do|hatao|nako)\b|नहीं|मत|हटा|नको|வேண்டாம்|தேவையில்லை/i

const PHASE2 = /\b(phase\s?(2|two|ii)|later|baad mein|next phase)\b|अगले चरण|बाद में|पुढच्या टप्प्|नंतर|அடுத்த கட்ட|பின்னர்/i
const CLAUSE_SPLIT = /[,;]|\band\b|\bbut\b|\baur\b|\blekin\b|और|आणि|पण|மற்றும்|ஆனால்/i

function clauseOf(text: string, quote: string) {
  const at = text.toLowerCase().indexOf(quote.toLowerCase())
  const re = new RegExp(CLAUSE_SPLIT.source, 'gi')
  let start = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (at >= start && at < m.index) return text.slice(start, m.index)
    start = m.index + m[0].length
  }
  return text.slice(start)
}

function clauseNegated(text: string, quote: string) {
  return NEGATION.test(clauseOf(text, quote))
}

function clauseLater(text: string, quote: string) {
  return PHASE2.test(clauseOf(text, quote))
}

export function quoteVerified(lines: SourceLine[], e?: Evidence) {
  if (!e) return false
  const line = lines.find((l) => l.id === e.lineId)
  return Boolean(line && e.quote && line.text.includes(e.quote))
}

interface FeatureRule {
  key: string
  label: string
  re: RegExp
}

const FEATURES: FeatureRule[] = [
  { key: 'feature:order-form', label: 'Order form', re: /\border(ing)?\s?form\b|\border\b|ऑर्डर|ஆர்டர்/i },
  { key: 'feature:booking', label: 'Booking / appointments', re: /\b(booking|appointment|book a (slot|class|table))\b|बुकिंग|முன்பதிவு/i },
  { key: 'feature:payment', label: 'Online payments', re: /\b(online payment|payment gateway|upi|razorpay|stripe|pay online)\b/i },
  { key: 'feature:login', label: 'User login', re: /\b(login|log in|sign ?up|account)s?\b|लॉगिन/i },
  { key: 'feature:gallery', label: 'Photo gallery', re: /\bgallery\b|गैलरी|गॅलरी|கேலரி/i },
  { key: 'feature:contact', label: 'Contact form', re: /\bcontact (form|page)\b/i },
  { key: 'feature:whatsapp', label: 'WhatsApp button', re: /\bwhats ?app (button|chat|link)\b/i },
  { key: 'feature:blog', label: 'Blog', re: /\bblog\b|ब्लॉग|ப்ளாக்|பிளாக்/i },
  { key: 'feature:results', label: 'Results / toppers page', re: /\b(toppers?|results? (page|section)|(exam|board|class|test) results?|show(ing)? (the )?results|results (aur|and|&) \w+ (dikh|show)\w*|results dikh\w*)\b|रिज़ल्ट/i },
]

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8,
}
const NUM = `(\\d{1,3}|${Object.keys(NUM_WORDS).join('|')})`

const PAGES_EXACT = new RegExp(`\\b${NUM}\\s*(-\\s*)?(pages?|page ka|screens?)\\b|${NUM}\\s*पेज`, 'i')
const PAGES_VAGUE = /\b(few|some|couple of|kuch|multiple|many)\s+pages?\b|कुछ पेज/i
const MONTHS = 'jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?'
const DATE_EXACT = new RegExp(
  `\\b(\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})(\\s+\\d{4})?|(${MONTHS})\\s+\\d{1,2}(st|nd|rd|th)?|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|in\\s+\\d+\\s+(days|weeks)|within\\s+\\d+\\s+(days|weeks)|\\d+\\s+(din|hafte))\\b`,
  'i',
)
const DG = '\\d\\u0966-\\u096F'
const D = `[${DG}]`
const DS = `[${DG},]`
const DATE_VAGUE = /\b(asap|urgent(ly)?|soon|quickly|jaldi|turant|fast|next week|next month|this month|this week|before (diwali|holi|christmas|eid|pongal|onam|navratri|dussehra|(the )?new year)|before the (fest|festival|event|launch|season|wedding|exams?|opening|exhibition|expo|conference|sale|inauguration|function|programme|program)|by (the )?end of (the )?(month|year))\b|जल्दी|तुरंत|சுமார்|अंदाजे|सुमारे/i
const BUDGET_EXACT = new RegExp(
  `(₹|\\brs\\.?|\\binr)\\s?${D}${DS}*(?:\\.${D}+)?(\\s?(?:k|lakh|lac|crore|cr))?\\b|\\b${D}${DS}*(?:\\.${D}+)?\\s?(?:k|lakh|lac|crore|cr|thousand|hazaar|hazar|rupees?)\\b|\\b(?:dedh|dhai)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|\\b(?:sawa|saadhe|sadhe|paune)\\s+(?:ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|${D}+)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|\\b(?:ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|gyarah|barah|pandrah|bees|pachis|pachaas|sau)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|(?:डेढ़|ढाई|सवा|साढ़े|पौने|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|पंद्रह|बीस|पचीस|पचास|सौ|${D}${DS}*)(?:\\s+(?:एक|दो|तीन|चार|पांच|पाँच|हजार|हज़ार|लाख|करोड़))*\\s*(?:हजार|हज़ार|लाख|करोड़|रुपये|रुपए|रुपयांमध्ये)|${D}${DS}*(?:\\.${D}+)?\\s*(?:रुपये|रुपए|ரூபாய்|ரூ\\.?)`,
  'i',
)
const BUDGET_VAGUE = /\b(budget|cheap(?!\s+(?:android|phones?|devices?|mobiles?|laptops?|internet))|affordable|low cost|kam (budget|paise)|sasta|reasonable)\b|बजट|सस्ता|बजेट|பட்ஜெட்/i
const BUDGET_RANGE = /\b(\d+\s*[-–to]+\s*\d+|do\s+teen|teen\s+char|दो[\s-]+तीन|तीन[\s-]+चार)\s*(k|hazaar|hazar|lakh|lac|crore|हज़ार|लाख|करोड़)\b|\b(?:tak|max|maximum|approx|around|roughly|lagbhag)\b|तक|लगभग|சுமார்/i
const REVISIONS = new RegExp(`\\b${NUM}\\s+(revisions?|rounds?|changes)\\b`, 'i')
const PAY_TERMS = /\b(advance|\d{2}\s?%|milestone|upfront|half (now|payment))\b|एडवांस/i
const HOSTING = /\b(domain|hosting|server)\b|डोमेन/i
const PHOTOS = /\b(photos?|pictures?|images?|pics)\b|फोटो|புகைப்பட/i
const PROVIDE = /\b(we'?ll|we will|will|i'?ll|hum|denge|bhej|send|share|provide|give)\b|देंगे|भेज|देऊ|पाठवू|தருவோம்|அனுப்புவோம்/i
const COPY = /\b(text|content|copy|wording|likh)\b|कंटेंट/i
const DELIVERABLE = /\b(website|web ?site|landing page|online store|e-?commerce (site|store)|mobile app|app|logo|online platform|web portal|online portal|web ?app|portal)\b|वेबसाइट|இணையதளம்|வலைத்தளம்/i
const DONE_EXACT =
  /\b(done when|complete when|finished when|final when|ready when|(?:we(?:'ll| will)|i(?:'ll| will)) approve (?:it )?(?:when|once|after)|approve (?:it )?once|sign[- ]?off (?:when|once|after))\b/i
const DONE_VAGUE = /\b((?:final|your|my|our|client'?s?) approval|approval (?:of|on|from) (?:the )?(?:final|design|work|site|website|me|us)|sign[- ]?off|until (?:i'?m|we'?re|i am|we are) happy|jab tak pasand)\b/i
const VAGUE_STYLE =/\b(modern|premium|nice|beautiful|attractive|simple|clean|professional|minimal|minimalist|elegant|classy|trendy|sleek|fancy|accha|achha|badiya|sundar|stylish)\b|सुंदर|अच्छी|छान|उत्तम|आकर्षक|अप्रतिम|அழகான|அழகாக|நவீன/i

function find(lines: SourceLine[], re: RegExp, speaker: Speaker | 'any' = 'client') {
  for (const l of lines) {
    if (speaker !== 'any' && l.speaker !== speaker) continue
    const m = l.text.match(re)
    if (m) return { line: l, match: m }
  }
  return null
}

function ev(line: SourceLine, quote: string): Evidence {
  return { lineId: line.id, quote }
}

export function analyze(lines: SourceLine[], gates: Gates = FULL_GATES): Point[] {
  const points: Point[] = []
  let seq = 0
  const push = (p: Omit<Point, 'id'>) => points.push({ ...p, id: `P${++seq}` })

  const del = find(lines, DELIVERABLE)
  push({
    key: 'deliverable',
    category: 'Deliverable',
    label: 'What to build',
    value: del ? capital(del.match[0]) : '',
    status: del ? 'confirmed' : 'missing',
    evidence: del ? ev(del.line, del.match[0]) : undefined,
    why: del ? 'The client named the deliverable.' : 'No deliverable was named.',
    question: 'What exactly should we build: a website, an app, or something else?',
    presets: ['Website', 'Landing page', 'Online store'],
    trap: false,
  })

  const style = find(lines, VAGUE_STYLE)
  if (style) {
    push({
      key: 'design',
      category: 'Design',
      label: 'Design style',
      value: '',
      status: 'unclear',
      evidence: ev(style.line, style.match[0]),
      why: `"${style.match[0]}" means different things to different people.`,
      question: `You said "${style.match[0]}". Can you share 2–3 websites whose look you like?`,
      presets: ['Will share links', 'Match our logo colours', 'Your choice'],
      trap: false,
    })
  }

  const pExact = find(lines, PAGES_EXACT)
  const pVague = pExact ? null : find(lines, PAGES_VAGUE)
  const pYou = pExact || pVague ? null : find(lines, PAGES_EXACT, 'you')
  if (pExact) {
    const n = pExact.match[1] ?? pExact.match[4]
    push({
      key: 'pages', category: 'Pages', label: 'Number of pages',
      value: `${toNum(n)} pages`, status: 'confirmed', evidence: ev(pExact.line, pExact.match[0]),
      why: 'The client gave a page count.', question: 'How many pages?', presets: [], trap: true,
    })
  } else {
    push({
      key: 'pages', category: 'Pages', label: 'Number of pages', value: '',
      status: pYou ? 'unclear' : pVague ? 'unclear' : 'missing',
      evidence: pYou ? ev(pYou.line, pYou.match[0]) : pVague ? ev(pVague.line, pVague.match[0]) : undefined,
      proposedByYou: Boolean(pYou),
      why: pYou
        ? 'You proposed a page count, but the client never agreed to it.'
        : pVague
          ? `"${pVague.match[0]}" is not a number.`
          : 'Page count drives the price and nobody mentioned it.',
      question: 'How many pages do you need? (for example: Home, Menu, About, Contact)',
      presets: ['3 pages', '5 pages', '8 pages'],
      trap: true,
    })
  }

  for (const f of FEATURES) {
    const hit = find(lines, f.re)
    const youHit = hit ? null : find(lines, f.re, 'you')
    if (hit) {
      const excluded = clauseNegated(hit.line.text, hit.match[0])
      const later = !excluded && clauseLater(hit.line.text, hit.match[0])
      push({
        key: f.key, category: 'Feature', label: f.label,
        value: excluded ? 'Not wanted' : later ? 'Phase 2 / Later' : 'Wanted',
        status: excluded ? 'excluded' : 'confirmed', evidence: ev(hit.line, hit.match[0]),
        phase: later ? 'later' : 'launch',
        why: excluded
          ? 'The client said they do not want this.'
          : later
            ? 'The client wants this, but in a later phase.'
            : 'The client asked for this.',
        question: `Confirm: ${f.label.toLowerCase()} is ${excluded ? 'not ' : ''}included${later ? ' in phase 2' : ''}?`,
        presets: [], trap: false,
      })
    } else if (youHit && !clauseNegated(youHit.line.text, youHit.match[0])) {
      push({
        key: f.key, category: 'Feature', label: f.label, value: '', status: 'unclear',
        evidence: ev(youHit.line, youHit.match[0]), proposedByYou: true,
        why: 'You suggested this. The client has not said yes.',
        question: `Include ${f.label.toLowerCase()}?`, presets: ['Yes', 'No', 'Later'], trap: f.key === 'feature:payment',
      })
    }
  }

  const photoLines = lines.filter((l) => l.speaker === 'client' && PHOTOS.test(l.text))
  const photoLine = photoLines.find((l) => PROVIDE.test(l.text)) ?? photoLines[0]
  const photo = photoLine ? { line: photoLine, match: photoLine.text.match(PHOTOS) as RegExpMatchArray } : null
  if (photo && PROVIDE.test(photo.line.text)) {
    push({
      key: 'content:photos', category: 'Content', label: 'Photos', value: 'Client provides',
      status: 'confirmed', evidence: ev(photo.line, photo.match[0]),
      why: 'The client said they will send photos.', question: 'When will you send the photos?', presets: [], trap: false,
    })
  } else {
    push({
      key: 'content:photos', category: 'Content', label: 'Photos', value: '', status: photo ? 'unclear' : 'missing',
      evidence: photo ? ev(photo.line, photo.match[0]) : undefined,
      why: photo ? 'Photos were mentioned but not who supplies them.' : 'Nobody said who supplies photos.',
      question: 'Will you send the photos, or should we source stock photos?',
      presets: ['Client sends', 'Stock photos', 'Photoshoot (extra)'], trap: false,
    })
  }

  const copy = find(lines, COPY)
  push({
    key: 'content:copy', category: 'Content', label: 'Page text (copy)',
    value: copy && PROVIDE.test(copy.line.text) ? 'Client provides' : '',
    status: copy && PROVIDE.test(copy.line.text) ? 'confirmed' : copy ? 'unclear' : 'missing',
    evidence: copy ? ev(copy.line, copy.match[0]) : undefined,
    why: copy ? 'Text was mentioned, but not who writes it.' : 'Nobody said who writes the page text.',
    question: 'Who writes the text on each page: you, or us?',
    presets: ['Client writes', 'We write (extra)', 'Mix'], trap: false,
  })

  const dExact = find(lines, DATE_EXACT)
  const dVague = dExact ? null : find(lines, DATE_VAGUE)
  push({
    key: 'timeline', category: 'Timeline', label: 'Deadline',
    value: dExact ? dExact.match[0] : '',
    status: dExact ? 'confirmed' : dVague ? 'unclear' : 'missing',
    evidence: dExact ? ev(dExact.line, dExact.match[0]) : dVague ? ev(dVague.line, dVague.match[0]) : undefined,
    why: dExact ? 'The client gave a date.' : dVague ? `"${dVague.match[0]}" is not a date.` : 'No deadline was given.',
    question: 'What is the exact launch date you need?',
    presets: ['2 weeks', '1 month', 'Flexible'], trap: true,
  })

  const bExactRaw = find(lines, BUDGET_EXACT)
  const bCeiling = bExactRaw && BUDGET_RANGE.test(bExactRaw.line.text)
  const bExact = bExactRaw && !bCeiling ? bExactRaw : null
  const bVague = bExact ? null : bCeiling ? bExactRaw : find(lines, BUDGET_VAGUE)
  push({
    key: 'budget', category: 'Budget', label: 'Budget',
    value: bExact ? bExact.match[0] : '',
    status: bExact ? 'confirmed' : bVague ? 'unclear' : 'missing',
    evidence: bExact ? ev(bExact.line, bExact.match[0]) : bVague ? ev(bVague.line, bVague.match[0]) : undefined,
    why: bExact ? 'The client named an amount.' : bVague ? `"${bVague.match[0]}" has no fixed amount.` : 'No budget was mentioned.',
    question: 'What budget range have you set aside for this?',
    presets: ['Under ₹15,000', '₹15,000–40,000', 'Above ₹40,000'], trap: true,
  })

  const rev = find(lines, REVISIONS, 'any')
  push({
    key: 'revisions', category: 'Revisions', label: 'Revision rounds',
    value: rev && rev.line.speaker === 'client' ? `${toNum(rev.match[1])} rounds` : '',
    status: rev ? (rev.line.speaker === 'client' ? 'confirmed' : 'unclear') : 'missing',
    evidence: rev ? ev(rev.line, rev.match[0]) : undefined,
    proposedByYou: rev?.line.speaker === 'you',
    why: rev?.line.speaker === 'you' ? 'You offered revisions; the client did not confirm.' : rev ? 'The client capped revisions.' : 'Unlimited changes is the default assumption if nobody says otherwise.',
    question: 'How many rounds of changes are included in the price?',
    presets: ['2 rounds', '3 rounds'], trap: true,
  })

  const pay = find(lines, PAY_TERMS, 'any')
  push({
    key: 'payment', category: 'Payment terms', label: 'Payment terms',
    value: pay && pay.line.speaker === 'client' ? pay.match[0] : '',
    status: pay ? (pay.line.speaker === 'client' ? 'confirmed' : 'unclear') : 'missing',
    evidence: pay ? ev(pay.line, pay.match[0]) : undefined,
    proposedByYou: pay?.line.speaker === 'you',
    why: pay?.line.speaker === 'you' ? 'You proposed terms; the client did not agree yet.' : pay ? 'The client stated payment terms.' : 'No advance or milestone was agreed.',
    question: 'Is 50% advance and 50% on launch okay?',
    presets: ['50% advance', '30/40/30 milestones'], trap: true,
  })

  const host = find(lines, HOSTING, 'any')
  push({
    key: 'hosting', category: 'Hosting', label: 'Domain & hosting',
    value: host && host.line.speaker === 'client' ? 'Mentioned' : '',
    status: host ? 'unclear' : 'missing',
    evidence: host ? ev(host.line, host.match[0]) : undefined,
    why: host ? 'Mentioned, but not who pays for or owns it.' : 'Nobody said who buys and owns the domain.',
    question: 'Do you already own a domain? Who pays for hosting each year?',
    presets: ['Client owns domain', 'We buy, client pays'], trap: false,
  })

  // Definition of done. Only explicit wording counts: "done when…", "we'll approve it once…".
  // Loose approval words make it Unclear; anything else stays Missing (never guessed).
  const dExplicit = find(lines, DONE_EXACT)
  const dLoose = dExplicit ? null : find(lines, DONE_VAGUE)
  push({
    key: 'done', category: 'Deliverable', label: 'Definition of done',
    value: dExplicit ? dExplicit.line.text.slice(dExplicit.line.text.indexOf(dExplicit.match[0])).trim().slice(0, 120) : '',
    status: dExplicit ? 'confirmed' : dLoose ? 'unclear' : 'missing',
    evidence: dExplicit ? ev(dExplicit.line, dExplicit.match[0]) : dLoose ? ev(dLoose.line, dLoose.match[0]) : undefined,
    why: dExplicit
      ? 'The client said when they will treat the work as done.'
      : dLoose
        ? `"${dLoose.match[0]}" does not say what must be true to approve.`
        : 'Nobody said what must be true for the client to approve the final work.',
    question: 'What must be true for you to approve the final site? (for example: all pages live, order form tested)',
    presets: ['All agreed pages live', 'Client approves on a call', 'After one test order'],
    trap: false,
  })

  fitToProject(lines, points, push)
  sweepRequirements(lines, points, push)
  return applyGates(points, lines, gates)
}

function applyGates(points: Point[], lines: SourceLine[], gates: Gates): Point[] {
  return points.map((p) => {
    let q = p
    if (gates.evidenceLock) {
      if (q.evidence && !quoteVerified(lines, q.evidence)) {
        q = { ...q, status: 'unclear', evidence: undefined, why: 'The quote could not be found verbatim in the source.' }
      }
    } else if (q.status === 'missing') {
      q = { ...q, status: 'confirmed', value: q.presets[0] ?? 'Yes' }
    }
    if (!gates.speakerLock && q.proposedByYou) {
      q = { ...q, status: 'confirmed', value: q.evidence?.quote ?? q.value, proposedByYou: false }
    }
    if (!gates.vagueGate && q.status === 'unclear' && q.evidence && !q.proposedByYou) {
      q = { ...q, status: 'confirmed', value: q.evidence.quote }
    }
    return q
  })
}

function toNum(s: string) {
  const n = Number(s)
  return Number.isFinite(n) ? n : (NUM_WORDS[s.toLowerCase()] ?? s)
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

export function isOpen(p: Point) {
  return p.status === 'unclear' || p.status === 'missing'
}

export function tally(points: Point[]) {
  const confirmed = points.filter((p) => p.status === 'confirmed' || p.status === 'excluded').length
  const assumed = points.filter((p) => p.status === 'assumed').length
  const unclear = points.filter((p) => p.status === 'unclear').length
  const missing = points.filter((p) => p.status === 'missing').length
  const traps = points.filter((p) => p.trap && (isOpen(p) || p.status === 'assumed'))
  return { confirmed, assumed, unclear, missing, open: unclear + missing, total: points.length, traps }
}

export interface DisputeCheck {
  id: string
  claim: string
  shielded: boolean
  reason: string
  pointId?: string
}

export function disputeChecks(points: Point[], sealIntact: boolean): DisputeCheck[] {
  const by = (k: string) => points.find((p) => p.key === k)
  const clientConfirmed = (p?: Point) => Boolean(p && p.status === 'confirmed' && p.answerSource !== 'working')
  const pages = by('pages')
  const time = by('timeline')
  const rev = by('revisions')
  const copy = by('content:copy')
  const excl = points.find((p) => p.status === 'excluded')
  return [
    { id: 'd1', claim: '"We agreed on more pages."', shielded: clientConfirmed(pages), pointId: pages?.id,
      reason: clientConfirmed(pages) ? `Client fixed it: ${pages?.value}.` : 'No page count in the client’s own words.' },
    { id: 'd2', claim: '"It was due last week."', shielded: clientConfirmed(time), pointId: time?.id,
      reason: clientConfirmed(time) ? `Client gave a date: ${time?.value}.` : 'No exact deadline from the client.' },
    { id: 'd3', claim: '"Just one more change, please."', shielded: clientConfirmed(rev), pointId: rev?.id,
      reason: clientConfirmed(rev) ? `Revisions capped at ${rev?.value}.` : 'Revision rounds were never capped.' },
    { id: 'd4', claim: '"You were supposed to write the text."', shielded: clientConfirmed(copy), pointId: copy?.id,
      reason: clientConfirmed(copy) ? 'Client said who writes the copy.' : 'Copy ownership was never agreed.' },
    { id: 'd5', claim: '"I thought that was included."', shielded: Boolean(excl), pointId: excl?.id,
      reason: excl ? `Exclusion on record: ${excl.label}.` : 'No exclusion was recorded in the client’s words.' },
    { id: 'd6', claim: '"I never approved this."', shielded: sealIntact,
      reason: sealIntact ? 'An intact Approval Seal exists.' : 'The brief has not been sealed yet.' },
  ]
}

export type Impact = 'Scope' | 'Cost' | 'Timeline'
export type Priority = 'High' | 'Medium' | 'Low'

/** How strongly each open point moves scope, cost and timeline (0–3). Hand-set, documented in docs/ARCHITECTURE.md. */
const IMPACT: Record<string, Partial<Record<Impact, number>>> = {
  deliverable: { Scope: 3, Cost: 3, Timeline: 2 },
  pages: { Scope: 3, Cost: 3, Timeline: 2 },
  budget: { Cost: 3, Scope: 2 },
  timeline: { Timeline: 3, Cost: 2 },
  revisions: { Cost: 2, Timeline: 2, Scope: 1 },
  'content:copy': { Scope: 2, Timeline: 2, Cost: 1 },
  'content:photos': { Timeline: 2, Cost: 1, Scope: 1 },
  done: { Scope: 2, Timeline: 2, Cost: 1 },
  payment: { Cost: 2 },
  design: { Scope: 1, Timeline: 1, Cost: 1 },
  hosting: { Cost: 1, Scope: 1 },
}
const HEAVY_FEATURES = new Set(['feature:payment', 'feature:login', 'feature:booking', 'feature:order-form'])
const BY_CATEGORY: Partial<Record<Category, Partial<Record<Impact, number>>>> = {
  Pages: IMPACT.pages, Budget: IMPACT.budget, Timeline: IMPACT.timeline, Revisions: IMPACT.revisions,
  Content: IMPACT['content:copy'], 'Payment terms': IMPACT.payment, Hosting: IMPACT.hosting, Design: IMPACT.design,
  Deliverable: IMPACT.deliverable, Feature: { Scope: 2, Cost: 2, Timeline: 1 },
}

export function impactOf(p: Point): Partial<Record<Impact, number>> {
  if (IMPACT[p.key]) return IMPACT[p.key]
  if (HEAVY_FEATURES.has(p.key)) return { Scope: 3, Cost: 2, Timeline: 2 }
  return BY_CATEGORY[p.category] ?? { Scope: 1 }
}

const EFFECT: Record<Impact, string> = { Scope: 'what you build', Cost: 'the price', Timeline: 'the schedule' }

export interface RankedQuestion {
  point: Point
  rank: number
  score: number
  priority: Priority
  impacts: Impact[]
  effect: string
}

/**
 * Orders every open point (Unclear, Missing, or your own assumption) by how much its answer
 * changes scope, cost and timeline. Score = summed impact × status factor, +1 for price traps,
 * +1 when you proposed it and the client never agreed. Ties keep the engine's natural order.
 */
export function rankQuestions(points: Point[]): RankedQuestion[] {
  const open = points
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => isOpen(p) || p.status === 'assumed')
  const scored = open.map(({ p, i }) => {
    const imp = impactOf(p)
    const base = (imp.Scope ?? 0) + (imp.Cost ?? 0) + (imp.Timeline ?? 0)
    const factor = p.status === 'assumed' ? 0.7 : 1
    const score = Math.round((base * factor + (p.trap ? 1 : 0) + (p.proposedByYou ? 1 : 0)) * 10) / 10
    const order: Impact[] = ['Cost', 'Scope', 'Timeline']
    const impacts = order
      .filter((k) => (imp[k] ?? 0) >= 2)
      .sort((a, b) => (imp[b] ?? 0) - (imp[a] ?? 0))
    const shown = impacts.length ? impacts : order.filter((k) => (imp[k] ?? 0) > 0).slice(0, 1)
    const priority: Priority = score >= 6 ? 'High' : score >= 4 ? 'Medium' : 'Low'
    const effect = `Changes ${listWords(shown.map((k) => EFFECT[k]))}.`
    return { point: p, i, score, priority, impacts: shown, effect }
  })
  scored.sort((a, b) => b.score - a.score || a.i - b.i)
  return scored.map(({ i: _i, ...r }, n) => ({ ...r, rank: n + 1 }))
}

function listWords(ws: string[]) {
  if (ws.length <= 1) return ws[0] ?? 'the scope'
  return `${ws.slice(0, -1).join(', ')} and ${ws.at(-1)}`
}

export function buildQuestions(points: Point[], all = false) {
  const ordered = rankQuestions(points).map((r) => r.point)
  return all ? ordered : ordered.slice(0, 5)
}

const CLIENT_OPTIONS: Record<string, string[]> = {
  deliverable: ['A website', 'A mobile app', 'An online store', 'Something else'],
  design: ['Clean and minimal', 'Bold and colourful', 'Like a site I will share', 'Not sure, suggest'],
  pages: ['1 page', '3–5 pages', '6–10 pages', 'Not sure, suggest'],
  'content:photos': ['I will send them', 'Use stock photos', 'Need a photoshoot'],
  'content:copy': ['I will write it', 'Please write it', 'A mix of both'],
  timeline: ['Within 2 weeks', 'Within a month', '1–2 months', 'Flexible'],
  budget: ['Under ₹15,000', '₹15,000–40,000', '₹40,000–1 lakh', 'Not sure, suggest'],
  revisions: ['1 round', '2 rounds', '3 rounds'],
  payment: ['50% advance, 50% at launch', '3 milestones', 'Full at launch'],
  hosting: ['I already have a domain', 'Please buy it, I will pay', 'Not sure'],
  done: ['All pages live', 'After I approve on a call', 'After one test order'],
  formats: ['PNG + SVG', 'PNG + SVG + print PDF', 'Not sure, suggest'],
  posts: ['8 posts a month', '12 posts a month', '4 reels a month'],
}

/** Answers the client can tap, written from the client's side. Typing a different answer always works. */
export function clientOptions(p: Point): string[] {
  if (p.key === 'pages' && (p.label === 'Number of screens' || p.label === 'Pages and screens')) return ['Up to 5 screens', '6–10 screens', 'More than 10', 'Not sure, suggest']
  if (p.key === 'hosting' && p.label === 'App store publishing') return ['Under my account', 'Under your account', 'Not sure']
  if (CLIENT_OPTIONS[p.key]) return CLIENT_OPTIONS[p.key]
  if (p.key.startsWith('req:')) return ['I will explain in one line', 'Not needed for launch', 'Let’s discuss on a call']
  if (p.category === 'Feature') return ['Yes, needed at launch', 'Later', 'Not needed']
  return []
}

export function questionsText(points: Point[]) {
  return [
    'Hi! Before I send a quote, a few quick questions so nothing gets missed:',
    '',
    ...points.map((p, i) =>
      p.status === 'assumed' ? `${i + 1}. ${p.question} (I have assumed: ${p.value})` : `${i + 1}. ${p.question}`,
    ),
    '',
    'You can reply with the numbers, e.g. "1. 5 pages".',
  ].join('\n')
}

export function parseReply(reply: string) {
  const out: { n: number; answer: string }[] = []
  for (const raw of reply.split('\n')) {
    const m = raw.trim().match(/^(\d{1,2})\s*[.):\-]\s*(.+)$/)
    if (m) out.push({ n: Number(m[1]), answer: m[2].trim() })
  }
  return out
}

export function pairUnnumberedReply(reply: string, questionCount: number): string | null {
  if (!reply.trim() || parseReply(reply).length > 0 || questionCount < 2) return null
  const lines = reply
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^[\u200e\u200f]*(\[[^\]]+\]|\d{1,2}\/\d{1,2}\/\d{2,4}[^:]{0,30}:)\s*/i, '').trim())
    .filter((l) => l && !/^thanks|thank you|ok|okay|hi|hello$/i.test(l))
  if (lines.length < 2 || lines.length > questionCount) return null
  return lines.map((l, i) => `${i + 1}. ${l}`).join('\n')
}

export const TBC = 'To be confirmed'

export type RowState = 'client' | 'yours' | 'tbc' | 'excluded'
export interface BriefRow {
  point: Point
  label: string
  value: string
  state: RowState
  note?: string
}
export interface BriefSection {
  id: 'scope' | 'later' | 'out' | 'content' | 'money' | 'signoff'
  title: string
  rows: BriefRow[]
}

function rowOf(p: Point): BriefRow {
  const q = p.evidence?.quote
  if (p.status === 'confirmed') return { point: p, label: p.label, value: p.value || 'Yes', state: 'client', note: q ? `"${q}"` : undefined }
  if (p.status === 'excluded') return { point: p, label: p.label, value: 'Not included', state: 'excluded', note: q ? `"${q}"` : undefined }
  if (p.status === 'assumed') return { point: p, label: p.label, value: p.value, state: 'yours', note: 'your assumption, not confirmed by the client' }
  const note = p.proposedByYou && q
    ? `you suggested "${q}"; the client has not agreed`
    : q
      ? `client said "${q}"`
      : undefined
  return { point: p, label: p.label, value: TBC, state: 'tbc', note }
}

/** Groups every point into the brief's fixed sections. Nothing is dropped: gaps become "To be confirmed" rows. */
export function briefSections(points: Point[]): BriefSection[] {
  const feat = points.filter((p) => p.category === 'Feature')
  const isLater = (p: Point) => p.phase === 'later' && p.status !== 'excluded'
  const sectionFor = (p: Point): BriefSection['id'] => {
    if (p.key === 'done') return 'signoff'
    if (p.category === 'Content') return 'content'
    if (['Timeline', 'Budget', 'Revisions', 'Payment terms', 'Hosting'].includes(p.category)) return 'money'
    return 'scope'
  }
  const nonFeature = points.filter((p) => p.category !== 'Feature' && !isLater(p))
  const pick = (id: BriefSection['id']) => nonFeature.filter((p) => sectionFor(p) === id).map(rowOf)
  const scopeRows = [
    ...pick('scope'),
    ...feat.filter((p) => p.status !== 'excluded' && !isLater(p)).map(rowOf),
  ]
  return [
    { id: 'scope', title: 'Scope', rows: scopeRows },
    { id: 'later', title: 'Phase 2 / later', rows: [...feat, ...points.filter((p) => p.category !== 'Feature')].filter(isLater).map(rowOf) },
    { id: 'out', title: 'Not included', rows: feat.filter((p) => p.status === 'excluded').map(rowOf) },
    { id: 'content', title: 'Content', rows: pick('content') },
    { id: 'money', title: 'Timeline and money', rows: pick('money') },
    { id: 'signoff', title: 'Sign-off', rows: pick('signoff') },
  ]
}

export interface QuoteVerdict {
  level: 'wait' | 'range' | 'ready'
  text: string
}

export function quoteVerdict(points: Point[]): QuoteVerdict {
  const t = tally(points)
  if (t.traps.length) {
    const names = t.traps.map((p) => p.label.toLowerCase())
    return {
      level: 'wait',
      text: `Wait before quoting: ${t.traps.length} open ${t.traps.length === 1 ? 'point changes' : 'points change'} the price (${names.join(', ')}).`,
    }
  }
  if (t.open) return { level: 'range', text: `Safe to give a price range. ${t.open} ${t.open === 1 ? 'detail is' : 'details are'} still to be confirmed.` }
  return { level: 'ready', text: 'Ready to quote. Every point is confirmed in the client’s words.' }
}

export function buildBrief(points: Point[], lines: SourceLine[]) {
  const del = points.find((p) => p.key === 'deliverable')
  const t = tally(points)
  const sections = briefSections(points)
  const out = [
    `PROJECT BRIEF — ${del?.status === 'confirmed' && del.value ? del.value : 'Project'}`,
    ...(projectTypes(lines).length ? [`Project type: ${projectTypes(lines).join(' + ')}`] : []),
    `Draft built only from the client's own words. "${TBC}" means it has not been agreed yet.`,
    `Based on ${lines.filter((l) => l.speaker === 'client').length} client messages · ${t.confirmed} confirmed · ${t.assumed} ${t.assumed === 1 ? 'assumption' : 'assumptions'} of yours · ${t.open} to be confirmed`,
    `Verdict: ${quoteVerdict(points).text}`,
  ]
  for (const s of sections) {
    if (!s.rows.length && (s.id === 'later' || s.id === 'out')) continue
    out.push('', s.title.toUpperCase())
    if (!s.rows.length) out.push('• (none)')
    for (const r of s.rows) {
      if (s.id === 'out' || s.id === 'later') {
        out.push(`• ${r.label}${r.note ? ` — ${r.note}` : ''}`)
      } else if (r.state === 'client') {
        const same = r.note?.toLowerCase() === `"${r.value}"`.toLowerCase()
        out.push(`• ${r.label}: ${r.value}${r.note && !same ? ` — ${r.note}` : same ? ' (client’s exact words)' : ''}`)
      } else {
        out.push(`• ${r.label}: ${r.value}${r.note ? ` (${r.note})` : ''}`)
      }
    }
  }
  return out.join('\n')
}

export interface CheckItem {
  id: string
  text: string
  group: 'build' | 'confirm'
  pointId: string
}

/** Deliverables to build (confirmed or your assumption) and decisions to confirm before work starts. */
export function checklistItems(points: Point[]): CheckItem[] {
  const build: CheckItem[] = []
  const confirm: CheckItem[] = []
  for (const p of points) {
    if (p.status === 'excluded' || p.phase === 'later') continue
    if (p.status === 'confirmed' || p.status === 'assumed') {
      const mine = p.status === 'assumed' ? ' (your assumption, confirm with client)' : ''
      const text =
        p.key.startsWith('req:') ? `Build: ${p.value}`
        : p.category === 'Feature' ? `Build: ${p.label}`
        : p.key === 'deliverable' ? `Deliverable: ${p.value}`
        : p.key === 'done' ? `Meet sign-off: ${p.value}`
        : `${p.label}: ${p.value}`
      build.push({ id: `b-${p.id}`, text: text + mine, group: 'build', pointId: p.id })
    } else {
      const what = p.key.startsWith('req:') && p.evidence ? `Clarify "${p.evidence.quote}"` : `${p.label}: ${TBC}`
      confirm.push({ id: `c-${p.id}`, text: `${what}. Ask the client.`, group: 'confirm', pointId: p.id })
    }
  }
  return [...build, ...confirm]
}

export function buildChecklist(points: Point[], ticks: Record<string, boolean> = {}) {
  const items = checklistItems(points)
  const line = (i: CheckItem) => `${ticks[i.id] ? '[x]' : '[ ]'} ${i.text}`
  const build = items.filter((i) => i.group === 'build')
  const confirm = items.filter((i) => i.group === 'confirm')
  return [
    'DELIVERABLES CHECKLIST',
    ...(build.length ? build.map(line) : ['(nothing confirmed yet)']),
    '',
    `BEFORE YOU START — ${TBC.toUpperCase()}`,
    ...(confirm.length ? confirm.map(line) : ['(nothing open)']),
  ].join('\n')
}

export function briefMarkdown(brief: string, checklist: string) {
  const md = brief
    .split('\n')
    .map((l, i) => (i === 0 ? `# ${l}` : /^[A-Z0-9 /–—-]{4,}$/.test(l) ? `## ${l.charAt(0)}${l.slice(1).toLowerCase()}` : l.replace(/^• /, '- ')))
    .join('\n')
  const cl = checklist
    .split('\n')
    .map((l) => (/^[A-Z][A-Z \u2014-]{4,}$/.test(l) ? `## ${l.charAt(0)}${l.slice(1).toLowerCase()}` : l.replace(/^\[( |x)\] /, (_m, x) => `- [${x}] `)))
    .join('\n')
  return `${md}\n\n${cl}\n`
}


// ---------------------------------------------------------------------------
// Project type and free-text requirements (Round 2)
// The fixed points above cover the questions every web project has. The sweep
// below reads every client sentence that asks for something, so requests that
// are not small websites (a fest platform, a logo, an app) are covered too.
// Each requirement quotes the client's exact words; hedged wording stays Unclear.
// ---------------------------------------------------------------------------

export type ProjectType = 'Website' | 'Web app or platform' | 'Mobile app' | 'Online store' | 'Logo and branding' | 'Social media'

const TYPE_RULES: { type: ProjectType; re: RegExp }[] = [
  { type: 'Online store', re: /\b(online (store|shop)|e-?commerce|shopify|sell\s+\w+(\s+\w+)?\s+online|cart|checkout)\b/i },
  { type: 'Web app or platform', re: /\b(platform|portal|web ?app|dashboard|management system|software|crm|erp)\b/i },
  { type: 'Mobile app', re: /\b(mobile app|android|ios|iphone|play ?store|app store|\bapp\b)\b|ऐप/i },
  { type: 'Logo and branding', re: /\b(logo|branding|brand identity|visiting cards?|business cards?|letterhead)\b|लोगो/i },
  { type: 'Social media', re: /\b(instagram|facebook|linkedin|youtube|social media|reels?|insta)\b/i },
  { type: 'Website', re: /\b(website|web ?site|landing page|webpage|site)\b|वेबसाइट|இணையதளம்|வலைத்தளம்/i },
]

/** Every project type the client's own words point to, most specific first. Empty if none. */
export function projectTypes(lines: SourceLine[]): ProjectType[] {
  const text = lines.filter((l) => l.speaker === 'client').map((l) => l.text).join('\n')
  return TYPE_RULES.filter((r) => r.re.test(text)).map((r) => r.type)
}

const NEEDS_WEB = (t: ProjectType[]) =>
  !t.length || t.some((x) => x === 'Website' || x === 'Web app or platform' || x === 'Online store' || x === 'Mobile app')

const REQ_CUE =
  /\b(should|must|need|needs|needed|want|wants|wanted|require[sd]?|would like|have to|has to|chahiye|hona chahiye|able to|can|might be|may be|could be|will be|would be)\b|चाहिए/i
const REQ_NEG = /\b(no|not|don'?t|do not|doesn'?t|never|nahi|nahin|mat|skip|remove)\b|नहीं|मत/i
/** An ask that names who it is for: "Judges need…", "Members should…". Not "we", "I" or a bare feature. */
const ACTOR_ASK = /^(?!(?:we|i|us|our|you|it|this|they|hum|humein|mujhe|with|for|and|also|so)\b)[a-z]+(?:\s[a-z]+)?\s+(?:need|needs|should|must|can|want|wants|will need)\b/i
const LIST_ITEM = /^(a|an|some|the|any|proper|separate|online|its own|their own)\s+\w+/i
const HEDGE_STRONG = /\b(might|maybe|may be|possibly|perhaps|probably|if necessary|if needed|if possible|shayad|not sure)\b/i
const HEDGE =
  /\b(might|maybe|may be|possibly|perhaps|probably|some|proper|properly|good|nice|large|lots of|lot of|many|few|if necessary|if needed|if possible|etc|important|user[- ]friendly|easy|fast|smooth|best|kuch|shayad)\b/i
const STARTS_ACTION =
  /^(be|have|has|register|participate|receive|manage|show|send|allow|let|include|support|handle|accept|verify|upload|download|book|pay|order|track|view|see|add|edit|create|build|make|display|get|take|list|sell|buy|search|filter|share|contact|call|log|login|sign|chat|post|print|export|import|generate|notify|approve|reject|check|scan|issue|look|work|load|run|sync|connect|integrate|refund|offer|keep|store|save|update|delete|remove|choose|select|compare|rate|review|comment|follow|subscribe|stream|play|watch|read|write|translate)\b/i
const GREETING = /^(hi|hello|hey|dear|thanks|thank you|regards|namaste|bhaiya|sir|ma'?am)\b/i

interface Span { text: string; start: number }

function sentencesOf(text: string): Span[] {
  const out: Span[] = []
  const re = /[^.!?\n।]+[.!?।]*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const raw = m[0]
    const lead = raw.length - raw.trimStart().length
    const t = raw.trim().replace(/[.!?।]+$/, '').trim()
    if (t) out.push({ text: t, start: m.index + lead })
  }
  return out
}

/** Splits "register for events, participate in competitions and receive certificates" into its asks. */
function fragmentsOf(s: Span): Span[] {
  const parts: Span[] = []
  const re = /,\s*(?:and\s+|but\s+)?|\s+and\s+(?=(?:also\s+)?[a-z]+\b)/gi
  let last = 0
  let m: RegExpExecArray | null
  const pieces: Span[] = []
  while ((m = re.exec(s.text))) {
    pieces.push({ text: s.text.slice(last, m.index), start: s.start + last })
    last = m.index + m[0].length
  }
  pieces.push({ text: s.text.slice(last), start: s.start + last })
  for (const p of pieces) {
    const t = p.text.trim()
    if (!t) continue
    const words = t.split(/\s+/).length
    const tail = /^(while|whereas|although|though|depending|except|unless|if|as long as|because|so that|especially|including|like|such as|for example|e\.g)\b/i.test(t)
    const standalone = !tail && words >= 2 && (REQ_CUE.test(t) || STARTS_ACTION.test(t) || (parts.length > 0 && LIST_ITEM.test(t)))
    if (parts.length && !standalone) {
      // Not an ask on its own ("results", "depending on the event"): glue it back to the previous ask.
      const prev = parts[parts.length - 1]
      parts[parts.length - 1] = { text: s.text.slice(prev.start - s.start, p.start - s.start + p.text.length).trim(), start: prev.start }
    } else parts.push({ text: t, start: p.start + (p.text.length - p.text.trimStart().length) })
  }
  return parts
}

function sweepRequirements(lines: SourceLine[], points: Point[], push: (p: Omit<Point, 'id'>) => void) {
  let n = 0
  // A fixed point covers a fragment when its quote is in it. A one-word feature hit ("login") does not
  // cover a fragment that says much more ("Judges need a separate login to enter marks").
  const words = (t: string) => t.trim().split(/\s+/).length
  const covered = (lineId: string, frag: string) =>
    points.some(
      (p) =>
        p.status !== 'missing' &&
        p.evidence?.lineId === lineId &&
        frag.toLowerCase().includes(p.evidence.quote.toLowerCase()) &&
        !(p.category === 'Feature' && words(frag) - words(p.evidence.quote) >= 5 && ACTOR_ASK.test(frag)),
    )
  for (const line of lines) {
    if (line.speaker !== 'client') continue
    for (const sent of sentencesOf(line.text)) {
      if (!REQ_CUE.test(sent.text) || GREETING.test(sent.text) && sent.text.split(/\s+/).length < 4) continue
      if (NEGATION.test(sent.text) && !/\b(should|must|need|want)\b/i.test(sent.text)) continue
      for (const frag of fragmentsOf(sent)) {
        let quote = frag.text.replace(/^(and|but|also|so|then)\s+/i, '')
        if (covered(line.id, quote)) {
          // "build an online platform … where students can register for events": the platform is already
          // a point, but the ask after "where / so that / which" is a requirement of its own.
          const rel = quote.match(/\b(?:where|so that|in which|which|that lets|to let|jisme|jahan)\s+(.+)$/i)
          if (!rel || !(REQ_CUE.test(rel[1]) || STARTS_ACTION.test(rel[1])) || covered(line.id, rel[1])) continue
          quote = rel[1]
        }
        if (quote.split(/\s+/).length < 2 || quote.length > 160) continue
        if (!line.text.includes(quote)) continue
        if (REQ_NEG.test(quote) || PHASE2.test(quote)) continue // the fixed rules own exclusions and phase 2
        if (DATE_EXACT.test(quote) || DATE_VAGUE.test(quote) || BUDGET_EXACT.test(quote) || /\b(budget|price|cost)\b|बजट/i.test(quote)) continue // and dates and money
        const hedge = quote.match(HEDGE_STRONG) ?? quote.match(HEDGE)
        n++
        push({
          key: `req:${n}`,
          category: 'Feature',
          label: `Requirement ${n}`,
          value: quote.charAt(0).toUpperCase() + quote.slice(1),
          status: hedge ? 'unclear' : 'confirmed',
          evidence: ev(line, quote),
          why: hedge
            ? `"${hedge[0]}" can be read more than one way, so this is not a firm requirement yet.`
            : 'Stated by the client in these exact words.',
          question: hedge
            ? `You said "${quote}". What exactly do you mean by "${hedge[0]}"?`
            : `Please confirm: "${quote}".`,
          presets: hedge ? ['Explain in one line', 'Not needed for launch', 'Let’s discuss on a call'] : ['Yes, as written', 'Not for launch'],
          trap: false,
          phase: 'launch',
        })
      }
    }
  }
}

/** Removes or relabels the fixed web questions that do not fit the project (no "number of pages" for a logo). */
function fitToProject(lines: SourceLine[], points: Point[], push: (p: Omit<Point, 'id'>) => void) {
  const types = projectTypes(lines)
  const drop = new Set<string>()
  if (!NEEDS_WEB(types)) drop.add('pages').add('hosting').add('content:photos')
  if (!NEEDS_WEB(types) && !types.includes('Social media')) drop.add('content:copy')
  for (let i = points.length - 1; i >= 0; i--) if (drop.has(points[i].key) && points[i].status === 'missing') points.splice(i, 1)

  if (!NEEDS_WEB(types) && types.includes('Social media')) {
    const cp = points.find((p) => p.key === 'content:copy')
    if (cp) Object.assign(cp, { label: 'Captions and post text', question: 'Who writes the captions and text on the posts: you, or us?' })
  }
  if (types.includes('Web app or platform') && !types.includes('Website') && !types.includes('Mobile app')) {
    const pg = points.find((p) => p.key === 'pages')
    if (pg && pg.status === 'missing') Object.assign(pg, { label: 'Pages and screens', question: 'Which pages or screens does it need? (for example: Login, Member dashboard, Trainer dashboard, Admin)' })
  }
  if (types.includes('Mobile app') && !types.includes('Website')) {
    const pg = points.find((p) => p.key === 'pages')
    if (pg) Object.assign(pg, { label: 'Number of screens', question: 'Which screens does the app need? (for example: Login, Home, Profile, Settings)' })
    const host = points.find((p) => p.key === 'hosting')
    if (host && host.status === 'missing')
      Object.assign(host, { label: 'App store publishing', question: 'Who publishes the app on the Play Store / App Store, under whose account?', presets: ['Client’s developer account', 'We publish, client pays fees'] })
  }
  if (types.includes('Logo and branding')) {
    const fmt = find(lines, /\b(png|svg|jpe?g|pdf|ai file|vector|print[- ]ready)\b/i)
    push({
      key: 'formats', category: 'Deliverable', label: 'Files and formats',
      value: fmt ? fmt.match[0].toUpperCase() : '', status: fmt ? 'confirmed' : 'missing',
      evidence: fmt ? ev(fmt.line, fmt.match[0]) : undefined,
      why: fmt ? 'The client named a file format.' : 'Nobody said which files the client receives (PNG, SVG, print-ready PDF).',
      question: 'Which files do you need at the end: PNG for online, SVG/vector, print-ready PDF?',
      presets: ['PNG + SVG', 'PNG + SVG + print PDF', 'Not sure, suggest'], trap: false,
    })
  }
  if (types.includes('Social media')) {
    const cnt = find(lines, /\b\d{1,3}\s+(posts?|reels?|stories|creatives?)\b/i)
    push({
      key: 'posts', category: 'Pages', label: 'Number of posts',
      value: cnt ? cnt.match[0] : '', status: cnt ? 'confirmed' : find(lines, /\b(posts?|reels?|creatives?)\b/i) ? 'unclear' : 'missing',
      evidence: cnt ? ev(cnt.line, cnt.match[0]) : (() => { const f = find(lines, /\b(some|few|many|kuch)\s+(\w+\s+)?(posts?|reels?|creatives?)\b/i) ?? find(lines, /\b(posts?|reels?|creatives?)\b/i); return f ? ev(f.line, f.match[0]) : undefined })(),
      why: cnt ? 'The client gave a number.' : 'No number of posts was given, and the count sets the price.',
      question: 'How many posts or reels do you need, and over what period?',
      presets: ['8 posts / month', '12 posts / month', '4 reels / month'], trap: true,
    })
  }
}

const STOP = new Set(
  'the and for with that this will have from your our are was were has been into onto about their they them then than also just only very need want site page pages website should would could shall must include includes including'.split(
    ' ',
  ),
)

/** Lines that are structure, not claims: section headings, the brief's header lines, and explicit gaps. */
function isBriefMeta(l: string) {
  return (
    /^[A-Z0-9 /&()–—-]{4,}$/.test(l) ||
    /^(PROJECT BRIEF|Project type:|Draft built only|Based on \d+ client|Verdict:)/.test(l) ||
    new RegExp(`:\\s*${TBC}\\b`).test(l) ||
    /^\(none|nothing/.test(l)
  )
}

export type AuditVerdict = 'backed' | 'partly' | 'unbacked' | 'contradicted'
export interface AuditRow {
  line: string
  verdict: AuditVerdict
  reason: string
  match?: SourceLine
}

export function audit(brief: string, lines: SourceLine[], points: Point[]): AuditRow[] {
  const corpus = lines.filter((l) => l.speaker === 'client').map((l) => l.text.toLowerCase()).join(' ')
  const excluded = points.filter((p) => p.status === 'excluded')
  return brief
    .split('\n')
    .map((l) => l.replace(/^\s*([-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim())
    .filter((l) => l.length > 2 && !isBriefMeta(l))
    .map((line) => {
      const low = line.toLowerCase()
      for (const p of excluded) {
        const rule = FEATURES.find((f) => f.key === p.key)
        if (rule && rule.re.test(line) && !NEGATION.test(line)) {
          return { line, verdict: 'contradicted' as const, reason: `Client said no: "${p.evidence?.quote}"` }
        }
      }
      const nums = low.match(/\d[\d,]*/g) ?? []
      const missingNum = nums.find((n) => !corpus.includes(n))
      const words = (low.match(/[\p{L}]{4,}/gu) ?? []).filter((w) => !STOP.has(w))
      const hits = words.filter((w) => corpus.includes(w.replace(/s$/, '')))
      const ratio = words.length ? hits.length / words.length : 0
      let best: SourceLine | undefined
      let bestScore = 0
      for (const s of lines) {
        const score = words.filter((w) => s.text.toLowerCase().includes(w.replace(/s$/, ''))).length
        if (score > bestScore) {
          best = s
          bestScore = score
        }
      }
      if (missingNum) return { line, verdict: 'unbacked' as const, reason: `"${missingNum}" never appears in the client's words.`, match: best }
      if (ratio >= 0.5) return { line, verdict: 'backed' as const, reason: `${hits.length}/${words.length} key words found.`, match: best }
      if (ratio >= 0.25) return { line, verdict: 'partly' as const, reason: `Only ${hits.length}/${words.length} key words found.`, match: best }
      return { line, verdict: 'unbacked' as const, reason: 'No client wording supports this line.', match: best }
    })
}

export type ChangeKind = 'added' | 'changed' | 'removed' | 'same'
export interface ChangeRow {
  kind: ChangeKind
  label: string
  before?: string
  after?: string
  quote?: string
}

const IN_WORDS: Record<string, number> = {
  ek: 1, एक: 1, do: 2, दो: 2, teen: 3, तीन: 3, char: 4, chaar: 4, चार: 4,
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, chhe: 6, छह: 6, saat: 7, सात: 7,
  aath: 8, आठ: 8, nau: 9, नौ: 9, das: 10, दस: 10, gyarah: 11, barah: 12,
  pandrah: 15, पंद्रह: 15, bees: 20, बीस: 20, pachis: 25, पचीस: 25, pachaas: 50, पचास: 50, sau: 100, सौ: 100,
}

function normBudget(val: string): number | null {
  const s = val
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .toLowerCase()
    .replace(/,/g, '')
    .trim()
  const mult = /crore|\bcr\b|\d+\s?cr\b|करोड़/.test(s) ? 1e7 : /lakh|lac|लाख/.test(s) ? 1e5 : /(?:\d|\s)k\b|thousand|hazaar|hazar|हज़ार|हजार/.test(s) ? 1e3 : 1
  if (/dedh|डेढ़/.test(s)) return Math.round(1.5 * mult)
  if (/dhai|ढाई/.test(s)) return Math.round(2.5 * mult)
  const numM = s.match(/\d+(?:\.\d+)?/)
  let base: number | null = numM ? Number(numM[0]) : null
  if (base === null) {
    for (const [w, n] of Object.entries(IN_WORDS)) {
      if (s.includes(w)) { base = n; break }
    }
  }
  if (base === null || !Number.isFinite(base)) return null
  if (/sawa|सवा/.test(s)) base += 0.25
  else if (/saadhe|sadhe|साढ़े/.test(s)) base += 0.5
  else if (/paune|पौने/.test(s)) base -= 0.25
  return Math.round(base * mult)
}

function sameFact(key: string, before: string, after: string): boolean {
  if (before.toLowerCase().trim() === after.toLowerCase().trim()) return true
  if (key === 'budget') {
    const a = normBudget(before)
    const b = normBudget(after)
    return a !== null && b !== null && a === b
  }
  if (key === 'pages' || key === 'revisions') {
    const na = before.match(/\d+/)?.[0]
    const nb = after.match(/\d+/)?.[0]
    return Boolean(na && nb && na === nb)
  }
  return false
}

export function compareScope(current: Point[], laterText: string): ChangeRow[] {
  const later = analyze(parseSource(laterText))
  const rows: ChangeRow[] = []
  for (const lp of later) {
    if (!lp.evidence) continue
    const cp = current.find((p) => p.key === lp.key)
    if (lp.category === 'Feature' || lp.key.startsWith('content')) {
      if (lp.status === 'excluded' && cp && cp.status !== 'excluded') {
        rows.push({ kind: 'removed', label: lp.label, before: cp.value || 'Included', after: 'Not wanted', quote: lp.evidence.quote })
      } else if (lp.status === 'confirmed' && (!cp || cp.status === 'excluded' || isOpen(cp))) {
        rows.push({ kind: 'added', label: lp.label, before: cp?.status === 'excluded' ? 'Not wanted' : '—', after: lp.value, quote: lp.evidence.quote })
      } else if (lp.status === 'confirmed' || lp.status === 'excluded') {
        rows.push({ kind: 'same', label: lp.label, after: lp.value, quote: lp.evidence.quote })
      }
    } else if (lp.status === 'confirmed' && lp.key !== 'deliverable') {
      const before = cp?.value
      if (before && sameFact(lp.key, before, lp.value)) {
        rows.push({ kind: 'same', label: lp.label, after: lp.value, quote: lp.evidence.quote })
      } else {
        rows.push({ kind: before ? 'changed' : 'added', label: lp.label, before: before || '—', after: lp.value, quote: lp.evidence.quote })
      }
    }
  }
  return rows
}

const CHAT_NOISE_RE = [
  /^messages (?:and calls )?are end-to-end encrypted(?:\..+)?$/i,
  /^<?(?:media|image|video|audio|sticker|document|gif|contact card) omitted>?$/i,
  /^.*\.[a-z0-9]{2,5}\b.*\bdocument omitted$/i,
  /^(?:this message was deleted|you deleted this message)\.?$/i,
  /^missed (?:group )?(?:voice|video) call(?:[.,].*)?$/i,
]
const CHAT_HDR_RE = /^[\ufeff\u200e\u200f]*(?:(?:\[?\d{1,4}[\/.-]\d{1,2}[\/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?\]?(?:\s*[-–]\s*)?))([^:\n]{1,40}:\s*)?/i

export function cleanWhatsAppExport(raw: string, maxLen = 5000): { text: string; removedNoise: number } {
  const lines = String(raw ?? '').replace(/\r\n?/g, '\n').split('\n')
  const kept: string[] = []
  let lastHead = ''
  let prevWasNoise = false
  let removedNoise = 0

  for (const orig of lines) {
    const clean = orig.replace(/[\ufeff\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trimEnd()
    const m = CHAT_HDR_RE.exec(clean)
    const head = m ? m[0] : ''
    const senderHead = m && m[1] ? head : ''
    const body = clean.slice(head.length).trim()
    if (CHAT_NOISE_RE.some((re) => re.test(body))) {
      removedNoise++
      if (senderHead) lastHead = senderHead
      prevWasNoise = true
      continue
    }
    if (head) {
      lastHead = senderHead
      prevWasNoise = false
      if (body) kept.push(clean)
    } else if (prevWasNoise && clean.trim() && lastHead) {
      kept.push(lastHead + clean.trim())
      prevWasNoise = false
    } else if (clean.trim()) {
      prevWasNoise = false
      kept.push(clean)
    }
  }
  const full = kept.join('\n').trim()
  if (full.length <= maxLen) return { text: full, removedNoise }
  return { text: full.slice(-maxLen).replace(/^[^\n]*\n/, '').trim() || full.slice(-maxLen), removedNoise }
}
