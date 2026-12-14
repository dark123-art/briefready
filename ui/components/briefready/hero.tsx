import { ArrowDown, Check, CheckCheck, CircleHelp, CircleX } from 'lucide-react'

const THREAD = [
  { who: 'client', time: '10:02', parts: ['Hi! We want a ', { m: 'ok', t: 'website' }, ' for our bakery'] },
  {
    who: 'client',
    time: '10:03',
    parts: ['Something ', { m: 'warn', t: 'modern' }, ', with an ', { m: 'ok', t: 'order form' }, ' so people can order cakes'],
  },
  { who: 'you', time: '10:05', parts: ['Sure! I can do ', { m: 'self', t: '5 pages' }, ' and add online payment.'] },
  { who: 'client', time: '10:07', parts: ['Need it ', { m: 'warn', t: 'before Diwali' }] },
] as const

const DOCKET = [
  { icon: Check, title: 'Order form', note: '“order form” · L2', tone: 'text-ok' },
  { icon: CircleHelp, title: 'Deadline', note: '“before Diwali” is not a date', tone: 'text-warn' },
  { icon: CircleHelp, title: 'Page count', note: 'You said 5 — client never agreed', tone: 'text-self' },
  { icon: CircleX, title: 'Payment terms', note: 'Nobody mentioned it', tone: 'text-miss' },
] as const

const PHRASES = [
  ['“Make it pop”', 'Unclear'],
  ['“Just a small change”', 'Budget trap'],
  ['“Like Zomato, but simpler”', 'Unclear'],
  ['“Thoda aur modern”', 'Unclear'],
  ['“ASAP”', 'Not a date'],
  ['“Logo bhi bana dena”', 'New scope'],
  ['“Unlimited revisions na?”', 'Budget trap'],
  ['“We’ll send content later”', 'Missing'],
] as const

const markClass = {
  ok: 'hl-ok',
  warn: 'hl-warn',
  self: 'hl-self',
} as const

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-ink text-ink-foreground">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-16 lg:pt-20 lg:pb-24">
        <div className="flex min-w-0 flex-col gap-7">
          <p className="anim-rise inline-flex w-fit items-center gap-2 font-mono text-xs tracking-wide text-ink-foreground/70 uppercase">
            <span className="live-dot size-2 rounded-full bg-mark text-mark" aria-hidden="true" />
            Scope review for freelancers
          </p>
          <h1
            id="hero-title"
            style={{ animationDelay: '40ms' }}
            className="anim-rise text-balance text-5xl leading-[0.95] font-semibold tracking-tighter sm:text-6xl lg:text-7xl xl:text-[5.5rem]"
          >
            Quote what the client <span className="hero-mark">said</span>. Not what you{' '}
            <span className="hero-strike">assumed</span>.
          </h1>
          <p className="anim-rise max-w-lg text-pretty text-lg leading-relaxed text-ink-foreground/75" style={{ animationDelay: '80ms' }}>
            Paste a messy WhatsApp thread. BriefReady pins every scope point to the client&apos;s exact words, flags the
            budget traps, and seals the approved brief so nobody rewrites it later.
          </p>
          <div className="anim-rise flex flex-wrap items-center gap-x-6 gap-y-3" style={{ animationDelay: '120ms' }}>
            <a
              href="#composer-title"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-mark px-6 text-[15px] font-semibold text-ink shadow-lg shadow-black/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mark"
            >
              Review a request
              <ArrowDown className="size-4" aria-hidden="true" />
            </a>
            <p className="font-mono text-xs text-ink-foreground/60">No login · nothing leaves your browser</p>
          </div>
        </div>

        <figure aria-label="Example: a WhatsApp thread reviewed into scope points" className="relative min-w-0">
          <div className="chat-paper rounded-3xl p-4 shadow-2xl shadow-black/40 sm:p-5">
            <div className="flex items-center gap-3 border-b border-ink/10 pb-3">
              <span className="grid size-9 place-items-center rounded-full bg-ink text-sm font-semibold text-ink-foreground" aria-hidden="true">
                P
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Priya · Sweet Crumbs</p>
                <p className="text-xs text-ink/60">WhatsApp export · 4 messages</p>
              </div>
            </div>
            <ol className="flex flex-col gap-2 py-4">
              {THREAD.map((msg, i) => (
                <li
                  key={i}
                  className={`bubble-in flex ${msg.who === 'you' ? 'justify-end' : 'justify-start'}`}
                  style={{ animationDelay: `${150 + i * 160}ms` }}
                >
                  <p
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] leading-relaxed text-ink ${
                      msg.who === 'you' ? 'rounded-br-md bg-bubble' : 'rounded-bl-md bg-card'
                    }`}
                  >
                    {msg.parts.map((p, j) =>
                      typeof p === 'string' ? (
                        <span key={j}>{p}</span>
                      ) : (
                        <mark key={j} className={markClass[p.m]} style={{ animationDelay: `${900 + i * 160}ms` }}>
                          {p.t}
                        </mark>
                      ),
                    )}
                    <span className="ml-2 inline-flex translate-y-0.5 items-center gap-0.5 font-mono text-[10px] text-ink/50">
                      {msg.time}
                      {msg.who === 'you' && <CheckCheck className="size-3" aria-hidden="true" />}
                    </span>
                  </p>
                </li>
              ))}
            </ol>

            <div className="docket rounded-2xl bg-card p-4">
              <p className="font-mono text-[11px] tracking-widest text-ink/60 uppercase">Scope docket</p>
              <ul className="mt-2 flex flex-col divide-y divide-ink/10">
                {DOCKET.map((d) => (
                  <li key={d.title} className="flex items-center gap-3 py-2">
                    <d.icon className={`size-4 shrink-0 ${d.tone}`} aria-hidden="true" />
                    <p className="min-w-0 flex-1 text-sm font-medium text-ink">{d.title}</p>
                    <p className="truncate text-xs text-ink/60">{d.note}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p
            className="stamp pointer-events-none absolute right-3 top-1/2 rounded-lg border-[3px] border-miss px-3 py-1.5 text-center font-mono text-sm leading-tight font-bold tracking-widest text-miss uppercase sm:right-4"
            aria-hidden="true"
          >
            Wait before
            <br />
            quoting
          </p>
          <figcaption className="sr-only">Verdict: wait before quoting — two points unclear, one missing.</figcaption>
        </figure>
      </div>

      <div className="border-t border-ink-foreground/10 py-4" aria-label="Phrases BriefReady catches">
        <div className="ticker flex w-max gap-10">
          {[...PHRASES, ...PHRASES].map(([phrase, tag], i) => (
            <p key={i} className="flex shrink-0 items-center gap-3 text-sm whitespace-nowrap" aria-hidden={i >= PHRASES.length}>
              <span className="text-ink-foreground/85">{phrase}</span>
              <span className="rounded-full border border-mark/40 px-2 py-0.5 font-mono text-[11px] text-mark">{tag}</span>
            </p>
          ))}
        </div>
      </div>
    </section>
  )
}
