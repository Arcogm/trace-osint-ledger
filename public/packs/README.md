# Red-team packs

Red-team packs are content, not code. Bundled packs live in `public/packs/` and are
loaded at startup through `public/packs/index.json`; other packs can be imported from a
file by the user. There is no in-app authoring and no external network fetching.

## Pack JSON shape (version 1)

The shape is stable. `src/domain/pack.ts` validates it: anything invalid throws
`malformed pack`, and a version other than `1` throws `unsupported pack version`.

```json
{
  "version": 1,
  "id": "starter",
  "title": "Starter Red-Team Pack — Synthetic Freight Company",
  "subject": {
    "name": "Cinderbrook Freight & Fabrication",
    "kind": "company",
    "scopeNote": "Synthetic freight company created for red-team training; all people, filings, and events in this pack are fictional."
  },
  "claims": [
    {
      "id": "starter-01",
      "text": "Cinderbrook's 2023 filing shows the company received $4.2 million in state freight subsidies.",
      "source": {
        "publisher": "Cinderbrook Courier",
        "url": "https://cinderbrook-courier.invalid/2024/01/state-grants-roundup",
        "publishedAt": "2024-01-19",
        "excerpt": "The regional transport board also approved road-resurfacing grants for three coastal townships."
      },
      "truth": "fake",
      "tellKind": "citation-mismatch",
      "tell": "The excerpt mentions road-resurfacing grants for townships and never mentions Cinderbrook or a $4.2 million subsidy. A citation that does not contain the claim is not evidence."
    },
    {
      "id": "starter-02",
      "text": "Cinderbrook's 2023 annual filing lists 1,150 full-time employees, down from 1,240 in 2022.",
      "source": {
        "publisher": "Marren County Business Registry",
        "url": "https://registry.marren-county.example/cinderbrook-freight/2023-annual-filing",
        "publishedAt": "2024-03-28",
        "excerpt": "Cinderbrook Freight & Fabrication reported 1,150 full-time employees in its 2023 annual filing, compared with 1,240 in 2022."
      },
      "truth": "real",
      "tellKind": null,
      "tell": "A registry filing gives both years' employee counts and matches the claim exactly. The document states the figures directly and is the kind of primary record the claim relies on."
    }
  ]
}
```

## Field rules

- `version`: must be `1`.
- `id`, `title`: non-empty strings. Loading a pack with an existing `id` replaces that
  pack in place.
- `subject.name`, `subject.scopeNote`: non-empty strings. `subject.kind` is one of
  `company`, `organization`, `politician`, `government_body`.
- `claims`: non-empty array; claim `id`s must be unique within the pack.
- `claim.text`, `claim.tell`, `source.publisher`, `source.url`, `source.excerpt`:
  non-empty strings.
- `source.publishedAt`: `YYYY-MM-DD`, or `null` when undated.
- `truth`: `"real"` or `"fake"`.
- `tellKind`: `null` for a real claim; for a fake claim, one of the six tell kinds below.
- `tell`: one or two sentences. For a fake claim, explain the specific tell; for a real
  claim, explain what makes the presented source credible.

## Tell kinds

- `citation-mismatch` — the cited source does not contain or support the claim.
- `impossible-date` — the source date makes the claim impossible.
- `circular-sourcing` — the source traces back to the claim itself or to another outlet
  citing it back, with no independent origin.
- `uncited-statistic` — a plausible number with no named source or methodology.
- `fabricated-headline` — a headline the article body does not support.
- `retracted-claim` — a claim the source (or its publisher) later retracted.

## Authoring rules

- Synthetic subjects only. Never present a real person or organization as fake, and keep
  subject, publishers, people, and events clearly fictional.
- Fake claims use synthetic publishers and dead URLs on reserved `.invalid` hosts.
- Every URL in a pack uses a reserved `.invalid` or `.example` hostname; the app never
  fetches external URLs at runtime.
- Do not reuse real organizations or real publishers, and do not include real people.
- Credible (real) claims should cite plausible primary records or records hosted on
  `.example` hosts, with excerpts that actually match the claim.

## Adding a bundled pack

1. Add a JSON file such as `public/packs/your-pack.json` that follows the shape above.
2. Add its bare filename to `public/packs/index.json`, for example:

```json
["starter.json", "your-pack.json"]
```

Manifest entries must be bare basenames ending in `.json`; paths, slashes, and
non-strings are rejected with `malformed pack manifest`.
