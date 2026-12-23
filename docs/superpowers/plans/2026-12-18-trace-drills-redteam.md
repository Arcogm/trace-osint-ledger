# Tracey Drills and Red-Team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Tracey ledger into something that sticks: spaced-repetition drills generated from each dossier, and a red-team mode where synthetic claims are marked real or fake, scored immediately, and missed tells become drill cards.

**Architecture:** Pure domain modules (`drill.ts`, `pack.ts`) hold card generation, Leitner scheduling, pack validation, accuracy, and missed-card mapping; all are unit-tested with no browser. Dexie/IndexedDB gains two tables (`drillStates`, `attempts`) in a schema version-2 migration, and the workspace JSON becomes version 2 while parsing/upgrading version 1. React views remain thin: a global Drills view and a Red-team view loaded from bundled `public/packs/*.json` content or a picked file.

**Tech Stack:** Existing stack — Vite, React, TypeScript (strict), Dexie 4, Vitest, fake-indexeddb. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md` (goals 4 and 5; domain model; calibration/anti-goals constraints carry over).

**Scope note:** Plan 1 (`docs/superpowers/plans/2026-12-16-trace-core-ledger.md`) is complete. This plan covers only spec goals 4 (retention/drills) and 5 (red-team packs) plus the storage/workspace changes they require. Do not redo core-ledger tasks.

**Ledger slug:** `drills-redteam` (`.superpowers/sdd/drills-redteam/`).

## Global Constraints

- No backend, no auth, no API keys, no external network calls. Bundled packs are same-origin static files fetched from `public/packs/`; nothing contacts an external host at runtime.
- Runtime dependencies limited to `react`, `react-dom`, `dexie`. Dev dependencies unchanged. Adding anything else requires asking.
- Existing hard rules remain: subjects are public entities only; a claim cannot be saved without an evidence link whose excerpt is non-empty after trimming; `confidence` is an integer 0–100; all timestamps are ISO 8601 strings; pure domain functions take `now: Date` and never call `Date.now()` themselves; ids are `crypto.randomUUID()`; no computed lean, score, or verdict about a subject anywhere in the UI or exports; dates in filenames/headers are `YYYY-MM-DD`; TypeScript strict; `npm run typecheck` passes before every commit.
- Drills: card content is always derived from the dossier or pack JSON and never stored. Only `DrillState` is stored. `cardKey` uses stable ids only, never text or flag state: `claim:<claim_id>:evidence`, `claim:<claim_id>:source-tier`, `subject:<subject_id>:single-origin`, `pack:<pack_id>:<pack_claim_id>:tell`. `dueAt` is the sole scheduling authority; there is no `reviewDue` on `Claim`.
- Leitner scheduling is pinned: boxes 1–5 with intervals in days `{ 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 }`. An unseen card is treated as box 1. A correct answer promotes one box capped at 5; a wrong answer resets to box 1. `dueAt` is `now + BOX_INTERVAL_DAYS[newBox]` days. A card is due when unseen or `dueAt <= now`.
- Red-team: packs are content, not code. Synthetic subjects only — never real people presented as fake. Fake claims use synthetic publishers and dead URLs on reserved `.invalid` hosts. No external URLs are fetched. The pack JSON shape is versioned, documented, and stable. No in-app authoring. Every attempt persists. The starter pack has at least 25 claims covering all six fake tells.
- Dexie schema version 2 adds `drillStates` and `attempts` without losing existing `version(1)` data. Workspace JSON is version 2 and `parseWorkspace` upgrades version 1 files by filling empty new tables.
- `npm test`, `npm run typecheck`, and `npm run build` pass before each commit. UI tasks are verified by hand (headless browser or Vite dev server), leaving no running processes, listeners, `dist/`, or temp files.

## Review Focus

1. An unseen card is due immediately; a card with `dueAt` in the future is not due; wrong resets box to 1 with a 1-day due date; correct at box 5 stays box 5 with a 30-day due date. Pinned in Task 1.
2. Two wrong attempts at the same pack claim produce exactly one pack drill card keyed `pack:<pack_id>:<pack_claim_id>:tell`; correct attempts and unknown packs/claims produce none. Pinned in Task 2.
3. Deleting a subject deletes its claim and subject drill states (`claim:<id>:evidence`, `claim:<id>:source-tier`, `subject:<id>:single-origin`) but leaves unrelated states, pack drill states, and all attempts intact. Pinned in Task 3.
4. A version 1 workspace still imports (upgraded with empty `drillStates`/`attempts`); version 2 round-trips all seven arrays; version 3 is rejected with `unsupported workspace version`. Pinned in Task 4.
5. Starter pack has >= 25 claims, all six fake tell kinds appear, fake claim URLs end in `.invalid`, and all URLs use reserved `.invalid`/`.example` hosts. Pinned in Task 5.
6. A wrong red-team verdict creates a persisted attempt and makes the missed-claim card appear due in Drills; a correct verdict does not. Pinned in Tasks 2 and 7.
7. The drill answer stays hidden until the user clicks "Show answer", and reloading the page preserves schedules and attempts. Pinned in Tasks 6/7 manual checks.

---

## File Structure

```
public/packs/index.json             manifest of bundled pack filenames
public/packs/starter.json           starter red-team pack (>=25 claims, all 6 tells)
public/packs/README.md              stable pack JSON shape and authoring rules
src/domain/types.ts                 + DrillBox, DrillResult, Verdict, DrillState, Attempt
src/domain/drill.ts                 drill card generation + Leitner scheduling
src/domain/drill.test.ts
src/domain/pack.ts                  pack schema/parse, manifest parse, accuracy, missed cards
src/domain/pack.test.ts
src/domain/workspace.ts             Workspace v2 + v1 upgrade
src/domain/workspace.test.ts
src/domain/starterPack.test.ts      validates the committed starter pack + manifest
src/test/node-fs.d.ts               minimal readFileSync declaration for the starter test
src/db/db.ts                        Dexie version 2 migration
src/db/repos.ts                     drill/attempt CRUD, cascade, workspace v2 export/import
src/db/repos.test.ts                existing core tests (must keep passing)
src/db/drills.test.ts               new persistence, migration, cascade, workspace-v2 tests
src/ui/usePacks.ts                  fetch bundled manifest/packs at startup; add picked pack
src/ui/DrillView.tsx                global due-drill review view
src/ui/RedTeamView.tsx              pack picker, real/fake verdict flow, tells, accuracy
src/ui/App.tsx                      view navigation for Drills and Red team; packs state
```

Each `src/domain/*.ts` has a sibling `*.test.ts`; UI code is manually verified.

---

### Task 1: Drill cards and Leitner scheduling

**Files:**
- Modify: `src/domain/types.ts`
- Create: `src/domain/drill.ts`, `src/domain/drill.test.ts`

**Interfaces:**
- Produces in `types.ts`:

```ts
export type DrillBox = 1 | 2 | 3 | 4 | 5;
export type DrillResult = 'correct' | 'wrong';
export type Verdict = 'real' | 'fake';
export interface DrillState {
  cardKey: string;
  box: DrillBox;
  dueAt: string;
  lastResult: DrillResult;
}
export interface Attempt {
  id: string;
  packId: string;
  packClaimId: string;
  verdict: Verdict;
  correct: boolean;
  at: string;
}
```

- Produces in `drill.ts`:

```ts
export type DrillCardKind = 'claim-evidence' | 'claim-source-tier' | 'subject-single-origin' | 'pack-tell';
export interface DrillCard {
  key: string;
  kind: DrillCardKind;
  prompt: string;
  answer: string;
}
export const BOX_INTERVAL_DAYS: Record<DrillBox, number>; // { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 }
export function generateDrillCards(dossier: Dossier, now: Date): DrillCard[];
export function dueCards(cards: DrillCard[], states: DrillState[], now: Date): DrillCard[];
export function nextDrillState(
  cardKey: string,
  current: DrillState | undefined,
  result: DrillResult,
  now: Date,
): DrillState;
```

**Pinned card generation** (from `Dossier` only; `now` is used for `auditDossier`):

- For each claim in `dossier.claims` order:
  1. Evidence card, always: key `claim:${claim.id}:evidence`, kind `claim-evidence`, prompt
     `What is the strongest evidence for this claim?\n\nClaim: ${claim.text}`.
     Answer items, in `dossier.evidence` order, skipping missing sources:
     `- ${source.tier} — ${source.publisher}: "${link.excerpt}"`
     If no linked source exists, answer is `- No evidence recorded.`
  2. Source-tier card, only if the claim has at least one linked source: key `claim:${claim.id}:source-tier`, kind `claim-source-tier`. Choose the highest-tier linked source; rank `primary` 0, `secondary` 1, `press_release` 2, `social` 3, `self_published` 4; ties use the earliest evidence link. Prompt
     `What tier is this source, and what would corroborate it?\n\nClaim: ${claim.text}\nSource: ${source.publisher} — ${source.url}`.
     Answer lines:
     `Tier: ${source.tier}\nOrigin key: ${source.originKey}\nCorroborate with an independent primary or secondary source that does not share this origin key.`
- After all claim cards, one subject card: key `subject:${subject.id}:single-origin`, kind `subject-single-origin`, prompt `Which of your open claims are single-origin?`. "Open" means not resolved (`resolved_true`, `resolved_false`) and not `retracted`. Answer: in `claims` order, for each open claim whose `auditDossier(dossier, now)` flags include `single-origin`, the line `- ${claim.text} — single-origin`; if none, `- None.`

**Pinned scheduling:**

- `dueCards` preserves input order. A card is due when it has no state or `new Date(state.dueAt).getTime() <= now.getTime()`.
- `nextDrillState`: base box is `current?.box ?? 1`; correct → `Math.min(5, base + 1)`, wrong → `1`; `dueAt` is `new Date(now.getTime() + BOX_INTERVAL_DAYS[box] * 86_400_000).toISOString()`; returns `{ cardKey, box, dueAt, lastResult: result }`.

- [x] **Step 1: Write `src/domain/drill.test.ts` (failing)**

Tests (fixed `now = new Date('2026-12-18T00:00:00Z')`; helper `day(n)` adds `n * 86_400_000` ms):

```ts
it('generates an evidence card for every claim listing linked sources with tier and excerpt')
it('generates a source-tier card for every claim with a source, picking the highest tier and earliest tie')
it('skips the source-tier card when a claim has no linked source')
it('generates one single-origin card per subject listing open claims flagged single-origin')
it('excludes resolved and retracted claims from the single-origin card and returns "- None." when empty')
it('uses id-based card keys that do not change when claim text changes')
it('treats unseen cards as due and excludes cards whose dueAt is after now') // dueAt === now is included
it('promotes a correct unseen answer from box 1 to box 2 with a 3-day due date')
it('resets a wrong answer to box 1 with a 1-day due date')
it('caps promotion at box 5 and resets a wrong box 4 answer to box 1')
```

Assert the pinned prompt and answer strings for one evidence, source-tier, and single-origin card. The single-origin fixture has: one open claim with one supporting link sharing an origin key (included), one resolved claim with the same shape (excluded), and one claim with two distinct origins (not a flag).

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/drill.test.ts`
Expected: FAIL — cannot resolve `./drill` (and missing new types).

- [x] **Step 3: Implement `src/domain/types.ts` additions and `src/domain/drill.ts`**

Use `auditDossier` and `resolveStatus` from `./audit` and `./status` for the single-origin card; do not re-implement flag rules. No I/O, no `Date.now()`.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/drill.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/types.ts src/domain/drill.ts src/domain/drill.test.ts
git commit -m "feat: drill cards and Leitner scheduling"
```

---

### Task 2: Red-team pack schema, scoring, and missed-claim cards

**Files:**
- Create: `src/domain/pack.ts`, `src/domain/pack.test.ts`

**Interfaces:**
- Consumes: `SubjectKind`, `Verdict`, `Attempt` from Task 1; `DrillCard` from Task 1.
- Produces:

```ts
export type TellKind =
  | 'citation-mismatch'
  | 'impossible-date'
  | 'circular-sourcing'
  | 'uncited-statistic'
  | 'fabricated-headline'
  | 'retracted-claim';

export interface PackSubject {
  name: string;
  kind: SubjectKind;
  scopeNote: string;
}
export interface PackSource {
  publisher: string;
  url: string;
  publishedAt: string | null;
  excerpt: string;
}
export interface PackClaim {
  id: string;
  text: string;
  source: PackSource;
  truth: Verdict;
  tellKind: TellKind | null;
  tell: string;
}
export interface Pack {
  version: 1;
  id: string;
  title: string;
  subject: PackSubject;
  claims: PackClaim[];
}
export interface AttemptSummary {
  total: number;
  correct: number;
  accuracy: number;
}

export function parsePack(text: string): Pack;            // errors: 'malformed pack' | 'unsupported pack version'
export function parsePackManifest(text: string): string[]; // error: 'malformed pack manifest'
export function summarizeAttempts(attempts: Attempt[]): AttemptSummary;
export function packDrillCards(packs: Pack[], attempts: Attempt[]): DrillCard[];
```

**Pinned validation:**

- `parsePack`: invalid JSON, non-object root, missing/blank `id`/`title`, invalid `subject` (`name`/`scopeNote` blank, `kind` not one of the four `SubjectKind` values), non-array or empty `claims`, malformed claim/source fields, non-`real`/`fake` truth, blank `tell`, duplicate claim ids, a `fake` claim whose `tellKind` is missing/not one of the six, or a `real` claim whose `tellKind` is not `null` all throw `new Error('malformed pack')`. `record.version !== 1` throws `new Error('unsupported pack version')`.
- `parsePackManifest`: parses a JSON array of filenames that are non-empty basenames ending in `.json` (reject slashes/path traversal and non-strings) and returns them; otherwise throws `new Error('malformed pack manifest')`.
- `summarizeAttempts`: returns `{ total, correct, accuracy }` where `accuracy = total === 0 ? 0 : Math.round((correct / total) * 10000) / 10000`.
- `packDrillCards`: for every pack in input order and claim in pack order, emits one card if any attempt has `correct === false` and matches that `packId`/`packClaimId`. Multiple wrong attempts still yield one card; correct-only, unknown pack, and unknown claim ids yield none. Key `pack:${pack.id}:${claim.id}:tell`, kind `pack-tell`, prompt
  `What is the tell in this red-team claim?\n\nClaim: ${claim.text}\nSource: ${claim.source.publisher} — ${claim.source.url}`,
  answer `Truth: ${claim.truth}\nTell: ${claim.tell}`.

- [x] **Step 1: Write `src/domain/pack.test.ts` (failing)**

```ts
it('parses a valid pack with real and fake claims')
it('throws "unsupported pack version" for a version of 2')
it('throws "malformed pack" for invalid JSON, a missing claims array, or a bad truth value')
it('throws "malformed pack" for a fake claim without a valid tellKind or a real claim with one')
it('throws "malformed pack" for duplicate claim ids')
it('parses a manifest of json filenames and throws "malformed pack manifest" for non-json or path entries')
it('summarizes attempts with zero-safe accuracy, rounded to 4 decimals') // 2/3 → 0.6667; empty → 0/0/0
it('creates one stable-key pack drill card per wrongly answered pack claim')
```

Assert the pinned missed-card prompt/answer strings and that duplicate wrong attempts on one claim return a single card.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/pack.test.ts`
Expected: FAIL — cannot resolve `./pack`.

- [x] **Step 3: Implement `src/domain/pack.ts`**

Keep validation total (every failure throws the pinned message, never returns partial data). `packDrillCards` must use a collision-safe `(packId, packClaimId)` key internally, not string concatenation with `:`.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/pack.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/pack.ts src/domain/pack.test.ts
git commit -m "feat: red-team pack schema, scoring, and missed-claim drill cards"
```

---

### Task 3: Drill and attempt persistence, Dexie v2 migration, cascade

**Files:**
- Modify: `src/db/db.ts`, `src/db/repos.ts`
- Create: `src/db/drills.test.ts`

**Interfaces:**
- Modify `TraceDB`: constructor accepts an optional database name `constructor(name = 'trace')` (so migration can be tested on a throwaway DB name); keep the existing default `db = new TraceDB()`. Keep `this.version(1).stores({ ... existing five ... })`, then add:

```ts
this.version(2).stores({
  subjects: 'id, name',
  claims: 'id, subjectId',
  sources: 'id, url',
  evidence: 'id, claimId, sourceId',
  resolutions: 'id, claimId',
  drillStates: 'cardKey, dueAt',
  attempts: 'id, packId, packClaimId, at',
});
```

  Add fields `drillStates!: Table<DrillState, string>;` and `attempts!: Table<Attempt, string>;`.

- Add to `repos.ts`:

```ts
getDrillState(cardKey: string): Promise<DrillState | undefined>
listDrillStates(): Promise<DrillState[]>                       // all rows
saveDrillState(state: DrillState): Promise<void>               // upsert by cardKey
createAttempt(i: Omit<Attempt, 'id' | 'at'>): Promise<Attempt> // id = randomUUID, at = ISO now
listAttempts(): Promise<Attempt[]>                             // sorted oldest first by at
```

- Modify `deleteSubject(subjectId)`: include `db.drillStates` in the same read-write transaction and delete keys `claim:<claimId>:evidence` and `claim:<claimId>:source-tier` for every claim of the subject plus `subject:<subjectId>:single-origin`. Never touch `attempts` or unrelated/pack drill states.

- [x] **Step 1: Write `src/db/drills.test.ts` (failing)**

```ts
it('stores, updates, and lists drill states keyed by cardKey')
it('creates an attempt with a uuid and ISO at timestamp')
it('lists attempts oldest first by at')
it('migrates a version 1 database to version 2 without losing existing ledger rows')
it('deletes a subject its claim and subject drill states but keeps pack states, unrelated states, and attempts')
```

For the migration test use `new Dexie('trace-migration-test')` with the version-1 stores, insert a subject row, close, open `new TraceDB('trace-migration-test')`, assert the subject is still there and the `drillStates` table exists/empty; close and delete the throwaway DB. Every test uses fake-indexeddb.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/db/drills.test.ts`
Expected: FAIL — `db.drillStates`/`createAttempt` missing.

- [x] **Step 3: Implement `src/db/db.ts` and `src/db/repos.ts`**

Use the existing `now()`/`newId()` helpers. `saveDrillState` uses `db.drillStates.put(state)`. `createAttempt` adds `{ ...i, id: newId(), at: now() }`. `listAttempts` uses `db.attempts.orderBy('at').toArray()`.

- [x] **Step 4: Run to verify pass**

Run: `npm test` and `npm run typecheck`
Expected: existing 46+ tests still pass, new tests pass.

- [x] **Step 5: Commit**

```bash
git add src/db/db.ts src/db/repos.ts src/db/drills.test.ts
git commit -m "feat: persist drill schedules and red-team attempts with Dexie v2 migration"
```

---

### Task 4: Workspace v2 export and import

**Files:**
- Modify: `src/domain/workspace.ts`, `src/domain/workspace.test.ts`, `src/db/repos.ts`, `src/db/drills.test.ts`
- Consumes: `DrillState`, `Attempt` from Task 1; repository functions from Task 3.

**Interfaces:**
- `Workspace` becomes:

```ts
export interface Workspace {
  version: 2;
  exportedAt: string;
  subjects: Subject[];
  claims: Claim[];
  sources: Source[];
  evidence: EvidenceLink[];
  resolutions: Resolution[];
  drillStates: DrillState[];
  attempts: Attempt[];
}
```

- `parseWorkspace(text)`:
  - invalid JSON / non-object / array / non-string `exportedAt` → `malformed workspace`.
  - `version === 1`: validate the five core arrays are arrays; return an upgraded `Workspace` with `version: 2`, those arrays, and `drillStates: []`, `attempts: []`. Missing core tables still throw `malformed workspace`.
  - `version === 2`: validate all seven arrays; return the parsed workspace as-is.
  - any other version (including missing) → `unsupported workspace version`.
- `exportWorkspace(): Promise<Workspace>` reads all seven tables and returns `version: 2`.
- `importWorkspace(w): Promise<void>` replaces all seven tables (`subjects`, `claims`, `sources`, `evidence`, `resolutions`, `drillStates`, `attempts`) in one Dexie read-write transaction, clearing each then bulk-adding non-empty arrays.

- [x] **Step 1: Update failing tests**

In `src/domain/workspace.test.ts` update the fixture to a complete version 2 workspace containing one drill state and one attempt. Tests:

```ts
it('round-trips a version 2 workspace including drill states and attempts')
it('upgrades a version 1 workspace to version 2 with empty drillStates and attempts')
it('throws "unsupported workspace version" for a version of 3')
it('throws "malformed workspace" when a v2 table is missing')   // e.g. omit attempts
it('throws "malformed workspace" when a v1 core table is missing')
it('throws "malformed workspace" for invalid JSON')
```

Add to `src/db/drills.test.ts`:

```ts
it('exports and imports drill states and attempts through workspace v2')
```

which saves a state + attempt alongside core rows, exports, mutates/clears, imports, and asserts all seven tables match with no duplicates.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/workspace.test.ts src/db/drills.test.ts`
Expected: FAIL — workspace version 2 unsupported, new tables not exported.

- [x] **Step 3: Implement workspace v2 and repository changes**

Keep `serializeWorkspace` unchanged (`JSON.stringify(w, null, 2)`). Existing version-1 apps' exports must still import without error and preserve all five core tables.

- [x] **Step 4: Run to verify pass**

Run: `npm test` and `npm run typecheck`
Expected: all suites pass (including remaining core tests).

- [x] **Step 5: Commit**

```bash
git add src/domain/workspace.ts src/domain/workspace.test.ts src/db/repos.ts src/db/drills.test.ts
git commit -m "feat: workspace v2 with drill states, attempts, and v1 upgrade"
```

---

### Task 5: Starter pack, manifest, documented shape, and pack loader

**Files:**
- Create: `public/packs/index.json`, `public/packs/starter.json`, `public/packs/README.md`, `src/domain/starterPack.test.ts`, `src/test/node-fs.d.ts`, `src/ui/usePacks.ts`
- Consumes: `Pack`, `parsePack`, `parsePackManifest`, `TellKind` from Task 2; `SubjectKind` from existing types.

**Interfaces:**
- `src/ui/usePacks.ts`:

```ts
export function usePacks(): {
  packs: Pack[];
  loading: boolean;
  error: string | null;
  addPack: (pack: Pack) => void;
};
```

  - On mount, fetch `/packs/index.json`, parse with `parsePackManifest`, fetch `/packs/<filename>` for each, parse each with `parsePack`, and set `packs`. Set `loading` false in finally; surface any thrown message in `error`; ignore state updates after unmount.
  - `addPack` replaces a loaded pack with the same `id` in place, otherwise appends it. Parsing is the caller's responsibility.
  - Fetch URLs are root-absolute (`/packs/...`); no external network calls.

- `src/test/node-fs.d.ts`: minimal ambient declaration so the starter test can read the JSON files without adding `@types/node`:

```ts
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
```

- `src/domain/starterPack.test.ts` reads `public/packs/starter.json` and `public/packs/index.json` with `readFileSync` (tests run from project root).

**Starter pack and docs content requirements:**

- `public/packs/index.json`: JSON array containing `"starter.json"` (validated by `parsePackManifest`).
- `public/packs/starter.json`: version 1 pack with synthetic subject (`kind` one of the four allowed), stable id `starter`, title, and exactly 25 claims with ids `starter-01` … `starter-25`:
  - 18 fake claims: 3 for each of the six `TellKind` values (`citation-mismatch`, `impossible-date`, `circular-sourcing`, `uncited-statistic`, `fabricated-headline`, `retracted-claim`).
  - 7 real claims with `tellKind: null`, `truth: "real"`, and a `tell` explaining what makes the presented source credible.
  - Every fake claim has a synthetic publisher and a dead URL on a `.invalid` host; every URL in the pack uses a reserved `.invalid` or `.example` hostname. No real people or organizations; subject and publishers are clearly synthetic/fictional.
  - `tell` is one or two sentences explaining the specific tell; `publishedAt` is `YYYY-MM-DD` or `null`; excerpts are non-empty and consistent with the tell.
- `public/packs/README.md`: documents the exact stable pack shape (the JSON example with `version`, `id`, `title`, `subject`, `claims`, `source`, `truth`, `tellKind`, `tell`), the `TellKind` values, the synthetic-only/dead-URL rules, and how to add a bundled pack by adding a JSON file and listing it in `index.json`.

- [x] **Step 1: Write `src/domain/starterPack.test.ts` (failing)**

```ts
it('parses the bundled starter pack with at least 25 claims')
it('covers all six fake tell kinds')
it('uses only reserved .invalid or .example hosts and .invalid for every fake claim')
it('has unique claim ids and lists starter.json in the manifest')
```

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/starterPack.test.ts`
Expected: FAIL — starter pack/manifest missing.

- [x] **Step 3: Write the starter pack, manifest, README, declaration file, and `usePacks`**

Author the 25 claims carefully; no placeholder claims, no lorem text, and no real-world URLs or real people. Keep all URLs on reserved hosts (`https://…example` or `https://…invalid`).

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/starterPack.test.ts` and `npm run typecheck`
Expected: all pass; `public/packs/README.md` exists with the documented shape.

- [x] **Step 5: Commit**

```bash
git add public/packs/index.json public/packs/starter.json public/packs/README.md src/domain/starterPack.test.ts src/test/node-fs.d.ts src/ui/usePacks.ts
git commit -m "feat: starter red-team pack, documented pack format, and pack loader"
```

---

### Task 6: Drills view and navigation

**Files:**
- Create: `src/ui/DrillView.tsx`
- Modify: `src/ui/App.tsx`

**Interfaces:**
- `<DrillView packs={Pack[]} onBack={() => void} />` (default export).
- `App` view state becomes:

```ts
type View =
  | { kind: 'list' }
  | { kind: 'dossier'; subjectId: string }
  | { kind: 'drills' };
```

  `App` calls `usePacks()` (packs state is lifted here so imported packs are shared later), adds header buttons `Subjects` (sets `{ kind: 'list' }`) and `Drills` (sets `{ kind: 'drills' }`), and renders `<DrillView packs={packs} onBack={() => setView({ kind: 'list' })} />` when `view.kind === 'drills'`. Keep Export/Import workspace behavior unchanged.

**DrillView behavior:**

- Load all dossiers via `listSubjects()` then `loadDossier()` for each; also `listAttempts()` and `listDrillStates()`.
- Build cards with `generateDrillCards(dossier, now)` for each dossier, plus `packDrillCards(packs, attempts)`. Deduplicate by `card.key`. Compute due cards with `dueCards(allCards, states, now)`.
- Re-run the load when `packs` changes and after an answer. Show loading/error/empty states: `Nothing due.` when no due cards.
- Render each due card with its `prompt` (`white-space: pre-wrap`). The `answer` is not rendered until the user presses `Show answer`. After revealing, offer `Correct` and `Wrong` buttons. On press, call `nextDrillState(card.key, currentState, result, new Date())`, `await saveDrillState(next)`, show a short notice with the new box and due date (`YYYY-MM-DD`), and reload the list so answered cards leave the due set. Disable buttons while saving; surface errors inline.
- No verdict/score about a subject; prompts/answers are only the generated evidence, source-tier, and single-origin cards.

- [x] **Step 1: Implement `src/ui/DrillView.tsx` and update `src/ui/App.tsx`**

Reuse existing classes (`app-main`, `panel`, `muted`, `error`, `subject-form`, `.field`, etc.); no CSS framework or new dependencies. Keep `Claim`/card answer text exactly as generated by `drill.ts`.

- [x] **Step 2: Verify by hand**

Run: `npm run dev`, open the app in a browser.
Expected:
- Header shows `Subjects` and `Drills`; `Drills` opens the due view and Back/Subjects returns to the list.
- With a subject/claim including evidence, `Drills` shows due cards including evidence, source-tier, and single-origin cards; the single-origin card lists the single-origin claim or `- None.`.
- Answer text is absent from the page before `Show answer`; clicking it reveals the pinned answer.
- Marking a card `Correct` removes it from the due list and records box 2 / a 3-day due date; marking one `Wrong` records box 1 / a 1-day due date. Reloading the page keeps the schedule (the answered cards are no longer due).
- Editing a claim's wording does not change its card key/schedule.
- Stop the dev server, leave no `dist/` or temp artifacts.

- [x] **Step 3: Build check and commit**

Run: `npm run typecheck && npm run build`

```bash
git add src/ui/DrillView.tsx src/ui/App.tsx
git commit -m "feat: drills view with due cards and Leitner review"
```

---

### Task 7: Red-team view and navigation

**Files:**
- Create: `src/ui/RedTeamView.tsx`
- Modify: `src/ui/App.tsx`

**Interfaces:**
- `<RedTeamView packs={Pack[]} packsLoading={boolean} packsError={string | null} onAddPack={(pack: Pack) => void} onBack={() => void} />` (default export).
- `App` view state adds `{ kind: 'redteam' }`; header adds a `Red team` button; `App` passes `packs`, `packsLoading`, `packsError`, `addPack` from `usePacks()` to `RedTeamView`; `DrillView` continues to receive `packs`. Renders `<RedTeamView ... onBack={() => setView({ kind: 'list' })} />` when selected.

**RedTeamView behavior:**

- On mount load `listAttempts()`; reload after each recorded attempt.
- Show loading/error/empty states for packs (`packsLoading`, `packsError`).
- Pack selector (`select`) listing loaded packs by title; default to the first pack and recover if the selected id disappears. Show the selected pack's title, synthetic subject name/kind/scope note, and accuracy from `summarizeAttempts(attempts.filter(a => a.packId === pack.id))`:
  - `Accuracy: N% (C of T attempts correct)` when total > 0; `No attempts yet.` otherwise; percentages use `Math.round(accuracy * 100)`.
- `Import pack` button with hidden file input (`accept=".json,application/json"`): read text, `parsePack(text)`, call `onAddPack(pack)`, select the imported pack; on failure show the thrown message verbatim in a `role="alert"` paragraph and reset the file input. `usePacks` errors (e.g. malformed manifest) surface in an alert too.
- For each claim in the pack, render a card with claim text and presented source — publisher, URL text, `publishedAt ?? 'undated'`, excerpt — then `Real` and `Fake` buttons.
- Pressing a verdict: compute `correct = verdict === claim.truth`, `await createAttempt({ packId: pack.id, packClaimId: claim.id, verdict, correct })`, record the local revealed answer, and reload attempts. Disable buttons while saving; errors surface inline.
- After a verdict, hide the verdict buttons for that claim and reveal `Truth: <real|fake>. You were <correct|wrong>.`, the `tell`, and — when wrong — a note that the missed claim now appears in `Drills`. Provide a `Try again` button per claim that clears only the local reveal (the historical attempt rows remain, so accuracy reflects every attempt).
- Changing packs clears local reveal state but not persisted attempts. No in-app pack authoring and no external URL fetching.

- [x] **Step 1: Implement `src/ui/RedTeamView.tsx` and wire `src/ui/App.tsx`**

Reuse existing CSS classes and tokens; keep UI minimal. `App`'s `usePacks` call should happen once at the top of `App` so bundled packs are fetched at startup and imported packs survive switching between Drills and Red team in the same session.

- [x] **Step 2: Verify by hand**

Run: `npm run dev`, open the app.
Expected:
- `Red team` header button opens the view; the bundled starter pack appears from `/packs/index.json` + `/packs/starter.json`, with title, synthetic subject, and `No attempts yet.`
- Answering a claim `Fake` on a fake claim shows correct + tell; answering wrong shows wrong + tell + the note that the miss appears in Drills; accuracy updates after each answer.
- Reloading the page keeps the attempt history and recalculated accuracy.
- `Try again` on a claim allows a second verdict and increases the attempt total.
- `Import pack` accepts a valid pack JSON and selects it; importing invalid JSON or a version-2 file shows `malformed pack` / `unsupported pack version` verbatim without changing packs.
- After a wrong verdict, switching to `Drills` shows the missed claim's `pack-tell` card due; answering it records a schedule.
- Stop the dev server; no leftover processes, `dist/`, or temp files.

- [x] **Step 3: Build check and commit**

Run: `npm run typecheck && npm run build`

```bash
git add src/ui/RedTeamView.tsx src/ui/App.tsx
git commit -m "feat: red-team view with bundled packs, verdict attempts, and tells"
```

---

## Self-Review

**Spec coverage.** Goal 4 (retention) → Tasks 1, 3, 6: cards generated from the dossier (evidence, source-tier, per-subject single-origin), Leitner boxes/scheduling, persisted `DrillState`, demo-able due flow. Goal 5 (red-team) → Tasks 2, 5, 7: versioned pack JSON, synthetic-only starter pack covering all six tells, bundled fetch at startup, file-picker import, immediate truth/tell reveal, persisted `Attempt`, accuracy, missed-claim drill cards. Storage/portability additions (Dexie v2 and workspace v2 with v1 upgrade) are explicit so old data/backups survive. Non-goals hold: no backend, no external requests, no in-app authoring, no generated prose, no computed subject verdicts.

**Pinned decisions.** Due intervals are 1/3/7/14/30 days; unseen cards start from box 1; the highest-tier source is chosen by stable evidence order for source-tier cards; "open" in the single-origin question means not resolved and not retracted; real pack claims carry `tellKind: null`; missed pack cards are derived automatically from incorrect attempts and require the pack content to be loaded; imported packs live in App memory for the session (bundled packs always reload), while attempts and schedules persist in IndexedDB and workspace exports. Pack JSON shape is documented in `public/packs/README.md`.

**Type consistency.** `DrillCard`, `DrillState`, `Attempt`, `Pack`, `TellKind`, `Workspace` (v2), and every new repository/parse function are declared once and referenced by later tasks. Card keys are identical in the generation functions, cascade delete, and UI (never keyed on text/flags). `parseWorkspace` returns normalized v2; `importWorkspace` and `exportWorkspace` share the seven-table shape.

**Proportion.** Seven tasks: two pure domain tasks, two storage/workspace tasks, one bundled content/loader task, two thin UI + manual verification tasks. Tests sit on rules where a bug would produce wrong scheduling, pack validation, scoring, missed-card mapping, or deletion cascades; UI checks are manual per the spec's testing stance.

**Existing-test change note.** `src/domain/workspace.test.ts` had `throws "unsupported workspace version" for a version of 2` from Plan 1; Task 4 deliberately changes that case to version 3 and adds version 2 round-trip plus version 1 upgrade coverage, because the workspace format is now v2. No other Plan 1 tests should change behavior.
