# BriefReady architecture notes (Round 2)

BriefReady is a static Next.js (TypeScript) export served from GitHub Pages. All processing runs in the user's browser. There is no server, no account, no language model and no third-party integration. The only data is the text the user pastes, plus our own hand-labelled benchmark cases.

## Pipeline

```mermaid
flowchart LR
    A["1 Input<br/>pasted request or<br/>WhatsApp .txt export"] --> B["2 Normalise<br/>parseSource()<br/>speaker, lines, language"]
    B --> C["3 Rules engine<br/>analyze()<br/>per-language patterns"]
    C --> D["4 Review model<br/>Point = label + status<br/>+ verbatim quote"]
    D --> E["5 Generators<br/>rankQuestions()<br/>briefSections() / buildBrief()<br/>checklistItems()"]
    E --> F["6 Editable UI<br/>edit, copy, download,<br/>print / PDF"]
    F -.optional.-> G["Approval seal<br/>WebCrypto ECDSA P-256"]
```

| Stage | Code | What it does |
| --- | --- | --- |
| Normalise | `ui/lib/briefready/engine.ts` → `parseSource` | Splits plain text into sentences, or a WhatsApp export into speaker turns (Client vs You). Strips invisible direction marks. |
| Rules engine | `engine.ts` → `analyze` | Deterministic patterns per language (English, Hinglish, Hindi, Marathi, Tamil). Each hit records the line id and the exact matched words. |
| Gates | `engine.ts` → `applyGates` | **Evidence Lock**: a point can be Confirmed only if its quote is found verbatim in a client line. **Speaker Lock**: your own suggestions never count as the client's. **Vague gate**: words like "modern" or "ASAP" stay Unclear. |
| Generators | `rankQuestions`, `briefSections`, `buildBrief`, `checklistItems`, `quoteVerdict` | Round 2 work, described below. |
| UI | `ui/components/briefready/*` | Three steps: 1 Review, 2 Ask client, 3 Brief, plus an optional Extras tab (audit & seal). |
| Seal | `ui/lib/briefready/seal.ts` | Optional. Signs the final brief with an ECDSA P-256 key made in the browser; any later edit breaks verification. It proves the brief was not changed after signing, not who signed it. |

## Data model

Every finding is a `Point`:

```ts
{ key, category, label, value,
  status: 'confirmed' | 'excluded' | 'unclear' | 'missing' | 'assumed',
  evidence?: { lineId, quote },   // verbatim client words; required for confirmed
  why, question, trap, proposedByYou?, phase?: 'launch' | 'later',
  original? }                     // snapshot kept when the user edits it, so the edit can be undone
```

`assumed` means "your assumption": something the user typed, never something the client said.

## Round 2 improvement 1: editable brief and checklist

* `briefSections(points)` puts **every** point into fixed sections: Scope, Phase 2 / later, Not included, Content, Timeline and money, Sign-off. Nothing is dropped.
* A row is one of four states:
  * **Client's words**: value plus the quote.
  * **To be confirmed**: the point is Unclear or Missing. The row shows what the client did say ("client said "modern"") or what you proposed.
  * **Your edit**: the user typed a value. It is labelled as an assumption in the UI, in the brief text and in the checklist.
  * **Not included**: the client excluded it in their own words.
* Editing a field (`editPoint`) turns the point into `assumed` and keeps the original, so **Undo** restores the client's version. Clearing the field also restores it.
* `buildBrief` writes the plain-text brief from the sections, with a verdict line. The text box stays fully editable; field edits flow into it until the user edits the text by hand. After that, **Rebuild from fields** resyncs it.
* `checklistItems` lists confirmed or assumed deliverables to build, then every open decision as "To be confirmed. Ask the client." Excluded and Phase 2 items are left out.
* Export: Copy brief, Copy checklist, Download `.md` (brief plus checklist with `- [ ]` boxes), Print / PDF.
* A new **Definition of done** point is added. It is Confirmed only on explicit wording ("we'll approve it once…", "done when…"), Unclear on loose approval words ("sign-off", "approval"), and Missing otherwise. It never guesses.

