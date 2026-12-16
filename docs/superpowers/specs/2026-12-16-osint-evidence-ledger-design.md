# Trace — an OSINT evidence ledger

Date: 2026-12-16
Status: design, awaiting approval

## Intent

The author wants to become genuinely good at open source intelligence: research a company,
politician, or organization and arrive at defensible conclusions about its political,
financial, and behavioral leanings; tell real evidence from planted or fake claims; and
retain what was learned instead of re-googling the same thing next month.

The working belief behind this product: in OSINT the bottleneck is not collection, it is
provenance and judgment. Free-form notes and LLM summaries both lose exactly the things that
matter — where a fact came from, how strong that source is, and whether two "different"
sources are actually the same press release. A tool that gathers more facts would make the
problem worse, because it would add volume without adding traceability.

So this is a ledger, not a search box. Every statement about a subject is a *claim* with
attached evidence, a source tier, a confidence rating, and a falsifier. The application's job
is to audit that ledger — name what is weak, show what is missing — and then drill the
material back into memory.

The repo doubles as a field log: each investigation produces a dated Markdown brief committed
to `briefs/`. This is a real portfolio artifact and a genuine daily contribution, not a
placeholder commit.

## Who uses it, and how

One researcher, working alone, usually mid-investigation with ten browser tabs open.

Session loop:

1. Create a subject.
2. As they read, add claims and attach evidence (URL, publisher, date, tier, excerpt).
3. Audit: fix what the ledger flags.
4. Export a Markdown brief, commit it to `briefs/`.
5. Drill: answer questions generated from their own dossier.

## Goals

1. A research loop that is faster and more disciplined than free-form notes: claim →
   evidence → audit.
2. An audit that names specific weaknesses: unsupported, single-origin, stale, tier-weak,
   contradicted, overconfident.
3. Calibration: confidence is recorded when the claim is made, resolved later when the truth
   is known, and scored. The app must be willing to show the author was wrong.
4. Retention: spaced repetition built from the dossier itself, so review costs no authoring.
5. Practice at spotting fakes: red-team packs with ground truth and explanations.
6. Brief export as Markdown, so a dossier is portable and committable.
7. A "leanings" view where no conclusion is ever shown without its evidence beneath it.

## Non-goals

- No automatic web collection, crawling, or API keys. A later phase may add *suggestions*
  that a human must explicitly accept; nothing enters the dossier unreviewed.
- No accounts, no server, no multi-user, no sync.
- No claim of being a fact-checking authority.
- No generated prose briefs. The author writes the judgment; the app supplies the audit.

## Anti-goals

These are the failure modes. If the project ends up here, it failed even if the code works.

- **A notes app with a database.** The audit is the product. If flags are ignorable decoration,
  the whole thing is a worse Obsidian.
- **A flattering scoreboard.** Calibration must be able to say "when you claimed 85% confidence,
  you were right 55% of the time," prominently, without softening it.
- **Conclusions detached from evidence.** Any summary line that cannot be traced, in one click,
  to a source is a bug, not a feature.
- **Overreach into private people.** See the scope constraint below.

## Scope and ethics constraints (hard requirements)

- Subjects are public entities only: companies, organizations, political figures acting in a
  public role, government bodies. No private individuals, no addresses, no contact details, no
  aggregated personal data, no "find this person" features.
- Every claim requires a public source URL. No offline or private material.
- Every displayed leaning must be one click away from its evidence.
- Red-team packs use synthetic subjects, never real people presented as fake.

The app should make these constraints structural (subject kinds are an enum; a claim cannot be
saved without a source) rather than policies written in a README.

## Approaches considered

1. **Evidence ledger** — chosen. Human enters claims and evidence; app audits, drills,
   exports.
2. **Auto-profiler** — enter a name, an agent assembles the dossier with citations. Rejected:
   a commodity LLM-plus-search wrapper; it removes the exact work that builds the skill;
   hallucinated financials in this domain are actively harmful; scraping and keys make it a bad
   first build; and automated profiling of people is a liability the project does not need.
3. **Assisted capture** — the agent proposes candidate claims and sources, but nothing enters
   the dossier until a human sets a tier and confidence; plus red-team mode. Deferred, not
   rejected: this is the right phase two, because it keeps the human as judge while adding real
   leverage. It depends on the ledger existing first.

## Domain model

Five stored entities, plus derived state that is never persisted.

**Subject** — `id`, `kind` (company | organization | politician | government_body), `name`,
`aliases[]`, `identifiers` (free-form key→value: ticker, FEC committee id, OpenCorporates id),
`scope_note` (one line on why this subject is in the public interest), `created_at`.

**Claim** — `id`, `subject_id`, `text`, `dimension` (political | financial | behavioral |
legal | affiliation), `volatility` (static | slow | fast), `confidence` (0–100), `falsifier`
("what would change my mind"), `status` (open | supported | contested | resolved_true |
resolved_false | retracted), `created_at`, `resolved_at`, `review_due`.

**Source** — `id`, `url`, `publisher`, `author`, `published_at`, `retrieved_at`,
`archive_url`, `tier` (primary | secondary | press_release | social | self_published),
`origin_key`, `notes`.

**EvidenceLink** — `id`, `claim_id`, `source_id`, `excerpt`, `relation` (supports |
contradicts), `strength` (direct | corroborating | circumstantial). The excerpt is required:
it is the proof the source actually says the thing.

