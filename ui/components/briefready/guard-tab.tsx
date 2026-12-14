'use client'

import { BadgeCheck, Fingerprint, GitCompareArrows, ScanSearch, ShieldAlert, ShieldCheck, Stamp } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { audit, buildQuestions, compareScope, isOpen, type AuditRow, type ChangeRow } from '@/lib/briefready/engine'
import { APPROVAL_SAMPLE, AUDIT_SAMPLE, CHANGE_SAMPLE, CHANGE_SAMPLE_HI } from '@/lib/briefready/samples'
import { createSeal, verifyReceipt, verifySeal, type SealVerdict } from '@/lib/briefready/seal'
import type { Workspace } from '@/lib/briefready/use-workspace'
import { cn } from '@/lib/utils'
import { Btn, CopyButton, Panel, fieldClass } from './primitives'

const VERDICT: Record<AuditRow['verdict'], { label: string; cls: string }> = {
  backed: { label: 'Backed', cls: 'bg-ok/10 text-ok ring-ok/25' },
  partly: { label: 'Partly', cls: 'bg-warn/10 text-warn ring-warn/25' },
  unbacked: { label: 'Invented', cls: 'bg-miss/10 text-miss ring-miss/25' },
  contradicted: { label: 'Contradicts client', cls: 'bg-miss text-brand-foreground ring-miss' },
}

const CHANGE: Record<ChangeRow['kind'], { label: string; cls: string }> = {
  added: { label: 'Added', cls: 'bg-miss/10 text-miss ring-miss/25' },
  changed: { label: 'Changed', cls: 'bg-warn/10 text-warn ring-warn/25' },
  removed: { label: 'Removed', cls: 'bg-muted text-muted-foreground ring-border' },
  same: { label: 'Same', cls: 'bg-ok/10 text-ok ring-ok/25' },
}

function Pill({ cls, children }: { cls: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[11px] font-semibold ring-1 ring-inset', cls)}>
      {children}
    </span>
  )
}

function SampleLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 text-[13px] font-medium text-brand underline-offset-4 hover:underline sm:min-h-0">
      {children}
    </button>
  )
}

export function GuardTab({ ws }: { ws: Workspace }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <InventionDetector ws={ws} />
        <ChangeGuard ws={ws} />
      </div>
      <ReceiptPanel ws={ws} />
      <SealPanel ws={ws} />
    </div>
  )
}

