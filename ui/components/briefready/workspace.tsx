'use client'

import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  FileText,
  Inbox,
  MessageSquareText,
  ScanSearch,
  SearchCheck,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { buildQuestions } from '@/lib/briefready/engine'
import { SAMPLES } from '@/lib/briefready/samples'
import { useWorkspace, type TabId, type Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { AppHeader, type ViewMode } from './app-header'
import { encodeLink } from './client-tab'
import { Btn } from './primitives'
import { BenchDrawer } from './bench-drawer'
import { BriefTab } from './brief-tab'
import { ClientTab } from './client-tab'
import { Composer } from './composer'
import { GuardTab } from './guard-tab'
import { Hero } from './hero'
import { ReadinessBar } from './readiness-bar'
import { ScopeReview } from './scope-review'
import { SourcePane } from './source-pane'
import { TOUR_STEPS, TourBar } from './tour'

const TABS: { id: TabId; label: string; icon: typeof FileText }[] = [
  { id: 'inspect', label: '1. Inspect', icon: ScanSearch },
  { id: 'client', label: '2. Ask client', icon: Inbox },
  { id: 'brief', label: '3. Brief', icon: FileText },
  { id: 'guard', label: '4. Guard & seal', icon: ShieldCheck },
]

export function BriefReadyWorkspace() {
  const ws = useWorkspace()
  const [tour, setTour] = useState<number | null>(null)
  const [bench, setBench] = useState(false)
  const [view, setView] = useState<ViewMode>('studio')
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const startTour = () => {
    if (!ws.analyzed) ws.run(SAMPLES.whatsapp.text)
    setTour(0)
  }

  useEffect(() => {
    if (tour !== null) ws.setTab(TOUR_STEPS[tour].tab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour])

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = TABS[(i + dir + TABS.length) % TABS.length]
    ws.setTab(next.id)
    tabRefs.current[next.id]?.focus()
  }

  const sealIntact = ws.seals.length > 0

  const switchView = (v: ViewMode) => {
    setView(v)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }

  return (
    <>
      <AppHeader ws={ws} onTour={startTour} onBench={() => setBench(true)} view={view} onView={switchView} />
      {view === 'client' && <ClientPreview ws={ws} onBack={() => switchView('studio')} />}
      <div hidden={view === 'client'}>
      {!ws.analyzed && <Hero />}
      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 pb-40 sm:px-6 sm:py-6">
        <Composer ws={ws} />

        {ws.analyzed ? (
          <>
            <ReadinessBar points={ws.points} seals={ws.seals} />

            <div
              role="tablist"
              aria-label="Workspace sections"
              className="z-20 -mx-4 flex flex-wrap gap-x-1 gap-y-0 border-b bg-background/95 px-4 backdrop-blur md:sticky md:top-14 md:mx-0 md:flex-nowrap md:overflow-x-auto md:overflow-y-hidden md:px-0"
            >
              {TABS.map((t, i) => {
                const active = ws.tab === t.id
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el
                    }}
                    id={`tab-${t.id}`}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    aria-controls={`panel-${t.id}`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => ws.setTab(t.id)}
                    onKeyDown={(e) => onTabKey(e, i)}
                    className={cn(
                      'relative inline-flex min-h-11 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:bg-muted sm:min-h-12 sm:gap-2 sm:px-3 sm:text-sm [&_svg]:size-4',
                      active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <t.icon aria-hidden="true" />
                    {t.label}
                    <span
                      aria-hidden="true"
                      className={cn('absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors', active ? 'bg-foreground' : 'bg-transparent')}
                    />
                  </button>
                )
              })}
            </div>

            <div key={ws.tab} id={`panel-${ws.tab}`} role="tabpanel" aria-labelledby={`tab-${ws.tab}`} className="anim-fade min-w-0">
              {ws.tab === 'inspect' && (
                <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                  <SourcePane ws={ws} />
                  <ScopeReview ws={ws} sealIntact={sealIntact} />
                </div>
              )}
              {ws.tab === 'inspect' && (
                <StepNav text="Next: turn the open points into ranked questions for the client." label="2. Ask client" onNext={() => ws.setTab('client')} />
              )}
              {ws.tab === 'client' && <ClientTab ws={ws} />}
              {ws.tab === 'client' && (
                <StepNav text="Next: an editable brief and checklist built from confirmed details only." label="3. Brief" onNext={() => ws.setTab('brief')} />
              )}
              {ws.tab === 'brief' && <BriefTab ws={ws} />}
              {ws.tab === 'guard' && <GuardTab ws={ws} />}
            </div>
          </>
        ) : (
          <EmptyState onTour={startTour} />
        )}
      </main>
      </div>
      <BenchDrawer open={bench} onClose={() => setBench(false)} />
      {tour !== null && <TourBar step={tour} onStep={setTour} onClose={() => setTour(null)} />}
    </>
  )
}

