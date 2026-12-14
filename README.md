# BriefReady: no quote, no claim

**[Open the live site](https://dark123-art.github.io/briefready/)** · [Repository](https://github.com/dark123-art/briefready) · Team Duo (Sanjeev, leader; Dominic) · CodeAstra India 2026, Round 3

![BriefReady reviewing a request: each point is marked and linked to the client's words](docs/screenshots/01-workspace-step2.png)

> We don't ask an AI what the client meant. We prove what the client said, and show what they didn't.

**No backend. No API key. 0 MB model download, so it loads almost instantly.** BriefReady turns a client's message or WhatsApp chat into a draft brief marked Confirmed, Unclear or Missing, quotes the client's own words for what it found, and writes the questions to send back. An optional AI Second Read is off unless you add your own key. The Round 3 write-up, `BriefReady_Round3.pdf`, is submitted with the entry.

## Judge it in 90 seconds

| Time | Do this | What to check |
| --- | --- | --- |
| 0-20 s | Click **WhatsApp chat example** | Speaker Lock: your own `Me:` suggestions stay out of the client's scope |
| 20-35 s | Click any quote in step 2 | The exact words light up in the original |
| 35-55 s | Step 3: **Copy client link**, open it on a phone | Tap-to-answer form; the reply goes back into step 4 |
| 55-75 s | **Hinglish example**, then step 7: **Load Hinglish scope change** | Added, changed and removed items with the client's words |
| 75-90 s | Step 8: seal, change one figure, **Check seal** | The altered line is pointed out |

```
node --test tests/*.test.js    # 1,009 tests, 0 failed, 0 skipped
node tests/benchmark.js        # 50 cases: 98.8% P, 92.7% R, 95.7% F1
node tests/heldout.js          # 15 cases: 98.6% P, 98.6% R, 98.6% F1, 0 overconfident
node tests/heldout_round3b.js  # 15 fresh cases (EN/Hinglish/Hindi/Marathi/Tamil + Phase 2): 100.0% F1
node tests/overlap.js          # 0 benchmark inputs duplicated in unit tests
node tests/render-check.js     # needs Playwright and Chromium
```

| Measured on the current working tree (ECDSA Receipts + Phase 3 upgrades) | Result |
| --- | --- |
| Unit tests (28 files) | **1,009 pass, 0 failed, 0 skipped** |
| 50-case benchmark (in-sample: it guided fixes) | Precision **98.8%**, Recall **92.7%**, F1 **95.7%**, **0 overconfident**, Evidence Lock **175/175** (100%) |
| Evidence Gate ablation (50 cases, in-page table) | Ungated extraction: **33 overconfident** (87.9% lock) vs. BriefReady Gate: **0 overconfident** (**100%** lock) |
| [15-case post-freeze check](docs/HELD_OUT_EVAL.md) (baseline `2c46a4d`, misses reviewed for generalization) | F1 72.1% -> **98.6%**, **0 overconfident**, Evidence Lock **51/51** |
| Fresh 15-case check (`tests/heldout_round3b.js`: EN / Hinglish / Hindi / Marathi / Tamil + Phase 2) | Precision **100.0%** (86/86), Recall **100.0%** (86/86), F1 **100.0%**, **0 overconfident**, Evidence Lock **65/65** (100%) |
| Browser check at 375x812 and 1280x800 | **0** console errors, **0** external requests, **0px** sideways scroll, **0** phone controls under 44 px |

Note on generalization: `tests/benchmark.js` and `tests/heldout.js` misses were reviewed while generalizing rule families, so neither is an untouched test any more. `tests/heldout_round3b.js` is the fresh post-upgrade validation set added with 0 overlap against `tests/*.test.js` and `bench.js`. See [Known limitations](#known-limitations).

| Speaker Lock on a chat | Client's phone form and step 4 |
| --- | --- |
| ![Speaker Lock](docs/screenshots/02-whatsapp-speaker-lock.png) | ![Phone form and reply pairing](docs/screenshots/03-client-phone-step4.png) |

![Scope Change Guard and a tampered seal caught](docs/screenshots/04-step7-step8-tamper.png)

**Round 3, the three improvements named in Round 2** (details in [Round 2 -> Round 3 improvements](#round-2---round-3-improvements)): Client Answer Link v2 with optional approval (step 3), Hindi, Romanized Hinglish and Devanagari requests (step 1), and Scope Change Guard v2 with a Change Approval Link (step 7).

## Run it
Everything below works on a fresh clone. No install, build step, account or API key is needed for the app itself.

```
git clone https://github.com/dark123-art/briefready.git
cd briefready

# 1. Use the app: open the page in any browser (double-click it, or use one of these)
open index.html                 # macOS
xdg-open index.html             # Linux
start index.html                # Windows

# 2. Unit tests (Node 18 or later, built-in runner, no npm install): 1,009 tests
node --test tests/*.test.js

# 3. Accuracy benchmark (50 hand-labelled requests) and the overlap check, printed together
node tests/benchmark.js

# 4. Optional browser check (needs Playwright and Chromium; not part of the test run)
node tests/render-check.js ./shots
```

Start with "Try an example" at the top of the page: a full review appears in about 10 seconds, with no login. If you have only a `.bundle` file, run `git clone briefready.bundle briefready` first.

Tests per file: engine 112, phase2 97, round3_polish 70, phase3 62, hinglish 58, phase5 50, seal 47, ai 42, portability 39, dispute 38, bench 33, thread_scope 25, phase6 18, clientlink_limit 18, timestamp_speaker 16, hardening 13, lock_display 9, phase4 11, freeze_fixes 11, freeze_final 6, curly_apostrophe 2, tour 6, reply_ux 33, reply_ux2 9, pagecount_conflict 3, chat_export 8.

`tests/overlap.js` checks that no benchmark input duplicates a unit-test input. `tests/benchmark.js` and `tests/bench.test.js` call it, and it also runs on its own.

Browser check: `node tests/render-check.js [screenshot folder]` opens `client.html` and `index.html` at 375x812 and 1280x800, taps the answer pills, answers a `#chg=` scope change, loads the demos, builds the change approval link, seals and re-seals, turns client hints on and opens the hinted link, checks the timeline after an adopted change and a resolved conflict, shows the "Language not recognised" notice for a Tamil request, restores a good saved copy and clears five damaged ones, renders the print view to an A4 PDF to count pages, and types an over-long request, repeats a reply and a change, flags a chat with nobody marked as you, and fails on console errors, horizontal overflow, tap targets under 44 px on the client form and the tour bar, or any request that is not a local file. It does not measure the size of the other controls on `index.html`, several of which are smaller than 44 px.

Benchmark (50 hand-labelled requests): `node tests/benchmark.js`, or open `index.html` and click "Run benchmark" at the bottom of the page. Both call the same file, `bench.js`, so they print identical numbers.

## Completed features
- One pasted request, shown beside the review
- Offline WhatsApp import: **Import WhatsApp .txt** (step 1) reads an exported chat in the browser, removes invisible direction marks and English system lines (encryption notice, omitted media, deleted messages, missed calls, subject changes), and for a long chat keeps the newest whole messages that fit in 5,000 characters. Empty files, files over 2 MB and files with no messages change nothing
- Extraction of deliverables, features, pages, dates, budget, responsibilities, approver and definition of done
- Confirmed / Unclear / Missing labels; confirmed words stay highlighted in the original
- Evidence Lock: a tool-made Confirmed point must match the exact source characters; click a quote to highlight it
- List of sentences that no point uses
- Vague-word flags with a plain-language reason and possible readings; none is assumed
- Reference links/domains confirmed with a follow-up question on what to copy; unlinked reference phrases ("similar to ...") and unstated-vision phrases ("clear vision") stay Unclear
- Platforms (such as Framer or WordPress) extracted; revisions, hosting and domain asked when missing
- Negation ("we don't need a blog") and hedging ("maybe later") handling
- Editable points, brief, checklist and questions; copy buttons
- Reply Loop: numbered client replies update points and cite the reply; contradictions are shown for the user to resolve. Lines that cannot be used (no question number, or a number that matches no question) are reported in the status line and under the reply box. BriefReady's own choice wording (or part of it) settles that question. A bare yes / ok, a letter where there are no choices, a revisions answer with no count, or a hosting answer that names no owner or provider stays open with a note saying what is missing (`tests/reply_ux.test.js`)
- Answering without typing numbers: step 4 has a drawer with one box per question (and the same (a)/(b)/(c) pills as the client form) that writes the numbered lines into the reply box. If short lines are pasted with no numbers (at least 2, and no more than the questions step 3 lists), nothing is applied: each line is shown beside the question it would answer, and one tap adds the numbers for you to check before Apply. "Apply as written" reads them as an ordinary message instead. Longer pastes and single lines behave as before (`bareAnswers` in `engine.js`, `tests/reply_ux2.test.js`)
- Client Answer Link: copy a link that opens the questions as a simple phone form (`client.html`); the questions travel inside the link and nothing is stored. The client sends their answers back as a numbered message (copy, WhatsApp or email), and you paste it into Apply reply
- Scope Change Guard: paste a later client message; each point is marked added, changed, removed from scope, not settled or already in the brief, with the client's quote, and a change note is drafted for approval. Nothing changes until you add it to the brief
- Approval Seal: freeze an approved brief with the client's approval quote, any still-open items, a date and a SHA-256 seal number so any later character change fails verification (does not prove who approved)
- Invention Detector: paste any brief (chatbot or human) and see lines that add to, contradict or are not settled by the client's words
- Optional save on this device (off by default), clear all, mobile layout. A saved copy is shape-checked before it is used (sources are text, points have a label, field, value and readings, `edited` and `text` are objects); a damaged, cut-off or incomplete copy is cleared and the page starts fresh with a message, never an error
- Benchmark runner (Round 3): 50 hand-labelled requests scored for precision, recall, F1, status errors and Evidence Lock, in Node or with one button in the page; see "Measured benchmark" below
- Hindi, Romanized Hinglish and Devanagari requests (Round 3, rules engine only): deliverables, features, vague wording with plain-language reasons, negation after the item ("blog nahi chahiye", "mat daalo", "hata do", "bina ... ke"), hedging ("shayad", "soch rahe hain", "dekhna padega"), budgets ("20k tak", "15-20 hazaar", "1.5 lakh") and dates ("agle hafte", "Diwali se pehle", "kal tak"). Quotes and character positions come from the client's own characters in every script, so the Evidence Lock works the same way. Approval Seal accepts Hindi/Hinglish approvals ("theek hai shuru karo", "approved hai") and refuses holds ("ruko", "abhi nahi", "baad mein", "cancel")
- Phase 2 rules fixes (Round 3): hosting and domain statements in English, Hinglish and Devanagari ("my own domain", "hosting and the domain", "Hosting aur domain aap dekh lena", "होस्टिंग और डोमेन आप देख लेना"; "no hosting" is a Confirmed exclusion); "dekh lena" after hosting is read as who handles it, not as vague wording; "aap dekh" no longer counts as a client responsibility; "logo bhi hum denge" / "लोगो भी हम देंगे" / "and send the logo" are client responsibilities, not a Logo deliverable; a negation or hedge now carries along a comma list ("not asking for SEO, hosting, or a mobile app"); follower and view counts in Hindi ("20 हज़ार फॉलोअर्स") are not budgets; compact ranges "10k-15k" and "8-12k" stay Unclear; Hinglish and Hindi revisions ("Do baar changes free", "दो बार बदलाव मुफ़्त") and named approvers ("Approval humare director Mehta ji denge", "अप्रूवल हमारे मैनेजर शर्मा जी देंगे"); every distinct vague word is flagged, not only the first of each pattern
- Scope Change Guard v2: Hindi, Hinglish and Devanagari follow-up messages share keys with English ("blog hata do" removes the English "Blog"), values are compared as facts ("Do baar changes free" = "Two rounds of revisions", "पाँच पेज" = "5 pages", "15 मार्च 2027" = "15 March 2027", "50 hazaar" = "50k"; a date with and without a year is shown as a change), and every added, changed or removed item in the change note carries a Cost and a Timeline prompt in [brackets] for you to fill in. The prompts never contain an amount or date; the tool does not price work
- Client Answer Link v2: the phone form has 44 px tap targets and 16 px inputs, a progress count, and an optional decision section ("I approve this draft brief" / "I want changes first" / "Not ready yet" / skip, with Hindi hints, a name and a note). If you tick "Add a short summary of the draft brief" when copying the link, up to 14 short Confirmed lines travel inside the link so the client can read what they approve. A yes comes back as one clean sentence the Approval Seal accepts; "changes" and "wait" are written so the Seal refuses them; change requests reach the Reply Loop as ordinary request text. A clean approval in an applied reply is carried to step 8, and the Seal still checks it again
- Phase 3 quick fixes: tappable (a)/(b)/(c) answer pills on the phone form for vague-word questions (a tap fills the answer box with the exact reading, so the Reply Loop treats it as an offered answer; typing is still allowed); "hum log" / "हम लोग" as a client subject for responsibilities and hosting handler; "band karo" / "बंद करो" / "nikaal do" as removals
- Safe to Quote? (top of step 2): checks five traps before you give a price (plus a warning when a chat has several senders and none is marked as you): no limit on rounds of changes, nobody owns hosting and the domain, budget missing / a ceiling or range / conflicting, deadline missing or not a calendar date, and a reference or vision that is not spelled out ("like Zomato" with no link, "clear vision"). It lists the exact traps in plain words and the question that clears each one. It never suggests an amount or a time
- Change Approval Link: in step 7, type the cost and timeline you will charge (optional) and copy a link; the client opens `client.html#chg=...`, sees the added, changed and removed items with your typed cost and timeline, and taps "Approve these scope changes" or "Keep original brief". "Approve" returns `CHANGE APPROVAL: Approved.` with the agreed cost and timeline, which the Approval Seal accepts; "Keep original" returns "Not approved", which the Seal refuses. After you click "Add these to the brief" and paste the approval in step 8, sealing again writes `Replaces seal: BR-...` and a new seal number. The `chg=` parameter is validated and capped like `q=` and `b=` (12 items, 160 characters each, 60 for cost and timeline; bad data gives nothing, never an error)
- Print / Save Client PDF (step 8): a one-page client brief built from DOM nodes with `textContent` only, shown only when printing: confirmed scope with the client's own words, explicitly out of scope, open items, and the seal block (number, approval sentence, date note, and a line saying the seal shows the text did not change, not who approved it). The workbench, benchmark and AI sections are hidden in print. Use the browser's "Save as PDF"
- Demo buttons: "Hinglish example", "Hindi example" and "WhatsApp chat example" in step 1 and "Load Hinglish scope change" in step 7, with fresh synthetic text (none is a benchmark request)
- Live Evidence Heatmap: `Original wording` shades every verified span by Confirmed (green), Not wanted (red strikethrough), Unclear (amber) or Proposed by you (violet) using exact character positions, and clicking any highlighted phrase jumps to its point in step 2
- Speaker-Aware WhatsApp Thread Engine & Speaker Lock (`parseThread`): detects `[date, time] Name:` / `Name:` chat logs cleanly (preserving original character offsets for Evidence Lock), lets you flip which sender is `Client` vs `You (Seller)`, and keeps items proposed only by you `Unclear` (`Proposed by you`) unless confirmed in the client's own words. `Me:`, `You:`, `Freelancer:` and similar default to you; when one sender is literally named `Client` or `Customer`, the other named senders do too (form labels such as `Requirement:` are not treated as senders for this). If several senders remain and none is you, a warning banner and a Safe to Quote? trap stay until you mark one; until then their points are read as the client's. If every sender is marked as you, nothing from the chat is Confirmed and a warning asks you to mark the client. Timestamp headers (Android, iOS and copied `[time, date]` styles) are blanked, keeping every character position, before anything is extracted, so a message time is never read as a deadline or a number (`maskHeaders`, `tests/timestamp_speaker.test.js`). A chat is recognised from two or more timestamped lines, or from two or more named senders
- Zero-State Tamper Spotlight (`SEAL-INDEX` inside Approval Seal): embeds per-line SHA-256 tags inside the sealed body so `Check a seal` pinpoints modified, added or removed lines without needing the original copy, alongside the seal chain history (`BR-... → BR-...`) when re-sealing
- Adversarial Dispute Stress-Test Simulator (`disputeSim` in step 2): tests the reviewed brief against 6 real client disputes (extra edits, hosting fee, budget ceiling, urgent launch, self-proposed items, post-approval changes), shows `Dispute checks: X / 6 backed` (`Shielded` vs `Exposed` with exact quote jumps), and marks post-approval `Exposed` if the brief drifted from the seal
- Indian Spoken-Number & Fraction Budget Engine (`engine.js`): parses spoken Hinglish and Devanagari number words (1–20, round tens, 25, 75, `sau`) and colloquial fractions (`dedh`/`डेढ़`, `dhai`/`ढाई`, `sawa`/`सवा`, `saadhe`, `paune`) before `hazaar`/`lakh`/`crore` with exact UTF-16 offsets, keeping ceilings/ranges (`tak`, `do teen lakh`) `Unclear` and matching `sawa do lakh` to `Rs 2,25,000` in Scope Change Guard, conflicts and Invention Detector

- Hinglish/Hindi client hints (step 3, off by default): a short translation under each English question on `client.html`. The tool suggests the box when the request or a reply contains Devanagari or Romanized Hinglish, and picks Hindi script for Devanagari, otherwise Hinglish. The English question strings, the (a)/(b)/(c) answer pills, "Copy questions" and the Reply Loop are unchanged; hints travel in a separate `h=` part of the link, and with the box off the link is the same as before
- Scope Evolution Timeline (`timeline(state)`): the original request or chat, each client reply, adopted scope changes, conflict choices, your own edits, AI Second Read additions and each seal, oldest first. Each step lists the points confirmed, excluded (or flipped), conflicted, resolved, removed or reopened, with a button that highlights the client's words; each later seal lists only what differs from the one before

- Language not recognised (Round 3 polish, `unsupportedLang(state)` in `engine.js`): when a pasted request is clearly in another script (Tamil, Telugu, Kannada, Malayalam, Bengali, Gujarati, Punjabi, Odia, Arabic, Cyrillic, Chinese/Japanese/Korean, Thai, Greek, Hebrew and similar) or in Spanish, French, German, Portuguese or Italian, and the rules extracted no point from it, an amber notice at the top of step 2 says so and points to the optional AI Second Read. `analyze()` is unchanged, so nothing is invented for such text; the review shows only the generic Missing checklist. See "Why other languages are declared unsupported"
- Decluttered steps 1 and 2 (Round 3 polish): "Start here — no login or account needed." sits above step 1; "Try an example" stays beside Review request and the Hinglish, Hindi and WhatsApp demos sit under "Or load a sample:". In step 2 the Safe to Quote? list, the Dispute Stress-Test rows and the Scope Evolution Timeline are collapsed `<details>` with one-line summaries ("Wait before quoting: N trap(s)" or "Ready to quote"; "Dispute Stress-Test · Dispute checks: X / 6 backed — click to expand"; "Scope Evolution Timeline (N steps)"), so the Confirmed / Unclear / Missing points start right under them. The timeline moved from its own card to the bottom of step 2. AI Second Read is labelled "experimental, untested against live Groq API"
- Thread-Aware Speaker Lock for later messages: a WhatsApp / chat follow-up pasted in step 4 (Reply Loop) or step 7 (Scope Change Guard) is read turn by turn with the same roles as step 1 (the defaults above apply; click a name to flip). Anything only in your own lines stays `origin: 'self'`, `Unclear` in step 4, and shows as "Proposed by you in chat, not confirmed by the client" (type open) in step 7, so it never reaches the Change Note's Added / Changed list or the Change Approval Link. Plain messages and numbered replies are read as before (`threadExtract` in `engine.js`, `tests/thread_scope.test.js`)
- Link Length Check in steps 3 and 7: after Copy client link or Copy change approval link, the link's exact length is measured. Over 1,800 characters (long Hindi/Hinglish hints plus the brief summary, or many change items) a non-blocking warning with the character count appears in the status line, explaining that WhatsApp or SMS may wrap or break it and what to untick; the link is still made and copied. `shareFragment()` now collapses whitespace, drops blank questions with their hint slot, sends repeated summary lines once and omits `h=` when no hint exists. `#q=`, `#b=`, `#h=` and `#chg=` links made earlier parse the same (`linkWarning` in `engine.js`, `tests/clientlink_limit.test.js`)
- Portable Case File: **Export case file** (Step 8, beside Print / Save Client PDF) downloads `briefready-case.json` with `{ version: 1, exportedAt, state, edited, text }`: the request, claims, replies, hand edits, seal chain and timeline. The file is not encrypted and may hold client messages, and the page says so on export. It is built in the page and handed over as a Blob URL (revoked after the click), with no network request, and it never contains the Groq key from `#aikey` (if the key was pasted into the case text itself, the export is refused). **Import case file** (Step 1, beside Clear all) checks the file with the same `restorable()` test as the saved copy on this device plus a version, size and history check, then restores it and stops a running tour. A damaged, truncated, oversized or newer-version file shows a plain message in the status line and leaves the current work untouched (`app.js`, `tests/portability.test.js`)
- Zero-Server Cryptographic Dual-Signed Scope Receipts (`seal.js`, `client.js`): when the client taps "I approve this draft brief" or "Approve these scope changes" on `client.html`, the page makes a one-time **ECDSA P-256** key with the browser's native `crypto.subtle` (non-extractable, kept only in that open page, never stored or sent), signs the approval, and appends four lines: `CLIENT-TS`, `CLIENT-DIGEST` (SHA-256 of the signed text), `CLIENT-SIG: v1.<public key>.<signature>` and `KEY-FP` (a short key id). The signature covers the summary or change lines the client saw on screen, the decision, the typed name, the agreed cost and timeline, and the time. Sealing it writes those lines into the seal (`CLIENT-SIGNED SUMMARY`), and `Check seal` verifies the signature: a valid one shows `✓ Cryptographically Client-Signed (ECDSA P-256)` (`trustLevel: 'dual-signed-ecdsa'`), a plain-text approval shows `○ Checksum Only (plain-text approval)` (`'checksum-only'`, byte-for-byte the same seal as before), and an edited summary, cost, timeline, name or time fails with `forged-client-sig`: "Client ECDSA signature does not match this brief", **even if the editor recomputes the text's SHA-256 and the seal number**, because the signature cannot be recomputed without the client's private key. Dispute #6 shows `Dual-Signed (ECDSA P-256)` or `Checksum only` and is `Exposed` if a signature fails. The Reply Loop and the Approval Seal's wording checks skip the signature lines. API: `signClientApproval`, `verifyClientSignature` (async, native `crypto.subtle`), `S.verify()` (still synchronous: it checks the signature with a small BigInt P-256 verifier, which is cross-checked against `crypto.subtle` in the tests). Still zero dependencies, no build step, and `client.html` keeps `connect-src 'none'`
- 60-second Guided Tour (`#tourbtn` in the header): 6 interactive steps replayed live on the WhatsApp demo (Live Evidence Heatmap + Speaker Lock, expanding Safe to Quote? + Dispute Stress-Test, Reply Loop budget conflict, resolving conflict + Approval Seal + Dispute flip to Shielded, Tamper Spotlight on altered text plus a live check that re-sealing an edited, client-signed approval with a fresh SHA-256 still fails its ECDSA signature, and Scope Change Guard + one-page Print PDF). Reads live DOM results with `textContent` only, never overwrites `localStorage` (`demoSession`), asks before replacing active work, and can be exited or restarted at any step

- Long input and repeated messages: `#request`, `#reply` and `#later` accept any length, read the first 5,000 characters and say how many were trimmed (a trimmed reply or later message stays in its box). Applying the same reply or change twice in a row adds nothing the second time, unless new questions were copied in between (`tests/hardening.test.js`)

## Technology
Plain HTML, CSS and JavaScript. `engine.js` holds the rules (sentence splitter with character positions, pattern lists, gap checklist, Evidence Lock, Reply Loop). `seal.js` handles Approval Seal hashing and checking in pure JS. `app.js` is the interface; `client.html` and `client.js` are the client's answer form. Tests use Node's built-in test runner. `ai.js` (Round 3) holds the optional AI Second Read and the gate that checks everything the AI suggests. `bench.js` (Round 3) holds the 50 labelled cases, the scorer and the report text for both Node and the browser; `tests/benchmark.js` is the command-line runner, `tests/overlap.js` checks that no benchmark request copies a unit-test input, and `tests/bench.test.js` tests all of it. No external libraries or datasets run in the product. The rules (everything except `ai.js`) use no AI model. The Round 2 version on `main` has no AI code at all.

## Privacy and security
Text is processed in the browser by rules, and nothing is sent anywhere by default. User text and AI replies are inserted as text, never as HTML. Input is capped at 5,000 characters.

**AI Second Read (Round 3, optional, off by default).** Nothing is sent unless you open the AI Second Read panel, paste your own Groq API key, tick the consent box and click Run. Then the original request text and your key go from your browser straight to `https://api.groq.com` (there is no BriefReady server). The key stays only in the password box in that tab's memory: it is not saved to the device, a file, a link or the "Save on this device" copy, and it is gone when the page is closed or reloaded. Do not use it with a request you may not share with a third party.

The Content Security Policy of `index.html` is `connect-src https://api.groq.com` and nothing else, so scripts on that page can contact only that one outside origin. `client.html` (the client's answer form) keeps `connect-src 'none'` and loads none of the AI code. It does load `seal.js` so the approval can be signed in the browser; that file has no network, storage or `innerHTML` code (a test checks this), and the one-time signing key stays in the open page's memory and is never saved or sent.

The AI can only suggest. The rules find each suggested quote in the client's text themselves (the AI never supplies positions), and a suggestion is blocked if the quote is not an exact copy on word edges, contains a number that is not in the quote, contradicts the client's own yes/no, looks like an instruction or secret, or is flagged by the Invention Detector. Blocked suggestions are listed under "AI Guesses Blocked by Invention Detector" and never enter the brief. In a chat where a sender is you, a suggestion quoted from your own message stays `Unclear` as your proposal, and words found only in a message header are blocked (`tests/lock_display.test.js`). Suggestions that pass are marked "AI-suggested" and are Confirmed only when the quote is verified and nothing is vague, hedged or reworded; otherwise they stay Unclear.

## Changes from the Round 1 plan
The technology matches the plan: HTML, CSS and JavaScript with a rules engine in the browser.

| Round 1 plan | Round 2 status |
| --- | --- |
| Improvement 1: answer-merge loop | Built. Numbered replies update items with a new quote; conflicting answers are held for the user |
| Improvement 2: vagueness lexicon with plain-language reasons | Built for the vague words reported in our evidence and others; each flag shows a reason |
| Improvement 3: measured accuracy on hand-labelled requests | Round 3: measured on 50 labelled requests (see "Measured benchmark"). The set is small and was labelled by one author, so it is not a general accuracy claim |
| Decision map including revisions, hosting and domain | Built |
| Platforms extracted with quotes | Built for a short list of platforms |
| Freelancer interviews and observation | Not yet recorded |
| Not in the plan | Added Invention Detector, which checks briefs written elsewhere |
| Not in the plan | Added possible readings for vague words; none enters the brief until the client answers |

## Known limitations
- Client ECDSA signatures (Dual-Signed Scope Receipts) prove less than they may sound like. The key is made in the client's browser for that open page (a reload makes a new key), so a valid signature shows that **one browser key signed exactly this text and that the text was not edited afterwards**; it does not prove who the person is. It is not government PKI, not Aadhaar or any identity check, and the "Name:" is only what was typed. A different phone, a cleared page or another link session gives a different key, and the app has no list of trusted keys. Anyone who has the client's open page could sign. The signature covers the summary or change lines the client saw, the decision, name, agreed cost, agreed timeline and time, **not** the longer brief text under it (the seal number the client was sent still protects that), and the signed time comes from the client's device clock. Someone can also strip the signature lines and re-seal the text: it then reads as `Checksum Only`, so keep the seal number you sent the client (or use `verify(text, id, { requireClientSig: true })`). Signing needs `crypto.subtle` (https, `localhost` or `file://` in current browsers); where it is missing the approval goes out as plain text. A signed reply can be sealed only on the device whose link produced it, because the app checks the reply against its own copy of the lines each client link showed, which lives in the review (`sharedLines`: the saved copy on this device or an exported case file); a reply that matches none is not sealed
- On 15 new requests written after the rules were frozen, recall was 58.0%: features outside the word lists are the main miss, and one "three or four pages" point was wrongly marked Confirmed ([details](docs/HELD_OUT_EVAL.md))
- WhatsApp import: system lines are removed only in their English wording; a `.zip` export must be unzipped first; older messages beyond 5,000 characters are not reviewed; and a chat that uses your own name is not locked until you mark that name as You
- Invention Detector compares recognised items, numbers and words; reworded points can be flagged or marked for manual reading, and it is not proof a line is right
- Reference detection is pattern-based: a domain or phrase can be misread as a reference, and file names such as logo.ai may be mistaken for domains
- Tuned for website requests. English, Romanized Hinglish and Devanagari Hindi are supported by fixed word lists, so other words and number words such as Hindi "बीस" are not read as budgets
- Brief text and questions are written in English. The optional client hints are fixed translations of the tool's own question templates, written with AI help and not checked by a professional translator or a native-speaker panel. A question that matches no template gets no hint. The rest of the client form, the answer pills and "Copy questions" stay English, and the client's quoted words stay as they typed them
- Hindi hints make the client link much longer (each Devanagari character takes 9 characters in a link), so with "all questions" on it can run to many thousands of characters; some apps may shorten or break very long links
- The timeline records steps as they happen. A review saved by an earlier version shows "Earlier steps" with no detail, and flipping a chat speaker's role restarts the review and its timeline. A client reversal appears as Conflicted until you choose which statement stands. A seal step is built from the review points, so if you edited the brief text by hand the sealed text can differ (the step says so)
- A pronoun denial such as "Blog chahiye. Nahi nahi, iski zaroorat nahi" only reaches back to an item in the same or the previous sentence
- Only listed words and patterns are recognised; check "Sentences not used"
- "Language not recognised" is a conservative guess from letters and short word lists, not a language identifier. It stays silent when the rules extracted any point (a French request containing "blog" or "site web" is partly read, so no notice), for other Latin-script languages (Turkish, Indonesian, Dutch and others), for very short text, and for text that mixes a supported language with an unsupported one. For a flagged request the Missing checklist below the notice is generic, not drawn from the client's words
- A saved copy that fails the shape check is cleared, not repaired or migrated, so a review saved by a much older version may be lost; the page says so when it happens
- A matching quote proves the words exist, not that they were understood correctly
- Reply answers rely on the client keeping the question numbers
- Free-text answers are quoted as given and should be read by the user
- The unit tests were written alongside the rules, so they prove behaviour, not accuracy. The only accuracy numbers are the benchmark's, and they come from 50 requests labelled by one author (the AI assistant, see below), not from real client messages or several independent labellers
- Approval Seal is an unkeyed checksum: anyone with the text can edit and re-seal it, so the seal number must be kept separately by the other party; it does not prove who sent the approval or when
- AI Second Read: the automated tests use a mocked `fetch`. The team reports one live run with a real Groq key on 13 December (`openai/gpt-oss-120b`), so treat it as experimental. It is a reasoning model and the request still caps the reply at `max_tokens: 2000`, so a long request could be cut off; the page would then report an error and use nothing
- Chat timestamp headers are removed from quoted explanations and "Sentences not used", but the original wording is shown as pasted. A chat is not detected from a single forwarded line. A chat header needs a year: one without it can be read as a deadline. A typed line that looks exactly like a header ("12 Dec 2026, 5:00 pm - Launch: ...") is treated as one, so its date is not read
- If you change a "(not decided)" point to Confirmed by hand, the print view shows the client's hedged words under "Client wrote"
- A sentence that says the client has nothing yet ("abhi tak website nahi hai", "no website yet") adds no point, even if it goes on to ask for it in other words ("add karna hai"); check "Sentences not used"
- "A website with no login and a blog" marks both login and blog "Not wanted", and the unusual order "blog hai nahi chahiye" is read as wanting a blog
- "We don't have a blog" (without "currently" or "yet") and "website nahi hai" (without a word such as "abhi" or "koi") are still read as "Not wanted"
- A change approval pasted into step 4 reads "Agreed cost" as a second budget. Paste it into step 8 instead
- An approval whose cost or timeline says "not", "after", "until" or "if" can be refused by the Seal. Use wording such as "5 days" and try again
- Dates are not checked against the calendar ("31 February" is accepted), and any full date in the request can be read as the deadline, including a meeting date
- Flipping a chat speaker after sealing restarts the review and drops the seal chain held on the page; export the case file first
- AI Second Read checks the first request only, not later replies. The gate keeps wrong suggestions out of the brief, but it cannot make the AI find everything
- Approval Seal reads hold and withdrawal wording from a fixed word list, so an unusual way of withdrawing approval can be missed; read the client's message yourself before sealing

- Phase 2 gains were measured on the same 50 cases in which the gaps were found, so they are in-sample: a fresh set of requests would very likely score lower than the "after" numbers. The new patterns are general word lists and rules, not one-off strings for single benchmark sentences, but only a new, independently labelled set could show that
- Hosting statements are read from fixed phrases. A bare "hosting" is recorded as stated, without who pays; "who pays for hosting?" questions are Unclear only because of the question mark
- The change note's Cost and Timeline lines are prompts in English; the client's own words stay in their language inside the quote. The note does not estimate price or time
- Scope Change Guard v2 compares dates, budgets, page counts and revision counts as facts, but other single-valued points (approver, hosting wording) are still compared as text, so a reworded but identical statement can show as "changed"
- Budget ceilings ("40k tak", "up to Rs 1.5 lakh") are still kept Unclear (7 status differences, all on the cautious side), and "dekhenge" in a sentence that already hedges an item is still flagged as vague wording (2 false positives)
- The phone form's decision section cannot prove who clicked it; it produces text, and the Seal's own limits apply

- Safe to Quote? checks five traps only and is a checklist, not a price. "Like <Name>" is found by a capital-letter pattern (and "<Name> jaisa", "<नाम> जैसा"), so a reference written in lower case or in another way is missed, and any link in the brief switches the reference trap off (the question list still asks what to copy)
- Conflict detection compares revision counts semantically (`countOf`), so differing revision counts flag one conflict to resolve before printing; other single-valued wording differences (such as approver phrasing) still compare as text
- The change approval link carries the typed items, cost and timeline inside the link text (no server), so anyone holding the link can read them. A tap proves nothing about who tapped; the Seal's own limits apply. The client's reply returns only when they send it themselves
- "Add these to the brief" must be clicked before sealing a change, or the chained seal will not contain it
- The print view is as long as the brief: the demo briefs fit one A4 page, a long brief runs to more pages. The save-as-PDF step is the browser's print dialog
- "hum log" as hosting handler needs a hosting or domain phrase the engine already knows; a bare "domain hum log denge" is not read

## Round 2 -> Round 3 improvements
Round 2 (the Round 1 plan, built: Reply Loop, vagueness flags, Invention Detector, Client Answer Link v1, Scope Change Guard v1, Approval Seal) is the base. Round 3 adds the following; every row names where to find it in this repository.

| Round 2 | Round 3 | Where |
| --- | --- | --- |
| **Client Answer Link v1:** questions in a link, plain answer boxes | **Client Answer Link v2:** 44 px tap targets, 16 px inputs, progress count, tappable (a)/(b)/(c) answer pills for vague words, optional "I approve / I want changes / Not ready" decision that the Seal accepts or refuses, optional short brief summary inside the link, and a **Change Approval Link** (`client.html#chg=`) that carries the added, changed and removed items with the cost and timeline you typed | `client.html`, `client.js`, `engine.js` (`shareFragment`, `changeFragment`) |
| English only; "Hindi" and "Hinglish" words were not understood | **Hindi, Romanized Hinglish and Devanagari requests**, rules only: deliverables, features, vague wording, negation after the item ("blog nahi chahiye"), hedging, hosting and domain, revisions, approvers, dates and **spoken Indian budgets** ("20k tak", "1.5 lakh", "sawa do lakh", "डेढ़ लाख"). Quotes and positions come from the client's own characters, so the Evidence Lock works in every script. Optional Hinglish/Hindi hints under each question in the client link | `engine.js` (`ure`, `fold`, spoken-number parser), `tests/hinglish.test.js`, `bench.js` |
| Other languages: silently produced an empty review | **Declared unsupported instead of guessed:** a visible "Language not recognised" notice (see below) | `engine.js` (`unsupportedLang`), `index.html`, `app.js` |
| **Scope Change Guard v1:** added / changed / removed, as text | **Scope Change Guard v2:** English, Hinglish and Hindi follow-ups share keys; values are compared as facts ("Do baar changes free" = "Two rounds of revisions", "पाँच पेज" = "5 pages"); every changed item carries a Cost and a Timeline prompt (never an amount) | `engine.js` (`compare`, `changeNote`), `tests/phase2.test.js` |
| No accuracy number | **50-case benchmark** (Phase 1) and the Phase 2 fixes it exposed: 83.6% to 90.1% F1, 0 overconfident, Evidence Lock 151 of 151 (see "Measured benchmark") | `bench.js`, `tests/benchmark.js` |
| No AI | **AI Second Read:** opt-in, your own Groq key, gated by the Evidence Lock and Invention Detector. Mocked-`fetch` tests only; never run against the live API | `ai.js`, `tests/ai.test.js` |
| | **Phase 3:** Safe to Quote? (five traps), Change Approval Link, one-page Print / Save Client PDF, Hinglish and Hindi demos | `engine.js` (`quoteRisk`), `app.js` (`buildPrint`) |
| | **Phase 4:** Live Evidence Heatmap, WhatsApp Speaker Lock, Seal Tamper Spotlight and seal chain | `engine.js` (`parseThread`, `sourceSpans`), `seal.js` |
| | **Phase 5:** Adversarial Dispute Stress-Test (6 disputes), Indian spoken-number and fraction budgets, Hinglish/Hindi client hints and the Scope Evolution Timeline | `engine.js` (`disputeSim`, `timeline`, `hintLang`) |
| | **Round 3 polish (`774399a`):** saved-copy crash fix, "Language not recognised" notice, decluttered steps 1 and 2, this README | `app.js`, `engine.js`, `index.html`, `styles.css`, `tests/round3_polish.test.js` |
| | **60-second Guided Tour (`e3ea399`):** 6-step live interactive tour replaying the WhatsApp demo through heatmap, Safe to Quote?, Dispute Stress-Test, conflict resolution, Approval Seal, Tamper Spotlight and Scope Change Guard + PDF | `index.html`, `styles.css`, `app.js`, `tests/tour.test.js` |
| | **Dual-Signed Scope Receipts (on top of `230e471`):** client-side ECDSA P-256 approval signatures, trust badge in Step 8, Dispute #6 trust level, tour step 5 re-seal check | `seal.js`, `client.js`, `client.html`, `app.js`, `engine.js` (`disputeSim`, `changeLines`), `tests/crypto_receipt.test.js` |
| | **Phase 3 Final Upgrades (Marathi & Tamil, Phase 2 split, Ablation, CI):** Marathi & Tamil rules + `#exmr`/`#exta` demos, Launch vs. `Phase 2 / Later` separation across brief/checklist/PDF/digest, in-page Evidence Gate Ablation table, page-range (`or`/`या`/`ते`) & `between`/`lagbhag` budget guards, GitHub Actions CI (`ci.yml`), `tests/heldout_round3b.js`, and 155 new tests | `engine.js`, `app.js`, `index.html`, `styles.css`, `bench.js`, `.github/workflows/ci.yml`, `package.json`, `tests/phase3_upgrades.test.js`, `tests/heldout_round3b.js` |
| | **Hardening & portability (`b215985`, `1483b06`, `d76840d`):** thread-aware Speaker Lock in Reply Loop & Scope Change Guard, >1,800-char WhatsApp link-length guard & compact fragment encoding, and offline Portable Case Export/Import (`briefready-case.json`) | `engine.js`, `app.js`, `index.html`, `tests/thread_scope.test.js`, `tests/clientlink_limit.test.js`, `tests/portability.test.js` |
| | **Reliability and honesty fixes:** visible warning past 5,000 characters, current Groq model name, safer defaults and a warning for unfamiliar chat senders, no duplicate from a repeated reply or change, plainer dispute-check wording, 44 px tour buttons | `engine.js`, `app.js`, `ai.js`, `index.html`, `styles.css`, `tests/hardening.test.js` |

### Why other languages are declared unsupported instead of guessed
BriefReady's promise is "no quote, no claim": every Confirmed point must be an exact quote from the client's words, found by rules the team can read and test. Rules now cover English, Romanized Hinglish, Devanagari Hindi, Devanagari Marathi and Tamil; for Telugu, Kannada, Malayalam, Bengali, Arabic, Chinese, Spanish and so on the team has no word lists or test suites, so any point the tool produced would be a guess it could not measure. Translating first would be worse: the quote would then be the translation's words, not the client's, and the Evidence Lock would be checking text the client never wrote. So the tool says "Language not recognised" and leaves the review empty of invented points. The optional AI Second Read is offered as the way to try, but it is experimental and has not been run against the live Groq API; its suggestions still pass through the same quote gate.

The detector is deliberately cautious, because a false alarm on a supported request is worse than a missed notice: it fires only when no point was extracted from the request, and then either another script holds most of the letters, or the text is Latin-script with no English or Hinglish function word, no Devanagari and at least two common words of Spanish, French, German, Portuguese or Italian. "Hello", a made-up word, and Hinglish or Hindi with nothing to extract are not flagged.

## Git timeline
Taken from `git log` on `claude-phase3` (`git rev-list --count HEAD` gives 52 commits: 26 under the author name "Sanjeev", 26 under "Claude" or "claude"). Author names and clock times are exactly as recorded; the clocks mix +0530 and +0000. No history was rewritten or backdated in this round. The bundle used for this round holds only this branch, so `main` was not inspected here.

| Date (as recorded) | Commits | What happened |
| --- | --- | --- |
| 2026-12-05 | `2eb19e6` to `767b589`, `ddf8025`, `0bbfd52` | Round 2 submission, then reference-link and vision detection, first-screen hint, client responsibilities. An "accuracy evaluation tooling" commit and a line-ending commit were added and then reverted (`520f377`, `0641141`) |
| 2026-12-06 | `efb7da8`, `2be37df`, `4ee1dfa` | Reply Loop rules, 91 to 93 tests, final Round 2 PDF |
| 2026-12-07 | `3f293f5` to `c51974f` | Client Answer Link, Scope Change Guard, budget fixes, Approval Seal, Round 2 PDF at 159 tests |
| 2026-12-09 | `f095d22`, `7a6d498`, `49b758f` | Round 3 Phase 1: Hindi, Hinglish and Devanagari engine; opt-in AI Second Read |
| 2026-12-10 | `79e8706`, `3a43ced`, `f20149b`, `41222d8`, `516f68e` | 50-case benchmark; Phase 2 fixes, Scope Change Guard v2, Client Answer Link v2; Phase 3; Phase 4 |
| 2026-12-11 | `ac34e3c` to `5b47fea` | Phase 5: Dispute Stress-Test, spoken-number budgets, hints and Timeline, integration test, README and one wording fix |
| 2026-12-12 | `774399a`, `e3ea399`, `b215985`, `1483b06`, `d76840d`, `fbaa9f2` and the branch head after them | Round 3 polish, 60-second Guided Tour, Thread-Aware Speaker Lock on follow-ups, Link Length Guard, and Portable Case Export/Import; then the reliability and honesty fixes above, and fixes for chat timestamps being read as dates, AI suggestions ignoring Speaker Lock and headers showing in quoted lines |
| 2026-12-13 | branch head | Code-freeze fixes: month-name chat headers, sender labels in the hosting check, "nothing yet" versus "not wanted", Hinglish and English budget ceilings, "bhej dunga" as a client responsibility |
| 2026-12-13 | branch head | Curly apostrophes, "do not forget" wording, manually confirmed self-proposals, "for 10k", "sharing photos", "look good" |
| 2026-12-13 | branch head | Reply Loop fixes found by testers (ignored lines, own-choice loops, non-answers), then step 4 answers without typed numbers: quick-answer drawer and checked pairing of bare lines |
| 2026-12-13 | branch head | Equal page counts in digits and words no longer conflict; one plain-words sentence in step 8 |
| 2026-12-13 | `2c46a4d` | Offline WhatsApp .txt import with system-line cleanup |
| 2026-12-14 | `c1db200` and the commit before it | 15 post-freeze requests with labels; phone fix for long links widening the page, 44 px controls; screenshots and this README |

The log cannot show who typed what. As the "AI assistance" section says, the code, tests and documentation were produced with help from Claude; the team reviews, tests and explains them. Commits under "Sanjeev" include merges, test renames and feature work, and are not claimed to be hand-written.

## Measured benchmark (Round 3, rules engine only)
Run with `node tests/benchmark.js` (or the page button). 50 requests (20 English, 16 Romanized Hinglish, 14 Devanagari Hindi) with 274 hand-written gold items. The cases cover vagueness, negation and hedging, budgets, dates, references and visions, conflicting statements, platforms, responsibilities, and many items that are not in the tool's fixed word lists. Nothing here uses the AI Second Read. `bench.js` (all 50 inputs and every gold label) was not edited in Phase 2.

Phase 3 kept the Phase 2 benchmark at 226 of 229 / 226 of 274; adding Indian spoken-number parsing raised the benchmark to 227 of 230 / 227 of 274 (90.1% F1, 0 overconfident, 151 of 151 Evidence Lock).

**Before Phase 2 vs current build** (before = commit `79e8706`, current = the code on this branch; both printed by the same unchanged benchmark):

| | Gold | Found | Missed | False positives | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **All 50, before** | 274 | 206 | 68 | 13 | 94.1% | 75.2% | 83.6% |
| **All 50, current** | 274 | 254 | 20 | 3 | **98.8%** | **92.7%** | **95.7%** |
| English (20), before / current | 122 | 88 / 106 | 34 / 16 | 3 / 1 | 96.7% / 99.1% | 72.1% / 86.9% | 82.6% / 92.6% |
| Romanized Hinglish (16), before / current | 84 | 67 / 81 | 17 / 3 | 5 / 1 | 93.1% / 98.8% | 79.8% / 96.4% | 85.9% / 97.6% |
| Devanagari Hindi (14), before / current | 68 | 51 / 67 | 17 / 1 | 5 / 1 | 91.1% / 98.5% | 75.0% / 98.5% | 82.3% / 98.5% |

| Kind | Gold | Found before / current | Recall before / current | False positives before / current |
| --- | --- | --- | --- | --- |
| Hosting | 5 | 0 / 5 | 0.0% / 100.0% | 0 / 0 |
| Responsibility | 10 | 7 / 10 | 70.0% / 100.0% | 2 / 0 |
| Approval | 3 | 1 / 3 | 33.3% / 100.0% | 0 / 0 |
| Revisions | 3 | 1 / 3 | 33.3% / 100.0% | 0 / 0 |
| Vague | 35 | 25 / 32 | 71.4% / 91.4% | 4 / 2 |
| Budget | 25 | 22 / 24 | 88.0% / 96.0% | 1 / 0 |
| Scope (deliverables and features) | 136 | 104 / 104 | 76.5% / 76.5% | 5 / 0 |
| Pages, Platform, Date, Reference | 57 | 46 / 46 | unchanged | 1 / 1 |

- **Evidence Lock:** before 146 of 146, current 151 of 151 tool-made Confirmed claims pass `verify` (100%); invented Confirmed claims: 0 in both. This shows the quotes exist at the stated positions, not that every item is right.
- **Status of the items a human also found:** before 198 of 206 (96.1%), current 220 of 227 (96.9%) have the same status as the human label. Confirmed where the human label is unclear or conflict (overconfident): 0 before, 0 current. Wrong polarity: 1 before ("mobile app" in EN14), 0 current. The remaining 7 are Unclear where the human label is confirmed or excluded, five of them budget ceilings ("40k tak", "up to Rs 1.5 lakh"), which the tool keeps open and the labeller treats as stated caps.
- **A regression caught on the way:** the first version of the "10k-15k" fix returned it as a Confirmed budget (1 overconfident item). The range check was widened until the benchmark showed 0 again; this is why the final number says 0.
- **Remaining false positives (3):** "services page" counted on top of "Five pages" (EN12), and "dekhenge" / "देखेंगे" flagged as vague wording in a sentence where the deferred feature is already marked not decided (HG09, HI09). Fixed since the baseline: a supplied "logo" read as a deliverable (3 cases), "signup" in "newsletter signup" read as a login (2), "20 हज़ार" followers read as a budget, and "domain aap dekh", "dekh lena", "डोमेन आप देख" and "देख लेना" in hosting sentences (4).
- **Weakest kinds now:** Platform (8 of 12; Devanagari platform names and "iPhone" are missed), Reference (4 of 7), Scope (104 of 136; features outside the fixed lists such as "countdown timer", "class timetable", "certificate download", and words such as "microsite", "e-learning platform", a bare "app" or "store"). Budget statements such as "thinking 25k but can stretch to 35k" are still missed. The full list of 47 misses, 3 false positives and 7 status differences is printed by the benchmark.
- **Rules for labelling:** written at the top of `bench.js` before the engine was first run. A human extracts every concrete point even when the tool has no pattern for it. No label was changed after seeing results (`LABEL_FIXES` is empty).
- **Overlap with unit tests:** 0 benchmark requests duplicate a unit-test input (`tests/overlap.js` compares every quoted string in `tests/*.test.js`), also with the 97 tests added in Phase 2 and the 60 added in Phase 3 (the check caught three of my first Phase 2 inputs and three of my Phase 3 inputs, and a demo sentence copied from HG10, all reworded). The earlier Round 3 rewording of HG01 and HG14, with gold labels unchanged, is recorded in `bench.js`. One existing unit test used "Free hosting forever" as an example of a line the engine does not recognise; hosting is now recognised (the Invention Detector flags it as invented), so that test now uses an unrelated line and a new test covers the hosting verdict.
- **Limits of these numbers:** the labels were written by the AI assistant that also helped write the engine, not by independent people, so a second labeller would very likely disagree on some items (budget ceilings, deferred wording such as "dekhenge"). The requests are made up in the style of client messages, not collected from real clients. 50 requests is too few to give confidence intervals. The Phase 2 fixes were chosen because this benchmark exposed the gaps, so the "after" numbers are in-sample (see Known limitations). They apply to this set only; they are not a general accuracy figure and they say nothing about the optional AI Second Read.

**About the line the benchmark prints last.** `bench.js` ends its report with "The engine rules were not changed to fit these cases". That was true of the first, baseline run (`79e8706`). It does not describe the current figures: Phase 2 changed engine rules after this benchmark exposed the gaps, so the current numbers are in-sample, as stated above. The sentence is left in place only because `bench.js` has been kept unchanged since the baseline; where the two differ, this note is the accurate one.

## AI assistance
The code, tests and documentation were produced with help from Claude (Anthropic). The team is responsible for reviewing, testing and explaining them.
