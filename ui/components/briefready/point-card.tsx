'use client'

import { CornerDownLeft, Quote, RotateCcw } from 'lucide-react'
import { forwardRef, useState } from 'react'
import { isOpen, type Point } from '@/lib/briefready/engine'
import { cn } from '@/lib/utils'
import { StatusBadge } from './primitives'

export const PointCard = forwardRef<
  HTMLLIElement,
  {
    point: Point
    onUpdate: (patch: Partial<Point>) => void
    onQuote: () => void
  }
>(function PointCard({ point: p, onUpdate, onQuote }, ref) {
  const [draft, setDraft] = useState(p.value)
  const [prev, setPrev] = useState(p.value)
  if (prev !== p.value) {
    setPrev(p.value)
    setDraft(p.value)
  }
  const editable = p.status !== 'excluded'
  const commit = () => {
    const v = draft.trim()
    if (v === p.value) return
    if (!v) {
      onUpdate({ value: '', status: p.evidence ? 'unclear' : 'missing', answerSource: undefined })
      return
    }
    if (p.status === 'confirmed' && p.answerSource !== 'working') {
      onUpdate({ value: v, status: 'assumed', answerSource: 'working', why: 'You edited client-confirmed wording. Re-confirm it.' })
    } else {
      onUpdate({ value: v, status: 'assumed', answerSource: 'working' })
    }
  }

  return (
    <li
      ref={ref}
      tabIndex={-1}
      className={cn(
        'group min-w-0 rounded-lg border bg-card p-3.5 transition-[border-color,box-shadow] outline-none hover:border-foreground/15 hover:shadow-sm sm:p-4',
        p.trap && isOpen(p) && 'border-miss/25',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{p.category}</span>
        {p.trap && (isOpen(p) || p.status === 'assumed') && (
          <span className="rounded bg-miss/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-miss">
            Budget trap
          </span>
        )}
        {p.proposedByYou && (
          <span className="rounded bg-self/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-self">
            Proposed by you
          </span>
        )}
        <StatusBadge status={p.status} className="ml-auto" />
      </div>

      <div className="mt-2 flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
        <label htmlFor={`pv-${p.id}`} className="shrink-0 text-[15px] font-semibold">
          {p.label}
        </label>
        {editable ? (
          <div className="relative w-full min-w-0 flex-1">
            <input
              id={`pv-${p.id}`}
              value={draft}
              maxLength={120}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                  e.preventDefault()
                  ;(e.target as HTMLInputElement).blur()
                }
                if (e.key === 'Escape') setDraft(p.value)
              }}
              placeholder={isOpen(p) ? 'Add a working answer…' : ''}
              className="h-10 w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 text-base text-foreground placeholder:text-muted-foreground/70 transition-colors outline-none group-hover:border-border hover:bg-background focus:border-ring focus:bg-card focus:ring-3 focus:ring-ring/15 sm:h-8 sm:text-sm"
            />
            {draft !== p.value && (
              <CornerDownLeft
                className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">{p.value}</span>
        )}
      </div>

      <p className="mt-1.5 text-pretty text-[13px] leading-relaxed text-muted-foreground">{p.why}</p>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {p.evidence ? (
          <button
            type="button"
            onClick={onQuote}
            className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md bg-muted/70 px-2 text-left text-[13px] text-foreground transition-colors hover:bg-muted sm:min-h-7"
          >
            <Quote className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">&ldquo;{p.evidence.quote}&rdquo;</span>
            <span className="tabular shrink-0 font-mono text-[11px] text-muted-foreground">{p.evidence.lineId}</span>
          </button>
        ) : (
          <span className="text-[13px] text-muted-foreground italic">No client quote</span>
        )}
        {p.answerSource === 'working' && (
          <button
            type="button"
            onClick={() => onUpdate({ value: '', status: p.evidence ? 'unclear' : 'missing', answerSource: undefined })}
            className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground sm:min-h-7"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Reopen
          </button>
        )}
      </div>
    </li>
  )
})
