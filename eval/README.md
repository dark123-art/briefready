# BriefReady Accuracy Evaluation (`/eval`)

Offline evaluation harness and labelling helpers for `engine.js` using Node built-in modules only. Kept separate from the browser product (`index.html`, `app.js`, `engine.js`, `styles.css`).

## Commands

Run all commands from the repository root (`briefready/`):

```bash
# 1. Create an unlabelled dataset skeleton from a raw pasted request file (never overwrites)
npm run eval:prepare -- path/to/raw-request.txt req-01
# Optional held-out flag:
node eval/prepare.js path/to/raw-request.txt req-02 --held-out

# 2. Look up exact character offsets [start, end) for a quote in a dataset file
npm run eval:quote -- req-01 "order form"
# or directly:
node eval/quote.js req-01 "order form"

# 3. Review a labelled request for missed sentences and common labelling mistakes (read-only)
npm run eval:review -- req-01
# or directly:
node eval/review.js req-01

# 4. Check progress across req-*.json files and see which types have < 5 labels
npm run eval:status
# or directly:
node eval/status.js

# 5. Validate all dataset JSON files (schema, exact substring quotes, labelled_by)
npm run eval:validate
# or directly:
node eval/validate.js

# 6. Run the accuracy evaluation and write eval/results/report.md + report.json
npm run eval
# or directly:
node eval/run.js

# 7. Run both the engine and evaluator unit tests
npm test
# or directly:
node --test tests/*.test.js eval/eval.test.js
```

## Files

- `eval/LABELLING_GUIDE.md` — rules, label types/statuses, and worked examples for consistent human labelling
- `eval/prepare.js` — normalises CRLF/CR to LF and creates an unlabelled `eval/dataset/<id>.json` skeleton from a raw text file
- `eval/quote.js` — finds exact quote offsets (or suggests closest substrings if not found)
- `eval/review.js` — read-only reviewer check showing label offsets, uncovered sentences, warnings, and `READY FOR REVIEW` / `NEEDS FIXES`
- `eval/status.js` — summarizes `req-*.json` validation status and per-type label counts
- `eval/dataset/_template.json` — starting template for a new human-labelled request
- `eval/dataset/example-01.json`, `eval/dataset/example-02.json` — schema examples (`id` starts with `example-`, ignored by `eval/run.js`)
- `eval/validate.js` — checks schema, `labelled_by`, and exact `quote` substrings with character offsets (`no labels yet` warning when `labels` is empty)
- `eval/run.js` — skips unlabelled skeletons and `example-*` files, runs `engine.js` against human-labelled requests, and computes metrics overall, `held_out: true` vs `held_out: false`
- `eval/results/report.md`, `eval/results/report.json` — generated only when at least one labelled non-example file exists in `eval/dataset/`

## Metrics Reported

- **Recall:** human-labelled points matched by an engine point (`type` + overlapping `quote` span, or `type` for `missing` gaps)
- **Precision:** evaluated engine points matching a human label across all 15 label types (including `Approval`, `Revisions`, `Hosting and domain`, `Definition of done`, and `Design`)
- **Wrong-quote rate:** quoted engine points whose span fails `verify()`, does not match the human span exactly, or fails to overlap an unmatched same-type human label
- **Wrongly-confirmed rate:** engine `Confirmed` points where the human label was `unclear`, `missing`, or `Negated`
- **Missed-vague rate:** human `Vague` labels not flagged by the engine
- **Negation accuracy:** human `Negated` labels correctly flagged as excluded by the engine
