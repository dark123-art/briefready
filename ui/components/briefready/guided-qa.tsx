'use client'

import { ArrowLeft, ArrowRight, CircleCheck, Quote } from 'lucide-react'
import { useMemo, useState } from 'react'
import { isOpen, type Point } from '@/lib/briefready/engine'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn, StatusBadge, fieldClass } from './primitives'

export function GuidedQA({ ws, onDone }: { ws: Workspace; onDone: () => void }) {
  const [ids] = useState(() => {
    const open = ws.points.filter(isOpen)
    return [...open.filter((p) => p.trap), ...open.filter((p) => !p.trap)].map((p) => p.id)
  })
  const [i, setI] = useState(0)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(0)

  const current: Point | undefined = useMemo(() => ws.points.find((p) => p.id === ids[i]), [ws.points, ids, i])
  const quoteLine = current?.evidence ? ws.lines.find((l) => l.id === current.evidence!.lineId) : undefined

  const go = (next: number) => {
    setI(next)
    const p = ws.points.find((pt) => pt.id === ids[next])
    setAnswer(p?.answerSource === 'working' ? p.value : '')
    setError('')
  }

  if (!ids.length || i >= ids.length || !current) {
    return (
      <div className="flex flex-col items-center rounded-lg border border-dashed px-6 py-10 text-center">
        <CircleCheck className="size-8 text-ok" aria-hidden="true" />
        <p className="mt-3 text-[15px] font-semibold">
          {ids.length ? `Walked through ${ids.length} open points` : 'Nothing open to answer'}
        </p>
        <p className="mt-1 max-w-sm text-pretty text-sm leading-relaxed text-muted-foreground">
          {saved
            ? `${saved} saved as working assumptions. They stay blue until the client confirms them — send them in the Client Link tab.`
            : 'Points you kept open will go to the client as questions.'}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Btn onClick={onDone}>Back to cards</Btn>
          <Btn variant="primary" onClick={() => ws.setTab('client')}>
            Send questions to client
            <ArrowRight aria-hidden="true" />
          </Btn>
        </div>
      </div>
    )
  }

  const save = () => {
    const v = answer.trim()
    if (!v) {
      setError('Type a working answer or pick a preset — or keep this open for the client.')
      return
    }
    if (v.length > 120) {
      setError('Keep it under 120 characters.')
      return
    }
    ws.updatePoint(current.id, { value: v, status: 'assumed', answerSource: 'working' })
    setSaved((s) => s + 1)
    go(i + 1)
  }

  const pct = ((i + 1) / ids.length) * 100

  return (
    <div className="rounded-lg border bg-card" aria-live="polite">
      <div className="px-4 pt-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Question <span className="tabular font-mono text-foreground">{i + 1}</span> of{' '}
            <span className="tabular font-mono">{ids.length}</span>
          </p>
          <StatusBadge status={current.status} />
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="px-4 py-5 sm:px-5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {current.category}
          {current.trap && <span className="ml-2 text-miss">· Budget trap</span>}
        </p>
        <h3 className="mt-1 text-balance text-lg leading-snug font-semibold">{current.question}</h3>

        <figure className="mt-4 rounded-lg border bg-muted/40 p-3">
          <figcaption className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Why this was flagged
          </figcaption>
          <p className="mt-1 text-pretty text-sm leading-relaxed">{current.why}</p>
          {quoteLine && current.evidence && (
            <blockquote className="mt-2 flex gap-2 border-l-2 border-warn/60 pl-3 text-sm leading-relaxed text-muted-foreground">
              <Quote className="mt-1 size-3 shrink-0" aria-hidden="true" />
              <span className="[overflow-wrap:anywhere]">
                {quoteLine.sender ? `${quoteLine.sender}: ` : ''}
                {quoteLine.text}
              </span>
            </blockquote>
          )}
        </figure>

        {current.presets.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Preset answers">
            {current.presets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={answer === preset}
                onClick={() => {
                  setAnswer(preset)
                  setError('')
                }}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13px] transition-colors sm:min-h-8',
                  answer === preset
                    ? 'border-brand bg-brand/10 font-medium text-brand'
                    : 'bg-background hover:border-foreground/20 hover:bg-muted',
                )}
              >
                {preset}
              </button>
            ))}
          </div>
        )}

        <label htmlFor="qa-answer" className="mt-4 block text-sm font-medium">
          Your working answer
        </label>
        <input
          id="qa-answer"
          value={answer}
          maxLength={140}
          onChange={(e) => {
            setAnswer(e.target.value)
            if (error) setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              save()
            }
          }}
          aria-invalid={Boolean(error)}
          aria-describedby="qa-help"
          placeholder={current.presets[0] ? `e.g. ${current.presets[0]}` : 'Type your working answer…'}
          className={cn(fieldClass, 'mt-1.5 h-11', error && 'border-miss focus-visible:ring-miss/20')}
        />
        <p id="qa-help" className={cn('mt-1.5 text-xs', error ? 'text-miss' : 'text-muted-foreground')}>
          {error || 'Saved as your assumption — it never counts as client-confirmed.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-3 sm:px-5">
        <Btn variant="ghost" size="sm" onClick={() => go(Math.max(0, i - 1))} disabled={i === 0} aria-label="Previous question">
          <ArrowLeft aria-hidden="true" />
        </Btn>
        <Btn variant="outline" size="sm" onClick={() => go(i + 1)} className="ml-auto">
          Keep open for client
        </Btn>
        <Btn variant="primary" size="sm" onClick={save}>
          Save working answer & next
          <ArrowRight aria-hidden="true" />
        </Btn>
      </div>
    </div>
  )
}
