// Round 2 (CodeWarrior India) tests for the two committed improvements:
//   1. Editable brief + checklist built only from confirmed details, gaps say "To be confirmed".
//   2. Client questions ranked by impact on scope, cost and timeline.
// Run: npm test   (uses tsx + node:test, no browser needed)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runBench } from '../lib/briefready/bench'
import {
  analyze,
  audit,
  briefSections,
  buildBrief,
  buildChecklist,
  buildQuestions,
  checklistItems,
  parseSource,
  quoteVerdict,
  quoteVerified,
  rankQuestions,
  TBC,
  type Point,
} from '../lib/briefready/engine'
import { SAMPLES } from '../lib/briefready/samples'

const run = (text: string) => {
  const lines = parseSource(text)
  return { lines, points: analyze(lines) }
}
const byKey = (ps: Point[], k: string) => ps.find((p) => p.key === k)!

test('worked example from the Round 1 plan: "Build a modern website quickly"', () => {
  const { lines, points } = run('Build a modern website quickly')
  assert.equal(byKey(points, 'deliverable').status, 'confirmed')
  assert.equal(byKey(points, 'deliverable').evidence?.quote, 'website')
  assert.equal(byKey(points, 'design').status, 'unclear')
  assert.equal(byKey(points, 'design').evidence?.quote, 'modern')
  assert.equal(byKey(points, 'timeline').status, 'unclear')
  assert.equal(byKey(points, 'timeline').evidence?.quote, 'quickly')
  assert.equal(byKey(points, 'pages').status, 'missing')
  assert.equal(byKey(points, 'content:copy').status, 'missing')
  assert.equal(byKey(points, 'done').status, 'missing')

  const brief = buildBrief(points, lines)
  assert.match(brief, /What to build: Website/)
  for (const label of ['Design style', 'Number of pages', 'Deadline', 'Page text \\(copy\\)', 'Definition of done']) {
    assert.match(brief, new RegExp(`${label}: ${TBC}`), `${label} should be To be confirmed`)
  }
  assert.match(brief, /Design style: To be confirmed \(client said "modern"\)/)
  assert.match(brief, /^Verdict: Wait before quoting/m)
})

test('brief never states a client fact without a verbatim quote (all samples)', () => {
  for (const s of Object.values(SAMPLES)) {
    const { lines, points } = run(s.text)
    for (const sec of briefSections(points)) {
      for (const r of sec.rows) {
        if (r.state === 'client') assert.ok(quoteVerified(lines, r.point.evidence), `${s.label}: ${r.label} has no verified quote`)
        if (r.state === 'tbc') assert.equal(r.value, TBC)
      }
    }
  }
})

test('every point appears in the brief: nothing is silently dropped', () => {
  for (const s of Object.values(SAMPLES)) {
    const { points } = run(s.text)
    const shown = new Set(briefSections(points).flatMap((sec) => sec.rows.map((r) => r.point.id)))
    for (const p of points) assert.ok(shown.has(p.id), `${s.label}: ${p.label} missing from brief`)
  }
})

test('a value typed by the user is labelled as theirs, never as the client\u2019s', () => {
  const { lines, points } = run('We need a website for our bakery.')
  const edited = points.map((p) =>
    p.key === 'pages' ? { ...p, value: '6 pages', status: 'assumed' as const, answerSource: 'manual' as const } : p,
  )
  const row = briefSections(edited).flatMap((s) => s.rows).find((r) => r.point.key === 'pages')!
  assert.equal(row.state, 'yours')
  assert.match(buildBrief(edited, lines), /Number of pages: 6 pages \(your assumption, not confirmed by the client\)/)
  assert.match(buildChecklist(edited), /6 pages \(your assumption, confirm with client\)/)
})

