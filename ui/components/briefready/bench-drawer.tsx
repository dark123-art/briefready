'use client'

import { X } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { runAblation, runBench } from '@/lib/briefready/bench'
import { cn } from '@/lib/utils'
import { Btn } from './primitives'

const pct = (n: number) => `${Math.round(n * 100)}%`

function BenchTable({
  caption,
  note,
  rows,
}: {
  caption: string
  note?: string
  rows: { label: string; precision: number; recall: number; overconfident: number; strong?: boolean }[]
}) {
  return (
    <div className="mt-5 min-w-0">
      <table className="w-full border-collapse text-sm">
        <caption className="mb-1.5 text-left text-[13px] font-semibold">{caption}</caption>
        <thead>
          <tr className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
            <th scope="col" className="py-1.5 pr-2 text-left font-medium">Variant</th>
            <th scope="col" className="py-1.5 px-1 text-right font-medium">Prec.</th>
            <th scope="col" className="py-1.5 px-1 text-right font-medium">Recall</th>
            <th scope="col" className="py-1.5 pl-1 text-right font-medium">Overconf.</th>
          </tr>
        </thead>
        <tbody className="tabular font-mono text-[13px]">
          {rows.map((r) => (
            <tr key={r.label} className={cn('border-b last:border-0', r.strong && 'bg-ok/10')}>
              <th scope="row" className={cn('py-1.5 pr-2 text-left font-sans font-normal', r.strong && 'font-semibold')}>{r.label}</th>
              <td className="px-1 py-1.5 text-right">{pct(r.precision)}</td>
              <td className="px-1 py-1.5 text-right">{pct(r.recall)}</td>
              <td className={cn('py-1.5 pl-1 text-right', r.overconfident ? 'text-warn' : 'text-ok')}>{r.overconfident}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{note}</p>}
    </div>
  )
}

export function BenchDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const res = useMemo(() => (open ? runBench() : null), [open])
  const ablation = useMemo(() => (open ? runAblation() : null), [open])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="bench-title"
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-card p-0 text-foreground shadow-2xl backdrop:bg-foreground/30 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 id="bench-title" className="text-[15px] font-semibold">Rules engine benchmark</h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
              Hand-labelled requests in English, Hinglish, Hindi, Marathi and Tamil, plus a held-out set. Run live in your browser.
            </p>
          </div>
          <Btn variant="ghost" size="sm" onClick={onClose} aria-label="Close benchmark">
            <X aria-hidden="true" />
          </Btn>
        </header>
        {res && (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            <dl className="grid grid-cols-3 gap-2">
              {[
                ['Precision', `${Math.round(res.precision * 100)}%`],
                ['Recall', `${Math.round(res.recall * 100)}%`],
                ['Cases', String(res.cases)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border px-3 py-2.5">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{k}</dt>
                  <dd className="tabular mt-0.5 font-mono text-xl font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="tabular mt-3 font-mono text-xs text-muted-foreground">
              TP {res.tp} · FP {res.fp} · FN {res.fn}
            </p>
            <BenchTable
              caption="Evidence gate ablation study"
              note="Same cases, with one gate switched off at a time. Overconfident = claimed agreed or excluded when the label disagrees."
              rows={ablation!.map((a) => ({ label: a.label, precision: a.precision, recall: a.recall, overconfident: a.overconfident, strong: a.label === 'Full Engine' }))}
            />
            <BenchTable
              caption="By language and held-out set"
              rows={res.groups.map((g) => ({ label: `${g.label} (${g.cases})`, precision: g.precision, recall: g.recall, overconfident: g.overconfident }))}
            />
            <ul className="mt-4 flex flex-col divide-y rounded-lg border">
              {res.rows.map((r) => {
                const clean = !r.miss.length && !r.wrong.length
                return (
                  <li key={r.i} className="px-3 py-2.5 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="tabular font-mono text-xs text-muted-foreground">#{r.i}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{r.lang}</span>
                      <span className="tabular ml-auto font-mono text-xs">{r.hit} hit</span>
                      <span className={clean ? 'size-2 rounded-full bg-ok' : 'size-2 rounded-full bg-warn'} aria-label={clean ? 'clean' : 'has errors'} />
                    </div>
                    {[...r.miss.map((m) => `Missed: ${m}`), ...r.wrong.map((w) => `Extra: ${w}`)].map((t) => (
                      <p key={t} className="mt-1 font-mono text-[12px] text-muted-foreground">{t}</p>
                    ))}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </dialog>
  )
}
