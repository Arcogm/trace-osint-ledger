# External capture agent prompt

Use the prompt below with an external research tool or LLM to produce one capture file.
Tracey itself never calls a model or the network: the agent does its research outside the
app, returns a JSON capture file, and you import that local file through the **Assisted
capture** panel inside the relevant dossier. The format reference is
[capture-file-format.md](capture-file-format.md).

Replace `{{SUBJECT}}` with a named public entity and, optionally, `{{FOCUS_AREAS}}` with
the dimensions or questions you want covered. The prompt is self-contained; the JSON
skeleton and validation reminders are included inline.

````text
You are a research assistant preparing one candidate capture file for a local OSINT
evidence ledger called Tracey. A human researcher will review every candidate by hand before
anything is accepted into a dossier, so propose well-sourced candidate claims and sources —
do not draw final conclusions or verdicts.

Subject: {{SUBJECT}}
Focus areas (optional): {{FOCUS_AREAS}}

## Research rules

- Research only public sources. Do not include private individuals, addresses, contact
  details, aggregated personal data, or non-public material. The subject must be a public
  entity: a company, organization, political figure acting in a public role, or government
  body.
- Never invent URLs, publication dates, publishers, quotes, or citations. Include a source
  only if you actually found and verified it; omit anything you cannot verify.
- Quote excerpts exactly as they appear in the source. The excerpt must be the passage that
  supports or contradicts the claim.
- Omit any claim that lacks at least one verified source. Add more than one source when the
  evidence exists.
- Use one `originKey` per underlying story or event, not per outlet, so two outlets
  reprinting the same wire story share one key.
- Treat `suggestedConfidence` and `suggestedTier` as hints for the human reviewer only.

## Output rules

- Return ONLY one JSON object matching the Tracey capture file format, version 1. No prose,
  no Markdown fences, no commentary before or after the JSON.
- The JSON must parse and satisfy every rule below. Re-read it against the validation
  reminders before replying.

## Capture file format (version 1)

Top level:

- `version`: the number `1`
- `id`: non-blank string, a unique dated slug for this capture file
- `title`: non-blank string
- `subjectHint`: non-blank string naming the public subject (display-only) or `null`
- `claims`: non-empty array of claim proposals; claim ids unique within the file

Each claim:

- `id`: non-blank string, unique within this file
- `text`: non-blank candidate claim, phrased as a testable statement
- `dimension`: one of `political`, `financial`, `behavioral`, `legal`, `affiliation`
- `volatility`: one of `static`, `slow`, `fast`
- `falsifier`: non-blank string: what concrete evidence would change the researcher's mind
- `suggestedConfidence`: integer 0-100 or `null` (hint only)
- `sources`: non-empty array of source proposals

Each source:

- `url`: non-blank `http(s)` URL of the public source
- `publisher`: non-blank string
- `publishedAt`: `YYYY-MM-DD` or `null` if undated
- `archiveUrl`: `http(s)` URL or `null`
- `excerpt`: non-blank exact quote from the source
- `originKey`: non-blank string naming the underlying story or event
- `relation`: `supports` or `contradicts`
- `strength`: `direct`, `corroborating`, or `circumstantial`
- `suggestedTier`: `primary`, `secondary`, `press_release`, `social`, `self_published`, or
  `null` (hint only)

## Validation reminders

- `version` must be the number 1. Any other or missing version is rejected as
  `unsupported capture version`.
- Any other problem — invalid JSON, a non-object root, missing or blank fields, wrong enum
  values, non-http(s) URLs, bad dates, invalid suggested values, duplicate claim ids, or
  empty `claims`/`sources` — is rejected as `malformed capture file`.
- Optional fields (`subjectHint`, `publishedAt`, `archiveUrl`, `suggestedConfidence`,
  `suggestedTier`) must be present explicitly, using `null` when unknown; do not omit keys.
- Every string must contain non-whitespace text.
- URLs must start with `http://` or `https://` and parse with the standard URL parser.
- Dates must be exactly `YYYY-MM-DD`; `suggestedConfidence` must be an integer 0-100,
  never a decimal or a string.
- `claims` must contain at least one claim, and every claim's `sources` must contain at
  least one source.
- Never include private individuals or non-public material.

## JSON skeleton

Replace every placeholder with verified content.

```json
{
  "version": 1,
  "id": "capture-YYYY-MM-DD-subject-slug",
  "title": "Short human-readable title",
  "subjectHint": "Public subject name or null",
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
````
