'use client'

import { ArrowRight, Check, Copy, Link2, MessageCircle, MessageCircleReply, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { buildQuestions, clientOptions, pairUnnumberedReply, questionsText, rankQuestions, type Category, type RankedQuestion } from '@/lib/briefready/engine'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn, CopyButton, Panel, Segmented, fieldClass } from './primitives'

export type HintLang = 'hinglish' | 'mr' | 'ta'

export const HINT_LANGS: { id: HintLang; label: string; badge: string }[] = [
  { id: 'hinglish', label: 'Hinglish', badge: 'EN/HI' },
  { id: 'mr', label: 'मराठी', badge: 'मर' },
  { id: 'ta', label: 'தமிழ்', badge: 'த' },
]

export const HINTS: Record<HintLang, Partial<Record<Category, string>>> = {
  hinglish: {
    Pages: 'Kitne pages chahiye? Jaise: Home, Menu, Contact.',
    Feature: 'Yeh feature chahiye ya nahi?',
    Content: 'Text / photos aap bhejoge ya hum likhein?',
    Timeline: 'Exact date bata do — kab tak chahiye?',
    Budget: 'Budget range kya hai?',
    Revisions: 'Kitne rounds of changes included hain?',
    'Payment terms': 'Advance kitna, baaki kab?',
    Hosting: 'Domain aur hosting kaun lega?',
    Design: 'Koi reference website pasand hai?',
  },
  mr: {
    Pages: 'वेबसाइटला किती पेज हवे? उदा: Home, Menu, Contact.',
    Feature: 'हे फीचर हवे की नको?',
    Content: 'मजकूर / फोटो तुम्ही देणार की आम्ही तयार करू?',
    Timeline: 'नक्की तारीख सांगा — कधीपर्यंत हवे?',
    Budget: 'बजेट किती आहे?',
    Revisions: 'किती वेळा बदल समाविष्ट आहेत?',
    'Payment terms': 'आगाऊ किती, बाकी कधी?',
    Hosting: 'डोमेन आणि होस्टिंग कोण घेणार?',
    Design: 'एखादी आवडती वेबसाइट आहे का?',
  },
  ta: {
    Pages: 'இணையதளத்தில் எத்தனை பக்கங்கள் வேண்டும்? எ.கா: Home, Menu, Contact.',
    Feature: 'இந்த வசதி வேண்டுமா, வேண்டாமா?',
    Content: 'உரை / புகைப்படங்களை நீங்கள் தருவீர்களா?',
    Timeline: 'சரியான தேதி — எப்போது வேண்டும்?',
    Budget: 'பட்ஜெட் எவ்வளவு?',
    Revisions: 'எத்தனை முறை மாற்றங்கள் சேர்க்கப்பட்டுள்ளன?',
    'Payment terms': 'முன்பணம் எவ்வளவு, மீதி எப்போது?',
    Hosting: 'டொமைன் மற்றும் ஹோஸ்டிங் யார் வாங்குவார்?',
    Design: 'பிடித்த ஏதேனும் இணையதளம் உள்ளதா?',
  },
}