**DrillState** — `card_key`, `box` (Leitner 1–5), `due_at`, `last_result`. Card *content* is
generated from claims; only the schedule is stored.

Derived, recomputed on read (never written to the database, so it can never go stale):
audit flags, calibration statistics, drill cards, and brief contents.

## Audit rules

Each flag has a severity: error (fix before trusting), warning, note.

- **unsupported** (error): a claim with zero evidence links.
- **single-origin** (warning): a claim whose evidence links resolve to fewer than two distinct
  `origin_key`s. Two outlets citing the same wire story are one source, and this is the most
  common way OSINT conclusions quietly become wrong.
- **tier-weak** (warning): no evidence link at `primary` or `secondary` tier.
- **stale** (warning): best source older than the volatility window — fast: 90 days, slow: 730
  days, static: never.
- **contradicted** (warning): evidence exists in both `supports` and `contradicts` relations
  and no resolution is recorded.
- **overconfident** (note): confidence ≥ 80 with any warning present, or confidence ≥ 90 with
  only one distinct origin.
- **unexcerpted** (error): an evidence link with no excerpt. A link is not evidence.

Flags are computed by a pure function over a dossier and unit-tested. This is the part where a
bug silently produces wrong intelligence, so it gets tests before UI.

## Calibration

`resolved_at` on a claim plus its `confidence` and outcome gives a Brier score:
`(confidence/100 − outcome)²`, where outcome is 1 for `resolved_true`, 0 for `resolved_false`.
The UI shows a mean Brier score plus a bucket table ("claims at 70–79% confidence: right 61% of
the time, n=18"). The bucket table is the useful part; the mean is a single headline number.

## Retention

Drill cards are generated from the dossier, so review needs no extra authoring:

- "What is the strongest evidence for this claim?" → answer lists sources with tier and excerpt.
- "Which of your open claims are single-origin?" → answer lists the flags.
- "What tier is this source, and what would corroborate it?" → answer from the source record.

Scheduling is Leitner boxes (5 boxes, correct promotes, wrong returns to box 1). Deliberately
not SM-2: the card volume is small and the tuning cost is not worth it.

## Red-team mode

A pack is a JSON file: a synthetic subject plus claims. Each claim carries a presented source
(publisher, URL, date, excerpt) and ground truth — `real` or `fake` — plus `tell`, an
explanation of the tell. The user marks each claim real or fake; the app reveals the answer and
the tell.

Packs are content, not code, so they can be authored, contributed, and grown without touching
the app. Fake claims use synthetic publishers and dead URLs. Missed claims can be turned into
drill cards, which ties practice to retention.

Pack authors should cover the usual tells: a citation that does not contain the claim, a date
that makes the claim impossible, circular sourcing, a plausible-but-uncited statistic, a real
publisher with a fabricated headline, and a claim that is true but was later retracted.

## Brief export

Per subject, a Markdown document:

- Subject header with kind, aliases, identifiers, and scope note.
- One section per dimension that has claims. Each claim shows text, confidence, status, and
  every evidence link with publisher, date, tier, archive link, and excerpt.
- Flags rendered inline next to the claim they belong to.
- A **Gaps** section listing dimensions with no primary-tier evidence. Absence is intelligence.
- An **Open questions** section: the falsifiers of unresolved claims.

Written to `briefs/YYYY-MM-DD-<subject-slug>.md` and committed. This is the field-log pattern:
the app is the instrument, the repo is the notebook.

## Architecture and stack

Calls made here, not by the user:

- Client-only: Vite + React + TypeScript. No backend, no auth, no keys.
- Storage: IndexedDB via Dexie. One table per stored entity; schema versioned with migrations.
- Styling: plain CSS with a small token set. Dependency count is kept low on purpose.
- Tests: Vitest on the pure domain layer — audit rules, calibration math, drill scheduling,
  brief rendering. UI is not unit-tested in this first build.
- Layout: `src/domain/` (pure, tested), `src/db/`, `src/ui/`, `packs/`, `briefs/`.

Local-first is the right call here: nothing to deploy or maintain, works offline while
researching, private by default, and the Markdown export is the bridge to the repo-as-notebook
pattern. The cost is no sync and no mobile; both are acceptable now.

Import/export: the whole workspace as a single JSON file (backup, and moving between machines),
plus Markdown briefs and JSON packs.

## Success criteria

- A sourced brief on a new subject can be produced in one sitting, every line traceable.
- Red-team accuracy above 80% after a few rounds, with errors converted into drill cards.
- After 20+ resolved claims, the calibration table shows honest numbers.
- `briefs/` accumulates dated investigations — the portfolio artifact.

## Left to the builder

- Visual design and typography.
- Naming and copy (the working title "Trace" is a placeholder).
- Component breakdown and routing.
- The batch-entry UX for adding claims while reading — this is likely the make-or-break screen,
  and it is not specified here on purpose.
- The exact JSON import shape for packs and workspace backups.

## Why the alternatives lost

The auto-profiler would have produced a more impressive demo on day one, but the thing that
makes someone good at this work is doing the judging, and that is the one input it removes. The
assisted-capture version gets the leverage without removing the human, which is why it is the
phase-two target rather than a rejected idea.
