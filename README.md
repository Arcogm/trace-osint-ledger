# Tracey

A local-first OSINT evidence ledger for one researcher: record claims about public subjects with tiered, excerpted evidence, audit what is weak, measure your own calibration honestly, export Markdown briefs, and retain the material through spaced-repetition drills and red-team packs.

Tracey is a ledger, not a search box. In OSINT the bottleneck is usually provenance and judgment, not collection: free-form notes lose where a fact came from, and summaries lose how strong the source is. Tracey makes those things structural — every claim carries attached evidence, every source carries a tier and origin key, and the app's job is to name what is weak and show what is missing. There is no backend, no account, no API key, and no runtime network access: data stays in the browser, with JSON and Markdown exports for portability.

## Features

### Evidence ledger and audit

- **Public subjects** — companies, organizations, political figures acting in a public role, and government bodies, with an enum-only kind, aliases, free-form identifiers (ticker, registry id, and so on), and a scope note explaining why the subject is in the public interest.
- **Claims** — dimension (`political`, `financial`, `behavioral`, `legal`, `affiliation`), volatility (`static`, `slow`, `fast`), integer confidence `0–100`, and a falsifier ("what would change my mind"). A claim cannot be saved without at least one evidence link whose excerpt is non-empty after trimming.
- **Sources and evidence** — sources carry a URL, publisher, publication date, tier (`primary`, `secondary`, `press_release`, `social`, `self_published`), and an editable `origin_key` identifying the underlying story so two outlets reprinting one wire story can be pointed at one origin. Evidence links carry a required excerpt, relation (`supports` or `contradicts`), and strength (`direct`, `corroborating`, `circumstantial`).
- **Audit flags** — computed on read and never stored: `unsupported`, `unexcerpted`, `single-origin`, `tier-weak`, `stale`, `contradicted`, and `overconfident`, each with an error/warning/note severity and a plain explanation.
- **Dossier / leanings view** — groups a subject's claims by dimension with their evidence and flags inline. It computes no lean, score, or verdict about the subject; the judgment stays with the researcher.

### Calibration and briefs

- **Resolutions** — append-only records of an outcome (`true`/`false`) or retraction, each with a required rationale and optional superseding of an earlier resolution. Claim status (`open`, `supported`, `contested`, `resolved_true`, `resolved_false`, `retracted`) is derived from these records together with the evidence relations.
- **Calibration panel** — mean Brier score, a "when you said X%, you were right Y% of the time" confidence-bucket table, and revised-resolution counts. It is willing to show you were wrong.
- **Markdown brief export** — per-subject downloads named `YYYY-MM-DD-<subject-slug>.md`: subject header (kind, aliases, identifiers, scope note), claims grouped by dimension with confidence, status, every evidence link and flag, a **Gaps** section naming dimensions with no claims or no primary/secondary-tier evidence, and **Open questions** collecting the falsifiers of unresolved claims. Briefs leave as browser downloads for human review and manual commit.
- **Workspace backup** — export and import the whole workspace as JSON (version 2: subjects, claims, sources, evidence, resolutions, drill states, attempts). Version 1 exports upgrade on import with empty drill-state and attempt tables.

### Retention drills

- **Cards generated from your own dossier** — no extra authoring: an evidence card for every claim, a source-tier card for every claim with a linked source (highest-tier source, earliest link breaks ties), one single-origin card per subject listing its open single-origin claims, plus pack-tell cards for missed red-team claims.
- **Leitner scheduling** — boxes 1–5 with 1/3/7/14/30-day intervals; unseen cards are due immediately, correct answers promote one box (capped at 5), wrong answers reset to box 1, and `dueAt` is the sole scheduling authority.
- **Stable keys and derived content** — cards are generated on read and never stored; only the schedule (`DrillState`) is persisted, keyed by stable ids (`claim:<id>:evidence`, `claim:<id>:source-tier`, `subject:<id>:single-origin`, `pack:<pack_id>:<pack_claim_id>:tell`) so editing wording never resets progress.
- **Drills view** — shows due cards with the answer hidden until **Show answer**, then **Correct** / **Wrong** records the next box and due date.

