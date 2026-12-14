# Post-freeze check: 15 new requests

**Result: precision 95.2%, recall 58.0%, F1 72.1%.** On the 50-case benchmark the same engine scores 90.1% F1. The benchmark guided fixes, so it flatters the tool; this check is the fairer guide to how much it misses.

## How it was done

- The extraction rules were frozen at `2c46a4d`. `engine.js` was not changed for this check.
- 15 requests (7 English, 5 Romanized Hinglish, 3 Devanagari Hindi; three of them WhatsApp-style chats) and their labels are in [`tests/heldout.js`](../tests/heldout.js). The labels were committed before the first scored run.
- Scoring is the benchmark's own code (`bench.js`). One extra rule, set before the first run: a point only the freelancer proposed is a gold item with status "unclear".
- Run it: `node tests/heldout.js`

## What this is not

It is **not independent and not real-user data**. An AI assistant (Claude) that also wrote parts of the engine wrote the requests and the labels. A test written by other people could score higher or lower.

## Numbers

| Set | Gold | Found | Missed | False positives | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All 15 | 69 | 40 | 29 | 2 | 95.2% | 58.0% | 72.1% |
| English (7) | 31 | 20 | 11 | 2 | 90.9% | 64.5% | 75.5% |
| Romanized Hinglish (5) | 24 | 11 | 13 | 0 | 100.0% | 45.8% | 62.9% |
| Devanagari Hindi (3) | 14 | 9 | 5 | 0 | 100.0% | 64.3% | 78.3% |

- **Overconfident: 1.** "तीन या चार पेज" (three or four pages) was marked Confirmed. It should be Unclear. It is not fixed.
- Wrong polarity (wanted read as not wanted, or the reverse): 0.
- Evidence Lock: 32 of 32 tool-made Confirmed points match their source text.

## Changes after the first run

The first run also found two sentences that already appeared in unit tests (H09 and H12). They were reworded to remove the overlap: one word added in H09, one amount changed in H12. Labels and scores did not change.

## What was missed

Mostly features outside the fixed word lists (lesson timetable, notice board, lookbook, volunteer form, RSVP, membership plans). Also approvals worded as "signs off", platform names, "between 30k and 45k", "lagbhag 9000", and the Hinglish revision and domain phrasings. Missed sentences can be seen under "Sentences not used" when nothing else in them was picked up. The full list is printed by the script.
