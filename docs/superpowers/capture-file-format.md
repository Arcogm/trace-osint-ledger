# Tracey capture file format (version 1)

A capture file is content, not code. An external research agent, LLM, or the researcher
writes it outside the app as a versioned JSON document; the researcher then imports it
locally through the **Assisted capture** panel inside an open subject dossier. Tracey reads
the file only through the browser File API and makes no network calls, API calls, scraping,
or in-app LLM calls.

Nothing in a capture file enters the dossier automatically. Every claim is reviewed by a
human, who must set the claim's confidence and choose a tier for every source before it can
be accepted. See [capture-agent-prompt.md](capture-agent-prompt.md) for a reusable prompt
to have an external agent produce one.

## Example

The example below is synthetic and uses reserved `.example` and `.invalid` hostnames; it is
not a real subject. It parses cleanly with `parseCaptureFile` in `src/domain/capture.ts`.

```json
{
  "version": 1,
  "id": "capture-2026-01-15-harborlight-freight",
  "title": "Harborlight Freight — 2024 grant and lobbying capture",
  "subjectHint": "Harborlight Freight Co.",
  "claims": [
    {
      "id": "capture-claim-01",
      "text": "Harborlight Freight received a $3.1 million state logistics grant in 2024.",
      "dimension": "financial",
      "volatility": "slow",
      "falsifier": "A state budget record showing no 2024 logistics grant awarded to Harborlight Freight would change my mind.",
      "suggestedConfidence": 70,
      "sources": [
        {
          "url": "https://grants.marren-county.example/harborlight-freight/2024-logistics-grant",
          "publisher": "Marren County Grant Registry",
          "publishedAt": "2024-06-14",
          "archiveUrl": "https://archive.example.invalid/harborlight-freight-2024-grant",
          "excerpt": "Harborlight Freight Co. was awarded $3.1 million under the 2024 state logistics grant program.",
          "originKey": "marren-county-2024-logistics-grants",
          "relation": "supports",
          "strength": "direct",
          "suggestedTier": "primary"
        },
        {
          "url": "https://harborlight-bee.example/2024/06/logistics-grants",
          "publisher": "Harborlight Bee",
          "publishedAt": "2024-06-15",
          "archiveUrl": null,
          "excerpt": "Harborlight Freight Co. took $3.1 million from the county's 2024 logistics grant program.",
          "originKey": "marren-county-2024-logistics-grants",
          "relation": "supports",
          "strength": "corroborating",
          "suggestedTier": "secondary"
        }
      ]
    },
    {
      "id": "capture-claim-02",
      "text": "Harborlight Freight increased reported lobbying spending after winning the 2024 grant.",
      "dimension": "political",
      "volatility": "fast",
      "falsifier": "Lobbying disclosure filings showing flat or lower spending after 2024 would change my mind.",
      "suggestedConfidence": null,
      "sources": [
        {
          "url": "https://disclosures.legis.example/harborlight-freight/lobbying-2025",
          "publisher": "State Lobbying Disclosure Office",
          "publishedAt": null,
          "archiveUrl": null,
          "excerpt": "Harborlight Freight Co. reported lobbying expenditures of $480,000 in 2025, up from $120,000 in 2023.",
          "originKey": "harborlight-lobbying-disclosures",
          "relation": "supports",
          "strength": "circumstantial",
          "suggestedTier": null
        }
      ]
    }
  ]
}
```

## Field rules

Strings must be non-blank (whitespace-only is rejected). The parser returns strings
unchanged; the review panel trims them when validation runs and when a claim is saved.
Optional fields must still be present explicitly: use `null` when unknown, never omit the
key.

### Top level

- `version` — must be the number `1`.
- `id` — non-blank string identifying the capture file.
- `title` — non-blank string shown at the top of the review panel.
- `subjectHint` — `null` or a non-blank string. Display-only: when non-null, the panel
  shows `Prepared for: <subjectHint>`. It never selects, matches, or switches subjects;
  acceptance always targets the dossier currently open.
- `claims` — non-empty array of claim proposals. Claim `id`s must be unique within the file.

### Claim proposal

- `id` — non-blank string, unique within the file.
- `text` — non-blank candidate claim, phrased as a testable statement.
- `dimension` — one of `political`, `financial`, `behavioral`, `legal`, `affiliation`.
- `volatility` — one of `static`, `slow`, `fast`.
- `falsifier` — non-blank string: what concrete evidence would change the researcher's mind.
- `suggestedConfidence` — `null` or an integer from `0` to `100` (not a float, not a
  string). This is a hint only and is never prefilled into the review form.
- `sources` — non-empty array of source proposals.

### Source proposal

- `url` — non-blank `http:` or `https:` URL, validated with `new URL`.
- `publisher` — non-blank string.
- `publishedAt` — `null` or a string matching `YYYY-MM-DD` (shape check only).
- `archiveUrl` — `null` or an `http:` or `https:` URL.
- `excerpt` — non-blank exact excerpt from the source that proves what the source says.
- `originKey` — non-blank string naming the underlying story or event (not the outlet), so
  two outlets reprinting the same wire story can be pointed at one origin.
- `relation` — `supports` or `contradicts`.
- `strength` — `direct`, `corroborating`, or `circumstantial`.
- `suggestedTier` — `null` or one of `primary`, `secondary`, `press_release`, `social`,
  `self_published`. This is a hint only and is never prefilled into the review form.

