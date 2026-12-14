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
  { key: 'feature:results', label: 'Results / toppers page', re: /\b(results?|toppers?)\b|रिज़ल्ट/i },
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
const DATE_VAGUE = /\b(asap|urgent(ly)?|soon|quickly|jaldi|turant|fast|next week|this month|before diwali)\b|जल्दी|तुरंत|சுமார்|अंदाजे|सुमारे/i
const BUDGET_EXACT = new RegExp(
  `(₹|\\brs\\.?|\\binr)\\s?${D}${DS}*(?:\\.${D}+)?(\\s?(?:k|lakh|lac|crore|cr))?\\b|\\b${D}${DS}*(?:\\.${D}+)?\\s?(?:k|lakh|lac|crore|cr|thousand|hazaar|hazar|rupees?)\\b|\\b(?:dedh|dhai)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|\\b(?:sawa|saadhe|sadhe|paune)\\s+(?:ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|${D}+)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|\\b(?:ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|gyarah|barah|pandrah|bees|pachis|pachaas|sau)\\s+(?:hazaar|hazar|lakh|lac|crore|cr)\\b|(?:डेढ़|ढाई|सवा|साढ़े|पौने|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|पंद्रह|बीस|पचीस|पचास|सौ|${D}${DS}*)(?:\\s+(?:एक|दो|तीन|चार|पांच|पाँच|हजार|हज़ार|लाख|करोड़))*\\s*(?:हजार|हज़ार|लाख|करोड़|रुपये|रुपए|रुपयांमध्ये)|${D}${DS}*(?:\\.${D}+)?\\s*(?:रुपये|रुपए|ரூபாய்|ரூ\\.?)`,
  'i',
)
const BUDGET_VAGUE = /\b(budget|cheap|affordable|low cost|kam (budget|paise)|sasta|reasonable)\b|बजट|सस्ता|बजेट|பட்ஜெட்/i
const BUDGET_RANGE = /\b(\d+\s*[-–to]+\s*\d+|do\s+teen|teen\s+char|दो[\s-]+तीन|तीन[\s-]+चार)\s*(k|hazaar|hazar|lakh|lac|crore|हज़ार|लाख|करोड़)\b|\b(?:tak|max|maximum|approx|around|roughly|lagbhag)\b|तक|लगभग|சுமார்/i
const REVISIONS = new RegExp(`\\b${NUM}\\s+(revisions?|rounds?|changes)\\b`, 'i')
const PAY_TERMS = /\b(advance|\d{2}\s?%|milestone|upfront|half (now|payment))\b|एडवांस/i
const HOSTING = /\b(domain|hosting|server)\b|डोमेन/i
const PHOTOS = /\b(photos?|pictures?|images?|pics)\b|फोटो|புகைப்பட/i
const PROVIDE = /\b(we'?ll|we will|will|i'?ll|hum|denge|bhej|send|share|provide|give)\b|देंगे|भेज|देऊ|पाठवू|தருவோம்|அனுப்புவோம்/i
const COPY = /\b(text|content|copy|wording|likh)\b|कंटेंट/i
const DELIVERABLE = /\b(website|web ?site|landing page|online store|e-?commerce (site|store)|mobile app|app|logo)\b|वेबसाइट|இணையதளம்|வலைத்தளம்/i
const VAGUE_STYLE = /\b(modern|premium|nice|beautiful|attractive|simple|clean|professional|accha|achha|badiya|sundar|stylish)\b|सुंदर|अच्छी|छान|उत्तम|आकर्षक|अप्रतिम|அழகான|அழகாக|நவீன/i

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
  const push = (p: Omit<Point, 'id'>) => points.push({ ...p, id: `P${points.length + 1}` })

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

export function buildQuestions(points: Point[], all = false) {
  const qs = points.filter((p) => isOpen(p) || p.status === 'assumed')
  const ordered = [...qs.filter((p) => p.trap), ...qs.filter((p) => !p.trap)]
  return all ? ordered : ordered.slice(0, 5)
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

export function buildBrief(points: Point[], lines: SourceLine[]) {
  const quote = (p: Point) => (p.evidence ? ` — "${p.evidence.quote}"` : '')
  const conf = points.filter((p) => p.status === 'confirmed')
  const excl = points.filter((p) => p.status === 'excluded')
  const assumed = points.filter((p) => p.status === 'assumed' && p.phase !== 'later')
  const later = points.filter((p) => p.phase === 'later' && p.status !== 'excluded')
  const open = points.filter((p) => isOpen(p) && p.phase !== 'later')
  const del = points.find((p) => p.key === 'deliverable')
  const launch = conf.filter((p) => p.phase !== 'later')
  const out = [
    `PROJECT BRIEF — ${del?.value || 'Project'}`,
    `Based on ${lines.filter((l) => l.speaker === 'client').length} client messages.`,
    '',
    'LAUNCH SCOPE (PHASE 1) — CONFIRMED BY CLIENT',
    ...(launch.length ? launch.map((p) => `• ${p.label}: ${p.value || 'Yes'}${quote(p)}`) : ['• (none yet)']),
    '',
    'PHASE 2 / LATER',
    ...(later.length ? later.map((p) => `• ${p.label}${quote(p)}`) : ['• (nothing deferred)']),
    '',
    'NOT INCLUDED',
    ...(excl.length ? excl.map((p) => `• ${p.label}${quote(p)}`) : ['• (nothing excluded in writing)']),
  ]
  if (assumed.length) {
    out.push('', 'WORKING ASSUMPTIONS (not yet confirmed by client)', ...assumed.map((p) => `• ${p.label}: ${p.value}`))
  }
  if (open.length) out.push('', 'STILL OPEN', ...open.map((p) => `• ${p.label}`))
  return out.join('\n')
}

export function buildChecklist(points: Point[]) {
  return points
    .filter((p) => p.status !== 'excluded')
    .map((p) => {
      const mark = p.status === 'confirmed' ? '[x]' : '[ ]'
      const tag = p.status === 'assumed' ? ' (assumption)' : isOpen(p) ? ' (open)' : ''
      return `${mark} ${p.label}${p.value ? `: ${p.value}` : ''}${tag}`
    })
    .join('\n')
}

const STOP = new Set(
  'the and for with that this will have from your our are was were has been into onto about their they them then than also just only very need want site page pages website should would could shall must include includes including'.split(
    ' ',
  ),
)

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
    .filter((l) => l.length > 2)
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