const STEPS = [
  { title: 'Paste', desc: 'A client message or WhatsApp export — 5 languages.', icon: MessageSquareText, tint: 'bg-brand/10 text-brand' },
  { title: 'Inspect', desc: 'Every point is tied to the client’s exact words.', icon: SearchCheck, tint: 'bg-ok/10 text-ok' },
  { title: 'Ask', desc: 'Send a phone-ready link; apply their signed reply.', icon: Smartphone, tint: 'bg-warn/10 text-warn' },
  { title: 'Seal', desc: 'Lock the approved brief with ECDSA P-256.', icon: ShieldCheck, tint: 'bg-self/10 text-self' },
] as const

function EmptyState({ onTour }: { onTour: () => void }) {
  return (
    <section aria-labelledby="how-title" className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.12)]">
      <h2 id="how-title" className="sr-only">How it works</h2>
      <ol className="grid min-w-0 gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-4 lg:gap-6">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="anim-rise group relative min-w-0 rounded-xl border bg-background/60 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-md"
            style={{ animationDelay: `${i * 70}ms` }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={cn('grid size-9 place-items-center rounded-lg', s.tint)}>
                <s.icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span className="tabular rounded-full border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {String(i + 1).padStart(2, '0')}
              </span>
            </div>
            <p className="mt-4 text-[15px] font-semibold">{s.title}</p>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
            {i < STEPS.length - 1 && (
              <ArrowRight
                aria-hidden="true"
                className="absolute top-1/2 -right-[1.2rem] z-10 hidden size-4 -translate-y-1/2 text-muted-foreground/60 lg:block"
              />
            )}
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onTour}
        className="group flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t bg-muted/40 px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted sm:flex-nowrap sm:px-5 sm:py-0"
      >
        <span className="min-w-0 text-muted-foreground">New here? See it work on a real WhatsApp chat.</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-brand whitespace-nowrap">
          Take the 60-second interactive tour
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </button>
    </section>
  )
}

function ClientPreview({ ws, onBack }: { ws: Workspace; onBack: () => void }) {
  const src = useMemo(() => {
    const qs = buildQuestions(ws.points, false).map((q) => ({ q: q.question }))
    const fallback = [{ q: 'How many pages do you need?' }, { q: 'What is your budget range?' }, { q: 'Exact launch date?' }]
    const base = typeof window !== 'undefined' && window.location.pathname.startsWith('/briefready') ? '/briefready' : ''
    return `${base}/answer/#${encodeLink(qs.length ? qs : fallback)}`
  }, [ws.points])
  return (
    <main className="anim-fade mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-6 sm:px-6">
      <div className="flex w-full max-w-sm flex-wrap items-center justify-between gap-2">
        <Btn variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
          Studio
        </Btn>
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline sm:min-h-8">
          Open in new tab
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {ws.analyzed ? 'This is exactly what your client sees. Your case is kept in the studio.' : 'Sample questions — analyze a request to see your own.'}
      </p>
      <div className="w-full max-w-sm rounded-[2.25rem] border-[10px] border-ink bg-ink shadow-2xl">
        <iframe key={src} src={src} title="Client answer page preview" className="block h-[640px] w-full rounded-[1.6rem] bg-background" />
      </div>
    </main>
  )
}

function StepNav({ text, label, onNext }: { text: string; label: string; onNext: () => void }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
      <p className="text-sm text-muted-foreground">{text}</p>
      <Btn
        variant="primary"
        onClick={() => {
          onNext()
          if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
      >
        {label}
        <ArrowRight aria-hidden="true" />
      </Btn>
    </div>
  )
}