export function encodeLink(questions: { q: string; h?: string; o?: string[] }[], wa?: string) {
  const digits = (wa ?? '').replace(/\D/g, '')
  const data = digits ? { q: questions, wa: digits } : questions
  const json = JSON.stringify(data)
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function ClientTab({ ws }: { ws: Workspace }) {
  const [all, setAll] = useState(false)
  const [hints, setHints] = useState<HintLang | null>(null)
  const [waNumber, setWaNumber] = useState('')
  const questions = useMemo(() => buildQuestions(ws.points, all), [ws.points, all])
  const ranked = useMemo(() => {
    const r = rankQuestions(ws.points)
    return all ? r : r.slice(0, 5)
  }, [ws.points, all])
  const totalOpen = useMemo(() => rankQuestions(ws.points).length, [ws.points])
  const auto = useMemo(() => {
    const base = questionsText(questions)
    if (!hints) return base
    return base
      .split('\n')
      .map((l) => {
        const m = l.match(/^(\d+)\./)
        const h = m ? HINTS[hints][questions[Number(m[1]) - 1]?.category] : undefined
        return h ? `${l}\n   (${h})` : l
      })
      .join('\n')
  }, [questions, hints])
  const [edited, setEdited] = useState<string | null>(null)
  const message = edited ?? auto
  const [replyMode, setReplyMode] = useState<'paste' | 'call'>('paste')
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [reply, setReply] = useState('')

  const link = () => {
    const payload = questions.map((q) => {
      const o = clientOptions(q)
      return { q: q.question, h: hints ? HINTS[hints][q.category] : undefined, ...(o.length ? { o } : {}) }
    })
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
    return `${window.location.origin}${base}/answer/#${encodeLink(payload, waNumber)}`
  }

  const sendWhatsApp = () => {
    const digits = waNumber.replace(/\D/g, '')
    const text = `${message}\n\nOr answer cleanly on your phone: ${link()}`
    const url = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const apply = () => {
    const n = ws.applyReply(reply, questions)
    if (!n) {
      toast.error('No numbered answers found. Use lines like "1. 5 pages".')
      return
    }
    toast.success(`${n} ${n === 1 ? 'point' : 'points'} confirmed by the client`)
    setReply('')
    setAnswers({})
    setEdited(null)
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Panel
        title="Questions for the client"
        description="Ranked by how much each answer changes the scope, the price and the schedule. Most important first."
        icon={<Send />}
        actions={
          <span className="tabular font-mono text-xs text-muted-foreground">{questions.length} questions</span>
        }
      >
        {ranked.length ? (
          <ol className="flex flex-col gap-2" aria-label="Ranked questions" data-tour="ranked-questions">
            {ranked.map((r) => (
              <RankedItem key={r.point.id} r={r} />
            ))}
          </ol>
        ) : (
          <p className="rounded-lg border border-ok/30 bg-ok/10 px-3 py-2.5 text-sm">Nothing left to ask. Every point is confirmed by the client.</p>
        )}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          <Toggle checked={all} onChange={(v) => { setAll(v); setEdited(null) }}>
            Include all open points {totalOpen > 5 && <span className="text-muted-foreground">({totalOpen} total, top 5 shown by default)</span>}
          </Toggle>
        </div>
        <div role="group" aria-label="Client language hints" className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Hints</span>
          {HINT_LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={hints === l.id}
              onClick={() => { setHints(hints === l.id ? null : l.id); setEdited(null) }}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm transition-all duration-200 hover:-translate-y-0.5 sm:min-h-8',
                hints === l.id ? 'border-brand bg-brand text-brand-foreground' : 'bg-card hover:border-foreground/30',
              )}
            >
              <span className="font-mono text-[11px] opacity-70">{l.badge}</span>
              {l.label}
            </button>
          ))}
        </div>
        <label htmlFor="qmsg" className="mt-4 block text-sm font-medium">Message to send <span className="font-normal text-muted-foreground">(all questions above, in order; edit freely)</span></label>
        <textarea
          id="qmsg"
          rows={11}
          value={message}
          onChange={(e) => setEdited(e.target.value)}
          className={cn(fieldClass, 'mt-1.5 resize-y font-mono text-[13px] leading-relaxed sm:text-[13px]')}
        />
        <div className="mt-3">
          <label htmlFor="wa-num" className="block text-sm font-medium">
            Your WhatsApp number <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id="wa-num"
            type="tel"
            inputMode="tel"
            value={waNumber}
            onChange={(e) => setWaNumber(e.target.value)}
            placeholder="91 98765 43210"
            className={cn(fieldClass, 'mt-1.5 h-11 font-mono text-sm sm:h-10')}
          />
          <p className="mt-1 text-xs text-muted-foreground">With it, the client gets a &ldquo;Send on WhatsApp&rdquo; button that replies straight to you.</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="primary" onClick={sendWhatsApp} disabled={!questions.length}>
            <MessageCircle aria-hidden="true" />
            Send on WhatsApp
          </Btn>
          <CopyButton text={message} label="Copy message" variant="outline" />
          <Btn
            disabled={!questions.length}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link())
                toast.success('Client link copied — they can answer on their phone, no login.')
              } catch {
                toast.error('Clipboard blocked.')
              }
            }}
          >
            <Link2 aria-hidden="true" />
            Copy client link
          </Btn>
          {edited !== null && (
            <Btn variant="ghost" onClick={() => setEdited(null)}>Reset</Btn>
          )}
        </div>
      </Panel>

      <Panel
        title="Apply client reply"
        description="Choose one method below. Each confirmed answer gets pinned to the brief."
        icon={<MessageCircleReply />}
      >
        <div className="mb-3">
          <Segmented
            label="Reply input method"
            value={replyMode}
            onChange={setReplyMode}
            options={[
              { value: 'paste', label: 'Paste reply' },
              { value: 'call', label: 'On a call (1–5)' },
            ]}
          />
        </div>
        {replyMode === 'call' && questions.length > 0 ? (
          <fieldset>
            <legend className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Type answers while on a call
            </legend>
            <ol className="mt-2 flex flex-col gap-2">
              {questions.map((q, i) => (
                <li key={q.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-2">
                  <span className="tabular text-right font-mono text-xs text-muted-foreground">{i + 1}.</span>
                  <input
                    aria-label={q.question}
                    placeholder={q.label}
                    value={answers[i + 1] ?? ''}
                    maxLength={160}
                    onChange={(e) => {
                      const next = { ...answers, [i + 1]: e.target.value }
                      setAnswers(next)
                      setReply(
                        Object.entries(next)
                          .filter(([, v]) => v.trim())
                          .map(([k, v]) => `${k}. ${v.trim()}`)
                          .join('\n'),
                      )
                    }}
                    className={cn(fieldClass, 'h-11 sm:h-9')}
                  />
                </li>
              ))}
            </ol>
          </fieldset>
        ) : (
          <>
            <label htmlFor="reply" className="block text-sm font-medium">Paste WhatsApp or signed reply</label>
            <textarea
              id="reply"
              rows={6}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={'1. 5 pages: Home, Menu, About, Order, Contact\n2. Rs 30,000\n3. 20 March'}
              className={cn(fieldClass, 'mt-1.5 resize-y')}
            />
          </>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Btn variant="primary" onClick={apply} disabled={!reply.trim()}>
            Apply reply
            <ArrowRight aria-hidden="true" />
          </Btn>
          {replyMode === 'paste' && (() => {
            const paired = pairUnnumberedReply(reply, questions.length)
            return paired ? (
              <Btn
                onClick={() => {
                  setReply(paired)
                  toast.success('Numbered lines to match questions 1–' + paired.split('\n').length + ' — review and click Apply reply')
                }}
              >
                Pair {paired.split('\n').length} lines as 1–{paired.split('\n').length}
              </Btn>
            ) : null
          })()}
          <span className="text-xs text-muted-foreground">Replies are added to the source as new client lines.</span>
        </div>
      </Panel>
    </div>
  )
}

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-8">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--brand)]" />
      {children}
    </label>
  )
}

