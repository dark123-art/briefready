'use client'

import { ChevronDown, LayoutList, ListChecks, OctagonAlert, Plus, ShieldCheck, ShieldX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { disputeChecks, isOpen, tally, type Category, type Point } from '@/lib/briefready/engine'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { GuidedQA } from './guided-qa'
import { PointCard } from './point-card'
import { Btn, Segmented, fieldClass } from './primitives'

type Filter = 'all' | 'confirmed' | 'unclear' | 'missing'

const FILTERS: { value: Filter; label: string; test: (p: Point) => boolean }[] = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'confirmed', label: 'Confirmed', test: (p) => p.status === 'confirmed' || p.status === 'excluded' },
  { value: 'unclear', label: 'Unclear', test: (p) => p.status === 'unclear' || p.status === 'assumed' },
  { value: 'missing', label: 'Missing', test: (p) => p.status === 'missing' },
]

export function ScopeReview({ ws, sealIntact }: { ws: Workspace; sealIntact: boolean }) {
  const [mode, setMode] = useState<'cards' | 'guided'>('cards')
  const [filter, setFilter] = useState<Filter>('all')
  const refs = useRef<Record<string, HTMLLIElement | null>>({})
  const t = tally(ws.points)

  useEffect(() => {
    const id = ws.focus.pointId
    if (!id) return
    setMode('cards')
    setFilter('all')
    requestAnimationFrame(() => {
      const el = refs.current[id]
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.focus({ preventScroll: true })
      el.classList.remove('flash-point')
      void el.offsetWidth
      el.classList.add('flash-point')
    })
  }, [ws.focus])

  const visible = ws.points.filter(FILTERS.find((f) => f.value === filter)!.test)

  return (
    <section aria-labelledby="review-title" className="flex min-w-0 flex-col gap-3">
      <h2 id="review-title" className="sr-only">
        Scope review
      </h2>
      <div data-tour="traps" className="flex min-w-0 flex-col gap-3">
        <TrapBanner traps={t.traps} onPick={(id) => ws.jumpTo({ pointId: id })} />
        <DisputePanel ws={ws} sealIntact={sealIntact} />
      </div>

      <div
        data-tour="qa"
        className="min-w-0 rounded-xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
          <Segmented
            label="Review mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'cards', label: <><LayoutList aria-hidden="true" />Cards</> },
              { value: 'guided', label: <><ListChecks aria-hidden="true" />1-by-1 Q&amp;A</> },
            ]}
          />
          {mode === 'cards' && (
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter points">
              {FILTERS.map((f) => {
                const n = ws.points.filter(f.test).length
                return (
                  <button
                    key={f.value}
                    type="button"
                    aria-pressed={filter === f.value}
                    onClick={() => setFilter(f.value)}
                    className={cn(
                      'inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors sm:min-h-8',
                      filter === f.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {f.label}
                    <span className={cn('tabular font-mono text-[11px]', filter === f.value ? 'opacity-70' : 'opacity-60')}>{n}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4">
          {mode === 'guided' ? (
            <GuidedQA key={ws.request} ws={ws} onDone={() => setMode('cards')} />
          ) : (
            <>
              {visible.length ? (
                <ul className="flex flex-col gap-2">
                  {visible.map((p) => (
                    <PointCard
                      key={p.id}
                      ref={(el) => {
                        refs.current[p.id] = el
                      }}
                      point={p}
                      onUpdate={(patch) => ws.updatePoint(p.id, patch)}
                      onQuote={() => p.evidence && ws.jumpTo({ lineId: p.evidence.lineId })}
                    />
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                  No points in this filter.
                </p>
              )}
              <AddPoint onAdd={ws.addPoint} />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function TrapBanner({ traps, onPick }: { traps: Point[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const safe = traps.length === 0
  return (
    <div
      className={cn(
        'min-w-0 rounded-xl border shadow-[0_1px_2px_rgb(15_23_42/0.04)]',
        safe ? 'border-ok/25 bg-ok/5' : 'border-miss/25 bg-miss/5',
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={safe}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left sm:px-5"
      >
        {safe ? (
          <ShieldCheck className="size-5 shrink-0 text-ok" aria-hidden="true" />
        ) : (
          <OctagonAlert className="size-5 shrink-0 text-miss" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {safe ? 'Safe to quote — no budget traps open' : `Not safe to quote yet — ${traps.length} budget ${traps.length === 1 ? 'trap' : 'traps'}`}
          </span>
          {!safe && (
            <span className="block truncate text-[13px] text-muted-foreground">{traps.map((t) => t.label).join(' · ')}</span>
          )}
        </span>
        {!safe && <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />}
      </button>
      {open && !safe && (
        <ul className="flex flex-col gap-1 border-t border-miss/15 px-2 py-2">
          {traps.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onPick(t.id)}
                className="flex min-h-11 w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-card"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-miss" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-pretty text-[13px] leading-relaxed text-muted-foreground">{t.why}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DisputePanel({ ws, sealIntact }: { ws: Workspace; sealIntact: boolean }) {
  const [open, setOpen] = useState(false)
  const checks = disputeChecks(ws.points, sealIntact)
  const shielded = checks.filter((c) => c.shielded).length
  return (
    <div className="min-w-0 rounded-xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left sm:px-5"
      >
        <ShieldCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Dispute stress-test</span>
          <span className="block text-[13px] text-muted-foreground">6 common client disputes, checked against their own words</span>
        </span>
        <span
          className={cn(
            'tabular inline-flex h-7 shrink-0 items-center rounded-full px-2.5 font-mono text-xs font-semibold ring-1 ring-inset',
            shielded === 6 ? 'bg-ok/10 text-ok ring-ok/25' : 'bg-warn/10 text-warn ring-warn/25',
          )}
        >
          {shielded} / 6 shielded
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <ul className="grid gap-1 border-t px-2 py-2 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={!c.pointId}
                onClick={() => c.pointId && ws.jumpTo({ pointId: c.pointId })}
                className="flex min-h-11 w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors enabled:hover:bg-muted"
              >
                {c.shielded ? (
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
                ) : (
                  <ShieldX className="mt-0.5 size-4 shrink-0 text-miss" aria-hidden="true" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{c.claim}</span>
                  <span className="block text-pretty text-[13px] leading-relaxed text-muted-foreground">{c.reason}</span>
                </span>
              </button>
            </li>
          ))}
          <li className="px-3 pt-1 pb-2 text-xs leading-relaxed text-muted-foreground sm:col-span-2">
            Only client-confirmed points shield you. Your working assumptions don&apos;t count until the client says yes.
          </li>
        </ul>
      )}
    </div>
  )
}

const CATEGORIES: Category[] = ['Deliverable', 'Pages', 'Feature', 'Content', 'Timeline', 'Budget']

function AddPoint({ onAdd }: { onAdd: (c: Category, v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [cat, setCat] = useState<Category>('Feature')
  const [val, setVal] = useState('')
  if (!open)
    return (
      <Btn variant="ghost" size="sm" className="mt-2 w-full justify-start" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Add a point yourself
      </Btn>
    )
  return (
    <form
      className="mt-3 flex flex-wrap gap-2 rounded-lg border border-dashed p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!val.trim()) return
        onAdd(cat, val.trim())
        setVal('')
        setOpen(false)
      }}
    >
      <label htmlFor="newcat" className="sr-only">
        Category
      </label>
      <select id="newcat" value={cat} onChange={(e) => setCat(e.target.value as Category)} className={cn(fieldClass, 'h-11 w-auto sm:h-9')}>
        {CATEGORIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <label htmlFor="newval" className="sr-only">
        Detail
      </label>
      <input
        id="newval"
        autoFocus
        value={val}
        maxLength={200}
        onChange={(e) => setVal(e.target.value)}
        placeholder="Detail you want to add"
        className={cn(fieldClass, 'h-11 min-w-40 flex-1 sm:h-9')}
      />
      <Btn variant="primary" size="sm" type="submit">
        Add as assumption
      </Btn>
      <Btn variant="ghost" size="sm" onClick={() => setOpen(false)}>
        Cancel
      </Btn>
    </form>
  )
}

export { isOpen }
