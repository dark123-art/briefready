'use client'

import { Download, FlaskConical, LayoutPanelLeft, PlayCircle, ShieldCheck, Smartphone, Upload } from 'lucide-react'
import { useRef } from 'react'
import { toast } from 'sonner'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn } from './primitives'

export type ViewMode = 'studio' | 'client'

export function AppHeader({
  ws,
  onTour,
  onBench,
  view,
  onView,
}: {
  ws: Workspace
  onTour: () => void
  onBench: () => void
  view: ViewMode
  onView: (v: ViewMode) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)

  const exportFile = () => {
    const blob = new Blob([JSON.stringify(ws.exportCase(), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `briefready-case-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    toast.success('Case file exported')
  }

  return (
    <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur supports-[backdrop-filter]:bg-card/70">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-2 px-4 py-1.5 sm:px-6 md:flex-nowrap md:gap-3 md:py-0">
        <div className="flex shrink-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 -rotate-3 place-items-center rounded-md bg-mark font-mono text-[13px] font-bold text-ink"
          >
            Br
          </span>
          <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-tight">BriefReady</span>
          <span className="hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground xl:inline-flex">
            <ShieldCheck className="size-3.5 text-ok" aria-hidden="true" />
            Local-first · Zero AI hallucinations
          </span>
        </div>

        <div role="group" aria-label="View mode" className="ml-auto hidden shrink-0 items-center rounded-full border bg-muted/60 p-0.5 md:flex">
          {(['studio', 'client'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => onView(v)}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap transition-all duration-200',
                view === v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {v === 'studio' ? <LayoutPanelLeft className="size-3.5 shrink-0" aria-hidden="true" /> : <Smartphone className="size-3.5 shrink-0" aria-hidden="true" />}
              {v === 'studio' ? 'Studio' : 'Client Link'}
              {v === 'client' && <span className="hidden font-mono text-[11px] opacity-60 lg:inline">/answer</span>}
            </button>
          ))}
        </div>
        <nav aria-label="Workspace actions" className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 md:ml-1">
          <Btn
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => onView(view === 'studio' ? 'client' : 'studio')}
            aria-label={view === 'studio' ? 'Preview client link' : 'Back to studio'}
          >
            {view === 'studio' ? <Smartphone aria-hidden="true" /> : <LayoutPanelLeft aria-hidden="true" />}
            <span className="text-xs">{view === 'studio' ? 'Client' : 'Studio'}</span>
          </Btn>
          <Btn variant="ghost" size="sm" onClick={onTour} aria-label="Start the 60-second interactive tour">
            <PlayCircle aria-hidden="true" />
            <span className="hidden lg:inline">60-second tour</span>
            <span className="text-xs sm:inline lg:hidden">Tour</span>
          </Btn>
          <Btn variant="ghost" size="sm" onClick={onBench} aria-label="Open rules engine benchmark">
            <FlaskConical aria-hidden="true" />
            <span className="hidden lg:inline">Benchmark</span>
            <span className="hidden text-xs md:inline lg:hidden">Bench</span>
          </Btn>
          <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <Btn variant="ghost" size="sm" onClick={() => fileRef.current?.click()} aria-label="Import case JSON">
            <Upload aria-hidden="true" />
            <span className="hidden lg:inline">Import</span>
            <span className="hidden text-xs md:inline lg:hidden">Import</span>
          </Btn>
          <Btn variant="outline" size="sm" onClick={exportFile} disabled={!ws.analyzed} aria-label="Export case JSON">
            <Download aria-hidden="true" />
            <span className="hidden lg:inline">Export case</span>
            <span className="hidden text-xs sm:inline lg:hidden">Export</span>
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const ok = ws.importCase(JSON.parse(await f.text()))
                if (ok) toast.success('Case file imported')
                else toast.error('That file is not a BriefReady case file.')
              } catch {
                toast.error('Could not read that JSON file.')
              }
            }}
          />
        </nav>
      </div>
    </header>
  )
}