## Parse errors

The parser surfaces exactly two messages, shown verbatim in the panel's error alert:

- `unsupported capture version` — the JSON root is an object whose `version` is not `1`
  (including `2`, `"1"`, or a missing `version`).
- `malformed capture file` — invalid JSON, a non-object root (array, `null`, or primitive),
  or any other shape or field violation: missing/blank text fields, invalid enum, non-
  `http(s)` URL, bad `publishedAt` or `archiveUrl`, invalid `suggestedConfidence` or
  `suggestedTier`, duplicate claim ids, empty `claims`, empty `sources`, and so on.

A rejected import shows the error and leaves the current pending review list and the
database untouched.

## Review workflow (the human gate)

Importing a capture file never writes to IndexedDB. Review happens in the **Assisted
capture** panel of an open subject dossier:

1. Click **Import capture file** and choose a `.json` file. The panel shows the capture
   file's `title` and, when `subjectHint` is non-null, `Prepared for: <subjectHint>`. The
   target is always the current dossier's subject.
2. Each remaining proposal appears as a **Candidate claim** card with editable fields:
   claim text, dimension, volatility, confidence, falsifier, and one **Evidence** fieldset
   per proposed source (URL, publisher, tier, origin key, published date, archive URL,
   excerpt, relation, strength).
3. Drafts always start with `confidence: ''` and every source's `tier: ''`, regardless of
   `suggestedConfidence` or `suggestedTier`. The hints appear as `Suggested: <n>` (or
   `Suggested: none` when `suggestedConfidence` is `null`) and `Suggested tier: <tier>`
   (when `suggestedTier` is non-null). The tier select starts on its blank first option
   `Choose tier…`. Suggested values are never selected or prefilled.
4. The reviewer sets an integer confidence `0–100` and chooses a tier for every source.
   Every proposed field stays editable. **Accept claim** stays disabled until the draft is
   valid; the inline error list names what is missing. The review validation messages are:

   - `claim text is required`
   - `falsifier is required`
   - `confidence must be an integer 0-100`
   - `at least one evidence source is required`
   - for each source at 1-based index `i`:
     - `evidence i: choose a tier.`
     - `evidence i: enter an http(s) URL.`
     - `evidence i: publisher is required.`
     - `evidence i: excerpt is required.`
     - `evidence i: origin key is required.`
     - `evidence i: published date must be YYYY-MM-DD.`
     - `evidence i: archive URL must be an http(s) URL.`

5. **Accept claim** writes the claim, its sources, and its evidence links to the currently
   open subject in one Dexie transaction. The confidence and every source tier come from
   the reviewer's draft. Blank optional dates/archive URLs become `null`; source `author`
   and `notes` are stored as `null`, matching manual entry through the claim form. The
   accepted claim persists and the dossier reloads.
6. **Reject** discards the candidate without calling any repository function and writes
   nothing.
7. When no proposals remain, the panel shows `All suggestions reviewed.` Importing another
   valid file replaces the capture file and remaining list.

Pending proposals and any review edits live only in React memory: reloading the page
discards unreviewed suggestions, while accepted claims, sources, and evidence links
persist as ordinary ledger rows. There is no capture-proposal table, schema change, or
workspace version bump.

## Sample skeleton

This is a fill-in template; replace every placeholder with verified material.

```json
{
  "version": 1,
  "id": "capture-YYYY-MM-DD-subject-slug",
  "title": "Short human-readable title",
  "subjectHint": "Public subject name (display only) or null",
  "claims": [
    {
      "id": "capture-claim-01",
      "text": "One candidate claim, phrased as a testable statement.",
      "dimension": "political",
      "volatility": "fast",
      "falsifier": "What concrete evidence would change the researcher's mind.",
      "suggestedConfidence": null,
      "sources": [
        {
          "url": "https://publisher.example/article",
          "publisher": "Publisher name",
          "publishedAt": "2026-01-15",
          "archiveUrl": null,
          "excerpt": "Exact quotation from the source that supports or contradicts the claim.",
          "originKey": "underlying-story-key",
          "relation": "supports",
          "strength": "direct",
          "suggestedTier": null
        }
      ]
    }
  ]
}
```

## Author checklist

- [ ] The subject is a public entity only: a company, organization, political figure acting
      in a public role, or government body. No private individuals, addresses, contact
      details, aggregated personal data, or non-public material.
- [ ] Every URL is a real public `http(s)` URL that you actually checked; no invented URLs,
      dates, publishers, quotes, or citations.
- [ ] Every excerpt is quoted exactly from the source and actually supports or contradicts
      the claim. A link without an excerpt is not evidence.
- [ ] Every claim has at least one source; omit claims that lack evidence.
- [ ] `version` is `1`, the file is one JSON object, `claims` and each `sources` array are
      non-empty, and claim `id`s are unique within the file.
- [ ] All enums use the exact allowed values; dates are `YYYY-MM-DD` or `null`; unknown
      optional fields are explicitly `null`.
- [ ] `originKey` names the underlying story or event, so outlets reprinting one story share
      one key.
- [ ] `suggestedConfidence` and `suggestedTier` are hints only; the reviewer still sets the
      final confidence and every source tier.
