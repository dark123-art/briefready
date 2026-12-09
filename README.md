# BriefReady: no quote, no claim

Team Duo (Sanjeev, leader; Dominic). CodeAstra India 2026, Round 2.

Live site: https://dark123-art.github.io/briefready/
Repository: https://github.com/dark123-art/briefready

Paste a client's project request. BriefReady returns a draft brief that separates Confirmed, Unclear and Missing points, quotes the original wording, builds a deliverables checklist and writes numbered questions for the client. Everything can be edited and copied.

## Run it
Open `index.html` in a browser. No install, build step, account or API key.

Tests (Node 18 or later, 292 tests): `node --test tests/*.test.js`

Benchmark (50 hand-labelled requests): `node tests/benchmark.js`, or open `index.html` and click "Run benchmark" at the bottom of the page. Both call the same file, `bench.js`, so they print identical numbers.

## Completed features
- One pasted request, shown beside the review
- Extraction of deliverables, features, pages, dates, budget, responsibilities, approver and definition of done
- Confirmed / Unclear / Missing labels; confirmed words stay highlighted in the original
- Evidence Lock: a tool-made Confirmed point must match the exact source characters; click a quote to highlight it
- List of sentences that no point uses
- Vague-word flags with a plain-language reason and possible readings; none is assumed
- Reference links/domains confirmed with a follow-up question on what to copy; unlinked reference phrases ("similar to ...") and unstated-vision phrases ("clear vision") stay Unclear
- Platforms (such as Framer or WordPress) extracted; revisions, hosting and domain asked when missing
- Negation ("we don't need a blog") and hedging ("maybe later") handling
- Editable points, brief, checklist and questions; copy buttons
- Reply Loop: numbered client replies update points and cite the reply; contradictions are shown for the user to resolve
- Client Answer Link: copy a link that opens the questions as a simple phone form (`client.html`); the questions travel inside the link and nothing is stored. The client sends their answers back as a numbered message (copy, WhatsApp or email), and you paste it into Apply reply
- Scope Change Guard: paste a later client message; each point is marked added, changed, removed from scope, not settled or already in the brief, with the client's quote, and a change note is drafted for approval. Nothing changes until you add it to the brief
- Approval Seal: freeze an approved brief with the client's approval quote, any still-open items, a date and a SHA-256 seal number so any later character change fails verification (does not prove who approved)
- Invention Detector: paste any brief (chatbot or human) and see lines that add to, contradict or are not settled by the client's words
- Optional save on this device (off by default), clear all, mobile layout
- Benchmark runner (Round 3): 50 hand-labelled requests scored for precision, recall, F1, status errors and Evidence Lock, in Node or with one button in the page; see "Measured benchmark" below
- Hindi, Romanized Hinglish and Devanagari requests (Round 3, rules engine only): deliverables, features, vague wording with plain-language reasons, negation after the item ("blog nahi chahiye", "mat daalo", "hata do", "bina ... ke"), hedging ("shayad", "soch rahe hain", "dekhna padega"), budgets ("20k tak", "15-20 hazaar", "1.5 lakh") and dates ("agle hafte", "Diwali se pehle", "kal tak"). Quotes and character positions come from the client's own characters in every script, so the Evidence Lock works the same way. Approval Seal accepts Hindi/Hinglish approvals ("theek hai shuru karo", "approved hai") and refuses holds ("ruko", "abhi nahi", "baad mein", "cancel")

## Technology
Plain HTML, CSS and JavaScript. `engine.js` holds the rules (sentence splitter with character positions, pattern lists, gap checklist, Evidence Lock, Reply Loop). `seal.js` handles Approval Seal hashing and checking in pure JS. `app.js` is the interface; `client.html` and `client.js` are the client's answer form. Tests use Node's built-in test runner. `ai.js` (Round 3) holds the optional AI Second Read and the gate that checks everything the AI suggests. `bench.js` (Round 3) holds the 50 labelled cases, the scorer and the report text for both Node and the browser; `tests/benchmark.js` is the command-line runner, `tests/overlap.js` checks that no benchmark request copies a unit-test input, and `tests/bench.test.js` tests all of it. No external libraries or datasets run in the product. The rules (everything except `ai.js`) use no AI model. The Round 2 version on `main` has no AI code at all.

