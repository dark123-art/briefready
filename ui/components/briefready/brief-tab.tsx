'use client'

import { ArrowLeft, ArrowRight, ClipboardCheck, FileText, Layers, Printer, RefreshCw } from 'lucide-react'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn, CopyButton, Panel, fieldClass } from './primitives'

function ScopeSplit({ ws }: { ws: Workspace }) {
  const rows = ws.points.filter((p) => p.category === 'Feature' && p.status !== 'missing')
  if (!rows.length) return null
  const groups = [
    { id: 'launch', title: 'Launch Scope (Phase 1)', tone: 'bg-ok', items: rows.filter((p) => p.status !== 'excluded' && p.phase !== 'later') },
    { id: 'later', title: 'Phase 2 / Later', tone: 'bg-warn', items: rows.filter((p) => p.status !== 'excluded' && p.phase === 'later') },
    { id: 'out', title: 'Not Included', tone: 'bg-muted-foreground', items: rows.filter((p) => p.status === 'excluded') },
  ]
  const move = (id: string, phase: 'launch' | 'later') => {
    ws.updatePoint(id, { phase, value: phase === 'later' ? 'Phase 2 / Later' : 'Wanted' })
    ws.rebuildBrief()
  }
  return (
    <Panel
      title="Scope split"
      description="Deliverables grouped by phase. Moving an item rebuilds the brief."
      icon={<Layers />}
    >
      <div className="grid min-w-0 gap-3 md:grid-cols-3">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`scope-${g.id}`} className="min-w-0 rounded-lg border bg-background/60 p-3">
            <h3 id={`scope-${g.id}`} className="flex items-center gap-2 text-[13px] font-semibold">
              <span className={cn('size-2 rounded-full', g.tone)} aria-hidden="true" />
              {g.title}
              <span className="tabular ml-auto font-mono text-xs text-muted-foreground">{g.items.length}</span>
            </h3>
            {g.items.length ? (
              <ul className="mt-2 flex flex-col gap-1.5">
                {g.items.map((p) => (
                  <li key={p.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border bg-card px-2.5 py-2 text-sm transition-colors duration-200">
                    <span className="min-w-0 flex-1 font-medium leading-snug [overflow-wrap:anywhere]">{p.label}</span>
                    {g.id !== 'out' && (
                      <Btn
                        size="sm"
                        variant="ghost"
                        className="shrink-0 whitespace-nowrap text-xs"
                        onClick={() => move(p.id, g.id === 'launch' ? 'later' : 'launch')}
                        aria-label={`${g.id === 'launch' ? 'Move to Phase 2' : 'Move to Launch'}: ${p.label}`}
                      >
                        {g.id === 'launch' ? <ArrowRight aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}
                        {g.id === 'launch' ? 'Phase 2' : 'Launch'}
                      </Btn>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-muted-foreground">Nothing here.</p>
            )}
          </section>
        ))}
      </div>
    </Panel>
  )
}

export function BriefTab({ ws }: { ws: Workspace }) {
  return (
    <>
      <ScopeSplit ws={ws} />
      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title="Project brief"
          description="Only quote-backed facts are stated as agreed. Assumptions and gaps are labelled."
          icon={<FileText />}
          actions={
            <>
              <Btn size="sm" variant="ghost" onClick={ws.rebuildBrief} aria-label="Rebuild brief from scope">
                <RefreshCw aria-hidden="true" />
                Rebuild
              </Btn>
              <Btn size="sm" onClick={() => window.print()}>
                <Printer aria-hidden="true" />
                Export PDF
              </Btn>
            </>
          }
        >
          <label htmlFor="brief" className="sr-only">Brief text</label>
          <textarea
            id="brief"
            rows={18}
            value={ws.brief}
            onChange={(e) => ws.setBrief(e.target.value)}
            className={cn(fieldClass, 'resize-y font-mono text-[13px] leading-relaxed sm:text-[13px]')}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={ws.brief} label="Copy brief" variant="primary" />
            <Btn onClick={() => ws.setTab('guard')}>Audit & seal this brief</Btn>
          </div>
        </Panel>

        <Panel
          title="Pre-start checklist"
          description="Tick these off before you write a single line of code."
          icon={<ClipboardCheck />}
          actions={
            <Btn size="sm" variant="ghost" onClick={ws.rebuildChecklist} aria-label="Rebuild checklist">
              <RefreshCw aria-hidden="true" />
              Rebuild
            </Btn>
          }
        >
          <label htmlFor="checklist" className="sr-only">Checklist text</label>
          <textarea
            id="checklist"
            rows={18}
            value={ws.checklist}
            onChange={(e) => ws.setChecklist(e.target.value)}
            className={cn(fieldClass, 'resize-y font-mono text-[13px] leading-relaxed sm:text-[13px]')}
          />
          <div className="mt-3">
            <CopyButton text={ws.checklist} label="Copy checklist" />
          </div>
        </Panel>
      </div>

      <div id="print-brief" className="hidden">
        <h1 style={{ fontSize: '16pt', fontWeight: 600, marginBottom: '8pt' }}>Project brief — BriefReady</h1>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{ws.brief}</pre>
        <h2 style={{ fontSize: '13pt', fontWeight: 600, margin: '14pt 0 6pt' }}>Pre-start checklist</h2>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{ws.checklist}</pre>
        {ws.seals.at(-1) && (
          <p style={{ marginTop: '14pt', fontSize: '9pt' }}>
            Approval seal {ws.seals.at(-1)!.id} · SHA-256 {ws.seals.at(-1)!.hash}
          </p>
        )}
      </div>
    </>
  )
}