test('checklist: confirmed work to build, open decisions to confirm, exclusions left out', () => {
  const { points } = run(SAMPLES.english.text)
  const items = checklistItems(points)
  const blog = byKey(points, 'feature:blog')
  assert.equal(blog.status, 'excluded')
  assert.ok(!items.some((i) => i.pointId === blog.id), 'excluded blog must not be on the checklist')
  assert.ok(items.some((i) => i.group === 'build' && i.text === 'Build: Order form'))
  assert.ok(items.some((i) => i.group === 'confirm' && i.text.startsWith(`Number of pages: ${TBC}`)))
  const ticked = buildChecklist(points, { [items[0].id]: true })
  assert.match(ticked, /^\[x\] /m)
})

test('questions are ranked by impact score, highest first, with impact tags', () => {
  for (const s of Object.values(SAMPLES)) {
    const { points } = run(s.text)
    const r = rankQuestions(points)
    for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score, `${s.label}: not sorted`)
    r.forEach((q, i) => assert.equal(q.rank, i + 1))
    for (const q of r) assert.ok(q.impacts.length > 0 && q.effect.startsWith('Changes '))
    assert.deepEqual(buildQuestions(points).map((p) => p.id), r.slice(0, 5).map((q) => q.point.id))
  }
})

test('page count outranks domain & hosting; price traps are High priority', () => {
  const { points } = run('Build a modern website quickly')
  const r = rankQuestions(points)
  const pos = (k: string) => r.findIndex((q) => q.point.key === k)
  assert.equal(r[0].point.key, 'pages')
  assert.ok(pos('pages') < pos('hosting'))
  assert.ok(pos('timeline') < pos('design'))
  assert.equal(r.find((q) => q.point.key === 'pages')!.priority, 'High')
  assert.deepEqual(r.find((q) => q.point.key === 'pages')!.impacts.sort(), ['Cost', 'Scope', 'Timeline'])
})

test('something you proposed but the client never agreed ranks above the same gap left blank', () => {
  const blank = rankQuestions(run('We need a website.').points).find((q) => q.point.key === 'pages')!
  const wa = `12/03/2026, 10:01 - Priya: We need a website for the bakery
12/03/2026, 10:05 - Arjun: I can do 5 pages`
  const proposed = rankQuestions(run(wa).points).find((q) => q.point.key === 'pages')!
  assert.equal(proposed.point.proposedByYou, true)
  assert.ok(proposed.score > blank.score)
})

test('only confirmed and assumed points leave the question list', () => {
  const { points } = run(SAMPLES.english.text)
  const ids = new Set(rankQuestions(points).map((q) => q.point.id))
  for (const p of points) {
    const open = p.status === 'unclear' || p.status === 'missing' || p.status === 'assumed'
    assert.equal(ids.has(p.id), open, p.label)
  }
})

test('definition of done: explicit wording is confirmed, loose approval is unclear, silence is missing', () => {
  assert.equal(byKey(run("We'll approve it once the order form works on mobile.").points, 'done').status, 'confirmed')
  assert.equal(byKey(run('Need your sign-off on the design first.').points, 'done').status, 'unclear')
  assert.equal(byKey(run('Make a website.').points, 'done').status, 'missing')
})

test('verdict: wait while price traps are open, ready when all confirmed', () => {
  const { points } = run('Build a modern website quickly')
  assert.equal(quoteVerdict(points).level, 'wait')
  const closed = points.map((p) => ({ ...p, status: 'confirmed' as const, value: p.value || 'x' }))
  assert.equal(quoteVerdict(closed).level, 'ready')
})

test('invention audit ignores headings and To-be-confirmed rows in the generated brief', () => {
  const { lines, points } = run(SAMPLES.english.text)
  const rows = audit(buildBrief(points, lines), lines, points)
  assert.ok(!rows.some((r) => r.line.includes(TBC)))
  assert.ok(!rows.some((r) => /^(SCOPE|CONTENT|PROJECT BRIEF|Verdict)/.test(r.line)))
})

test('benchmark is unchanged by Round 2 work: 0 overconfident points with all gates on', () => {
  const r = runBench()
  assert.equal(r.overconfident, 0)
  assert.equal(r.fn, 0)
  assert.ok(r.precision >= 0.98)
})
