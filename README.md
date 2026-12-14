# BriefReady: no quote, no claim

**[Open the Live Studio](https://dark123-art.github.io/briefready/)** · **[Submission PDF](BriefReady_Round3.pdf)** · **[Classic Zero-Build App](core/index.html)** · Team Duo (Sanjeev U, leader; Dominic) · CodeAstra India 2026, Round 3

![BriefReady Hero and WhatsApp Evidence Docket](docs/screenshots/01-hero-studio.png)

> We don't ask an AI what the client meant. We prove what the client said, and show what they didn't.

**No login. No backend. 0 MB model download.** BriefReady turns raw client chats and WhatsApp `.txt` exports into an evidence-backed project brief across **English, Hinglish, Hindi, Marathi, and Tamil**, isolates seller-proposed suggestions under **Speaker Lock**, collects mobile **ECDSA P-256** signed answers & WhatsApp replies at `/answer`, splits **Phase 1 vs Phase 2** scope, and protects the final signed brief against post-approval edits.

---

## Judge It in 90 Seconds

| Time | Action in the Live Studio | What to Verify |
| --- | --- | --- |
| **0–20 s** | Click **WhatsApp Thread** sample (or **60-second tour**) | **Speaker Lock**: `Arjun (You)` proposals (`5 pages`, `online payment`, `2 revisions`) stay *Proposed by you* until client confirms. |
| **20–35 s** | Open **Not safe to quote yet**, **Dispute stress-test**, and **1-by-1 Q&A** | Highlights 5 budget traps & 6 dispute checks; 1-by-1 answers stay blue *working assumptions*. |
| **35–55 s** | Click **Tamil Demo** → **2. Ask client** → toggle **த தமிழ்** hints → enter WhatsApp number → **Copy client link** | Opens mobile `/answer/#...` form; auto-detects Tamil (`த`), signs answers with **ECDSA P-256**, and reveals **WhatsApp-இல் அனுப்பு**. |
| **55–75 s** | Open **3. Brief** → inspect **Phase 2 / Later** split & **Export PDF** | `"கேலரி அடுத்த கட்டத்தில்"` routes directly to Phase 2; moving items rebuilds the brief & printable spec. |
| **75–90 s** | Open **4. Guard & seal** → test **Invention detector**, **Scope change guard** & **Lock & seal brief** → **Simulate tampering** → **Check seal** | Hinglish follow-ups diff cleanly; ECDSA P-256 tamper inspector flags modified lines in red. |

| Speaker Lock (`1. Inspect`) | Tamil Client Link & Direct WhatsApp (`2. Ask client`) |
| --- | --- |
| ![WhatsApp Speaker Lock](docs/screenshots/02-whatsapp-speaker-lock.png) | ![Tamil Client Link WhatsApp](docs/screenshots/04-tamil-client-link-whatsapp.png) |

| Tamil Mobile `/answer` (`375×812`) | Phase 2 Split (`3. Brief`) | Tamper Diff (`4. Guard & seal`) |
| --- | --- | --- |
| ![Tamil Mobile Receipt](docs/screenshots/06-tamil-mobile-whatsapp.png) | ![Tamil Scope Split](docs/screenshots/03-tamil-brief-scope-split.png) | ![Guard and Seal Tamper](docs/screenshots/05-guard-seal-tamper.png) |

---

## Repository Layout & Verification

- **`/` (root static export + `BriefReady_Round3.pdf`)**: Pre-built Next.js Studio static site deployed directly to `https://dark123-art.github.io/briefready/` (`/` and `/answer`).
- **`ui/`**: Full Next.js + TypeScript Studio source (`components/briefready/`, `lib/briefready/`). Built with `basePath: '/briefready'` and runs a live 17-case 5-language benchmark & 4-gate ablation drawer directly inside the browser (`Benchmark` button).
- **`core/`**: Zero-dependency vanilla HTML/JS reference build and full deterministic Node regression & benchmark suite (`1,009` unit tests across `28` files).

```bash
# 1. Run all 1,009 deterministic unit tests + benchmarks in core/ (Node 18+, zero npm install)
cd core
node --test tests/*.test.js      # 1,009 pass, 0 failed, 0 skipped
node tests/benchmark.js          # 50 cases: 98.8% P, 92.7% R, 95.7% F1, 0 overconfident
node tests/heldout.js            # 15 cases: 98.6% P, 98.6% R, 98.6% F1, 0 overconfident
node tests/heldout_round3b.js    # 15 fresh cases (EN/Hinglish/HI/MR/TA + Phase 2): 100.0% F1
node tests/overlap.js            # 0 duplicates across benchmark & unit tests

# 2. Rebuild the Studio UI from source (ui/)
cd ../ui
npm install
npx tsc --noEmit && npm run build
```

## Metrics Summary (Verified & Candidly Scoped)

| Suite / Layer | Scope | Result |
| --- | --- | --- |
| **Studio UI Browser Benchmark** (`ui/lib/briefready/bench.ts`) | 17 cases across EN, Hinglish, HI, MR, TA + 4 held-out | **98.8% Precision, 100.0% Recall (`0` overconfident)** vs `105` overconfident without Evidence Lock |
| **Studio Browser QA & Stress** (`1280×800`, `768×1024`, `375×812`) | XSS, 500x speed loop, corrupt hashes, `/briefready/` subpath | **0 console errors, 0 external requests, 0 404s, 0 unsafe DOM sinks** |
| **Dec 14 Real Tamil & Marathi Checks** (`TA-1..2`, `MR-1..2`) | Genuine WhatsApp messages (`10,000 ரூபாய்`, `६९ रुपये`, `१० हजार रुपयांमध्ये`) | Extracted verbatim with `100%` Evidence Lock; `६९ रुपये == Rs 69` |
| **Core Deterministic Suite** (`core/tests/*.test.js`) | 28 unit-test files + 50-case + held-out suites | **1,009 / 1,009 passing**, **95.7% F1** (50-case), **98.6% & 100.0% F1** (held-outs) |

> **Honest Limitations:** Deterministic rules prioritize precision over unpatterned recall across our 5 supported scripts (`EN`, Hinglish, `HI`, `MR`, `TA`). WebCrypto ECDSA P-256 keys are generated client-side per session (tamper-evident proof of post-seal edits, not a CA-verified identity). Full scope boundaries, Dec 14 blind user test logs (`6 min`, `7 min`, `5 min`), and disclosure notes are in [`BriefReady_Round3.pdf`](BriefReady_Round3.pdf).
