# BriefReady Labelling Guide

This guide explains how two humans should label client project requests consistently for BriefReady's accuracy evaluation (`/eval`).

## Golden Rules

1. **Label only what is actually written.** Never guess what the client "probably meant."
2. **Every `confirmed` or `unclear` label must have an exact `quote`.** Copy and paste the exact characters from `text`—same spelling, punctuation, and capitalisation.
3. **Every `missing` label must have `"quote": ""`.**
4. **Never copy engine output as ground truth.** Read `text` as a human builder and decide what is stated, unclear, or missing before running `eval/run.js`.
5. **Mark `held_out` honestly.** Set `"held_out": false` if anyone on the team looked at this request while writing or tuning `engine.js`. Set `"held_out": true` only if the request was kept unseen until evaluation time.

---

## File Format

Save one JSON file per request in `eval/dataset/` (for example, `req-01.json`). Copy `eval/dataset/_template.json` to start.

```json
{
  "id": "req-01",
  "source": "URL or plain description of where the request came from",
  "text": "the full pasted request, exactly as written",
  "held_out": false,
  "labels": [
    {
      "type": "Deliverable",
      "value": "Website",
      "quote": "website",
      "status": "confirmed"
    }
  ],
  "labelled_by": "Your Name",
  "reviewed_by": "Reviewer Name"
}
```

---

## Label `type` Definitions

| Type | What it covers | Quote tip |
| --- | --- | --- |
| `Deliverable` | Main thing to build (`Website`, `Landing page`, `Online store`, `Web app`, `Mobile app`, `Logo`). | Quote the deliverable noun (`"website"`, `"online store"`). |
| `Pages` | Number of pages or specific named pages (`"5 pages"`, `"home page"`, `"contact page"`). | Quote the count or page name (`"5 pages"`, `"Around 5 pages"`). |
| `Feature` | A positive or uncertain capability/section (contact form, order form, booking, online payment, gallery, blog, login, search, map, SEO, etc.). Do **not** use `Feature` if the client explicitly says they do *not* want it—use `Negated`. | Quote the feature (`"order form"`, `"Stripe"`). |
| `Content` | Who provides text/copy or photos/images/videos. Use `status: "missing"` (`quote: ""`) when unstated. If stated with a clear actor verb (`"We'll send photos"`), prefer `Responsibility` (see below). | Quote if stated without an actor clause, or `""` when missing. |
| `Date` | A deadline, launch date, or relative timeframe (`"20 January 2027"`, `"March 3rd"`, `"in two weeks"`, `"by Friday"`). Do **not** put `"ASAP"` or `"quickly"` here—those go under `Vague`. | Quote the date/timeframe phrase (`"in two weeks"`). |
| `Budget` | A stated price, currency amount, or budget range (`"₹25,000"`, `"around $500"`). | Quote the money/budget phrase (`"₹25,000"`, `"around $500"`). |
| `Responsibility` | Who handles, sends, writes, provides, hosts, or approves something (`"We'll send photos"`, `"Ravi will approve the design"`). | Quote the short responsibility clause (`"We'll send photos"`). |
| `Platform` | A named builder, CMS, framework, or OS (`Framer`, `WordPress`, `Shopify`, `Wix`, `Webflow`, `React`, `Android`, `iOS`). | Quote the platform name (`"Framer"`). |
| `Vague` | Ambiguous style, quality, scope, budget, or urgency words (`"modern"`, `"clean"`, `"simple"`, `"ASAP"`, `"quickly"`, `"cheap"`, `"solid"`, `"etc."`). Always use `status: "unclear"`. | Quote the exact vague word/phrase (`"modern"`, `"ASAP"`). |
| `Negated` | Something the client explicitly refuses or excludes (`"We don't need a blog"`, `"No search needed"`). | Quote the excluded item (`"blog"`) or the short refusal phrase. |
| `Approval` | Who has final sign-off / approval authority (`"Ravi will approve the design"`). Use `status: "missing"` (`quote: ""`) when unstated. | Quote the approval phrase or `""` when missing. |
| `Revisions` | How many rounds of revisions or changes are included (`"Include two revisions"`). Use `status: "missing"` (`quote: ""`) when unstated. | Quote the revisions phrase or `""` when missing. |
| `Hosting and domain` | Who owns, provides, or pays for the domain and web hosting (`"domain and hosting are ready"`). Use `status: "missing"` (`quote: ""`) when unstated. | Quote the hosting/domain phrase or `""` when missing. |
| `Definition of done` | Clear acceptance criteria stating when the work is finished (`"done when the contact form sends emails"`). Use `status: "missing"` (`quote: ""`) when unstated. | Quote the completion criteria or `""` when missing. |
| `Design` | Visual style / design direction when stated clearly or completely omitted (`status: "missing"`, `quote: ""`). Note: if the client used a subjective style word like `"modern"` or `"clean"`, label that word under `Vague` instead of `Design` `missing`. | Quote the explicit visual direction or `""` when missing. |

---

## Label `status` Definitions

- **`confirmed`**: Clearly and unambiguously stated by the client with no guessing needed.
  - For **`Negated`**, use `confirmed` when the client clearly rules something out (e.g., `"We don't need a blog"` -> `type: "Negated"`, `status: "confirmed"`).
  - Note: A calendar date missing the year (like `"March 3rd"`) is still `confirmed` as a stated date unless hedged.
- **`unclear`**: Mentioned by the client, **but** ambiguous, hedged, approximate, or relative:
  - All `Vague` words (`"modern"`, `"ASAP"`, `"cheap"`, `"etc."`).
  - Hedged features (`"Maybe a blog later"`, `"Not sure if we need online payment"`, `"Can you add a map?"`).
  - Approximate numbers (`"Around 5 pages"`, `"Budget is around $500"`).
  - Relative dates (`"in two weeks"`, `"by Friday"`).