### Red-team packs

- **Synthetic packs as content, not code** — each pack is a JSON file describing a synthetic subject and its claims, each with a presented source (publisher, URL, date, excerpt), ground truth (`real` or `fake`), and a `tell` explaining the answer.
- **Bundled starter pack** — loads at startup from `public/packs/index.json`: 25 claims about the synthetic subject Cinderbrook Freight & Fabrication, with 18 fake claims (three each of the six tell kinds: citation mismatch, impossible date, circular sourcing, uncited statistic, fabricated headline, retracted claim) and 7 real claims.
- **Verdict practice** — mark each claim **Real** or **Fake**; the app immediately reveals the truth, tells you if you were right, and explains the tell. Accuracy is computed from attempts that persist across reloads; **Try again** allows a repeat attempt while keeping every historical attempt in the accuracy.
- **Missed claims become drills** — a wrongly answered claim automatically appears as a due pack-tell card in **Drills**.
- **Import packs** — load your own pack JSON through the file picker; there is no in-app authoring and no external URL fetching. Pack schema, tell kinds, and authoring rules are documented in [public/packs/README.md](public/packs/README.md).

### Assisted capture

- **Versioned capture files as content** — an external research agent or the researcher writes a JSON capture file (`version: 1`) outside the app, then imports it locally through the **Assisted capture** panel inside a subject dossier. Tracey reads local files only and makes no network, scraping, API-key, or in-app LLM calls. Invalid files are rejected with `malformed capture file` or `unsupported capture version` without changing the dossier. The format, rules, and example live in [docs/superpowers/capture-file-format.md](docs/superpowers/capture-file-format.md); a reusable external prompt lives in [docs/superpowers/capture-agent-prompt.md](docs/superpowers/capture-agent-prompt.md).
- **Mandatory human gate** — `suggestedConfidence` and `suggestedTier` are hints only and never prefill the form. Each candidate opens with blank confidence and blank source tiers; the reviewer must set an integer confidence `0–100` and choose a tier for every source before **Accept claim** enables. Every proposed field stays editable, and validation errors name exactly what is missing.
- **Atomic accept or discard** — **Accept claim** writes the claim, its sources, and its evidence links to the currently open subject in one Dexie transaction (sources store `author` and `notes` as `null`, like manual entry); **Reject** discards the candidate without writing anything. `subjectHint` is display-only and never selects or changes the open subject.
- **Memory-only suggestions** — pending proposals and review edits live only in React state; importing a valid file adds no rows, and reloading the page clears unreviewed suggestions while accepted claims persist.

## Scope and ethics constraints

- **Public entities only** — companies, organizations, political figures acting in a public role, and government bodies. No private individuals, addresses, contact details, or aggregated personal data.
- **Every claim requires traceable evidence** — a public source URL and an excerpt proving the source says the thing. A link without an excerpt is not evidence.
- **No computed conclusions** — the app never computes a lean, score, or verdict about a subject, and any displayed leaning keeps its evidence one click away.
- **Synthetic red-team content only** — never real people or organizations presented as fake. Fake claims use synthetic publishers and dead URLs on reserved `.invalid` hosts; every URL in a pack uses reserved `.invalid` or `.example` hostnames.

## Interface

A cliché spy-dossier theme: dark briefing-room backdrop, aged-paper case-file panels with folder tabs, typewriter body text and serif headings, a crimson `TOP SECRET` classification banner, rotated status and severity stamps, a red reticle favicon, and confidence meters drawn as crimson warning stripes. The theme is CSS and decorative markup only — no extra runtime dependencies, external fonts, or network requests — and leaves ledger rules, exports, and brief output unchanged.

## Tech stack

