<div align="center">

# BriefReady

**Evidence-backed project briefs from messy client requests.**
Quote what the client said. Not what you assumed.

[![Live app](https://img.shields.io/badge/Live_app-dark123--art.github.io%2Fbriefready-0f1c3a?style=for-the-badge)](https://dark123-art.github.io/briefready/)
[![CI](https://img.shields.io/github/actions/workflow/status/dark123-art/briefready/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/dark123-art/briefready/actions/workflows/ci.yml)
[![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20Hinglish%20%7C%20HI%20%7C%20MR%20%7C%20TA-d97706?style=for-the-badge)](#what-it-does)

**[Open the live app](https://dark123-art.github.io/briefready/)** · **[Architecture notes](docs/ARCHITECTURE.md)** · **[User tests](docs/USER_TESTS.md)**

*Team Duo: Sanjeev U (Leader) and Dominic · CodeWarrior India · Round 2: The Build*

</div>

---

Freelancers and small teams get project requests over WhatsApp and email that leave out the pages, the deadline, the content owner and the definition of done. When the builder guesses, the dispute shows up later as rework or unpaid scope.

BriefReady takes one pasted request and separates what the client **actually said** from what is **unclear** or **missing**. Every confirmed point cites the client's exact words. Nothing is presented as agreed unless the client said it. Everything runs in your browser: no login, no server, no language model.

## Try it in 60 seconds (no sign-up)

| Step | Do this | You should see |
| --- | --- | --- |
| 1 | Open **[the live app](https://dark123-art.github.io/briefready/)** and click **English Bakery** under the text box | Every point labelled **Confirmed**, **Unclear** or **Missing**, each with the client's quote, and the verdict *Wait before quoting*. |
| 2 | Click **2. Ask client** | Questions **ranked by impact**, each with a priority, **Cost / Scope / Timeline** tags, the reason, and a **Copy** button. |
| 3 | Paste `1. 5 pages` `2. 20 March` `3. Rs 30,000` (one per line) into **Apply client reply** and press **Apply reply** | Those three points turn Confirmed, quoting the reply. |
| 4 | Click **3. Brief** | An **editable brief** built only from confirmed details. Every gap reads **To be confirmed**. Type in any empty field and it is labelled **Your edit**, with Undo. |
| 5 | Tick a checklist item, then **Copy brief** or **Download .md** or **Print / PDF** | A brief and deliverables checklist you can send. |
| 6 | Click **Edit request** at the top, then **Gym Web Portal** or **Logo + Instagram** | It reads requests that are not small websites: every ask becomes its own requirement with the client's quote, the **project type** is shown at the top, and questions fit the project (no "number of pages" for a logo). |
| 7 | In **2. Ask client**, press **Copy client link** and open it on a phone | The client answers by **tapping an option** or typing their own. |
| 8 (optional) | **Extras: audit & seal** → **Lock & seal brief** → **Simulate tampering** → **Check seal** | A tamper-evident approval seal; any edit after signing is caught. |

Or press **60-second tour** in the header for a guided walkthrough.

## What it does

```mermaid
flowchart LR
    A["Paste<br/>request or WhatsApp chat"] --> B["1 Review<br/>Confirmed / Unclear / Missing<br/>with exact quotes"]
    B --> C["2 Ask client<br/>questions ranked by<br/>scope, cost, timeline"]
    C --> D["3 Brief<br/>editable brief + checklist<br/>gaps say To be confirmed"]
    D -.optional.-> E["Extras: audit & seal<br/>ECDSA P-256<br/>tamper-evident approval"]
```

* **Exact-quote rule (Evidence Lock).** A point can be Confirmed only if its quote is found word for word in a client message.
* **Speaker Lock.** In a WhatsApp thread, what *you* proposed ("I can do 5 pages") never counts as the client agreeing.
* **Vague-term detection.** Words like "modern", "ASAP" and "before Diwali" stay Unclear, in English, Hinglish, Hindi, Marathi and Tamil.
* **A clear verdict.** *Wait before quoting*, *Safe to give a range*, or *Ready to quote*.

## Round 2: what we built in the event window

The Round 1 plan committed to two improvements for Round 2. Both work end to end in the live app.

### 1. Editable brief and checklist built only from confirmed details

<img src="docs/screenshots/r2-02-brief-editor.png" alt="Brief editor: client-confirmed fields show the client's quote; open fields read To be confirmed" width="70%" />

* Every standard field is always present: what to build, design style, pages, features, photos, page text, deadline, budget, revisions, payment terms, domain and hosting, and **definition of done** (new). Gaps say **To be confirmed**, with what the client did say ("client said "modern"").
* Fields are editable. Anything you type is labelled **Your edit**, not the client's, in the editor, the brief text and the checklist. **Undo** restores the client's version.
* **Deliverables checklist** with tick boxes: confirmed work to build, then every open decision to confirm before you start. Excluded and Phase 2 items stay off it.
* **Copy brief**, **Copy checklist**, **Download .md**, **Print / PDF**. The brief text stays freely editable, with **Rebuild from fields** to resync.

<img src="docs/screenshots/r2-03-checklist.png" alt="Deliverables checklist with To be confirmed items" width="45%" />

### 2. Client questions ranked by impact on scope, cost and timeline

<img src="docs/screenshots/r2-01-ranked-questions.png" alt="Ranked client questions with priority and impact tags" width="60%" />

* Every open point becomes a question, scored by how much its answer changes **scope**, **cost** and **timeline**. Price traps and things you proposed that the client never agreed to rank higher. The formula and weights are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
* Each question shows its rank, priority (High / Medium / Low), impact tags, the reason, and a **one-click Copy**. **Copy message**, **Copy client link** and **Send on WhatsApp** send them all in ranked order.

### 3. Reads any project request, not only small websites

The baseline engine only knew a fixed list of website questions. Given a request for a fest platform or a logo, it asked about page counts and hosting and missed most of what the client wanted. Now:

* **Every ask becomes a requirement.** Each client sentence that asks for something ("should", "need", "want", "must", "can") is split into its separate asks, and each one quotes the client's exact words. Hedged asks ("might", "some", "proper", "if necessary") stay **Unclear** with the vague word named. Exclusions, dates and budgets stay with their own rules. A request for a school-exhibition app now yields six requirements, including "Judges need a separate login to enter marks" and "It must work on cheap Android phones".
* **Project type detection:** website, web app or platform, mobile app, online store, logo and branding, social media (one request can be several). The questions adapt: a logo gets "Files and formats" instead of "Number of pages"; social media gets "Number of posts"; an app gets "Number of screens" and "App store publishing".
* **More vague deadlines caught:** "next month", "before the fest", "before the new year".
* **Tap-to-answer for the client.** Every question on the client link offers likely answers written from the client's side ("3–5 pages", "I will send them", "50% advance, 50% at launch"). The client taps one or types their own.
* **Simpler flow:** 1. Review → 2. Ask client → 3. Brief, with audit and seal moved to an optional **Extras** tab.

### Also in this round

* **Definition of done** detection: Confirmed only on explicit wording ("we'll approve it once…"), never guessed.
* **Next-step bar** on each step, so a first-time user always knows where to go. The guided tour covers both new features.
* The invention audit in Extras now skips headings and "To be confirmed" rows instead of flagging them.
* **21 new automated tests** (`ui/tests/round2.test.ts`, `ui/tests/any-request.test.ts`) added to CI.

## Verification

All of these were run after the Round 2 changes:

| Check | Command | Result |
| --- | --- | --- |
| Round 2 engine tests | `cd ui && npm test` | **21 / 21 pass** |
| Core unit tests (baseline engine) | `cd core && node --test tests/*.test.js` | **1,009 / 1,009 pass** |
| Type-check and static build | `cd ui && npx tsc --noEmit && npm run build` | exit 0 |
| End-to-end browser run, 1280×860 and 375×812 | Playwright: sample → ranked questions → apply reply → edit field → undo → tick → download .md → seal tab | 0 console errors, 0 horizontal overflow |
| 17-case, 5-language benchmark (in the app's **Benchmark** drawer) | `runBench()` | **98.8% precision, 100% recall, 0 overconfident**, unchanged by Round 2 |
| 50-case set (English, Hinglish, Hindi) | `cd core && node tests/benchmark.js` | 98.8% precision, 92.7% recall, 0 overconfident |

Ablation (each gate switched off, 17-case set):

| Engine | Precision | Recall | Overconfident points |
| --- | --- | --- | --- |
| All gates on | **98.8%** | **100.0%** | **0** |
| Without Speaker Lock | 98.8% | 96.4% | 3 |
| Without vague-term gate | 98.5% | 76.2% | 21 |
| Without exact-quote rule (Evidence Lock) | 40.4% | 97.6% | **122** |

The last row was 44.1% / 105 before Round 2. The new Definition of done point is one more thing that gets faked when the quote rule is off, which is the point of the rule.

The rules were adjusted after reviewing the 50-case set's misses, so that is not an untouched test score. A benchmark labelled by outside annotators is planned for Round 3.

## Run locally

```bash
git clone https://github.com/dark123-art/briefready.git
cd briefready/ui
npm install
npm test                          # Round 2 tests
npm run dev                       # http://localhost:3000/briefready
npx tsc --noEmit && npm run build # static export to ui/out
```

The deployed site is the static export copied to the repository root (`index.html`, `answer/`, `_next/`), served by GitHub Pages.

```text
briefready/
├── index.html, answer/, _next/  # deployed static build (GitHub Pages)
├── ui/                          # Next.js + TypeScript source (the product)
│   ├── lib/briefready/engine.ts # rules engine, ranking, brief and checklist generators
│   ├── components/briefready/   # UI: inspect, ask client, brief, guard & seal
│   └── tests/round2.test.ts     # Round 2 tests
├── core/                        # earlier zero-build engine + 1,009-test suite (baseline)
└── docs/                        # architecture notes, user tests, screenshots, prior work
```

## Prior work disclosure

A prototype of BriefReady was built for an earlier hackathon, before this event's build window. We disclosed it in our Round 1 plan under the reuse rules. These parts are **baseline** (existing before the event): the rules engine and its five-language vocabularies, the Confirmed / Unclear / Missing labelling with quotes, Speaker Lock, the client answer link, the approval seal, the `core/` suite, and the benchmark harness. The exact version submitted to that event is preserved as the git tag [`codeastra-submission`](https://github.com/dark123-art/briefready/tree/codeastra-submission) (commit `e89225e`), and its report is kept for reference at [docs/prior-work/](docs/prior-work/). Every change made for this event is a separate commit after that tag: compare them at [codeastra-submission...main](https://github.com/dark123-art/briefready/compare/codeastra-submission...main).

**Built in this event's build window (Round 2):** everything listed under [Round 2: what we built](#round-2-what-we-built-in-the-event-window). The commit history on `main` after the baseline shows exactly what changed.

## Limits

* The 17-case benchmark was labelled for the fixed fields. Free-text requirements are not in its labels; they are checked by the tests in `ui/tests/any-request.test.ts` (every quote verbatim, hedges Unclear, nothing added where the fixed fields already cover the request), and adding them left the benchmark unchanged.
* A rules engine can miss unusual phrasing. Anything it does not recognise stays Unclear or Missing rather than being guessed. Treat the brief as a draft for human review.
* The impact weights used for ranking are our judgement, not yet validated with outside freelancers.
* The seal proves the brief was not edited after signing. It does not prove who signed it.

## Tools and AI disclosure

Code, test engineering, UI scaffolding and audits were developed with help from Claude (Anthropic), Antigravity, v0 (Vercel) and ChatGPT. Product design, rule decisions and test labelling are the team's own.