- **`missing`**: An important decision that is completely absent from `text`. Always set `"quote": ""`.
  - Label missing items for: `Deliverable` (if no deliverable named), `Pages` (if no count/pages named), `Feature` (if no features named, or payment handling missing on an order/store/booking request), `Content` (missing text writer and/or missing photo/image provider), `Date` (if neither date nor deadline-vague wording exists), `Budget` (if neither amount nor budget-vague wording exists), `Approval` (if no approver named), `Revisions` (if revisions not mentioned), `Hosting and domain` (if domain/hosting not mentioned), `Definition of done` (if no completion criteria stated), and `Design` (if no visual style/design direction—and no style-vague word or `Logo`—was given).

---

## Consistency Rules for Two Labellers

1. **Keep quotes minimal and exact.** Quote `"order form"`, not `"We need a modern website for our bakery with an order form."`.
2. **One label per distinct point.** If `"blog"` is explicitly refused (`"We don't need a blog"`), create **one** `Negated` label for `"blog"`—do not also add a `Feature` label for `"blog"`.
3. **Vague deadline/budget words count as `Vague`, not `Date`/`Budget`.** `"ASAP"` is `Vague` (`unclear`). If there is no calendar date besides `"ASAP"`, do *not* add a `missing` `Date` label (the deadline was addressed vaguely, not omitted).
4. **Resolve disagreements before running `eval`.** Have a second person fill `reviewed_by` and align on any differing spans or statuses.

---

## Three Worked Examples

> Note: These worked examples use short demo sentences to illustrate the schema and rules. They are **not** real client requests for evaluation.

### Worked Example 1: Vague words, negation, responsibility, missing items
**Text:**
`We need a modern website for our bakery with an order form. We'll send photos. We don't need a blog. Need it ASAP.`

| type | value | quote | status | Why |
| --- | --- | --- | --- | --- |
| `Deliverable` | `Website` | `website` | `confirmed` | Clearly requests a website. |
| `Feature` | `Order form` | `order form` | `confirmed` | Explicit feature requested. |
| `Responsibility` | `We'll send photos` | `We'll send photos` | `confirmed` | Client commits to providing photos. |
| `Negated` | `Not wanted: Blog` | `blog` | `confirmed` | Explicitly excluded (`"We don't need a blog"`). |
| `Vague` | `modern` | `modern` | `unclear` | Subjective visual taste. |
| `Vague` | `ASAP` | `ASAP` | `unclear` | Urgency word, not a calendar date. |
| `Pages` | `Pages` | `""` | `missing` | Page count/list not stated. |
| `Feature` | `Payment handling` | `""` | `missing` | Order form mentioned, payment vs enquiry unstated. |
| `Content` | `Who writes the text` | `""` | `missing` | Photos covered, text copy owner unstated. |
| `Budget` | `Budget` | `""` | `missing` | No budget or price wording stated. |

### Worked Example 2: Platform, approximate page count, firm budget
**Text:**
`Design a website for us using Framer. Around 5 pages. Budget is ₹25,000.`

| type | value | quote | status | Why |
| --- | --- | --- | --- | --- |
| `Deliverable` | `Website` | `website` | `confirmed` | Clearly requests a website. |
| `Platform` | `Framer` | `Framer` | `confirmed` | Explicit platform named. |
| `Pages` | `5 pages` | `5 pages` | `unclear` | Qualified by `"Around"`. |
| `Budget` | `₹25,000` | `₹25,000` | `confirmed` | Firm currency amount stated. |
| `Feature` | `Main functions` | `""` | `missing` | No features stated. |
| `Content` | `Who writes the text` | `""` | `missing` | Copy owner unstated. |
| `Content` | `Who provides images` | `""` | `missing` | Image owner unstated. |
| `Date` | `Deadline` | `""` | `missing` | No timeline or date stated. |

### Worked Example 3: Hedged feature, named page, firm date
**Text:**
`Please make a landing page and contact page. Maybe a blog later. Launch on March 3rd.`

| type | value | quote | status | Why |
| --- | --- | --- | --- | --- |
| `Deliverable` | `Landing page` | `landing page` | `confirmed` | Explicit deliverable. |
| `Pages` | `Contact page` | `contact page` | `confirmed` | Explicit page named. |
| `Feature` | `Blog` | `blog` | `unclear` | Hedged with `"Maybe ... later"`. |
| `Date` | `March 3rd` | `March 3rd` | `confirmed` | Specific calendar date given. |
| `Content` | `Who writes the text` | `""` | `missing` | Copy owner unstated. |
| `Content` | `Who provides images` | `""` | `missing` | Image owner unstated. |
| `Budget` | `Budget` | `""` | `missing` | No budget stated. |

### Worked Examples for the 5 Project-Governance Categories
Each row below illustrates one of the five additional categories on a short demo sentence:

| Category | Example `text` | Label `type` | `value` | `quote` | `status` |
| --- | --- | --- | --- | --- | --- |
| `Approval` | `Ravi will approve the design.` | `Approval` | `Ravi will approve the design` | `Ravi will approve the design` | `confirmed` |
| `Revisions` | `Include two revisions.` | `Revisions` | `two revisions` | `two revisions` | `confirmed` |
| `Hosting and domain` | `Hosting and domain are ready.` | `Hosting and domain` | `Hosting and domain are ready` | `Hosting and domain are ready` | `confirmed` |
| `Definition of done` | `Done when the contact form sends test emails.` | `Definition of done` | `Done when the contact form sends test emails` | `Done when the contact form sends test emails` | `confirmed` |
| `Design` | `We need a website.` *(no style word or logo given)* | `Design` | `Visual style` | `""` | `missing` |
