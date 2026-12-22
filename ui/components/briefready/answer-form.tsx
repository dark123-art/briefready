'use client'

import { MessageCircle, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { signReceipt } from '@/lib/briefready/seal'
import { cn } from '@/lib/utils'
import { Btn, CopyButton, fieldClass } from './primitives'

type Q = { q: string; h?: string; o?: string[] }
type Lang = 'en' | 'hi' | 'mr' | 'ta'

const COPY: Record<Lang, { label: string; badge: string; title: string; intro: string; reply: string; empty: string; wa: string; copy: string }> = {
  en: {
    label: 'English',
    badge: 'EN',
    title: 'A few quick questions',
    intro: "Your answers stay on this page. When you're done, copy the signed reply and send it back on WhatsApp or email.",
    reply: 'Your reply',
    empty: 'Answer at least one question.',
    wa: 'Send on WhatsApp',
    copy: 'Copy signed reply',
  },
  hi: {
    label: 'हिंदी',
    badge: 'हिं',
    title: 'कुछ छोटे सवाल',
    intro: 'आपके जवाब इसी पेज पर रहते हैं। पूरा होने पर साइन किया हुआ जवाब कॉपी करके WhatsApp या ईमेल पर भेजें।',
    reply: 'आपका जवाब',
    empty: 'कम से कम एक सवाल का जवाब दें।',
    wa: 'WhatsApp पर भेजें',
    copy: 'साइन किया जवाब कॉपी करें',
  },
  mr: {
    label: 'मराठी',
    badge: 'मर',
    title: 'काही छोटे प्रश्न',
    intro: 'तुमची उत्तरे याच पानावर राहतात. पूर्ण झाल्यावर सही केलेले उत्तर कॉपी करून WhatsApp किंवा ईमेलवर पाठवा.',
    reply: 'तुमचे उत्तर',
    empty: 'किमान एका प्रश्नाचे उत्तर द्या.',
    wa: 'WhatsApp वर पाठवा',
    copy: 'सही केलेले उत्तर कॉपी करा',
  },
  ta: {
    label: 'தமிழ்',
    badge: 'த',
    title: 'சில சிறிய கேள்விகள்',
    intro: 'உங்கள் பதில்கள் இந்தப் பக்கத்திலேயே இருக்கும். முடிந்ததும் கையொப்பமிட்ட பதிலை நகலெடுத்து WhatsApp அல்லது மின்னஞ்சலில் அனுப்புங்கள்.',
    reply: 'உங்கள் பதில்',
    empty: 'குறைந்தது ஒரு கேள்விக்கு பதிலளிக்கவும்.',
    wa: 'WhatsApp-இல் அனுப்பு',
    copy: 'கையொப்பமிட்ட பதிலை நகலெடு',
  },
}

function decode(hash: string): { qs: Q[]; wa: string } | null {
  try {
    const b64 = hash.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
    const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.q) ? raw.q : null
    if (!arr) return null
    const qs = arr
      .filter((d: unknown) => d && typeof (d as Q).q === 'string')
      .slice(0, 20)
      .map((d: Q) => ({
        q: String(d.q).slice(0, 300),
        h: typeof d.h === 'string' ? d.h.slice(0, 200) : undefined,
        o: Array.isArray(d.o) ? d.o.filter((x): x is string => typeof x === 'string').slice(0, 6).map((x) => x.slice(0, 60)) : undefined,
      }))
    const wa = !Array.isArray(raw) && typeof raw?.wa === 'string' ? raw.wa.replace(/\D/g, '') : ''
    return { qs, wa }
  } catch {
    return null
  }
}

function detectLang(qs: Q[] | null): Lang {
  const hints = (qs ?? []).map((q) => q.h ?? '').join(' ')
  if (/[\u0B80-\u0BFF]/.test(hints)) return 'ta'
  if (/आहे|हवे|नको|किती|तुम्ही/.test(hints)) return 'mr'
  if (/[\u0900-\u097F]/.test(hints)) return 'hi'
  return 'en'
}