- Vite 7, React 19, TypeScript (strict)
- Dexie 4 over IndexedDB for local persistence (schema version 2)
- Vitest 3 with `fake-indexeddb` for domain and database unit tests and `jsdom` for React component tests
- Runtime dependencies limited to `react`, `react-dom`, and `dexie`

## Getting started

Requires Node.js `^20.19.0` or `>=22.12.0` (Vite 7's minimum) and npm. From the project root:

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

`.npmrc` pins npm's cache to `.cache/npm` inside the project, so installs stay self-contained.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm test` | Run all Vitest suites |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Preview the production build |

## Project structure

```text
src/domain/       pure, unit-tested rules (no browser, no clock reads)
  types.ts        stored entities and enums
  status.ts       claim status derived from append-only resolutions
  audit.ts        audit flags and severities
  calibration.ts  Brier score and confidence buckets
  brief.ts        Markdown brief rendering and filename
  drill.ts        drill-card generation and Leitner scheduling
  pack.ts         pack/manifest validation, accuracy, missed-claim cards
  workspace.ts    workspace JSON v2 parsing/upgrade and serialization
  capture.ts      capture-file validation (versioned proposal files)
  captureReview.ts human-gate drafts, validation, and draft-to-claim mapping
src/db/           Dexie schema (v1 -> v2 migration) and repository functions (incl. transactional claim creation)
src/ui/           thin React views: subjects, dossier (with assisted-capture review), drills, red team
src/test/         Vitest setup and minimal ambient declarations
public/           favicon.svg — reticle favicon for the spy-dossier shell
public/packs/     bundled red-team packs, manifest, and pack-format docs
briefs/           sample exported Markdown briefs from trial runs
docs/             design spec, capture format and agent docs, and implementation plans
```

## Documentation

- Design spec — product intent, domain model, audit rules, calibration, retention, red-team mode, ethics constraints: [docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md](docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md)
- Core ledger plan (goals 1, 2, 3, 6, 7): [docs/superpowers/plans/2026-12-16-trace-core-ledger.md](docs/superpowers/plans/2026-12-16-trace-core-ledger.md)
- Drills and red-team plan (goals 4, 5): [docs/superpowers/plans/2026-12-18-trace-drills-redteam.md](docs/superpowers/plans/2026-12-18-trace-drills-redteam.md)
- Assisted capture plan (phase two): [docs/superpowers/plans/2026-12-19-trace-assisted-capture.md](docs/superpowers/plans/2026-12-19-trace-assisted-capture.md)
- Assisted capture file format, validation rules, and authoring checklist: [docs/superpowers/capture-file-format.md](docs/superpowers/capture-file-format.md)
- External capture agent prompt (copy-paste, produces one capture file): [docs/superpowers/capture-agent-prompt.md](docs/superpowers/capture-agent-prompt.md)
- Red-team pack JSON shape and authoring rules: [public/packs/README.md](public/packs/README.md)
- Isolated task-runner prompts (one task per chat): [docs/superpowers/task-runner-prompt.md](docs/superpowers/task-runner-prompt.md) for the core ledger, [docs/superpowers/task-runner-prompt-plan2.md](docs/superpowers/task-runner-prompt-plan2.md) for drills and red-team, [docs/superpowers/task-runner-prompt-plan3.md](docs/superpowers/task-runner-prompt-plan3.md) for assisted capture
- Assisted capture trial prompt (one real trial in a fresh chat, ending in a sourced brief): [docs/superpowers/capture-trial-prompt.md](docs/superpowers/capture-trial-prompt.md)
- Documentation tidy-up prompt (product-name alignment and optional merged-branch cleanup): [docs/superpowers/tidy-up-prompt.md](docs/superpowers/tidy-up-prompt.md)

## Non-goals

Tracey deliberately does not include automatic web collection, crawling, API-key integrations, or in-app LLM calls; accounts, a server, sync, or multi-user features; automated fact-checking or claims of being a fact-checking authority; generated prose briefs; in-app pack authoring; or any computed verdict about a subject. It is an audit and retention tool, not a notes app with a database.
