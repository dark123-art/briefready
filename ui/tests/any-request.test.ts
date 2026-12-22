// Round 2: BriefReady must read any project request, not only small websites.
// Free-text requirements, project-type detection, and tap-to-answer options for the client.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CASES } from '../lib/briefready/bench'
import { analyze, clientOptions, parseSource, projectTypes, quoteVerified, rankQuestions, type Point } from '../lib/briefready/engine'
import { SAMPLES } from '../lib/briefready/samples'

const run = (text: string) => {
  const lines = parseSource(text)
  return { lines, points: analyze(lines) }
}
const reqs = (ps: Point[]) => ps.filter((p) => p.key.startsWith('req:'))
const has = (ps: Point[], words: string) => reqs(ps).find((p) => p.value.toLowerCase().includes(words.toLowerCase()))

const FEST = `We are planning an app-like website for our school science exhibition where visitors can vote for their favourite project.
Judges need a separate login to enter marks, and the scores should update on a live leaderboard.
Some stalls might need a QR code for feedback. Parents should get an SMS when results are announced.
It must work on cheap Android phones. We don't need a blog.`

test('a non-website request gets one requirement per ask, each quoting the client verbatim', () => {
  const { lines, points } = run(FEST)
  for (const words of ['visitors can vote', 'Judges need a separate login', 'live leaderboard', 'QR code', 'Parents should get an SMS', 'cheap Android phones']) {
    assert.ok(has(points, words), `missing requirement: ${words}`)
  }
  for (const r of reqs(points)) assert.ok(quoteVerified(lines, r.evidence), `${r.value} quote not verbatim`)
})

test('hedged asks stay Unclear; firm asks are Confirmed', () => {
  const { points } = run(FEST)
  assert.equal(has(points, 'QR code')!.status, 'unclear')
  assert.match(has(points, 'QR code')!.why, /"might"/)
  assert.equal(has(points, 'cheap Android phones')!.status, 'confirmed')
})

test('excluded items and dates never become requirements', () => {
  const { points } = run(FEST + ' Need it before the exhibition. Budget is Rs 20,000.')
  assert.ok(!has(points, 'blog'))
  assert.ok(!reqs(points).some((r) => /before the exhibition|20,000/.test(r.value)))
  assert.equal(points.find((p) => p.key === 'feature:blog')?.status, 'excluded')
})

test('project type: logo + social media gets no website questions', () => {
  const { lines, points } = run(SAMPLES.logo.text)
  assert.deepEqual(projectTypes(lines), ['Logo and branding', 'Social media'])
  for (const k of ['pages', 'hosting', 'content:photos']) assert.ok(!points.some((p) => p.key === k), `${k} should not be asked`)
  assert.equal(points.find((p) => p.key === 'formats')?.status, 'missing')
  assert.equal(points.find((p) => p.key === 'posts')?.status, 'unclear')
  assert.equal(points.find((p) => p.key === 'timeline')?.status, 'unclear') // "next month"
  assert.equal(points.find((p) => p.key === 'design')?.evidence?.quote, 'minimal')
  assert.equal(rankQuestions(points)[0].point.key, 'posts')
})

test('project type: platforms ask about pages and screens; apps ask about screens and store publishing', () => {
  const portal = run(SAMPLES.platform.text)
  assert.ok(projectTypes(portal.lines).includes('Web app or platform'))
  assert.equal(portal.points.find((p) => p.key === 'pages')?.label, 'Pages and screens')
  assert.equal(portal.points.find((p) => p.key === 'timeline')?.evidence?.quote, 'before the new year')
  const app = run('We need a mobile app for our clinic so patients can book appointments.')
  assert.equal(app.points.find((p) => p.key === 'pages')?.label, 'Number of screens')
  assert.equal(app.points.find((p) => p.key === 'hosting')?.label, 'App store publishing')
})

test('the sweep adds nothing where the fixed rules already cover every ask', () => {
  const { points } = run(SAMPLES.english.text)
  assert.equal(reqs(points).length, 0)
  for (const c of CASES) {
    const ps = analyze(parseSource(c.text))
    assert.ok(!reqs(ps).some((r) => r.status === 'confirmed' && !quoteVerified(parseSource(c.text), r.evidence)))
  }
})

test('the client can tap an answer for every top question in every sample', () => {
  for (const s of Object.values(SAMPLES)) {
    const top = rankQuestions(analyze(parseSource(s.text))).slice(0, 5)
    for (const q of top) assert.ok(clientOptions(q.point).length >= 2, `${s.label}: no options for ${q.point.label}`)
  }
})

test('point ids stay unique after unfit questions are removed', () => {
  for (const s of Object.values(SAMPLES)) {
    const ids = analyze(parseSource(s.text)).map((p) => p.id)
    assert.equal(new Set(ids).size, ids.length, s.label)
  }
})
