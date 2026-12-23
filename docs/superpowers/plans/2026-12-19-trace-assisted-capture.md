# Tracey Assisted Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the spec's phase-two "Assisted Capture": an external agent or researcher produces a versioned JSON capture file proposing candidate claims and sources; the researcher imports it into an existing dossier, reviews and edits every candidate, must explicitly set the claim's confidence and every source's tier, and only then is an accepted candidate written atomically to the ledger. Rejected suggestions are discarded. Nothing enters the dossier unreviewed, and the app makes no network calls, API calls, scraping, or LLM calls.

**Architecture:** A pure domain parser (`capture.ts`) validates the versioned capture-file shape. A pure review module (`captureReview.ts`) maps proposals into editable drafts that deliberately start with blank confidence and blank source tiers, validates the human's inputs, and produces a `ClaimWithEvidenceInput` only when complete. A new transactional repository function `createClaimWithEvidence` writes Claim + Sources + EvidenceLinks in one Dexie transaction and is also used by the existing claim form. A thin `CaptureReview` panel inside the existing dossier view handles file import, inline review, Accept, and Reject. The capture JSON shape and an external-agent prompt are documented. No new Dexie table, schema migration, workspace version, or dependency is added.

**Tech Stack:** Existing stack — Vite, React, TypeScript (strict), Dexie 4, Vitest, fake-indexeddb. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` (Approaches considered #3 "Assisted capture" / phase-two target; non-goal "no automatic web collection, crawling, or API keys"; later phase suggestions require explicit human acceptance).

**Scope note:** Plans 1 (core ledger) and 2 (drills and red-team) are complete. This plan covers only Assisted Capture and the transactional claim-save refactor it depends on. Do not redo Plan 1/2 work or modify drills, red-team packs, or workspace schema.

**Ledger slug:** `assisted-capture` (`.superpowers/sdd/assisted-capture/`).

## Global Constraints

- No backend, no auth, no API keys, no external network calls, no crawling, no in-app LLM calls. A capture file is read only through the browser File API; it is content produced outside the app, not code.
- Runtime dependencies remain `react`, `react-dom`, `dexie`. Dev dependencies unchanged. Adding anything else requires asking.
- Existing hard rules remain: subjects are public entities only; a claim cannot be saved without at least one evidence link whose excerpt is non-empty after trimming; `confidence` is an integer 0–100; all timestamps are ISO 8601; pure domain functions take `now: Date` when time is needed and never call `Date.now()` themselves; ids are `crypto.randomUUID()`; no computed lean, score, or verdict about a subject anywhere; dates in headers/inputs are `YYYY-MM-DD`; TypeScript strict; `npm test`, `npm run typecheck`, and `npm run build` pass before every commit.
- Capture file shape is versioned and stable: `version: 1`; two error messages only: `malformed capture file` and `unsupported capture version`. Source URLs and non-null archive URLs must be `http(s)` URLs. `publishedAt` is `YYYY-MM-DD` or `null`. Claim text, falsifier, publisher, excerpt, and origin key must be non-blank.
- Human gate is structural: `suggestedConfidence` and `suggestedTier` in a capture file are hints only. A review draft always starts with `confidence: ''` and each source's `tier: ''`; validation rejects a draft until the reviewer sets an integer confidence 0–100 and chooses a tier for every source. Accepting uses the transactional repository; rejecting writes nothing.
- Pending suggestions exist only in React memory. There is no stored proposal table and no Dexie/workspace version bump. Accepted rows are ordinary `Claim` / `Source` / `EvidenceLink` rows (`author` and `notes` are `null`, matching the existing claim form).
- Existing `ClaimEntry` is refactored to use the same transactional `createClaimWithEvidence` repository function without changing its UI behavior or gating.
- UI tasks are verified by hand or headless browser with temp artifacts kept inside the project (`.cache/tmp` or `node_modules/.cache`), then removed. Leave no running dev server, listeners, `dist/`, or temp files.

## Review Focus

1. A capture file's `suggestedConfidence` and `suggestedTier` never prefill the editable confidence or tier fields; the draft clears both, and Accept is disabled plus `draftToClaimInput` returns `null` until the human sets them. Pinned in Tasks 2 and 4.
2. Importing a valid capture file writes nothing to IndexedDB; only Accept writes (within one transaction); Reject leaves no rows. Pinned in Tasks 2, 3, and 4.
3. One candidate with two proposed sources requires a tier for both; one missing tier blocks accept. Duplicate claim ids in one file are malformed. Pinned in Tasks 1 and 2.
4. `createClaimWithEvidence` rejects missing evidence, blank text/falsifier/excerpts, and invalid confidence without writing any claim/source/evidence row; a forced inner failure rolls back the claim; a valid call loads back through `loadDossier`. Pinned in Task 3.
5. The existing `ClaimEntry` still saves, resets, and gates exactly as before after the refactor to `createClaimWithEvidence`. Pinned in Task 3 manual check.
6. `subjectHint` is display-only and never auto-selects or changes a subject; import and acceptance happen only inside the currently open dossier and attach to that subject. Pinned in Task 4.
7. Malformed JSON and version-2 capture files surface `malformed capture file` / `unsupported capture version` verbatim and leave the dossier and file input clean; no external network requests are made. Pinned in Tasks 1 and 4.

---

## File Structure

```
docs/superpowers/capture-file-format.md       stable capture JSON shape + rules + example
docs/superpowers/capture-agent-prompt.md      reusable external-agent prompt for producing capture files
README.md                                     modified: Assisted capture feature + docs links
src/domain/types.ts                           + EvidenceInput, ClaimWithEvidenceInput
src/domain/capture.ts                         capture file interfaces + parseCaptureFile
src/domain/capture.test.ts
src/domain/captureReview.ts                   drafts, human-gate validation, draftToClaimInput
src/domain/captureReview.test.ts
src/db/repos.ts                               + createClaimWithEvidence transaction
src/db/claims.test.ts                         new repository tests
src/ui/ClaimEntry.tsx                         uses createClaimWithEvidence
src/ui/CaptureReview.tsx                      import + review + accept/reject panel
src/ui/DossierView.tsx                        mounts CaptureReview
```

Each `src/domain/*.ts` has a sibling `*.test.ts`; UI code is manually verified. No file is removed or renamed.

---

### Task 1: Capture file schema and parser

**Files:**
- Create: `src/domain/capture.ts`, `src/domain/capture.test.ts`

**Interfaces:**
- Consumes: `Dimension`, `Relation`, `SourceTier`, `Strength`, `Volatility` from `src/domain/types.ts`.
- Produces in `src/domain/capture.ts`:

```ts
export interface CaptureSourceProposal {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  excerpt: string;
  originKey: string;
  relation: Relation;
  strength: Strength;
  suggestedTier: SourceTier | null;
}
export interface CaptureClaimProposal {
  id: string;
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  falsifier: string;
  suggestedConfidence: number | null;
  sources: CaptureSourceProposal[];
}
export interface CaptureFile {
  version: 1;
  id: string;
  title: string;
  subjectHint: string | null;
  claims: CaptureClaimProposal[];
}
export function parseCaptureFile(text: string): CaptureFile;
```

**Pinned validation:**

- Invalid JSON, non-object root, or array root → `new Error('malformed capture file')`.
- After parsing an object, `version !== 1` → `new Error('unsupported capture version')`.
- Blank/missing `id` or `title`; `subjectHint` present but not `null` and not a non-blank string → `malformed capture file`. An empty string `subjectHint` is rejected; only `null` or non-blank text is allowed.
- `claims` must be a non-empty array; each claim needs non-blank unique `id`, non-blank `text`, non-blank `falsifier`, valid `dimension`, valid `volatility`, `suggestedConfidence` either `null` or an integer 0–100, and a non-empty `sources` array.
- Each source: `url` must be a non-blank `http(s)` URL (validated with `new URL`, protocol `http:` or `https:`); `publisher`, `excerpt`, and `originKey` must be non-blank; `publishedAt` is `null` or matches `^\d{4}-\d{2}-\d{2}$`; `archiveUrl` is `null` or a valid `http(s)` URL; `relation` is `supports | contradicts`; `strength` is `direct | corroborating | circumstantial`; `suggestedTier` is `null` or one of the five `SourceTier` values.
- Every validation failure other than the two pinned error messages throws `malformed capture file`. The parser returns the parsed values unchanged (UI review trims on save).

- [x] **Step 1: Write `src/domain/capture.test.ts` (failing)**

```ts
it('parses a valid capture file with multiple claims, sources, nulls, and suggestions')
it('throws "unsupported capture version" for a version of 2')
it('throws "malformed capture file" for invalid JSON, non-object roots, or missing/empty claims')
it('throws "malformed capture file" for blank id, title, claim id, text, falsifier, publisher, excerpt, or origin key')
it('throws "malformed capture file" for invalid dimension, volatility, relation, or strength')
it('throws "malformed capture file" for non-http(s) URLs, non-null bad archive URLs, or bad published dates')
it('throws "malformed capture file" for invalid suggestedConfidence or suggestedTier')
it('throws "malformed capture file" for duplicate claim ids or empty sources')
it('rejects an empty-string subjectHint but accepts null or non-blank text')
```

Use a valid fixture with a `subjectHint`, two claims (one with two sources), one `suggestedConfidence: null`, and one result assertion matching the fixture field-for-field. Include a boundary claim with `suggestedConfidence: 0` and `100` accepted, and `-1`, `101`, `50.5`, `"50"` rejected as malformed.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/capture.test.ts`
Expected: FAIL — cannot resolve `./capture`.

- [x] **Step 3: Implement `src/domain/capture.ts`**

Use small pure helpers (`isRecord`, `nonBlankString`, `isHttpUrl`, `isDateString`) mirroring the validation style in `src/domain/pack.ts`. No I/O, no clock reads.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/capture.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/capture.ts src/domain/capture.test.ts
git commit -m "feat: capture file schema and parser"
```

---

### Task 2: Capture review rules (structural human gate)

**Files:**
- Modify: `src/domain/types.ts`
- Create: `src/domain/captureReview.ts`, `src/domain/captureReview.test.ts`

**Interfaces:**
- Add to `src/domain/types.ts`:

```ts
export interface EvidenceInput {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  tier: SourceTier;
  originKey: string;
  excerpt: string;
  relation: Relation;
  strength: Strength;
}
export interface ClaimWithEvidenceInput {
  subjectId: string;
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  confidence: number;
  falsifier: string;
  evidence: EvidenceInput[];
}
```

- Create in `src/domain/captureReview.ts`:

```ts
export interface CaptureSourceDraft {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  excerpt: string;
  originKey: string;
  relation: Relation;
  strength: Strength;
  tier: SourceTier | '';   // empty until the human chooses a tier
}
export interface CaptureClaimDraft {
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  falsifier: string;
  confidence: string;        // empty until the human sets it
  sources: CaptureSourceDraft[];
}
export function draftFromProposal(proposal: CaptureClaimProposal): CaptureClaimDraft;
export function captureDraftErrors(draft: CaptureClaimDraft): string[];
export function draftToClaimInput(
  subjectId: string,
  draft: CaptureClaimDraft,
): ClaimWithEvidenceInput | null;
```

**Pinned behavior:**

- `draftFromProposal` copies `text`, `dimension`, `volatility`, `falsifier`, and per source `url`, `publisher`, `publishedAt`, `archiveUrl`, `excerpt`, `originKey`, `relation`, `strength`; it always sets `confidence: ''` and each source `tier: ''` regardless of `suggestedConfidence` / `suggestedTier`.
- `captureDraftErrors` returns messages in this order; an empty array means the draft is acceptable:
  - `claim text is required`
  - `falsifier is required`
  - `confidence must be an integer 0-100`
  - `at least one evidence source is required`
  - for each source at 1-based index `i`:
    - `evidence ${i}: choose a tier.`
    - `evidence ${i}: enter an http(s) URL.`
    - `evidence ${i}: publisher is required.`
    - `evidence ${i}: excerpt is required.`
    - `evidence ${i}: origin key is required.`
    - `evidence ${i}: published date must be YYYY-MM-DD.`
    - `evidence ${i}: archive URL must be an http(s) URL.`
  - Confidence validation: trimmed value matches `/^\d{1,3}$/` and `Number(value)` is between 0 and 100 inclusive. Dates: non-null value matches `/^\d{4}-\d{2}-\d{2}$/`; blank/null date is allowed. URLs: trimmed value must parse as `http:` or `https:`. Blank/whitespace-only text/falsifier/publisher/excerpt/origin key are rejected. `sources` empty triggers only the "at least one" message (no per-source messages).
- `draftToClaimInput` returns `null` whenever `captureDraftErrors(draft)` is non-empty. Otherwise it returns trimmed strings and `confidence: Number(draft.confidence.trim())`; each source tier is cast as `SourceTier` (guaranteed non-empty by validation), blank optional strings become `null` during draft construction/UI, and relations/strengths are passed through.

- [x] **Step 1: Write `src/domain/captureReview.test.ts` (failing)**

```ts
it('builds a draft from a proposal but leaves confidence and every tier empty')
it('does not copy suggestedConfidence or suggestedTier into the draft')
it('returns a complete ClaimWithEvidenceInput once confidence and all tiers are set')
it('returns null when confidence or any source tier is missing and reports the pinned errors')
it('rejects non-integer, negative, and over-100 confidence values')
it('requires non-blank claim text, falsifier, publisher, excerpt, and origin key')
it('requires http(s) URLs, valid non-null archive URLs, and YYYY-MM-DD published dates')
it('requires at least one source and emits only the no-sources error for an empty list')
it('trims text fields and converts the confidence string to a number')
```

Assert the exact error messages and order from the pinned list, and assert a two-source draft with one tier blank returns `null` with exactly the missing-tier error for that source.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/captureReview.test.ts`
Expected: FAIL — cannot resolve `./captureReview` (and missing new types).

- [x] **Step 3: Implement the types and `src/domain/captureReview.ts`**

Use only existing types and pure helpers. Do not import the capture parser into this module; expose the suggestion fields only via `CaptureClaimProposal` inputs.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/captureReview.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/types.ts src/domain/captureReview.ts src/domain/captureReview.test.ts
git commit -m "feat: capture review rules enforce human confidence and tier"
```

---

### Task 3: Transactional claim creation and ClaimEntry refactor

**Files:**
- Modify: `src/db/repos.ts`, `src/ui/ClaimEntry.tsx`
- Create: `src/db/claims.test.ts`

**Interfaces:**
- Add to `src/db/repos.ts`:

```ts
export async function createClaimWithEvidence(input: ClaimWithEvidenceInput): Promise<Claim>;
```

- Consumes: `ClaimWithEvidenceInput`, `EvidenceInput`, `Claim`, `Source`, `EvidenceLink`, existing `now()` / `newId()` helpers, `db`.
- Behavior:
  - Validate before opening the transaction: `text.trim()` and `falsifier.trim()` non-empty, `confidence` integer 0–100, `evidence.length >= 1`, each evidence `url.trim()` is an `http(s)` URL, `publisher.trim()` and `originKey.trim()` non-empty, `excerpt.trim()` non-empty, and each non-null `publishedAt` matches `YYYY-MM-DD`. Throw pinned messages: `claim text is required`, `falsifier is required`, `confidence must be an integer 0-100`, `claim requires at least one evidence link`, `evidence URL must be an http(s) URL`, `evidence publisher is required`, `evidence origin key is required`, `excerpt is required`, `published date must be YYYY-MM-DD`. No writes occur on validation failure.
  - In one `db.transaction('rw', db.claims, db.sources, db.evidence, async () => { ... })`, create the Claim (`createdAt: now()`, `subjectId`, trimmed fields) and for each evidence input create a Source (`retrievedAt: now()`, `author: null`, `notes: null`, trimmed source fields, blank optional archive/date normalized to `null`) and an EvidenceLink (`claimId`, `sourceId`, trimmed excerpt, relation, strength), using `db.claims.add`, `db.sources.add`, `db.evidence.add` inside the transaction. Return the created `Claim`.
  - Keep `createClaim`, `createSource`, `createEvidence`, and all other repository functions unchanged for compatibility.
- Refactor `src/ui/ClaimEntry.tsx`: replace the sequence of `createClaim` → `createSource` loop → `createEvidence` loop in `handleSubmit` with one call to `createClaimWithEvidence` mapped from the existing `rows`; keep `canSave` gating, trimming, field reset, last-tier carry-over, error message fallback, and `onSaved` behavior identical. Remove now-unused repo imports from that file.

- [x] **Step 1: Write `src/db/claims.test.ts` (failing)**

```ts
it('creates a claim, its sources, and its evidence links in one transaction and loadDossier wires them back')
it('rejects missing evidence, blank text, blank falsifier, blank publisher/origin/excerpt, non-http URLs, bad dates, and invalid confidence without writing any rows')
it('rolls back the claim and any earlier source rows when an inner write fails')
```

Use `beforeEach(async () => { await db.delete(); await db.open(); })` and fake-indexeddb. Create a subject first with `createSubject`. For the rollback test, spy on `db.evidence.add` with `vi.spyOn(db.evidence, 'add').mockRejectedValueOnce(new Error('boom'))`, call `createClaimWithEvidence`, expect rejection, restore the spy, and assert `db.claims.count()`, `db.sources.count()`, and `db.evidence.count()` are all 0. If Dexie's spy behavior differs on this host, use an equivalent forced-failure injection inside the transaction while preserving the assertion that all three tables stay empty.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/db/claims.test.ts`
Expected: FAIL — `createClaimWithEvidence` missing.

- [x] **Step 3: Implement the repo function and refactor ClaimEntry**

Ensure all validation messages match the pinned list. Use sequential `add` calls inside the transaction (not outside) so rollback covers everything. For ClaimEntry, pass `author: null`/`notes: null` via the repo function (not in `EvidenceInput`).

- [x] **Step 4: Run to verify pass and manual ClaimEntry check**

Run: `npm test` and `npm run typecheck`; then run `npm run dev`, open the app, create or open a subject, add a claim with two evidence rows, save, and verify the claim appears with both evidence lines and the form resets while keeping the last-used tier. Confirm save stays disabled for blank text/falsifier or an empty excerpt. Stop the dev server and remove `dist/` or temp artifacts.

- [x] **Step 5: Commit**

```bash
git add src/db/repos.ts src/ui/ClaimEntry.tsx src/db/claims.test.ts
git commit -m "feat: transactional claim creation with evidence"
```

---

### Task 4: Capture review UI in the dossier

**Files:**
- Create: `src/ui/CaptureReview.tsx`
- Modify: `src/ui/DossierView.tsx`

**Interfaces:**
- Default export `CaptureReview({ subjectId, onAccepted }: { subjectId: string; onAccepted: () => void })`.
- Consumes: `parseCaptureFile`, `CaptureFile`, `CaptureClaimProposal` from Task 1; `draftFromProposal`, `captureDraftErrors`, `draftToClaimInput`, `CaptureClaimDraft`, `CaptureSourceDraft` from Task 2; `createClaimWithEvidence` from Task 3.
- In `DossierView`, import `CaptureReview` and render `<CaptureReview subjectId={subjectId} onAccepted={reload} />` right after the export-reminder block and before the dimension sections. Keep `ClaimEntry` and `CalibrationPanel` unchanged in position.

**UI behavior:**

- Render a `.panel` section titled `Assisted capture` with an `Import capture file` button and a hidden `<input type="file" accept=".json,application/json" aria-label="Capture file">`. Reset the file input's value after every selection.
- On change, read `file.text()`, call `parseCaptureFile(text)`, and show errors verbatim in a `role="alert"` `.error` paragraph (`malformed capture file` / `unsupported capture version`) without changing the current pending review list or writing any DB rows.
- On a valid file, keep the `CaptureFile` and a `remaining: CaptureClaimProposal[]` list in React state only. Display the file `title` and, when present, `Prepared for: <subjectHint>` (display only; never switch or match subjects). The confirmed target is always the current dossier's `subjectId`.
- For each remaining proposal, render a `ProposalCard` keyed by `${captureFile.id}:${proposal.id}` with local draft state initialized by `draftFromProposal(proposal)`:
  - Editable fields: claim text (`textarea`), dimension (`select` of the five values), volatility (`select` of the three values), falsifier (`input`), confidence (`<input type="number" min={0} max={100} step={1}>`) whose value starts `''` and is bound to `draft.confidence`; show a field hint `Suggested: <n>` or `Suggested: none` when `proposal.suggestedConfidence` is non-null.
  - For each proposed source, editable fields: URL, publisher, tier select with a blank first option `<option value="">Choose tier…</option>` bound to `draft source tier` (must start `''`), origin key, published date (`<input type="date">` converting empty string to `null`), archive URL, excerpt (`textarea`), relation select (`supports`/`contradicts`), strength select (`direct`/`corroborating`/`circumstantial`). Show `Suggested tier: <tier>` when `suggestedTier` is non-null; it is a hint only, never a selected value.
  - Compute `const errors = captureDraftErrors(draft)`. Render the error strings in a `.error` list while incomplete. `Accept claim` is disabled when `errors.length > 0` or while saving; `Reject` is always available unless saving.
  - On Accept: call `const input = draftToClaimInput(subjectId, draft)`; if `null`, return. Set saving, `await createClaimWithEvidence(input)`, remove the proposal from `remaining`, show a status notice, call `onAccepted()`, clear the local notice on next action. Catch errors into a `role="alert"` message; finally clear saving.
  - On Reject: remove the proposal from `remaining` and discard it; no repository function is called. Show a short status notice.
  - When `remaining` becomes empty, show `All suggestions reviewed.`; the import button remains available for another file. Importing a new file replaces the capture file and remaining list.
- No new CSS framework or dependency; reuse existing `.panel`, `.subject-form`, `.form-grid`, `.field`, `.field-hint`, `.error`, `.muted`, button classes and tokens. No App header changes.

- [x] **Step 1: Implement `src/ui/CaptureReview.tsx` and modify `src/ui/DossierView.tsx`**

Use stable `htmlFor` ids including the proposal id (e.g. `capture-${proposal.id}-confidence`) to avoid duplicate ids. Keep the source row list static per proposal (no add/remove row controls required; the reviewer can edit every proposed field or reject the whole candidate).

- [x] **Step 2: Verify by hand or headless browser**

Run `npm run dev` and open the app (use a temp capture JSON file under `.cache/tmp/` and remove it afterward):
- Open a subject dossier; the `Assisted capture` panel appears above the dimension sections.
- Import malformed JSON → `malformed capture file` in an alert; import a version-2 file → `unsupported capture version`; the dossier claim count and network/DB state are unchanged.
- Import a valid capture file with two candidate claims (one with two sources). Before accepting, export workspace or inspect counts: no claim/source/evidence was added; confidence and all tiers are blank despite suggested values; helper hints show the suggestions; `Accept claim` is disabled and errors name confidence and each missing tier.
- On the two-source candidate, choose a tier for only one source; Accept remains disabled. Set confidence and both tiers; Accept becomes enabled.
- Edit a field (e.g. falsifier or excerpt) before accepting and confirm the edited value is what appears in the dossier. Click `Accept claim`: the dossier reloads and shows the new claim with its evidence; the candidate leaves the remaining list; no external network requests occur.
- Reject the other candidate: it disappears and no claim/source/evidence row is added.
- Reload the page: the accepted claim persists; pending suggestions are gone (memory-only by design).
- Stop the dev server; remove temp files, `dist/`, and any throwaway browser profile.

- [x] **Step 3: Build check and commit**

Run: `npm run typecheck && npm run build`

```bash
git add src/ui/CaptureReview.tsx src/ui/DossierView.tsx
git commit -m "feat: assisted capture review panel in dossier"
```

---

### Task 5: Capture format docs, external agent prompt, and README

**Files:**
- Create: `docs/superpowers/capture-file-format.md`, `docs/superpowers/capture-agent-prompt.md`
- Modify: `README.md`

**Content requirements:**

- `docs/superpowers/capture-file-format.md`:
  - Explain that a capture file is content produced outside the app (by an agent or the researcher), versioned, and imported locally; the app makes no network or LLM calls.
  - Show the exact valid JSON example matching Task 1: `version: 1`, `id`, `title`, `subjectHint` (string or null), `claims` with `id`, `text`, `dimension`, `volatility`, `falsifier`, `suggestedConfidence` (number 0–100 or null), and `sources` with `url`, `publisher`, `publishedAt`, `archiveUrl`, `excerpt`, `originKey`, `relation`, `strength`, `suggestedTier`.
  - Document validation rules/error messages (`malformed capture file`, `unsupported capture version`), the allowed enum values, `YYYY-MM-DD` dates, `http(s)` URL requirement, unique claim ids per file, and non-empty claim/source arrays.
  - Document the review workflow: suggested confidence/tier are hints only; the reviewer must set confidence and every source tier; edits are allowed; Accept writes atomically to the currently open subject; Reject discards; pending proposals are memory-only and disappear on reload; accepted sources store `author`/`notes` as null like manual entry.
  - Include a sample skeleton and a checklist for authors (public subjects only, real public URLs and exact excerpts, no invented quotes or citations, use suggestion fields as hints, one originKey per underlying story).
- `docs/superpowers/capture-agent-prompt.md`:
  - A copy-paste prompt for an external research agent/LLM to produce one capture file for a named public subject and optional focus areas. It must instruct the agent to: research only public sources; never invent URLs, dates, or excerpts; quote exact excerpts; propose candidate claims with dimension/volatility/falsifier; propose sources with relation/strength/originKey/suggestedTier; supply `suggestedConfidence` only as a hint; return only one JSON object matching `capture-file-format.md` (no prose); omit claims lacking evidence; never include private individuals or non-public material.
  - Include the JSON skeleton and validation reminders inline so the prompt is self-contained.
- `README.md`:
  - Add an `Assisted capture` feature subsection (or bullets under the evidence ledger section) describing importing a versioned capture file, mandatory human set of confidence/tier, accept/reject behavior, no network/LLM in the app, and that pending suggestions are memory-only.
  - Add documentation links for `docs/superpowers/capture-file-format.md` and `docs/superpowers/capture-agent-prompt.md`; add Plan 3 and Plan 3 task-runner prompt links in the Documentation section if not already present; add the new domain/UI files to the Project structure block if present; update the README's feature list without disturbing existing links.

- [x] **Step 1: Write the format doc and agent prompt**

Make the example JSON parse cleanly against the Task 1 shape (same field names, enums, and URL/date rules). Keep all example URLs on reserved `.example`/`.invalid` hosts so the doc itself contains no live external URLs.

- [x] **Step 2: Update README**

Keep existing sections/links intact; add the new feature text and docs links. Verify every relative markdown link target exists.

- [x] **Step 3: Verify and commit**

Run: `npm test` and `npm run typecheck` (docs only must not disturb the codebase); check the docs' JSON example with a quick parse or note against `parseCaptureFile` rules. No UI server needed.

```bash
git add docs/superpowers/capture-file-format.md docs/superpowers/capture-agent-prompt.md README.md
git commit -m "docs: document assisted capture format and agent prompt"
```

---

## Self-Review

**Spec coverage.** The spec's Approaches considered #3 / phase-two target (Assisted Capture) → Tasks 1–5: versioned proposal files parsed pure, mandatory human review setting confidence and every source tier, atomic acceptance into the selected subject dossier, reject discards, external-agent prompt documented. Non-goals hold by construction: no backend, no network calls, no crawling, no API keys, no in-app LLM; nothing enters the dossier unreviewed; no generated prose briefs and no computed subject verdicts. Red-team mode was already delivered in Plan 2 and is untouched.

**Pinned decisions.** Capture file is subject-agnostic content with a display-only `subjectHint`; review happens only inside the currently open dossier using its `subjectId`; suggestions are hints only and are never prefilled into confidence/tier; pending proposals live in React memory only (no new table/workspace version); accepted rows use the new atomic `createClaimWithEvidence` repository; `ClaimEntry` is refactored to the same transaction path; source `author`/`notes` remain `null` like existing entry; capture file/docs examples use reserved `.example`/`.invalid` hosts.

**Type consistency.** `CaptureFile`, `CaptureClaimProposal`, `CaptureSourceProposal`, `CaptureClaimDraft`, `CaptureSourceDraft`, `EvidenceInput`, `ClaimWithEvidenceInput`, `parseCaptureFile`, `draftFromProposal`, `captureDraftErrors`, `draftToClaimInput`, and `createClaimWithEvidence` are declared once and referenced by later tasks. Error message strings in Task 1/2/3 tests match the pinned lists. Card/dossier/brief/drill/pack/workspace modules are not modified except for the additive `ClaimWithEvidenceInput`/`EvidenceInput` types.

**Proportion.** Five tasks: two pure domain tasks with TDD, one repository task with rollback tests plus a small ClaimEntry refactor, one thin UI task with manual verification, and one documentation task. No dependency changes, no Dexie schema change, no workspace version bump, no App navigation change.

**Existing-test note.** Existing core-ledger, drill, pack, workspace, and UI tests should remain untouched and passing. Task 3 adds `src/db/claims.test.ts`; old repository functions remain exported and unchanged. Task 4 mounts a new panel in `DossierView`; existing claim entry/calibration/brief export contracts unchanged.
