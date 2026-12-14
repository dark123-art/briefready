'use client'

import { Check, Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { Status } from '@/lib/briefready/engine'
import { cn } from '@/lib/utils'

export const STATUS_META: Record<Status, { label: string; tone: string; dot: string; mark: string }> = {
  confirmed: {
    label: 'Confirmed',
    tone: 'bg-ok/10 text-ok ring-ok/20',
    dot: 'bg-ok',
    mark: 'bg-ok/15 text-foreground decoration-ok/50',
  },
  excluded: {
    label: 'Excluded',
    tone: 'bg-muted text-muted-foreground ring-border',
    dot: 'bg-muted-foreground',
    mark: 'bg-muted text-muted-foreground line-through decoration-muted-foreground/60',
  },
  unclear: {
    label: 'Unclear',
    tone: 'bg-warn/10 text-warn ring-warn/20',
    dot: 'bg-warn',
    mark: 'bg-warn/15 text-foreground decoration-warn/60 underline decoration-wavy underline-offset-4',
  },
  missing: {
    label: 'Missing',
    tone: 'bg-miss/10 text-miss ring-miss/20',
    dot: 'bg-miss',
    mark: 'bg-miss/10 text-foreground',
  },
  assumed: {
    label: 'Your assumption',
    tone: 'bg-brand/10 text-brand ring-brand/20',
    dot: 'bg-brand',
    mark: 'bg-brand/10 text-foreground',
  },
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const m = STATUS_META[status]
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ring-1 ring-inset',
        m.tone,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', m.dot)} aria-hidden="true" />
      {m.label}
    </span>
  )
}

export function Panel({
  title,
  description,
  icon,
  actions,
  children,
  className,
  id,
  ...rest
}: {
  title?: ReactNode
  description?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  id?: string
  'data-tour'?: string
}) {
  const headingId = id ? `${id}-title` : undefined
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={cn('min-w-0 rounded-xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]', className)}
      {...rest}
    >
      {title && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-start gap-2.5">
            {icon && <span className="mt-0.5 text-muted-foreground [&_svg]:size-4">{icon}</span>}
            <div className="min-w-0">
              <h2 id={headingId} className="text-sm font-semibold text-foreground">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-current/20 px-1 font-mono text-[11px] leading-none opacity-80',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

export function Btn({
  variant = 'outline',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'ghost' | 'brand'
  size?: 'sm' | 'md'
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex max-w-full shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
        size === 'md' ? 'min-h-11 px-4 sm:min-h-9 sm:px-3.5' : 'min-h-11 px-3 text-[13px] sm:min-h-8 sm:px-2.5',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:bg-primary/85',
        variant === 'brand' && 'bg-brand text-brand-foreground hover:bg-brand/90',
        variant === 'outline' && 'border bg-card text-foreground hover:bg-muted',
        variant === 'ghost' && 'text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function CopyButton({
  text,
  label = 'Copy',
  variant = 'outline',
  size = 'md',
  className,
}: {
  text: string
  label?: string
  variant?: 'primary' | 'outline' | 'ghost' | 'brand'
  size?: 'sm' | 'md'
  className?: string
}) {
  const [done, setDone] = useState(false)
  return (
    <Btn
      variant={variant}
      size={size}
      className={className}
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          toast.success('Copied to clipboard')
          setTimeout(() => setDone(false), 1500)
        } catch {
          toast.error('Clipboard blocked. Select the text and copy it manually.')
        }
      }}
    >
      {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {label}
    </Btn>
  )
}

export const fieldClass =
  'w-full min-w-0 rounded-lg border bg-card px-3 py-2.5 text-base leading-relaxed text-foreground placeholder:text-muted-foreground/80 outline-none transition-shadow focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 sm:text-sm'

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:min-h-8 [&_svg]:size-3.5',
            value === o.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
