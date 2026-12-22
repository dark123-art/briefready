'use client'

import { CircleCheck, Fingerprint, Lock, OctagonAlert, TriangleAlert } from 'lucide-react'
import { tally, type Point } from '@/lib/briefready/engine'
import type { SealRecord } from '@/lib/briefready/seal'
import { cn } from '@/lib/utils'

export function ReadinessBar({ points, seals, types = [] }: { points: Point[]; seals: SealRecord[]; types?: string[] }) {
  const t = tally(points)
  const total = Math.max(t.total, 1)
  const backed = points.filter((p) => p.evidence && (p.status === 'confirmed' || p.status === 'excluded')).length
  const latest = seals.at(-1)
  const ready = t.traps.length === 0 && t.open === 0
  const verdict = ready
    ? 'Ready to quote'
    : `Wait before quoting — ${t.traps.length} ${t.traps.length === 1 ? 'trap' : 'traps'} & ${t.open} open ${t.open === 1 ? 'point' : 'points'}`
  const Icon = ready ? CircleCheck : t.traps.length ? OctagonAlert : TriangleAlert

  const segs = [
    { key: 'ok', n: t.confirmed, cls: 'bg-ok', label: 'Client confirmed' },
    { key: 'as', n: t.assumed, cls: 'bg-brand', label: 'Your working assumptions' },
    { key: 'op', n: t.open, cls: 'bg-miss', label: 'Unclear / missing' },
  ]

  return (
    <section
      aria-label="Scope readiness"
      aria-live="polite"
      data-tour="readiness"
      className="min-w-0 rounded-xl border bg-card px-4 py-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04)] sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            className={cn('size-5 shrink-0', ready ? 'text-ok' : t.traps.length ? 'text-miss' : 'text-warn')}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Scope readiness</p>
            <p className="text-balance text-[15px] font-semibold leading-snug">{verdict}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {types.length > 0 && (
            <span data-testid="project-type" className="inline-flex h-7 max-w-full items-center gap-1.5 truncate rounded-full border bg-background px-2.5 text-xs font-medium">
              <span className="text-muted-foreground">Project:</span> {types.join(' + ')}
            </span>
          )}
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs font-medium">
            <Lock className="size-3.5 text-ok" aria-hidden="true" />
            Evidence Lock
            <span className="tabular font-mono text-muted-foreground">
              {backed}/{t.total}
            </span>
          </span>
          {latest && (
          <span
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium',
              latest ? 'border-ok/30 bg-ok/10 text-ok' : 'bg-background text-muted-foreground',
            )}
          >
            <Fingerprint className="size-3.5" aria-hidden="true" />
            {latest ? (
              <>
                ECDSA P-256 <span className="font-mono">{latest.id.slice(0, 12)}…</span>
              </>
            ) : (
              'ECDSA P-256 · not sealed'
            )}
          </span>
          )}
        </div>
      </div>

      <div
        className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${t.confirmed} client confirmed, ${t.assumed} working assumptions, ${t.open} unclear or missing`}
      >
        {segs.map(
          (s) =>
            s.n > 0 && (
              <span
                key={s.key}
                className={cn('h-full rounded-full transition-[width] duration-500 ease-out', s.cls)}
                style={{ width: `${(s.n / total) * 100}%` }}
              />
            ),
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {segs.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', s.cls)} aria-hidden="true" />
            {s.label}
            <span className="tabular font-mono font-medium text-foreground">{s.n}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