export function AnswerForm() {
  const [qs, setQs] = useState<Q[] | null | undefined>(undefined)
  const [wa, setWa] = useState('')
  const [a, setA] = useState<string[]>([])
  const [lang, setLang] = useState<Lang>('en')
  const [signed, setSigned] = useState('')

  useEffect(() => {
    const decoded = decode(window.location.hash.slice(1))
    const list = decoded?.qs ?? null
    setQs(list)
    setWa(decoded?.wa ?? '')
    setA(list ? list.map(() => '') : [])
    setLang(detectLang(list))
  }, [])

  const reply = a
    .map((v, i) => (v.trim() ? `${i + 1}. ${v.trim().replace(/\n+/g, ' ')}` : ''))
    .filter(Boolean)
    .join('\n')

  useEffect(() => {
    let live = true
    if (!reply) {
      setSigned('')
      return
    }
    const t = setTimeout(() => {
      signReceipt(reply).then((s) => live && setSigned(s)).catch(() => live && setSigned(''))
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [reply])

  const t = COPY[lang]

  return (
    <main lang={lang} className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-muted-foreground">BriefReady</p>
        <div role="group" aria-label="Page language" className="flex flex-wrap gap-1">
          {(Object.keys(COPY) as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={cn(
                'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-sm transition-all duration-200 hover:-translate-y-0.5',
                lang === l ? 'border-brand bg-brand text-brand-foreground' : 'bg-card hover:border-foreground/30',
              )}
            >
              <span className="font-mono text-[11px] opacity-70">{COPY[l].badge}</span>
              <span className="sr-only sm:not-sr-only">{COPY[l].label}</span>
            </button>
          ))}
        </div>
      </div>
      <h1 className="anim-rise mt-3 text-balance text-2xl font-semibold tracking-tight">{t.title}</h1>
      <p className="anim-rise mt-2 text-pretty text-sm leading-relaxed text-muted-foreground" style={{ animationDelay: '60ms' }}>
        {t.intro}
      </p>

      {qs === undefined ? null : !qs?.length ? (
        <p className="mt-8 rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          This link has no questions. Ask for a new link.
        </p>
      ) : (
        <form className="mt-6 flex flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
          {qs.map((q, i) => (
            <div key={i} className="anim-rise rounded-xl border bg-card p-4" style={{ animationDelay: `${100 + i * 50}ms` }}>
              <label htmlFor={`a${i}`} className="flex gap-2 text-[15px] font-medium leading-snug">
                <span className="tabular font-mono text-muted-foreground">{i + 1}.</span>
                {q.q}
              </label>
              {q.h && <p className="mt-1 pl-6 text-[13px] text-muted-foreground">{q.h}</p>}
              {q.o && q.o.length > 0 && (
                <div role="group" aria-label={`Quick answers for question ${i + 1}`} className="mt-3 flex flex-wrap gap-2">
                  {q.o.map((opt) => {
                    const on = (a[i] ?? '') === opt
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setA((prev) => prev.map((v, j) => (j === i ? (on ? '' : opt) : v)))}
                        className={cn(
                          'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors',
                          on ? 'border-brand bg-brand text-brand-foreground' : 'bg-background hover:border-foreground/30',
                        )}
                      >
                        {opt}
                      </button>
                    )
                  })}
                </div>
              )}
              <input
                placeholder={q.o && q.o.length ? 'Or type your own answer' : undefined}
                id={`a${i}`}
                value={a[i] ?? ''}
                maxLength={300}
                onChange={(e) => setA((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                className={cn(fieldClass, 'mt-3 h-11')}
              />
            </div>
          ))}
          <div className="sticky bottom-3 rounded-xl border bg-card p-4 shadow-lg">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium">{t.reply}</p>
              {signed && (
                <span className="anim-seal ml-auto inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  ECDSA P-256 signed
                </span>
              )}
            </div>
            <pre className="mt-2 max-h-32 overflow-auto rounded bg-muted p-2 font-mono text-[12px] whitespace-pre-wrap break-all">
              {signed || reply || t.empty}
            </pre>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Btn
                variant="primary"
                className="w-full sm:w-auto"
                disabled={!(signed || reply)}
                onClick={() => {
                  const body = signed || reply
                  if (!body) return
                  const url = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(body)}` : `https://wa.me/?text=${encodeURIComponent(body)}`
                  window.open(url, '_blank', 'noopener,noreferrer')
                }}
              >
                <MessageCircle aria-hidden="true" />
                {t.wa}
              </Btn>
              <CopyButton text={signed || reply} label={t.copy} variant="outline" className="w-full text-[13px] sm:w-auto sm:text-sm" />
            </div>
          </div>
        </form>
      )}
    </main>
  )
}
