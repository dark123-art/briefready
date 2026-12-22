'use client'

import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useEffect } from 'react'
import type { TabId } from '@/lib/briefready/use-workspace'
import { Btn } from './primitives'

export const TOUR_STEPS: { target: string; tab: TabId; title: string; body: string }[] = [
  { target: 'composer', tab: 'inspect', title: 'Paste anything', body: 'A message or a full WhatsApp export. English, Hinglish or Hindi. It never leaves your browser.' },
  { target: 'readiness', tab: 'inspect', title: 'One honest verdict', body: 'Green is client-confirmed, blue is your assumption, red is still open. Only quotes count.' },
  { target: 'source', tab: 'inspect', title: 'Every claim has a quote', body: 'Click any highlight to jump to its point. Speaker Lock stops your own messages counting as client approval.' },
  { target: 'traps', tab: 'inspect', title: 'Budget traps first', body: 'Pages, timeline and budget gaps that would sink a fixed quote — plus a 6-dispute stress-test.' },
  { target: 'qa', tab: 'inspect', title: 'Answer, or ask the client', body: 'Use 1-by-1 Q&A to fill working assumptions, or keep points open and send them as questions.' },
  { target: 'ranked-questions', tab: 'client', title: 'Questions, ranked by impact', body: 'Each open point becomes a question, ordered by how much its answer changes scope, cost and timeline. Copy one, or send them all.' },
  { target: 'brief-editor', tab: 'brief', title: 'A brief you can edit', body: 'Built only from confirmed details. Gaps say “To be confirmed”. Anything you type is labelled as your assumption, never as the client’s.' },
  { target: 'seal', tab: 'guard', title: 'Seal the approval', body: 'ECDSA P-256 signs the brief + approval. Change a single word later and the inspector catches it.' },
]

export function TourBar({
  step,
  onStep,
  onClose,
}: {
  step: number
  onStep: (n: number) => void
  onClose: () => void
}) {
  const s = TOUR_STEPS[step]

  useEffect(() => {
    const el = document.querySelector(`[data-tour="${s.target}"]`)
    el?.classList.add('tour-spot')
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return () => el?.classList.remove('tour-spot')
  }, [s.target, step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && step < TOUR_STEPS.length - 1) onStep(step + 1)
      if (e.key === 'ArrowLeft' && step > 0) onStep(step - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, onStep, onClose])

  return (
    <div
      role="dialog"
      aria-label="Product tour"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-lg rounded-xl bg-primary p-4 text-primary-foreground shadow-2xl sm:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="tabular mt-0.5 font-mono text-xs opacity-60">
          {step + 1}/{TOUR_STEPS.length}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{s.title}</p>
          <p className="mt-1 text-pretty text-sm leading-relaxed opacity-80">{s.body}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Skip tour" className="grid size-9 shrink-0 place-items-center rounded-md opacity-70 hover:bg-primary-foreground/10 hover:opacity-100">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {TOUR_STEPS.map((_, i) => (
            <span key={i} className={i <= step ? 'h-1 flex-1 rounded-full bg-primary-foreground' : 'h-1 flex-1 rounded-full bg-primary-foreground/20'} />
          ))}
        </div>
        <Btn size="sm" variant="ghost" className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" disabled={step === 0} onClick={() => onStep(step - 1)} aria-label="Previous step">
          <ArrowLeft aria-hidden="true" />
        </Btn>
        <Btn size="sm" variant="brand" onClick={() => (step < TOUR_STEPS.length - 1 ? onStep(step + 1) : onClose())}>
          {step < TOUR_STEPS.length - 1 ? 'Next' : 'Done'}
          {step < TOUR_STEPS.length - 1 && <ArrowRight aria-hidden="true" />}
        </Btn>
      </div>
    </div>
  )
}