function ReceiptPanel({ ws }: { ws: Workspace }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const r = ws.receipt
  const check = async () => {
    setBusy(true)
    try {
      const res = await verifyReceipt(text)
      ws.setReceipt(res)
      if (!res) toast.error('No client receipt block found in this reply.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      title="Client receipt"
      description="Replies sent from the /answer link carry an ECDSA P-256 signature. Paste one to prove it was not edited in transit."
      icon={<BadgeCheck />}
    >
      <label htmlFor="receipt" className="sr-only">Signed client reply</label>
      <textarea id="receipt" rows={4} value={text} onChange={(e) => { setText(e.target.value); ws.setReceipt(null) }} placeholder={'1. 5 pages\n\n--- CLIENT RECEIPT ---\nSHA-256: …'} className={cn(fieldClass, 'resize-y font-mono text-[12px] sm:text-[12px]')} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Btn variant="primary" disabled={!text.trim() || busy} onClick={check}>
          {busy ? 'Verifying…' : 'Verify receipt'}
        </Btn>
        {r?.verified && (
          <Btn onClick={() => { ws.applyReply(r.body, buildQuestions(ws.points)); toast.success('Verified reply applied') }}>
            Apply verified reply
          </Btn>
        )}
        <div aria-live="polite" className="contents">
          {r && (r.verified ? (
            <span className="anim-seal inline-flex min-h-8 items-center gap-1.5 rounded-full bg-ok/10 px-3 text-[13px] font-semibold text-ok ring-1 ring-inset ring-ok/30">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Client ECDSA P-256 Verified
            </span>
          ) : (
            <span className="anim-shake inline-flex min-h-8 items-center gap-1.5 rounded-full bg-miss/10 px-3 text-[13px] font-semibold text-miss ring-1 ring-inset ring-miss/30">
              <ShieldAlert className="size-4" aria-hidden="true" />
              Receipt does not match — edited after signing
            </span>
          ))}
        </div>
      </div>
      {r && <p className="tabular mt-2 font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">SHA-256 {r.hash}</p>}
    </Panel>
  )
}

function InventionDetector({ ws }: { ws: Workspace }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const bad = rows?.filter((r) => r.verdict === 'unbacked' || r.verdict === 'contradicted').length ?? 0
  return (
    <Panel
      title="Invention detector"
      description="Paste any brief or proposal — yours or an AI's. Every line is checked against the client's words."
      icon={<ScanSearch />}
    >
      <label htmlFor="audit" className="sr-only">Brief to audit</label>
      <textarea id="audit" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="• 5-page website…" className={cn(fieldClass, 'resize-y')} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Btn variant="primary" disabled={!text.trim()} onClick={() => setRows(audit(text, ws.lines, ws.points))}>
          Audit lines
        </Btn>
        <SampleLink onClick={() => { setText(AUDIT_SAMPLE); setRows(audit(AUDIT_SAMPLE, ws.lines, ws.points)) }}>
          Try an AI-written brief
        </SampleLink>
        <SampleLink onClick={() => setText(ws.brief)}>Use my brief</SampleLink>
      </div>
      {rows && (
        <div className="mt-4" aria-live="polite">
          <p className={cn('text-sm font-medium', bad ? 'text-miss' : 'text-ok')}>
            {bad ? `${bad} of ${rows.length} lines are not in the client's words` : `All ${rows.length} lines are backed`}
          </p>
          <ul className="mt-2 flex flex-col divide-y rounded-lg border">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-col gap-1 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <Pill cls={VERDICT[r.verdict].cls}>{VERDICT[r.verdict].label}</Pill>
                  <span className="min-w-0 text-sm leading-relaxed [overflow-wrap:anywhere]">{r.line}</span>
                </div>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  {r.reason}
                  {r.match && r.verdict !== 'unbacked' && (
                    <button type="button" onClick={() => { ws.setTab('inspect'); ws.jumpTo({ lineId: r.match!.id }) }} className="ml-1.5 font-mono text-[11px] text-brand hover:underline">
                      {r.match.id}
                    </button>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}

function ChangeGuard({ ws }: { ws: Workspace }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<ChangeRow[] | null>(null)
  const changes = rows?.filter((r) => r.kind !== 'same') ?? []
  const note = changes.length
    ? [
        'Hi! Quick note on the new requests — these are outside the agreed scope:',
        '',
        ...changes.map((c) => `• ${c.label}: ${c.before ?? '—'} → ${c.after ?? '—'}`),
        '',
        'Happy to do them. I will send a revised quote and timeline before starting.',
      ].join('\n')
    : ''
  return (
    <Panel
      title="Scope change guard"
      description="Paste a later message. See exactly what moved from the agreed scope."
      icon={<GitCompareArrows />}
    >
      <label htmlFor="change" className="sr-only">Later client message</label>
      <textarea id="change" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Also add a blog…" className={cn(fieldClass, 'resize-y')} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Btn variant="primary" disabled={!text.trim()} onClick={() => setRows(compareScope(ws.points, text))}>
          Compare scope
        </Btn>
        <SampleLink onClick={() => { setText(CHANGE_SAMPLE); setRows(compareScope(ws.points, CHANGE_SAMPLE)) }}>English sample</SampleLink>
        <SampleLink onClick={() => { setText(CHANGE_SAMPLE_HI); setRows(compareScope(ws.points, CHANGE_SAMPLE_HI)) }}>Hinglish sample</SampleLink>
      </div>
      {rows && (
        <div className="mt-4" aria-live="polite">
          {changes.length ? (
            <>
              <ul className="flex flex-col gap-2 sm:hidden" aria-label="Scope changes">
                {changes.map((c, i) => (
                  <li key={i} className="rounded-lg border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{c.label}</span>
                      <Pill cls={CHANGE[c.kind].cls}>{CHANGE[c.kind].label}</Pill>
                    </div>
                    <p className="tabular mt-1.5 text-xs text-muted-foreground">
                      <span>{c.before ?? '—'}</span> <span aria-hidden="true">&rarr;</span> <span className="font-medium text-foreground">{c.after ?? '—'}</span>
                    </p>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <table className="w-full text-sm">
                  <caption className="sr-only">Scope changes</caption>
                  <thead className="bg-muted/50 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Change</th>
                      <th scope="col" className="px-3 py-2 font-medium">Item</th>
                      <th scope="col" className="px-3 py-2 font-medium">Before</th>
                      <th scope="col" className="px-3 py-2 font-medium">Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {changes.map((c, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2"><Pill cls={CHANGE[c.kind].cls}>{CHANGE[c.kind].label}</Pill></td>
                        <td className="px-3 py-2 font-medium">{c.label}</td>
                        <td className="px-3 py-2 text-muted-foreground">{c.before ?? '—'}</td>
                        <td className="tabular px-3 py-2">{c.after ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label htmlFor="change-note" className="mt-4 block text-sm font-medium">Change-request reply</label>
              <textarea id="change-note" readOnly rows={6} value={note} className={cn(fieldClass, 'mt-1.5 resize-y bg-muted/40 font-mono text-[13px] sm:text-[13px]')} />
              <div className="mt-2"><CopyButton text={note} label="Copy reply" /></div>
            </>
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No scope changes detected.</p>
          )}
        </div>
      )}
    </Panel>
  )
}

function SealPanel({ ws }: { ws: Workspace }) {
  const [approval, setApproval] = useState('')
  const [busy, setBusy] = useState(false)
  const [inspect, setInspect] = useState('')
  const [expected, setExpected] = useState('')
  const [verdict, setVerdict] = useState<SealVerdict | null>(null)
  const latest = ws.seals.at(-1)

  const seal = async () => {
    if (!approval.trim()) {
      toast.error('Paste the client’s approval message first.')
      return
    }
    setBusy(true)
    try {
      const rec = await createSeal({
        brief: ws.brief,
        approval,
        openItems: ws.points.filter((p) => isOpen(p) || p.status === 'assumed').map((p) => `${p.label}: ${p.value || 'not answered'}`),
        replaces: latest?.id,
      })
      ws.addSeal(rec)
      setInspect(rec.full)
      setExpected(rec.id)
      setVerdict(null)
      toast.success(`Sealed ${rec.id}`)
    } catch {
      toast.error('This browser cannot create ECDSA keys (needs HTTPS).')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="Approval seal"
      description="Locks the final brief + client approval into one tamper-evident stamp. Change a single word later and Check seal points out the exact edited line."
      icon={<Stamp />}
      data-tour="seal"
    >
      <div className="mb-4 rounded-lg border bg-muted/40 p-3 text-[13px] leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">How this protects you in plain words:</p>
        <p className="mt-1">
          <b>1. Paste</b> the client&rsquo;s &ldquo;Yes, approved&rdquo; message and lock the brief &rarr;{' '}
          <b>2. Send</b> them the Seal ID (<code>BR-...</code>) &rarr;{' '}
          <b>3. Check</b> anytime later if a price, date, or page count changed after approval.
        </p>
      </div>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="approval" className="text-sm font-medium">Client approval message</label>
          <textarea id="approval" rows={3} value={approval} onChange={(e) => setApproval(e.target.value)} placeholder="Looks good, approved…" className={cn(fieldClass, 'mt-1.5 resize-y')} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Btn variant="primary" onClick={seal} disabled={busy}>
              <Fingerprint aria-hidden="true" />
              {busy ? 'Signing…' : latest ? 'Re-seal (new version)' : 'Lock & seal brief'}
            </Btn>
            <SampleLink onClick={() => setApproval(APPROVAL_SAMPLE)}>Use sample approval</SampleLink>
          </div>
          {ws.seals.length > 0 && (
            <ol className="mt-4 flex flex-col gap-2" aria-label="Seal history">
              {[...ws.seals].reverse().map((s, i) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2">
                  <ShieldCheck className="size-4 text-ok" aria-hidden="true" />
                  <span className="font-mono text-[13px] font-medium">{s.id}</span>
                  {i === 0 && <Pill cls="bg-ok/10 text-ok ring-ok/25">Current</Pill>}
                  <span className="tabular ml-auto font-mono text-[11px] text-muted-foreground">
                    {new Date(s.sealedAt).toLocaleString()}
                  </span>
                  <div className="w-full"><CopyButton text={s.full} label="Copy sealed brief" size="sm" /></div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="min-w-0 rounded-lg border bg-muted/30 p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="size-4 text-muted-foreground" aria-hidden="true" />
            Tamper inspector
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            Test it yourself: click <b>Simulate tampering</b> to change a price, then click <b>Check seal</b> to see the edited line caught in red.
          </p>
          <label htmlFor="inspect" className="sr-only">Sealed brief text</label>
          <textarea id="inspect" rows={6} value={inspect} onChange={(e) => setInspect(e.target.value)} className={cn(fieldClass, 'mt-2 resize-y font-mono text-[12px] sm:text-[12px]')} />
          <label htmlFor="expected" className="mt-2 block text-[13px] font-medium">Expected seal ID (optional)</label>
          <input id="expected" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="BR-XXXX-XXXX-XXXX-XXXX" className={cn(fieldClass, 'mt-1 h-11 font-mono sm:h-9')} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="primary" disabled={!inspect.trim()} onClick={async () => setVerdict(await verifySeal(inspect, expected, ws.seals))}>
              Check seal
            </Btn>
            {latest && (
              <Btn
                onClick={() => {
                  const tampered = latest.full.replace(/\d+ pages?|Rs\s?[\d,]+/i, (m) => m.replace(/\d/, (d) => String((Number(d) + 1) % 10)))
                  setInspect(tampered === latest.full ? latest.full.replace('BRIEF ---', 'BRIEF --- ') : tampered)
                  setVerdict(null)
                }}
              >
                Simulate tampering
              </Btn>
            )}
          </div>
          {verdict && <VerdictView v={verdict} />}
        </div>
      </div>
    </Panel>
  )
}

function VerdictView({ v }: { v: SealVerdict }) {
  if (v.kind === 'intact')
    return (
      <div role="status" className="anim-seal mt-3 rounded-lg border border-ok/30 bg-ok/10 p-3 text-sm">
        <p className="font-semibold text-ok">Intact — {v.id}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">Hash matches. Signature {v.signed ? 'verified' : 'not verified'}.</p>
      </div>
    )
  if (v.kind === 'altered')
    return (
      <div role="alert" className="anim-shake mt-3 rounded-lg border border-miss/30 bg-miss/10 p-3 text-sm">
        <p className="font-semibold text-miss">Altered after sealing — {v.id}</p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">Signature {v.signed ? 'still matches (?)' : 'fails'}. The text no longer matches its seal.</p>
        {v.changedLines.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {v.changedLines.slice(0, 5).map((c) => (
              <li key={c.line} className="rounded bg-card px-2 py-1.5 font-mono text-[12px] leading-relaxed [overflow-wrap:anywhere]">
                <span className="text-muted-foreground">L{c.line} </span>
                <del className="text-miss">{c.before}</del>
                <br />
                <ins className="text-ok no-underline">{c.after}</ins>
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  if (v.kind === 'different')
    return (
      <div role="alert" className="mt-3 rounded-lg border border-warn/30 bg-warn/10 p-3 text-sm">
        <p className="font-semibold text-warn">Different seal</p>
        <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">Found {v.id}, expected {v.expected}</p>
      </div>
    )
  return (
    <div role="alert" className="mt-3 rounded-lg border p-3 text-sm">
      <p className="font-semibold">Cannot verify</p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">{v.reason}</p>
    </div>
  )
}
