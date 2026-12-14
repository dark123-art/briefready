<div align="center">

# BriefReady — No Quote, No Claim

**Turn messy WhatsApp chats into quote-backed briefs, catch hidden budget traps before pricing, and lock final scope with client-side ECDSA P-256 receipts & tamper-evident seals.**

[![Live Studio](https://img.shields.io/badge/Live_Studio-dark123--art.github.io%2Fbriefready-0f1c3a?style=for-the-badge)](https://dark123-art.github.io/briefready/)
[![CI Status](https://img.shields.io/github/actions/workflow/status/dark123-art/briefready/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/dark123-art/briefready/actions/workflows/ci.yml)
[![Core Tests](https://img.shields.io/badge/Core_Unit_Tests-1%2C009_Passing-16a34a?style=for-the-badge)](#-verification--ablation-study)
[![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20Hinglish%20%7C%20HI%20%7C%20MR%20%7C%20TA-d97706?style=for-the-badge)](#-round-2--round-3-improvements)
[![Submission PDF](https://img.shields.io/badge/Round_3_PDF-5_Pages-1d4ed8?style=for-the-badge)](BriefReady_Round3.pdf)

**[Open Live Studio](https://dark123-art.github.io/briefready/)** · **[Open `/answer` Phone Flow](https://dark123-art.github.io/briefready/answer/)** · **[Read 5-Page Round 3 PDF](BriefReady_Round3.pdf)** · **[Classic Zero-Build App](core/index.html)**

*Team Duo — Sanjeev U (Leader) & Dominic · CodeAstra India 2026 (Round 3)*

<br/>

<img src="docs/screenshots/01-hero-studio.png" alt="BriefReady Hero Studio and WhatsApp Evidence Docket" width="92%" />

</div>

---

> **"We don't ask an AI what the client meant. We prove what the client said, and show what they didn't."**
>
> **Zero login. Zero backend. 0 MB model downloads.** Runs 100% client-side in your browser (`0` external analytics/tracking calls).

---

## Why BriefReady? (3 Core Protections)

| Guardrail | What Goes Wrong Without It | How BriefReady Solves It |
| --- | --- | --- |
| **1. Speaker Lock + Evidence Lock** | Freelancer's own WhatsApp suggestions (`"I can do 5 pages and UPI"`) get accidentally treated as client-agreed scope. | Separates **Client** vs **You** turns and anchors every `Confirmed` / `Excluded` item to exact verbatim client wording — otherwise it stays `Unclear` or `Missing`. |
| **2. Direct Multilingual `/answer` + WhatsApp** | Clients ignore long forms or reply without question numbers (`"5 pages / 30k"`), forcing error-prone copy-paste loops. | Generates zero-login phone links across **EN / हिंदी / मराठी / தமிழ்**, adds optional direct **Send on WhatsApp** (`WhatsApp-இல் அனுப்பு`), **On a call (1–5)** / **Pair 1–N**, and **ECDSA P-256** signed receipts. |
| **3. Phase 2 Split + ECDSA P-256 Seal** | Scope creep slips unpriced (`"also add a blog"`), or brief numbers get edited after verbal approval. | Splits **Launch (Phase 1) vs Phase 2**, diffs follow-ups across scripts via normalized `sameFact()` (`Rs 30,000 == 30k`, `६९ रुपये == Rs 69`), and highlights post-seal edits line-by-line. |

---

## How the 4-Step Studio Works

```mermaid
flowchart LR
    A["WhatsApp .txt / Chat\n(EN, Hinglish, HI, MR, TA)"] --> B["1. Inspect\nSpeaker Lock + Budget Traps\n1-by-1 Q&A + Dispute Checks"]
    B --> C["2. Ask Client\n/answer Link + Regional Hints\nWhatsApp Direct + ECDSA Receipt"]
    C --> D["3. Brief\nPhase 1 vs Phase 2 Split\nQuote-Backed Spec + PDF"]
    D --> E["4. Guard & Seal\nInvention Audit + Scope Diff\nECDSA P-256 Tamper Check"]
```

---

## Judge It in 90 Seconds

Open **[https://dark123-art.github.io/briefready/](https://dark123-art.github.io/briefready/)** — no sign-up or API key needed:

| Time | Action in the Live App | What to Verify |
| --- | --- | --- |
| **0–20 s** | Click **WhatsApp Thread** (or **60-second tour**) | **Speaker Lock**: `Arjun (You)` suggestions stay *Proposed by you* (purple) until `Priya` confirms; flipping speaker role recalculates traps live. |
| **20–35 s** | Expand **Not safe to quote yet**, **Dispute stress-test**, and try **1-by-1 Q&A** | Surfaces 5 budget traps & 6 common client disputes; working answers stay blue *your assumptions* instead of fake client confirmations. |
| **35–55 s** | Click **Tamil Demo** → **2. Ask client** → toggle **த தமிழ்** hints → enter WhatsApp number → **Copy client link** | Opens `/briefready/answer/#...`; auto-detects Tamil (`த`), generates an **ECDSA P-256** signed receipt, and reveals **WhatsApp-இல் அனுப்பு**. |
| **55–75 s** | Open **3. Brief** → move items between **Launch** & **Phase 2 / Later** → click **Export PDF** | `"கேலரி அடுத்த கட்டத்தில்"` routes automatically into Phase 2; every approved line cites its source quote. |
| **75–90 s** | Open **4. Guard & seal** → test **Invention detector**, **Scope change guard** & **Lock & seal brief** → **Simulate tampering** → **Check seal** | Hinglish changes diff cleanly (`Rs 40000` vs `Rs 25,000`); tampering fails ECDSA verification and flags exact modified line `L11`. |

---

## Round 2 → Round 3 Improvements

1. **Client Answer Link v2, Regional Hints & Direct WhatsApp Flow (`/answer`)**
   - Mobile-first `44 px+` form supporting **English, हिंदी, मराठी, and தமிழ்** UI and toggleable question hints.
   - Optional freelancer WhatsApp number unlocks localized **Send on WhatsApp** buttons (`WhatsApp-இல் அனுப்பு`, `WhatsApp वर पाठवा`, `WhatsApp पर भेजें`) alongside **Paste reply \| On a call (1–5)**, one-tap **Pair N lines as 1–N**, and **ECDSA P-256** client receipts.
2. **5-Script Extraction & WhatsApp Cleanup (`EN`, Hinglish, `HI`, `MR`, `TA`)**
   - Deterministic clause-level extraction for deliverables, negation (`nahi chahiye`, `नको`, `வேண்டாம்`), Phase 2 deferral (`पुढच्या टप्प्यात`, `அடுத்த கட்டத்தில்`), and Indian spoken budgets (`1.5 lakh`, `dedh lakh`, `sawa do lakh`, Devanagari numerals `६९ रुपये` / `१० हजार रुपयांमध्ये`, Tamil `10,000 ரூபாய்`).
   - Built-in `.txt` export scrubber (`cleanWhatsAppExport`) strips WhatsApp system/media clutter locally while Speaker Lock blocks seller suggestions from auto-confirming.
3. **Phase 2 Scope Split, Normalized Scope Change Guard & ECDSA P-256 Seals**
   - Interactive **Launch Scope (Phase 1) vs Phase 2 / Later vs Not Included** triage in **3. Brief**.
   - Normalized `sameFact()` comparison avoids false positives (`Rs 30,000 == 30k`, `sawa do lakh == Rs 2,25,000`, `६९ रुपये == Rs 69`) while **Invention detector** audits AI or handwritten drafts line-by-line and WebCrypto **ECDSA P-256 + SHA-256** exposes post-approval tampering.

---

## Visual Walkthrough

<table>
  <tr>
    <td width="50%" valign="top">
      <b>1. Inspect — WhatsApp Speaker Lock &amp; Heatmap</b><br/>
      <img src="docs/screenshots/02-whatsapp-speaker-lock.png" alt="Speaker Lock Workspace" width="100%" />
      <sub>Seller-proposed terms (purple) stay separate from client-confirmed facts (green) and ambiguous terms (amber).</sub>
    </td>
    <td width="50%" valign="top">
      <b>2. Ask Client — Tamil Hints &amp; Direct WhatsApp</b><br/>
      <img src="docs/screenshots/04-tamil-client-link-whatsapp.png" alt="Tamil Client Link and WhatsApp" width="100%" />
      <sub>Toggle regional hints, attach your WhatsApp number, and switch cleanly between <code>Paste reply</code> and <code>On a call (1–5)</code>.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>3. Brief — Tamil Phase 1 vs Phase 2 Split</b><br/>
      <img src="docs/screenshots/03-tamil-brief-scope-split.png" alt="Tamil Phase 2 Scope Split" width="100%" />
      <sub><i>"கேலரி அடுத்த கட்டத்தில்"</i> routes to <b>Phase 2 / Later</b> alongside verbatim source quotes &amp; <code>Export PDF</code>.</sub>
    </td>
    <td width="50%" valign="top">
      <b>4. Guard &amp; Seal — Plain Guide &amp; Tamper Diff</b><br/>
      <img src="docs/screenshots/05-guard-seal-tamper.png" alt="Approval Seal Tamper Inspector" width="100%" />
      <sub>Plain 3-step guide + <code>Simulate tampering</code> catches price edits (<code>Rs 25,000 → Rs 35,000</code>) line-by-line.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <b>375×812 Mobile View (<code>/answer</code>): Auto-detected Tamil + ECDSA P-256 Signed Receipt + <code>WhatsApp-இல் அனுப்பு</code></b><br/>
  <img src="docs/screenshots/06-tamil-mobile-whatsapp.png" alt="Mobile Tamil Signed Receipt and WhatsApp Button" width="300" />
</p>

---

## Verification & Ablation Study

> [!NOTE]
> All checks below ran after the latest edits. Two complementary verification layers sit in this repository and are reported transparently side-by-side:
> - **`ui/` (Next.js Studio UI):** Runs a live **17-case, 5-language benchmark & 4-gate ablation** inside the app's **Benchmark** drawer plus Playwright/Chromium QA (`1280×800`, `768×1024`, `375×812`).
> - **`core/` (Zero-build JS Engine Baseline):** Retains **1,009 passing unit tests across 28 files**, 50-case & held-out evaluations (`tests/*.test.js`), and GitHub Actions CI.

| Studio Evidence Gate Ablation (`ui/lib/briefready/bench.ts`) | Precision | Recall | Overconfident Claims |
| --- | --- | --- | --- |
| **Full Engine (All 3 Gates Active · 84 TP, 1 FP, 0 FN)** | **98.8%** | **100.0%** | **0** |
| Without Speaker Lock (`speakerLock: false`) | 98.8% | 96.4% | 3 |
| Without Vague Gate (`vagueGate: false`) | 98.5% | 76.2% | 21 |
| Without Evidence Lock (`evidenceLock: false`) | 44.1% | 97.6% | **105** |

| Layer / Check | Scope Covered | Verified Outcome |
| --- | --- | --- |
| **Core Unit Tests (`core/`)** | 28 test files (`node --test tests/*.test.js`) | **1,009 / 1,009 pass** (`0` fail, `0` skipped) |
| **Core Benchmarks (`core/`)** | 50-case EN/Hinglish/HI + 15-case & 15-case held-outs | **95.7% F1** (50-case) · **98.6% F1** · **100.0% F1** (86/86) |
| **Studio Production Build (`ui/`)** | `npx tsc --noEmit && npm run build` (`basePath: '/briefready'`) | **Exit 0** · live HTTP `200` on `/` and `/answer` |
| **Live Production QA & Stress** | XSS, 500x speed (`57.8 ms`), 42k-char scrub (`0.28 ms`), mobile `375×812` | **0 console errors · 0 external reqs · 0 404s · 0 unsafe DOM sinks** |
| **Dec 14 Human Evaluation** | 4 real Tamil/Marathi chats + 3 timed user tests (`6m / 7m / 5m`) | Caught `10,000 ரூபாய்` & `६९ रुपये`; fixed reply switcher & seal copy |

---

## Repository Map & Run Locally

```text
briefready/
├── index.html, answer/, _next/   # Deployed Next.js Studio static build for GitHub Pages
├── BriefReady_Round3.pdf         # 5-page CodeAstra Round 3 submission report
├── docs/screenshots/             # Verified UI & mobile captures
├── ui/                           # Full Next.js + TypeScript Studio source code
└── core/                         # Zero-build vanilla fallback & 1,009-test Node suite
```

```bash
git clone https://github.com/dark123-art/briefready.git
cd briefready

# 1. Run all 1,009 deterministic unit tests & benchmarks (Node 18+, zero install)
cd core
node --test tests/*.test.js      # 1,009 pass, 0 failed, 0 skipped
node tests/benchmark.js          # 50-case F1 95.7%, 0 overconfident
node tests/heldout.js            # 15-case F1 98.6%, 0 overconfident
node tests/heldout_round3b.js    # 15-case 5-language F1 100.0%
node tests/overlap.js            # 0 duplicate inputs across bench & unit tests

# 2. Rebuild the Next.js Studio UI from source
cd ../ui
npm install
npx tsc --noEmit && npm run build
```

## Honest Scope Boundaries & AI Disclosure

- **Bounded rule coverage:** Extraction covers common freelance software/website terminology in English, Hinglish, Devanagari Hindi, Marathi, and Tamil; unrecognized idioms stay `Missing`/`Unclear` rather than hallucinating facts.
- **Cryptographic model:** WebCrypto **ECDSA P-256** keys are generated ephemeral per browser session — guaranteeing integrity against post-seal/post-receipt tampering, not third-party CA identity verification.
- **AI Assistance Disclosure:** Development, refactoring, UI scaffolding, and red-team audits used assistance from **Claude (Anthropic)**, **Antigravity**, **v0 (Vercel)**, and **ChatGPT**. All tests, builds, benchmarks, and screenshots in [`BriefReady_Round3.pdf`](BriefReady_Round3.pdf) were executed and verified locally.
