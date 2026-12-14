'use client'

import { ArrowRight, ChevronDown, FileUp, Lock, MessageSquareText, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cleanWhatsAppExport, isWhatsApp } from '@/lib/briefready/engine'
import { SAMPLES, type SampleKey } from '@/lib/briefready/samples'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn, Kbd, fieldClass } from './primitives'

const STORAGE_KEY = 'briefready:request'

export function Composer({ ws }: { ws: Workspace }) {
  const [text, setText] = useState('')
  const [expanded, setExpanded] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [save, setSave] = useState(false)
  const [isMac, setIsMac] = useState(true)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform))
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      setText(saved)
      setSave(true)
    }
  }, [])

  useEffect(() => {
    if (ws.request && ws.request !== text) setText(ws.request)
    if (ws.analyzed) setExpanded(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.request, ws.analyzed])

  useEffect(() => {
    if (save) localStorage.setItem(STORAGE_KEY, text)
    else localStorage.removeItem(STORAGE_KEY)
  }, [save, text])

  const submit = (value = text) => {
    if (!value.trim()) {
      toast.error('Paste a client request first, or load a sample.')
      return
    }
    ws.run(value)
    setExpanded(false)
  }

  const loadFile = async (f: File) => {
    if (!/\.txt$/i.test(f.name) && f.type !== 'text/plain') {
      toast.error('Drop a WhatsApp .txt export.')
      return
    }
    const raw = await f.text()
    const cleaned = cleanWhatsAppExport(raw)
    if (!cleaned.text) {
      toast.error('No usable client messages found in that export.')
      return
    }
    setText(cleaned.text)
    toast.success(
      cleaned.removedNoise > 0
        ? `WhatsApp chat loaded (removed ${cleaned.removedNoise} system/media line(s))`
        : isWhatsApp(cleaned.text)
          ? 'WhatsApp chat loaded'
          : 'Text file loaded',
    )
  }

  const lineCount = ws.lines.filter((l) => l.origin === 'request').length

  if (!expanded && ws.analyzed) {
    return (
      <section
        aria-label="Client request"
        data-tour="composer"
        className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border bg-card px-4 py-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)]"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <MessageSquareText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="min-w-0 truncate text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{lineCount} lines analysed</span>
            <span className="hidden sm:inline">
              <span className="mx-2" aria-hidden="true">·</span>
              {ws.request.replace(/\s+/g, ' ')}
            </span>
          </p>
        </div>
        <Btn size="sm" variant="ghost" className="shrink-0" onClick={() => setExpanded(true)} aria-expanded={false}>
          Edit request
          <ChevronDown aria-hidden="true" />
        </Btn>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="composer-title"
      data-tour="composer"
      className="min-w-0 rounded-xl border bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 px-4 pt-4 sm:px-5 sm:pt-5">
        <div>
          <h2 id="composer-title" className="scroll-mt-24 text-balance text-lg font-semibold tracking-tight sm:text-xl">
            Paste the client&apos;s request
          </h2>
          <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">
            See what&apos;s confirmed, what&apos;s unclear and what&apos;s missing — every point tied to the client&apos;s exact
            words. No quote, no claim.
          </p>
        </div>
      </div>

      <div className="px-4 pt-4 sm:px-5">
        <label htmlFor="request" className="sr-only">
          Client request or WhatsApp chat
        </label>
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            const f = e.dataTransfer.files?.[0]
            if (f) loadFile(f)
          }}
          className={cn('relative rounded-lg transition-colors', dragging && 'ring-2 ring-brand ring-offset-2')}
        >
          <textarea
            id="request"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                e.preventDefault()
                submit()
              }
            }}
            placeholder={"Paste a message or a full WhatsApp thread…\n\nOr drop a WhatsApp .txt export here."}
            className={cn(fieldClass, 'min-h-40 resize-y bg-background/60')}
          />
          {dragging && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-brand/5 text-sm font-medium text-brand">
              Drop WhatsApp .txt to import
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Load a sample request">
          <span className="text-xs font-medium text-muted-foreground">Try:</span>
          {(Object.keys(SAMPLES) as SampleKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setText(SAMPLES[k].text)
                submit(SAMPLES[k].text)
              }}
              className="inline-flex min-h-11 items-center rounded-full border bg-background px-3 text-[13px] text-foreground transition-colors hover:border-foreground/20 hover:bg-muted sm:min-h-8"
            >
              {SAMPLES[k].label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-3 sm:px-5">
        <Btn size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
          <FileUp aria-hidden="true" />
          WhatsApp .txt
        </Btn>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) loadFile(f)
          }}
        />
        {text && (
          <Btn
            size="sm"
            variant="ghost"
            onClick={() => {
              setText('')
              ws.reset()
            }}
          >
            <RotateCcw aria-hidden="true" />
            Clear
          </Btn>
        )}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1 text-[13px] text-muted-foreground sm:min-h-8">
          <input
            type="checkbox"
            checked={save}
            onChange={(e) => setSave(e.target.checked)}
            className="size-4 rounded accent-[var(--brand)]"
          />
          Save on this device
        </label>
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:inline-flex">
          <Lock className="size-3" aria-hidden="true" />
          Nothing leaves this browser
        </span>
        <div className="ml-auto flex items-center gap-2">
          {ws.analyzed && (
            <Btn size="sm" variant="ghost" onClick={() => setExpanded(false)}>
              Cancel
            </Btn>
          )}
          <Btn variant="primary" onClick={() => submit()} className="w-full sm:w-auto">
            Analyze scope
            <Kbd className="hidden sm:inline-flex">{isMac ? '⌘↵' : 'Ctrl↵'}</Kbd>
            <ArrowRight className="sm:hidden" aria-hidden="true" />
          </Btn>
        </div>
      </div>
    </section>
  )
}
