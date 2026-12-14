'use client'

import { ArrowLeftRight, FileText } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { Point, SourceLine, Status } from '@/lib/briefready/engine'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { STATUS_META } from './primitives'

type MarkKind = Status | 'self'

function markClass(kind: MarkKind) {
  if (kind === 'self') return 'bg-self/10 text-self'
  return STATUS_META[kind].mark
}

function highlight(line: SourceLine, points: Point[], onPick: (p: Point) => void): ReactNode[] {
  const ranges: { start: number; end: number; p: Point }[] = []
  const low = line.text.toLowerCase()
  for (const p of points) {
    if (p.evidence?.lineId !== line.id) continue
    const start = low.indexOf(p.evidence.quote.toLowerCase())
    if (start < 0) continue
    const end = start + p.evidence.quote.length
    if (ranges.some((r) => start < r.end && end > r.start)) continue
    ranges.push({ start, end, p })
  }
  ranges.sort((a, b) => a.start - b.start)
  const out: ReactNode[] = []
  let pos = 0
  for (const r of ranges) {
    if (r.start > pos) out.push(line.text.slice(pos, r.start))
    const kind: MarkKind = r.p.proposedByYou ? 'self' : r.p.status
    out.push(
      <mark key={r.p.id} className="bg-transparent p-0 text-inherit">
        <button
          type="button"
          onClick={() => onPick(r.p)}
          title={`${r.p.label} · ${r.p.proposedByYou ? 'Proposed by you' : STATUS_META[r.p.status].label}`}
          className={cn(
            'rounded-[4px] px-0.5 text-left font-medium transition-shadow hover:ring-2 hover:ring-current/20 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
            markClass(kind),
          )}
        >
          {line.text.slice(r.start, r.end)}
        </button>
      </mark>,
    )
    pos = r.end
  }
  if (pos < line.text.length) out.push(line.text.slice(pos))
  return out
}

export function SourcePane({ ws }: { ws: Workspace }) {
  const refs = useRef<Record<string, HTMLLIElement | null>>({})
  const chat = ws.lines.some((l) => l.sender)
  const used = new Set(ws.points.map((p) => p.evidence?.lineId).filter(Boolean))

  useEffect(() => {
    const id = ws.focus.lineId
    if (!id) return
    const el = refs.current[id]
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.remove('flash-point')
    void el.offsetWidth
    el.classList.add('flash-point')
  }, [ws.focus])

  return (
    <section
      aria-labelledby="src-title"
      data-tour="source"
      className="flex min-w-0 flex-col rounded-xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)] lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]"
    >
      <header className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 id="src-title" className="text-sm font-semibold">
            Original client wording
          </h2>
        </div>
        <span className="tabular font-mono text-xs text-muted-foreground">{ws.lines.length} lines</span>
      </header>

      <ol className="min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-3">
        {ws.lines.map((l, i) => {
          const showSender = chat && (i === 0 || ws.lines[i - 1].sender !== l.sender)
          return (
            <li
              key={l.id}
              ref={(el) => {
                refs.current[l.id] = el
              }}
              className={cn(
                'group grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60',
                !used.has(l.id) && 'opacity-70',
              )}
            >
              <span className="tabular pt-0.5 text-right font-mono text-[11px] text-muted-foreground/70 select-none">
                {l.id}
              </span>
              <div className="min-w-0">
                {(showSender || l.origin === 'reply') && l.sender && (
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <SpeakerChip line={l} onToggle={l.origin === 'request' ? () => ws.toggleRole(l.sender!) : undefined} />
                    <span className="truncate text-xs font-medium text-foreground">{l.sender}</span>
                    {l.time && <span className="tabular font-mono text-[11px] text-muted-foreground">{l.time}</span>}
                  </div>
                )}
                <p
                  className={cn(
                    'text-pretty text-[15px] leading-relaxed [overflow-wrap:anywhere]',
                    l.speaker === 'you' && 'text-muted-foreground',
                  )}
                >
                  {highlight(l, ws.points, (p) => ws.jumpTo({ pointId: p.id }))}
                </p>
              </div>
            </li>
          )
        })}
      </ol>

      <footer className="border-t px-4 py-3 sm:px-5">
        <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground" aria-label="Highlight legend">
          <Legend cls={markClass('confirmed')}>Confirmed</Legend>
          <Legend cls={markClass('excluded')}>Excluded</Legend>
          <Legend cls={markClass('unclear')}>Unclear</Legend>
          <Legend cls={markClass('self')}>Proposed by you</Legend>
        </ul>
        {chat && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Speaker Lock: only <strong className="font-medium text-foreground">Client</strong> lines can confirm scope. Tap a
            role chip to switch it.
          </p>
        )}
      </footer>
    </section>
  )
}

function Legend({ cls, children }: { cls: string; children: ReactNode }) {
  return (
    <li>
      <span className={cn('rounded-[4px] px-1 py-0.5 font-medium', cls)}>{children}</span>
    </li>
  )
}

function SpeakerChip({ line, onToggle }: { line: SourceLine; onToggle?: () => void }) {
  const client = line.speaker === 'client'
  const cls = cn(
    'inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ring-1 ring-inset',
    client ? 'bg-ok/10 text-ok ring-ok/25' : 'bg-self/10 text-self ring-self/25',
  )
  if (!onToggle) return <span className={cls}>{client ? 'Client' : 'You'}</span>
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(cls, 'min-h-6 transition-opacity hover:opacity-80')}
      aria-label={`${line.sender} is marked as ${client ? 'Client' : 'You'}. Switch role.`}
    >
      {client ? 'Client' : 'You'}
      <ArrowLeftRight className="size-3" aria-hidden="true" />
    </button>
  )
}