## Privacy and security
Text is processed in the browser by rules, and nothing is sent anywhere by default. User text and AI replies are inserted as text, never as HTML. Input is capped at 5,000 characters.

**AI Second Read (Round 3, optional, off by default).** Nothing is sent unless you open the AI Second Read panel, paste your own Groq API key, tick the consent box and click Run. Then the original request text and your key go from your browser straight to `https://api.groq.com` (there is no BriefReady server). The key stays only in the password box in that tab's memory: it is not saved to the device, a file, a link or the "Save on this device" copy, and it is gone when the page is closed or reloaded. Do not use it with a request you may not share with a third party.

The Content Security Policy of `index.html` is `connect-src https://api.groq.com` and nothing else, so scripts on that page can contact only that one outside origin. `client.html` (the client's answer form) keeps `connect-src 'none'` and loads none of the AI code.

The AI can only suggest. The rules find each suggested quote in the client's text themselves (the AI never supplies positions), and a suggestion is blocked if the quote is not an exact copy on word edges, contains a number that is not in the quote, contradicts the client's own yes/no, looks like an instruction or secret, or is flagged by the Invention Detector. Blocked suggestions are listed under "AI Guesses Blocked by Invention Detector" and never enter the brief. Suggestions that pass are marked "AI-suggested" and are Confirmed only when the quote is verified and nothing is vague, hedged or reworded; otherwise they stay Unclear.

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
- Invention Detector compares recognised items, numbers and words; reworded points can be flagged or marked for manual reading, and it is not proof a line is right
- Reference detection is pattern-based: a domain or phrase can be misread as a reference, and file names such as logo.ai may be mistaken for domains
- Tuned for website requests. English, Romanized Hinglish and Devanagari Hindi are supported by fixed word lists, so other words and number words such as Hindi "बीस" are not read as budgets
- Questions and brief text are always written in English, even when the client wrote in Hindi or Hinglish
- A pronoun denial such as "Blog chahiye. Nahi nahi, iski zaroorat nahi" only reaches back to an item in the same or the previous sentence
- Only listed words and patterns are recognised; check "Sentences not used"
- A matching quote proves the words exist, not that they were understood correctly
- Reply answers rely on the client keeping the question numbers
- Free-text answers are quoted as given and should be read by the user
- The unit tests were written alongside the rules, so they prove behaviour, not accuracy. The only accuracy numbers are the benchmark's, and they come from 50 requests labelled by one author (the AI assistant, see below), not from real client messages or several independent labellers
- Approval Seal is an unkeyed checksum: anyone with the text can edit and re-seal it, so the seal number must be kept separately by the other party; it does not prove who sent the approval or when
- AI Second Read has been tested only with a mocked `fetch` (offline unit tests). It has not been run against the live Groq API, so the model name (`llama-3.3-70b-versatile`) and Groq's browser (CORS) access must be checked once with a real key before relying on it
- AI Second Read checks the first request only, not later replies. The gate keeps wrong suggestions out of the brief, but it cannot make the AI find everything
- Approval Seal reads hold and withdrawal wording from a fixed word list, so an unusual way of withdrawing approval can be missed; read the client's message yourself before sealing

## Round 3: three major improvements
1. **Client Answer Link:** a link that opens the questions as a simple phone form; answers return as a reply the tool can cite.
2. **Hindi and Hinglish requests:** detect features, vague terms, negation and dates in mixed-language messages, keeping exact quotes.
3. **Scope Change Guard:** compare a later message with the agreed brief, mark added, removed and changed items, and draft a change note for approval.

## Measured benchmark (Round 3, rules engine only)
Run with `node tests/benchmark.js` (or the page button). 50 requests (20 English, 16 Romanized Hinglish, 14 Devanagari Hindi) with 274 hand-written gold items. The cases cover vagueness, negation and hedging, budgets, dates, references and visions, conflicting statements, platforms, responsibilities, and many items that are not in the tool's fixed word lists. Nothing here uses the AI Second Read.

| | Gold | Found | Missed | False positives | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **All 50 cases** | 274 | 206 | 68 | 13 | **94.1%** | **75.2%** | **83.6%** |
| English (20) | 122 | 88 | 34 | 3 | 96.7% | 72.1% | 82.6% |
| Romanized Hinglish (16) | 84 | 67 | 17 | 5 | 93.1% | 79.8% | 85.9% |
| Devanagari Hindi (14) | 68 | 51 | 17 | 5 | 91.1% | 75.0% | 82.3% |

- **Evidence Lock:** 146 of 146 tool-made Confirmed claims pass `verify` (100%); invented Confirmed claims: 0. This shows the quotes exist at the stated positions, not that every item is right.
- **Status of the 206 items a human also found:** 198 (96.1%) have the same status as the human label. 0 were Confirmed where the human label is unclear or conflict. 1 had the wrong polarity ("We are not asking for SEO, hosting, or a mobile app at this stage": "mobile app" was read as wanted). 7 were Unclear where the human label is confirmed or excluded; five of those are budget ceilings ("40k tak", "up to Rs 1.5 lakh"), which the tool keeps open and the labeller treats as stated caps.
- **Confirmed items with no matching gold item:** 9 of the 13 false positives were reported as Confirmed (a supplied "logo" read as a deliverable, "signup" read as a login, "20 हज़ार" followers read as a budget, "services page" counted on top of "Five pages", and "domain aap dekh" read as a client responsibility although "aap" means the freelancer).
- **Weakest kinds:** Hosting and domain (0 of 5 found), Approval (1 of 3), Revisions (1 of 3), Reference (4 of 7), Vague (25 of 35), Platform (8 of 12; Devanagari platform names and "iPhone" are missed). Strongest: Date (26 of 28) and Budget (22 of 25).
- **Typical misses:** features outside the fixed lists ("countdown timer", "class timetable", "certificate download"), deliverable words outside the lists ("microsite", "e-learning platform", a bare "app" or "store"), Hindi number words ("डेढ़ लाख"), ranges without a cue ("10k-15k"), and every sentence in which the client names who handles hosting, approval or revisions in Hinglish or Hindi. The full list of 68 misses, 13 false positives and 8 status differences is printed by the benchmark.
- **Rules for labelling:** written at the top of `bench.js` before the engine was run. A human extracts every concrete point even when the tool has no pattern for it. No label was changed after seeing results (`LABEL_FIXES` is empty).
- **Overlap with unit tests:** 0 benchmark requests duplicate a unit-test input (`tests/overlap.js` compares every quoted string in `tests/*.test.js`). The first check found two Hinglish sentences identical to unit-test inputs (HG01 and HG14); they were reworded, with the gold labels unchanged and the new wording not tried first. Effect on the numbers: the first run (before the rewording) was 206 found, 68 missed, 13 false positives, 7 status differences and 147 Confirmed claims; after it, the same counts except 8 status differences and 146 Confirmed claims, because the tool does not read "uski koi zaroorat nahi" as a denial of the blog.
- **Limits of these numbers:** the labels were written by the AI assistant that also helped write the engine, not by independent people, so a second labeller would very likely disagree on some items (budget ceilings, deferred wording such as "dekhenge"). The requests are made up in the style of client messages, not collected from real clients. 50 requests is too few to give confidence intervals. The numbers apply to this set only; they are not a general accuracy figure and they say nothing about the optional AI Second Read.

## AI assistance
The code, tests and documentation were produced with help from Claude (Anthropic). The team is responsible for reviewing, testing and explaining them.