## Round 2 improvement 2: prioritised client questions

`rankQuestions(points)` takes every open point (Unclear, Missing or your assumption) and scores it:

```
score = (Scope + Cost + Timeline impact) × status factor
        + 1 if it is a price trap (pages, deadline, budget, revisions, payment terms)
        + 1 if you proposed it and the client never agreed
status factor: 1.0 for Unclear/Missing, 0.7 for your own assumption
priority: High ≥ 6, Medium ≥ 4, else Low.   Ties keep the engine's natural order.
```

Impact weights (0–3) are hand-set and live in one table in `engine.ts`:

| Point | Scope | Cost | Timeline |
| --- | --- | --- | --- |
| What to build | 3 | 3 | 2 |
| Number of pages | 3 | 3 | 2 |
| Budget | 2 | 3 | 0 |
| Deadline | 0 | 2 | 3 |
| Revision rounds | 1 | 2 | 2 |
| Page text (copy) | 2 | 1 | 2 |
| Photos | 1 | 1 | 2 |
| Definition of done | 2 | 1 | 2 |
| Payment terms | 0 | 2 | 0 |
| Design style | 1 | 1 | 1 |
| Domain & hosting | 1 | 1 | 0 |
| Payments, login, booking, order form | 3 | 2 | 2 |
| Other features | 2 | 2 | 1 |

Each question shows its rank, priority, impact tags (any dimension weighted 2 or more), the score, the reason ("ASAP" is not a date. Changes the schedule and the price.) and a one-click Copy. The first five go into the message and the client link by default; "Include all open points" sends all of them. The same order is used to match numbered replies (`1. 5 pages`) back to points.

These weights are a judgement call, not a measured result. Round 3 will check them against real freelancer rankings.

## Round 2: reading any request

`analyze()` runs the fixed web-project rules first, then two new passes:

1. **`fitToProject`** detects project types from the client's words (`projectTypes()`): website, web app or platform, mobile app, online store, logo and branding, social media. It removes fixed questions that cannot apply (no pages, hosting or photos for a logo or social-only job; no page text for a logo-only job), relabels others (screens and app-store publishing for apps; pages and screens for platforms; captions for social media), and adds type-specific points (Files and formats for logos; Number of posts for social media, a price trap).
2. **`sweepRequirements`** reads every client sentence that asks for something (should, must, need, want, can, would like, might be…). It splits the sentence into separate asks at commas and "and", keeping trailing qualifiers ("while…", "depending on…") with their ask. Each ask becomes a `req:N` point whose quote is the exact substring of the client's line, so the exact-quote rule still holds. Hedge words make it Unclear, and the strongest hedge is named ("might" before "some"). An ask is skipped when a fixed rule already quotes it, unless it names who it is for and says more than the feature word ("Judges need a separate login to enter marks" vs. "login"). Negated asks, phase-2 asks, dates and budgets are left to the fixed rules.

`clientOptions(point)` gives each question two to four answers written from the client's side. They are sent in the client link and shown as tap targets on the answer page. Typing a different answer always works.

## Tests

* `ui/tests/any-request.test.ts` (8 tests): requirements on a non-website request with verbatim quotes, hedges Unclear, exclusions and dates never become requirements, project-type adaptations (logo, social media, platform, app), no requirements added where the fixed rules already cover the request, tap options for every top question, unique point ids.
* `ui/tests/round2.test.ts` (13 tests, `cd ui && npm test`): covers the Round 1 worked example, no client fact without a verbatim quote, nothing dropped from the brief, user edits labelled as yours, checklist rules, ranking order and tags, Definition of done, the verdict, the audit ignoring "To be confirmed" rows, and the benchmark staying at 0 overconfident points.
* `core/tests/*.test.js` (1,009 tests): the earlier zero-build engine, unchanged.
* CI runs both, then type-checks and builds the static export.
