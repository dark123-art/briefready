'use client'

import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, ClipboardCheck, Download, FileText, Layers, ListChecks, OctagonAlert, PencilLine, Printer, RefreshCw, Undo2 } from 'lucide-react'
import { briefMarkdown, briefSections, checklistItems, quoteVerdict, TBC, type BriefRow } from '@/lib/briefready/engine'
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

function download(name: string, text: string, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
}

export function VerdictBanner({ ws }: { ws: Workspace }) {
  const v = quoteVerdict(ws.points)
  const Icon = v.level === 'ready' ? CircleCheck : v.level === 'range' ? CircleAlert : OctagonAlert
  return (
    <div
      role="status"
      data-testid="quote-verdict"
      className={cn(
        'flex min-w-0 items-start gap-2.5 rounded-xl border px-4 py-3 text-sm',
        v.level === 'ready' && 'border-ok/30 bg-ok/10',
        v.level === 'range' && 'border-warn/30 bg-warn/10',
        v.level === 'wait' && 'border-miss/30 bg-miss/5',
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn('mt-0.5 size-4 shrink-0', v.level === 'ready' ? 'text-ok' : v.level === 'range' ? 'text-warn' : 'text-miss')}
      />
      <p className="min-w-0 text-pretty leading-relaxed">
        <span className="font-semibold">{v.level === 'wait' ? 'Wait before quoting. ' : v.level === 'range' ? 'Range only. ' : 'Ready. '}</span>
        {v.text.replace(/^(Wait before quoting|Safe to give a price range|Ready to quote)[:.]\s*/, '')}
      </p>
    </div>
  )
}

const STATE_META: Record<BriefRow['state'], { label: string; cls: string }> = {
  client: { label: 'Client’s words', cls: 'bg-ok/10 text-ok ring-ok/20' },
  yours: { label: 'Your edit', cls: 'bg-brand/10 text-brand ring-brand/20' },
  tbc: { label: TBC, cls: 'bg-miss/10 text-miss ring-miss/20' },
  excluded: { label: 'Not included', cls: 'bg-muted text-muted-foreground ring-border' },
}

function FieldRow({ ws, row }: { ws: Workspace; row: BriefRow }) {
  const p = row.point
  const inputId = `field-${p.id}`
  const meta = STATE_META[row.state]
  const value = row.state === 'tbc' ? '' : p.value
  return (
    <li className="grid min-w-0 gap-1.5 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4" data-testid="brief-field">
      <div className="flex min-w-0 items-center justify-between gap-2 sm:flex-col sm:items-start sm:justify-start sm:pt-2">
        <label htmlFor={inputId} className="text-sm font-medium leading-snug">
          {row.label}
        </label>
        <span className={cn('inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium ring-1 ring-inset', meta.cls)}>
          {meta.label}
        </span>
      </div>
      <div className="min-w-0">
        <div className="flex min-w-0 gap-2">
          <input
            id={inputId}
            value={value}
            placeholder={TBC}
            onChange={(e) => ws.editPoint(p.id, e.target.value)}
            className={cn(
              fieldClass,
              'h-11 sm:h-9 sm:py-1.5',
              row.state === 'tbc' && 'border-dashed bg-background placeholder:text-miss/70',
              row.state === 'yours' && 'border-brand/40',
            )}
          />
          {p.original && (
            <Btn size="sm" variant="ghost" onClick={() => ws.revertPoint(p.id)} aria-label={`Undo your edit to ${row.label}`} title="Undo your edit">
              <Undo2 aria-hidden="true" />
            </Btn>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {row.state === 'client' && row.note && <>From the client: <span className="font-mono text-foreground/80">{row.note}</span></>}
          {row.state === 'client' && !row.note && 'Confirmed by the client.'}
          {row.state === 'yours' && 'Your wording, not the client’s. Ask the client to confirm it before you rely on it.'}
          {row.state === 'tbc' && (row.note ? `Not agreed yet: ${row.note}.` : p.why)}
        </p>
      </div>
    </li>
  )
}

function BriefEditor({ ws }: { ws: Workspace }) {
  const sections = briefSections(ws.points)
  return (
    <Panel
      title="Brief editor"
      description={`Built only from what the client confirmed. Every gap says “${TBC}”. Type in any field to fill it with your own assumption; it is labelled as yours.`}
      icon={<PencilLine />}
      data-tour="brief-editor"
    >
      <div className="flex flex-col gap-5">
        {sections.map((s) =>
          !s.rows.length && (s.id === 'later' || s.id === 'out') ? null : (
            <section key={s.id} aria-labelledby={`sec-${s.id}`} className="min-w-0">
              <h3 id={`sec-${s.id}`} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {s.title}
              </h3>
              {s.id === 'later' || s.id === 'out' ? (
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {s.rows.map((r) => (
                    <li key={r.point.id} className={cn('rounded-md border px-2.5 py-1 text-sm', s.id === 'out' && 'text-muted-foreground line-through decoration-muted-foreground/50')}>
                      {r.label}
                      {r.note && <span className="ml-1.5 font-mono text-xs text-muted-foreground no-underline">{r.note}</span>}
                    </li>
                  ))}
                </ul>
              ) : s.rows.length ? (
                <ul className="divide-y">
                  {s.rows.map((r) => (
                    <FieldRow key={r.point.id} ws={ws} row={r} />
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm text-muted-foreground">Nothing here yet.</p>
              )}
            </section>
          ),
        )}
      </div>
    </Panel>
  )
}

function Checklist({ ws }: { ws: Workspace }) {
  const items = checklistItems(ws.points)
  const groups = [
    { id: 'build' as const, title: 'Deliverables to build', items: items.filter((i) => i.group === 'build') },
    { id: 'confirm' as const, title: `Before you start: ${TBC.toLowerCase()}`, items: items.filter((i) => i.group === 'confirm') },
  ]
  const done = items.filter((i) => ws.ticks[i.id]).length
  return (
    <Panel
      title="Checklist"
      description="Tick items as you go. Open decisions stay on the list until the client answers."
      icon={<ListChecks />}
      actions={<span className="tabular font-mono text-xs text-muted-foreground">{done}/{items.length}</span>}
    >
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <fieldset key={g.id} className="min-w-0">
            <legend className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</legend>
            {g.items.length ? (
              <ul className="mt-1.5 flex flex-col">
                {g.items.map((i) => (
                  <li key={i.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-2 text-sm hover:bg-muted/60 sm:min-h-9">
                      <input
                        type="checkbox"
                        checked={Boolean(ws.ticks[i.id])}
                        onChange={() => ws.toggleTick(i.id)}
                        className="mt-0.5 size-4 shrink-0 accent-[var(--ok)]"
                      />
                      <span className={cn('min-w-0 leading-snug [overflow-wrap:anywhere]', ws.ticks[i.id] && 'text-muted-foreground line-through')}>{i.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-sm text-muted-foreground">{g.id === 'build' ? 'Nothing confirmed yet.' : 'Nothing open. Every point is decided.'}</p>
            )}
          </fieldset>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
        <CopyButton text={ws.checklist} label="Copy checklist" size="sm" />
        {ws.checklistEdited && (
          <Btn size="sm" variant="ghost" onClick={ws.rebuildChecklist}>
            <RefreshCw aria-hidden="true" />
            Rebuild
          </Btn>
        )}
      </div>
    </Panel>
  )
}

export function BriefTab({ ws }: { ws: Workspace }) {
  const del = ws.points.find((p) => p.key === 'deliverable')
  const name = `brief-${slug(del?.value || 'project')}`
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <VerdictBanner ws={ws} />
      <ScopeSplit ws={ws} />
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <BriefEditor ws={ws} />
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-28">
          <Panel
            title="Brief text"
            description="Updates as you edit fields. You can also edit the text directly."
            icon={<FileText />}
          >
            <label htmlFor="brief" className="sr-only">Brief text</label>
            <textarea
              id="brief"
              rows={14}
              value={ws.brief}
              onChange={(e) => ws.setBrief(e.target.value)}
              className={cn(fieldClass, 'resize-y font-mono text-[12.5px] leading-relaxed sm:text-[12.5px]')}
            />
            {ws.briefEdited && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                Edited by hand, so field changes no longer flow in.
                <button type="button" onClick={ws.rebuildBrief} className="inline-flex min-h-8 items-center gap-1 font-medium text-brand hover:underline">
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Rebuild from fields
                </button>
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton text={ws.brief} label="Copy brief" variant="primary" />
              <Btn onClick={() => download(`${name}.md`, briefMarkdown(ws.brief, ws.checklist))}>
                <Download aria-hidden="true" />
                Download .md
              </Btn>
              <Btn onClick={() => window.print()}>
                <Printer aria-hidden="true" />
                Print / PDF
              </Btn>
            </div>
          </Panel>
          <Checklist ws={ws} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
        <p className="text-sm text-muted-foreground">Still “{TBC}” items? Send the ranked questions to the client.</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => ws.setTab('client')}>
            <ArrowLeft aria-hidden="true" />
            2. Ask client
          </Btn>
          <Btn variant="primary" onClick={() => ws.setTab('guard')}>
            <ClipboardCheck aria-hidden="true" />
            Extras: audit &amp; seal (optional)
          </Btn>
        </div>
      </div>

      <div id="print-brief" className="hidden">
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>{ws.brief}</pre>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', marginTop: '14pt' }}>{ws.checklist}</pre>
        {ws.seals.at(-1) && (
          <p style={{ marginTop: '14pt', fontSize: '9pt' }}>
            Approval seal {ws.seals.at(-1)!.id} · SHA-256 {ws.seals.at(-1)!.hash}
          </p>
        )}
      </div>
    </div>
  )
}