const PRIORITY_CLS: Record<RankedQuestion['priority'], string> = {
  High: 'bg-miss/10 text-miss ring-miss/20',
  Medium: 'bg-warn/10 text-warn ring-warn/20',
  Low: 'bg-muted text-muted-foreground ring-border',
}

function RankedItem({ r }: { r: RankedQuestion }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(r.point.question)
      setDone(true)
      toast.success(`Question ${r.rank} copied`)
      setTimeout(() => setDone(false), 1500)
    } catch {
      toast.error('Clipboard blocked. Select the text and copy it manually.')
    }
  }
  return (
    <li data-testid="ranked-question" className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-start gap-2.5 rounded-lg border bg-background/60 px-3 py-2.5">
      <span className="tabular mt-0.5 grid size-7 place-items-center rounded-full bg-foreground text-xs font-semibold text-background">{r.rank}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium leading-snug [overflow-wrap:anywhere]">{r.point.question}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold ring-1 ring-inset', PRIORITY_CLS[r.priority])}>
            {r.priority} priority
          </span>
          {r.impacts.map((k) => (
            <span key={k} className="inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium text-muted-foreground">
              {k}
            </span>
          ))}
          <span className="font-mono text-[11px] text-muted-foreground" title="Impact score">score {r.score}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {r.point.why} {r.effect}
        </p>
        {clientOptions(r.point).length > 0 && (
          <p className="mt-1 text-xs leading-relaxed [overflow-wrap:anywhere]">
            <span className="text-muted-foreground">Client can tap: </span>
            {clientOptions(r.point).join(' · ')}
          </p>
        )}
      </div>
      <Btn size="sm" variant="ghost" onClick={copy} aria-label={`Copy question ${r.rank}`}>
        {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        <span className="hidden sm:inline">Copy</span>
      </Btn>
    </li>
  )
}
