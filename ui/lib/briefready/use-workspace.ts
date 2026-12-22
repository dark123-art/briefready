'use client'

import { useCallback, useMemo, useState } from 'react'
import {
  analyze,
  buildBrief,
  buildChecklist,
  parseReply,
  parseSource,
  type Point,
  type SourceLine,
  type Speaker,
} from './engine'
import type { ClientReceipt, SealRecord } from './seal'

export type TabId = 'inspect' | 'client' | 'brief' | 'guard'

export interface CaseFile {
  app: 'briefready'
  version: 1
  request: string
  roles: Record<string, Speaker>
  lines: SourceLine[]
  points: Point[]
  brief: string
  checklist: string
  seals: SealRecord[]
}

export function useWorkspace() {
  const [request, setRequest] = useState('')
  const [roles, setRoles] = useState<Record<string, Speaker>>({})
  const [lines, setLines] = useState<SourceLine[]>([])
  const [points, setPoints] = useState<Point[]>([])
  const [analyzed, setAnalyzed] = useState(false)
  const [tab, setTab] = useState<TabId>('inspect')
  const [briefDraft, setBriefDraft] = useState<string | null>(null)
  const [checklistDraft, setChecklistDraft] = useState<string | null>(null)
  const [seals, setSeals] = useState<SealRecord[]>([])
  const [focus, setFocus] = useState<{ pointId?: string; lineId?: string; nonce: number }>({ nonce: 0 })
  const [receipt, setReceipt] = useState<ClientReceipt | null>(null)
  const [ticks, setTicks] = useState<Record<string, boolean>>({})

  const run = useCallback((text: string, nextRoles: Record<string, Speaker> = {}) => {
    const src = parseSource(text, nextRoles)
    setRequest(text)
    setRoles(nextRoles)
    setLines(src)
    setPoints(analyze(src))
    setAnalyzed(src.length > 0)
    setBriefDraft(null)
    setChecklistDraft(null)
    setSeals([])
    setReceipt(null)
    setTicks({})
    setTab('inspect')
    return src.length > 0
  }, [])

  const toggleRole = useCallback(
    (sender: string) => {
      const current = lines.find((l) => l.sender === sender)?.speaker ?? 'client'
      const next = { ...roles, [sender]: current === 'client' ? ('you' as const) : ('client' as const) }
      for (const l of lines) if (l.sender && !(l.sender in next)) next[l.sender] = l.speaker
      run(request, next)
    },
    [lines, roles, request, run],
  )

  const updatePoint = useCallback((id: string, patch: Partial<Point>) => {
    setPoints((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }, [])

  /**
   * Edit a point from the brief editor. Whatever the user types is their wording, not the client's,
   * so the point becomes "Your assumption" until a client reply confirms it. The first edit keeps a
   * snapshot so it can be undone.
   */
  const editPoint = useCallback((id: string, value: string) => {
    setPoints((ps) =>
      ps.map((p) => {
        if (p.id !== id) return p
        const original = p.original ?? {
          value: p.value, status: p.status, evidence: p.evidence, why: p.why, answerSource: p.answerSource, proposedByYou: p.proposedByYou,
        }
        if (!value.trim()) return { ...p, ...original, original: undefined }
        return { ...p, original, value, status: 'assumed', answerSource: 'manual', why: 'Edited by you in the brief. Not in the client’s words yet.' }
      }),
    )
    setBriefDraft(null)
    setChecklistDraft(null)
  }, [])

  const revertPoint = useCallback((id: string) => {
    setPoints((ps) => ps.map((p) => (p.id === id && p.original ? { ...p, ...p.original, original: undefined } : p)))
    setBriefDraft(null)
    setChecklistDraft(null)
  }, [])

  const addPoint = useCallback((category: Point['category'], value: string) => {
    setPoints((ps) => [
      ...ps,
      {
        id: `P${ps.length + 1}-${Date.now().toString(36)}`,
        key: `manual:${Date.now()}`,
        category,
        label: category,
        value,
        status: 'assumed',
        why: 'Added by you. Not in the client’s words yet.',
        question: `Can you confirm: ${category.toLowerCase()} — ${value}?`,
        presets: [],
        trap: category === 'Budget' || category === 'Timeline' || category === 'Pages',
        answerSource: 'manual',
      },
    ])
  }, [])

  const applyReply = useCallback(
    (reply: string, questions: Point[]) => {
      const answers = parseReply(reply)
      if (!answers.length) return 0
      const newLines: SourceLine[] = []
      const patches = new Map<string, Partial<Point>>()
      answers.forEach(({ n, answer }) => {
        const q = questions[n - 1]
        if (!q) return
        const id = `R${lines.length + newLines.length + 1}`
        newLines.push({ id, speaker: 'client', sender: 'Client reply', text: `${n}. ${answer}`, origin: 'reply' })
        const no = /^(no|nahi|nahin|नहीं|not needed)\b/i.test(answer)
        patches.set(q.id, {
          value: no && q.category === 'Feature' ? 'Not wanted' : answer,
          status: no && q.category === 'Feature' ? 'excluded' : 'confirmed',
          evidence: { lineId: id, quote: answer },
          answerSource: 'client-reply',
          proposedByYou: false,
          why: 'Confirmed in the client’s reply.',
        })
      })
      setLines((ls) => [...ls, ...newLines])
      setPoints((ps) => ps.map((p) => (patches.has(p.id) ? { ...p, ...patches.get(p.id) } : p)))
      return patches.size
    },
    [lines.length],
  )

  const autoBrief = useMemo(() => buildBrief(points, lines), [points, lines])
  const autoChecklist = useMemo(() => buildChecklist(points, ticks), [points, ticks])

  const exportCase = useCallback((): CaseFile => {
    return {
      app: 'briefready',
      version: 1,
      request,
      roles,
      lines,
      points,
      brief: briefDraft ?? autoBrief,
      checklist: checklistDraft ?? autoChecklist,
      seals,
    }
  }, [request, roles, lines, points, briefDraft, autoBrief, checklistDraft, autoChecklist, seals])

  const importCase = useCallback((data: unknown) => {
    const c = data as Partial<CaseFile>
    if (!c || c.app !== 'briefready' || !Array.isArray(c.points) || !Array.isArray(c.lines)) return false
    setRequest(String(c.request ?? ''))
    setRoles(c.roles ?? {})
    setLines(c.lines)
    setPoints(c.points)
    setBriefDraft(typeof c.brief === 'string' ? c.brief : null)
    setChecklistDraft(typeof c.checklist === 'string' ? c.checklist : null)
    setSeals(Array.isArray(c.seals) ? c.seals : [])
    setAnalyzed(true)
    setTab('inspect')
    return true
  }, [])

  const reset = useCallback(() => {
    setRequest('')
    setRoles({})
    setLines([])
    setPoints([])
    setAnalyzed(false)
    setBriefDraft(null)
    setChecklistDraft(null)
    setSeals([])
    setReceipt(null)
    setTicks({})
  }, [])

  const jumpTo = useCallback((target: { pointId?: string; lineId?: string }) => {
    setFocus((f) => ({ ...target, nonce: f.nonce + 1 }))
  }, [])

  return {
    request,
    setRequest,
    lines,
    points,
    analyzed,
    tab,
    setTab,
    run,
    toggleRole,
    updatePoint,
    editPoint,
    revertPoint,
    addPoint,
    ticks,
    toggleTick: (id: string) => {
      setTicks((t) => ({ ...t, [id]: !t[id] }))
      setChecklistDraft(null)
    },
    briefEdited: briefDraft !== null,
    checklistEdited: checklistDraft !== null,
    applyReply,
    brief: briefDraft ?? autoBrief,
    setBrief: setBriefDraft,
    checklist: checklistDraft ?? autoChecklist,
    setChecklist: setChecklistDraft,
    rebuildBrief: () => setBriefDraft(null),
    rebuildChecklist: () => setChecklistDraft(null),
    seals,
    addSeal: (s: SealRecord) => setSeals((ss) => [...ss, s]),
    exportCase,
    importCase,
    reset,
    focus,
    jumpTo,
    receipt,
    setReceipt,
  }
}

export type Workspace = ReturnType<typeof useWorkspace>
