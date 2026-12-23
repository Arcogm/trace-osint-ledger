# Tracey Core Ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local-first web app where one researcher records claims about public subjects with tiered, excerpted evidence, gets an audit of what is weak, sees honest calibration of their confidence, and exports a Markdown brief.

**Architecture:** Client-only React. A pure domain layer (status, audit, calibration, brief rendering) holds every rule and is unit-tested with no browser. Dexie/IndexedDB persistence sits behind a small repository module. The React UI is thin and manually verified. Briefs leave the app as Markdown downloads; nothing writes to the filesystem except the browser's download.

**Tech Stack:** Vite, React 18, TypeScript (strict), Dexie 4, Vitest, fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-16-osint-evidence-ledger-design.md`

**Scope note:** This plan covers spec goals 1, 2, 3, 6, and 7 — the ledger, audit, calibration, brief export, and leanings view. Drills (goal 4) and red-team packs (goal 5) are Plan 2; no `DrillState` or `Attempt` tables are created here.

## Global Constraints

- No backend, no auth, no API keys, no network calls at runtime.
- Runtime dependencies limited to `react`, `react-dom`, `dexie`. Dev dependencies: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `fake-indexeddb`, `@types/react`, `@types/react-dom`. Adding anything else requires asking.
- Claim cannot be saved without at least one evidence link whose excerpt is non-empty after trimming.
- `confidence` is an integer 0–100.
- All timestamps are ISO 8601 strings. Pure domain functions take `now: Date` as a parameter and never call `Date.now()` themselves.
- Ids are `crypto.randomUUID()`.
- `SubjectKind` is limited to `company | organization | politician | government_body`.
- No computed lean, score, or verdict about a subject anywhere in the UI or exports.
- Dates in filenames and headers are `YYYY-MM-DD`.
- TypeScript strict mode; `npm run typecheck` must pass before every commit.

## Review Focus

1. Claim whose sources all lack `publishedAt` — freshness is unknowable, so `stale` must fire rather than silently pass. Pinned in Task 3.
2. Evidence link with a whitespace-only excerpt — must be an `unexcerpted` error, not accepted as evidence. Pinned in Task 3.
3. Two links to different outlets reprinting one wire story, sharing `originKey` — `single-origin` must still fire. Pinned in Task 3.
4. Claim confidence at exactly 80 and exactly 90 — `overconfident` fires at `>=`, not `>`. Pinned in Task 3.
5. Subject with zero claims — the brief must render all five dimensions under Gaps instead of crashing or omitting them. Pinned in Task 5.

---

## File Structure

```
index.html                 app shell
package.json               deps + scripts
tsconfig.json              strict config
vite.config.ts             react plugin + vitest config
src/main.tsx               mount
src/index.css              tokens + base styles
src/domain/types.ts        entities, enums, Dossier
src/domain/status.ts       resolution chain + claim status
src/domain/audit.ts        audit flags
src/domain/calibration.ts  Brier score + buckets
src/domain/brief.ts        Markdown brief + filename
src/domain/workspace.ts    export/import JSON shape
src/db/db.ts               Dexie schema
src/db/repos.ts            all reads/writes
src/test/setup.ts          fake-indexeddb import
src/ui/App.tsx             view state + workspace buttons
src/ui/SubjectList.tsx     subject list + create form
src/ui/DossierView.tsx     leanings view grouped by dimension
src/ui/ClaimEntry.tsx      claim + evidence entry
src/ui/CalibrationPanel.tsx  Brier + bucket table
src/ui/useDossier.ts       hook loading one subject's dossier
```

Each `src/domain/*.ts` has a sibling `*.test.ts`.

---

### Task 1: Scaffold and data layer

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`, `src/domain/types.ts`, `src/db/db.ts`, `src/db/repos.ts`, `src/test/setup.ts`, `src/db/repos.test.ts`

**Interfaces:**
- Produces: every entity type and enum below; `Dossier`; `db`; all repository functions.

- [ ] **Step 1: Create the project scaffold**

Create `package.json` with the dependencies from Global Constraints and scripts: `dev` (`vite`), `build` (`tsc --noEmit && vite build`), `preview` (`vite preview`), `test` (`vitest run`), `typecheck` (`tsc --noEmit`). `tsconfig.json`: strict, `jsx: react-jsx`, `moduleResolution: bundler`, `target: ES2022`, include `src`. `vite.config.ts`: react plugin plus `test: { setupFiles: ['src/test/setup.ts'] }`. `src/test/setup.ts` is one line: `import 'fake-indexeddb/auto';`. `index.html` mounts `#root`; `src/main.tsx` renders `<App/>` from `src/ui/App.tsx` (a placeholder `<h1>Trace</h1>` for now).

- [ ] **Step 2: Write `src/domain/types.ts`**

```ts
export type SubjectKind = 'company' | 'organization' | 'politician' | 'government_body';
export type Dimension = 'political' | 'financial' | 'behavioral' | 'legal' | 'affiliation';
export type Volatility = 'static' | 'slow' | 'fast';
export type SourceTier = 'primary' | 'secondary' | 'press_release' | 'social' | 'self_published';
export type Relation = 'supports' | 'contradicts';
export type Strength = 'direct' | 'corroborating' | 'circumstantial';
export type Severity = 'error' | 'warning' | 'note';
export type FlagCode = 'unsupported' | 'unexcerpted' | 'single-origin' | 'tier-weak' | 'stale' | 'contradicted' | 'overconfident';

export interface Subject {
  id: string; kind: SubjectKind; name: string; aliases: string[];
  identifiers: Record<string, string>; scopeNote: string; createdAt: string;
}
export interface Claim {
  id: string; subjectId: string; text: string; dimension: Dimension;
  volatility: Volatility; confidence: number; falsifier: string; createdAt: string;
}
export interface Source {
  id: string; url: string; publisher: string; author: string | null;
  publishedAt: string | null; retrievedAt: string; archiveUrl: string | null;
  tier: SourceTier; originKey: string; notes: string | null;
}
export interface EvidenceLink {
  id: string; claimId: string; sourceId: string; excerpt: string;
  relation: Relation; strength: Strength;
}
export type ResolutionKind = 'outcome' | 'retraction';
export interface Resolution {
  id: string; claimId: string; kind: ResolutionKind; outcome: boolean | null;
  rationale: string; decidedAt: string; supersedesId: string | null;
}
export interface Dossier {
  subject: Subject; claims: Claim[]; evidence: EvidenceLink[];
  sources: Source[]; resolutions: Resolution[];
}
```

`kind: 'retraction'` records a claim being pulled from calibration; `outcome` is `null` for it, `true`/`false` for `'outcome'`. This adds one field to the spec's Resolution as the only way to record retraction append-only.

- [ ] **Step 3: Write `src/db/db.ts`**

```ts
import Dexie, { type Table } from 'dexie';
import type { Subject, Claim, Source, EvidenceLink, Resolution } from '../domain/types';

export class TraceDB extends Dexie {
  subjects!: Table<Subject, string>;
  claims!: Table<Claim, string>;
  sources!: Table<Source, string>;
  evidence!: Table<EvidenceLink, string>;
  resolutions!: Table<Resolution, string>;
  constructor() {
    super('trace');
    this.version(1).stores({
      subjects: 'id, name',
      claims: 'id, subjectId',
      sources: 'id, url',
      evidence: 'id, claimId, sourceId',
      resolutions: 'id, claimId',
    });
  }
}
export const db = new TraceDB();
```

- [ ] **Step 4: Write `src/db/repos.test.ts` (failing)**

```ts
import { beforeEach, expect, it } from 'vitest';
import { db } from './db';
import * as repos from './repos';

beforeEach(async () => { await db.delete(); await db.open(); });

it('loads a dossier with claims, evidence, sources and resolutions wired together', async () => {
  const subject = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const claim = await repos.createClaim({ subjectId: subject.id, text: 'Acme funds the XYZ PAC', dimension: 'political', volatility: 'slow', confidence: 75, falsifier: 'A filing showing otherwise' });
  const source = await repos.createSource({ url: 'https://fec.gov/x', publisher: 'FEC', author: null, publishedAt: '2024-03-01', archiveUrl: null, tier: 'primary', originKey: 'fec.gov', notes: null });
  await repos.createEvidence({ claimId: claim.id, sourceId: source.id, excerpt: 'XYZ PAC received $250,000', relation: 'supports', strength: 'direct' });
  await repos.createResolution({ claimId: claim.id, kind: 'outcome', outcome: true, rationale: 'confirmed by filing', supersedesId: null });

  const d = await repos.loadDossier(subject.id);
  expect(d.subject.name).toBe('Acme');
  expect(d.claims).toHaveLength(1);
  expect(d.evidence[0].claimId).toBe(claim.id);
  expect(d.sources[0].publisher).toBe('FEC');
  expect(d.resolutions[0].outcome).toBe(true);
});

it('cascades deletes from subject to claims, evidence and resolutions', async () => {
  const subject = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const claim = await repos.createClaim({ subjectId: subject.id, text: 't', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });
  const source = await repos.createSource({ url: 'https://a.test', publisher: 'A', author: null, publishedAt: null, archiveUrl: null, tier: 'secondary', originKey: 'a.test', notes: null });
  await repos.createEvidence({ claimId: claim.id, sourceId: source.id, excerpt: 'e', relation: 'supports', strength: 'direct' });
  await repos.createResolution({ claimId: claim.id, kind: 'retraction', outcome: null, rationale: 'pulled', supersedesId: null });

  await repos.deleteSubject(subject.id);
  expect(await db.claims.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
  expect(await db.resolutions.count()).toBe(0);
});
```

- [ ] **Step 5: Run the tests to verify they fail**

Run: `npm test`
Expected: FAIL — cannot resolve `./repos`.

- [ ] **Step 6: Implement `src/db/repos.ts`**

Exact signatures; bodies are the obvious Dexie calls, with `createdAt`/`retrievedAt`/`decidedAt` defaulted to `new Date().toISOString()` and ids to `crypto.randomUUID()`:

```ts
createSubject(i: Omit<Subject,'id'|'createdAt'>): Promise<Subject>
listSubjects(): Promise<Subject[]>            // sorted by name
getSubject(id: string): Promise<Subject | undefined>
createClaim(i: Omit<Claim,'id'|'createdAt'>): Promise<Claim>
createSource(i: Omit<Source,'id'|'retrievedAt'>): Promise<Source>
createEvidence(i: Omit<EvidenceLink,'id'>): Promise<EvidenceLink>
createResolution(i: Omit<Resolution,'id'|'decidedAt'>): Promise<Resolution>
loadDossier(subjectId: string): Promise<Dossier>   // claims by subjectId; evidence/resolutions by those claim ids; sources by referenced ids
deleteSubject(subjectId: string): Promise<void>     // claims → their evidence and resolutions → subject
```

`deleteSubject` returns `void` and must leave no orphan rows for that subject.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `npm test` and `npm run typecheck`
Expected: 2 passed; no type errors.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: project scaffold, domain types, and Dexie data layer"
```

---

### Task 2: Claim status

**Files:**
- Create: `src/domain/status.ts`, `src/domain/status.test.ts`

**Interfaces:**
- Consumes: `Resolution`, `EvidenceLink` from Task 1.
- Produces: `ClaimStatus`, `latestResolution(resolutions: Resolution[]): Resolution | null`, `resolveStatus(claimId: string, evidence: EvidenceLink[], resolutions: Resolution[]): ClaimStatus`.

- [x] **Step 1: Write `src/domain/status.test.ts` (failing)**

```ts
// helper: res(id, {kind='outcome', outcome=true, supersedesId=null})
it('returns the resolution nothing else supersedes', () => {
  // r1 ← r2 ← r3, expect r3
});
it('returns retracted when the latest resolution is a retraction', () => { ... });
it('returns contested when evidence both supports and contradicts', () => { ... });
it('returns contested when all evidence contradicts', () => { ... });
it('returns supported when only supports links exist', () => { ... });
it('returns open when there is no evidence and no resolution', () => { ... });
it('returns resolved_true and resolved_false from the latest outcome', () => { ... });
```

Each assertion is a `expect(resolveStatus(...)).toBe('...')` against the exported `ClaimStatus` union.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/status.test.ts`
Expected: FAIL — cannot resolve `./status`.

- [x] **Step 3: Implement `src/domain/status.ts`**

```ts
export type ClaimStatus = 'open' | 'supported' | 'contested' | 'retracted' | 'resolved_true' | 'resolved_false';
export function latestResolution(resolutions: Resolution[]): Resolution | null
export function resolveStatus(claimId: string, evidence: EvidenceLink[], resolutions: Resolution[]): ClaimStatus
```

Precedence: a latest resolution wins over evidence (retraction → `retracted`, outcome → `resolved_true`/`resolved_false`). Without a resolution: any `contradicts` link → `contested`; else any `supports` → `supported`; else `open`. A superseded resolution is identified by being named in another resolution's `supersedesId`.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/status.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/status.ts src/domain/status.test.ts
git commit -m "feat: derive claim status from append-only resolutions"
```

---

### Task 3: Audit rules

This is the product. Every rule gets a test before any body is written.

**Files:**
- Create: `src/domain/audit.ts`, `src/domain/audit.test.ts`

**Interfaces:**
- Consumes: `Claim`, `EvidenceLink`, `Source`, `Resolution`, `Dossier`, `FlagCode`, `Severity`; `resolveStatus` from Task 2.
- Produces: `AuditFlag { code: FlagCode; severity: Severity; message: string }`, `auditClaim(input: { claim: Claim; evidence: EvidenceLink[]; sources: Source[]; resolutions: Resolution[]; now: Date }): AuditFlag[]`, `auditDossier(d: Dossier, now: Date): Map<string, AuditFlag[]>`.

- [x] **Step 1: Write `src/domain/audit.test.ts` (failing)**

Test names and assertions:

```ts
it('marks a claim with no evidence as unsupported and returns only that flag')
it('marks an evidence link with a whitespace-only excerpt as unexcerpted')
it('marks a claim whose links all share one origin as single-origin')       // 3 links, all originKey 'apnews.com'
it('does not mark single-origin when two distinct origin keys exist')
it('marks tier-weak when no link is primary or secondary')                   // social + self_published only
it('does not mark tier-weak when one link is secondary')
it('marks stale at 91 days for fast volatility and not at 89 days')          // now fixed at 2026-12-16
it('marks stale at 731 days for slow volatility and not at 729 days')
it('never marks stale for static volatility')
it('marks stale when every source lacks publishedAt')                        // Review Focus 1
it('marks contradicted when supports and contradicts links coexist with no resolution')
it('does not mark contradicted once a resolution exists')
it('marks overconfident at confidence 80 with a warning present')            // Review Focus 4
it('does not mark overconfident at confidence 79 with a warning present')
it('marks overconfident at confidence 90 with a single origin')
it('returns flags in the documented order')
it('auditDossier maps every claim id to its own flags')
```

`codes(flags)` helper returns `flags.map(f => f.code)`. Use a fixed `now = new Date('2026-12-16T00:00:00Z')`.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/audit.test.ts`
Expected: FAIL — cannot resolve `./audit`.

- [x] **Step 3: Implement `src/domain/audit.ts`**

Rules, in output order: `unsupported` (error, zero links — and return early), `unexcerpted` (error, any trimmed-empty excerpt), `single-origin` (warning, distinct `originKey` < 2), `tier-weak` (warning, no link at `primary`/`secondary`), `stale` (warning, best source older than the window — fast 90 days, slow 730, static never — using strict `>`; when no source has `publishedAt`, treat freshness as unknown and raise `stale`), `contradicted` (warning, both relations present and no resolution), `overconfident` (note, `confidence >= 80` with any warning present, or `confidence >= 90` with fewer than two distinct origins). Raise `overconfident` only if the claim has ≥1 link. Messages are one sentence, human-readable; tests assert codes and severities only.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/audit.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/audit.ts src/domain/audit.test.ts
git commit -m "feat: audit rules for unsupported, single-origin, tier, staleness, contradictions"
```

---

### Task 4: Calibration

**Files:**
- Create: `src/domain/calibration.ts`, `src/domain/calibration.test.ts`

**Interfaces:**
- Consumes: `Claim`, `Resolution`; `latestResolution` from Task 2.
- Produces: `CalibrationBucket { lower: number; upper: number; n: number; hitRate: number }`, `CalibrationStats { scored: number; meanBrier: number; buckets: CalibrationBucket[]; revisedCount: number }`, `calibrate(claims: Claim[], resolutions: Resolution[]): CalibrationStats`.

- [x] **Step 1: Write `src/domain/calibration.test.ts` (failing)**

```ts
it('scores a single true resolution at 75 confidence as 0.0625')      // meanBrier
it('excludes retracted claims from the mean and the buckets')
it('scores only the latest non-superseded resolution')
it('counts a claim with more than one resolution as revised')
it('buckets confidence in ten ranges with 100 in the top bucket')      // 100 → [90,100]
it('returns zeroed stats for an empty ledger')                          // scored 0, meanBrier 0, revisedCount 0, 10 empty buckets
it('computes hitRate per bucket')
```

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/calibration.test.ts`
Expected: FAIL.

- [x] **Step 3: Implement `src/domain/calibration.ts`**

Ten buckets: lower inclusive, upper exclusive, the last one `[90, 100]`. Brier per claim is `(confidence/100 - (outcome ? 1 : 0)) ** 2`. `meanBrier` is the mean over scored claims; round to 4 decimals to keep tests stable. `hitRate` is `true outcomes / n`, 0 when `n` is 0.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/calibration.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/calibration.ts src/domain/calibration.test.ts
git commit -m "feat: Brier calibration with confidence buckets"
```

---

### Task 5: Brief rendering

**Files:**
- Create: `src/domain/brief.ts`, `src/domain/brief.test.ts`

**Interfaces:**
- Consumes: `Dossier`, `AuditFlag`; `resolveStatus` from Task 2.
- Produces: `renderBrief(input: { dossier: Dossier; flags: Map<string, AuditFlag[]>; generatedOn: string }): string`, `briefFilename(subject: Subject, now: Date): string`.

- [x] **Step 1: Write `src/domain/brief.test.ts` (failing)**

```ts
it('starts with the subject name as an h1 and the subject facts')
it('renders one section per dimension that has claims, in the fixed order political, financial, behavioral, legal, affiliation')
it('renders a claim line, confidence and status line, one evidence line per link, and flag codes')
it('renders "undated" when a source has no publishedAt')
it('lists every dimension with no claims under Gaps')
it('lists a dimension with claims but no primary or secondary source as lacking primary-tier evidence')
it('renders all five dimensions under Gaps for a subject with zero claims')     // Review Focus 5
it('puts each open claim falsifier under Open questions')
it('names files YYYY-MM-DD-<slug>.md and slugs non-alphanumerics to hyphens')
```

Pin this exact shape in the assertions (trimmed lines):

```
# Acme Corp
- Kind: company
- Aliases: ACME
- Identifiers: ticker=ACME
- Scope: Federal contractor.
Generated 2026-12-16.

## Political

**Acme donated $250,000 to the XYZ PAC in 2024.**
- Confidence: 75 · open
- Evidence:
  - primary — Federal Election Commission — 2024-03-01
    - https://fec.gov/x
    - archived: https://web.archive.org/x
    - excerpt: "XYZ PAC received $250,000"
- Flags: single-origin (warning)

## Gaps

- Financial: no claims recorded.
- Legal: no primary-tier evidence.

## Open questions

- Acme donated $250,000 to the XYZ PAC in 2024.: A filing showing otherwise
```

Omit `- Aliases`, `- Identifiers`, `- archived` lines when empty. When there are no gaps write `- None.`; same for open questions.

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/brief.test.ts`
Expected: FAIL.

- [x] **Step 3: Implement `src/domain/brief.ts`**

Build the string by pushing lines in the pinned order. Section order is the fixed `Dimension` order, not the dossier's insertion order. `generatedOn` is passed in, never read from the clock.

- [x] **Step 4: Run to verify pass**

Run: `npx vitest run src/domain/brief.test.ts` and `npm run typecheck`
Expected: all pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/brief.ts src/domain/brief.test.ts
git commit -m "feat: Markdown brief rendering and filename"
```

---

### Task 6: Workspace export and import

**Files:**
- Create: `src/domain/workspace.ts`, `src/domain/workspace.test.ts`; Modify: `src/db/repos.ts`

**Interfaces:**
- Consumes: all entity types.
- Produces: `Workspace { version: 1; exportedAt: string; subjects: Subject[]; claims: Claim[]; sources: Source[]; evidence: EvidenceLink[]; resolutions: Resolution[] }`, `parseWorkspace(text: string): Workspace`, `serializeWorkspace(w: Workspace): string`, and in `repos.ts`: `exportWorkspace(): Promise<Workspace>`, `importWorkspace(w: Workspace): Promise<void>`.

- [x] **Step 1: Write `src/domain/workspace.test.ts` (failing)**

```ts
it('round-trips a workspace through serialize and parse')
it('throws "unsupported workspace version" for a version of 2')
it('throws "malformed workspace" when a table is missing')
it('throws "malformed workspace" for invalid JSON')
```

- [x] **Step 2: Run to verify failure**

Run: `npx vitest run src/domain/workspace.test.ts`
Expected: FAIL.

- [x] **Step 3: Implement `src/domain/workspace.ts`, then the two repository functions**

`parseWorkspace` validates `version === 1` and that all six keys are arrays, throwing `new Error('unsupported workspace version')` or `new Error('malformed workspace')`. `importWorkspace` replaces the contents of all five tables in one Dexie transaction.

- [x] **Step 4: Run to verify pass**

Run: `npm test` and `npm run typecheck`
Expected: all suites pass.

- [x] **Step 5: Commit**

```bash
git add src/domain/workspace.ts src/domain/workspace.test.ts src/db/repos.ts
git commit -m "feat: workspace JSON export and import"
```

---

### Task 7: App shell and subject list

UI tasks are verified by hand and by `npm run typecheck` / `npm run build`; the spec puts no unit tests on the UI layer.

**Files:**
- Create: `src/ui/App.tsx` (replace placeholder), `src/ui/SubjectList.tsx`, `src/index.css`; Modify: `src/main.tsx` if the placeholder import path changed.

**Interfaces:**
- Consumes: `listSubjects`, `createSubject` from Task 1.
- Produces: `<App/>` with `view: { kind: 'list' } | { kind: 'dossier'; subjectId: string }`, and `<SubjectList onOpen={(id: string) => void} />`.

- [x] **Step 1: Implement `src/ui/App.tsx`**

Header with app name, "Export workspace" and "Import workspace" buttons (wired in Task 9's export work; render disabled placeholders here), and the view switch. `list` renders `SubjectList`, `dossier` renders `DossierView` (stub that shows the subject name and a Back button until Task 9).

- [x] **Step 2: Implement `src/ui/SubjectList.tsx`**

Lists subjects by name with `kind` and claim count; a create form with name, kind select (the four `SubjectKind` values only), aliases (comma-separated), identifiers (`key=value`, comma-separated), and a required one-line scope note. Submitting calls `createSubject` and reloads the list. No subject can be created without a scope note — it is the public-interest record the spec requires.

- [x] **Step 3: Implement `src/index.css`**

Design tokens as CSS custom properties, system font stack, one accent colour, readable measure for prose. No UI framework.

- [x] **Step 4: Verify by hand**

Run: `npm run dev`, open the app.
Expected: create a subject with a scope note; it appears in the list with `company` and `0 claims`; clearing the scope note blocks submission; the dossier view opens and goes back.

- [x] **Step 5: Build check and commit**

Run: `npm run typecheck && npm run build`
Expected: clean build.

```bash
git add src/ui/App.tsx src/ui/SubjectList.tsx src/index.css
git commit -m "feat: app shell and subject list with public-interest scope note"
```

---

### Task 8: Claim and evidence entry

**Files:**
- Create: `src/ui/ClaimEntry.tsx`, `src/ui/useDossier.ts`

**Interfaces:**
- Consumes: `createClaim`, `createSource`, `createEvidence`, `loadDossier` from Task 1; `SourceTier`, `Dimension`, `Volatility` types.
- Produces: `<ClaimEntry subjectId={string} onSaved={() => void} />`, `useDossier(subjectId: string): { dossier: Dossier | null; reload: () => void }`.

- [x] **Step 1: Implement `useDossier`**

Loads one dossier and exposes a `reload`. Re-reads whenever `subjectId` changes.

- [x] **Step 2: Implement `src/ui/ClaimEntry.tsx`**

One claim block: text area, dimension select, volatility select, confidence number input 0–100, falsifier input, then repeatable evidence rows (url, publisher, tier select, origin key, published date, archive url, excerpt textarea, relation select, strength select). `originKey` prefills from the registrable domain of the typed URL and stays editable. "Save claim" creates the claim, one `Source` per row, and the links, in that order; then clears the claim fields but keeps the subject and the last-used tier for the next claim. Disable save when text is blank, falsifier is blank, or no row has a non-empty excerpt after trimming.

- [x] **Step 3: Verify by hand**

Run: `npm run dev`.
Expected: add a claim with two evidence rows from different publishers but the same origin key; both rows save; adding a row with an empty excerpt keeps Save disabled; the form clears for the next claim without losing the subject.

- [x] **Step 4: Build check and commit**

Run: `npm run typecheck && npm run build`

```bash
git add src/ui/ClaimEntry.tsx src/ui/useDossier.ts
git commit -m "feat: batch claim and evidence entry"
```

---

### Task 9: Dossier view, flags, calibration panel, brief export

**Files:**
- Create: `src/ui/DossierView.tsx`, `src/ui/CalibrationPanel.tsx`; Modify: `src/ui/App.tsx`

**Interfaces:**
- Consumes: `useDossier`, `auditDossier` (Task 3), `calibrate` (Task 4), `renderBrief` / `briefFilename` (Task 5), `exportWorkspace` / `importWorkspace` (Task 6).
- Produces: `<DossierView subjectId={string} onBack={() => void} />`, `<CalibrationPanel claims={Claim[]} resolutions={Resolution[]} />`.

- [x] **Step 1: Implement `src/ui/DossierView.tsx`**

Groups claims under the five dimension headings (fixed order, empty dimensions shown as "No claims yet"). Each claim shows text, `Confidence: N · status`, its evidence links (tier, publisher, date or "undated", excerpt, relation), and its flags with severity styling: errors red, warnings amber, notes neutral. No summary sentence, score, or verdict anywhere — the spec's leanings view computes nothing. An "Export brief" button calls `renderBrief` and downloads the result via a `Blob` + object URL named by `briefFilename(subject, new Date())`, and displays a one-line reminder to review and commit it under `briefs/`.

- [x] **Step 2: Implement `src/ui/CalibrationPanel.tsx`**

Mean Brier score to three decimals, `scored` count, `revisedCount` when non-zero, and a bucket table of every bucket with `n > 0`. Label it "When you said X%, you were right Y% of the time". No hiding of bad numbers; if the mean is worse than 0.25, show it plainly.

- [x] **Step 3: Wire workspace export/import in `App.tsx`**

Export downloads `trace-workspace-YYYY-MM-DD.json` from `serializeWorkspace(await exportWorkspace())`. Import reads a chosen file, calls `parseWorkspace` then `importWorkspace`, and surfaces the thrown message verbatim on failure.

- [x] **Step 4: Verify by hand**

Run: `npm run dev`.
Expected: a claim with two same-origin links and 85 confidence shows `single-origin` and `overconfident`; resolving it updates the status and the calibration table; Export brief produces a Markdown file whose Gaps section lists the empty dimensions; workspace export followed by import round-trips without duplicates.

- [x] **Step 5: Build check and commit**

Run: `npm run typecheck && npm run build`

```bash
git add src/ui/DossierView.tsx src/ui/CalibrationPanel.tsx src/ui/App.tsx src/ui/SubjectList.tsx
git commit -m "feat: leanings view with inline flags, calibration panel, brief export"
```

---

## Self-Review

**Spec coverage.** Goals 1 (claim→evidence→audit loop) → Tasks 1, 8, 9. Goal 2 (audit rules) → Task 3. Goal 3 (calibration) → Tasks 2, 4, 9. Goal 6 (brief export) → Task 5, 9. Goal 7 (leanings view) → Task 9. Non-goals (no collection, no server, no generated prose) hold by construction — there is no network code and no summary generator. Hard constraints: subject kinds are a TypeScript union and enforced by a select; claim save is blocked without a source and excerpt (Task 8); every displayed claim carries its evidence (Task 9). Success criteria are behavioural and are exercised in Task 9's manual verification.

**Gaps found and closed while reviewing:** the spec's `Resolution` had no way to record retraction append-only, so `kind: 'outcome' | 'retraction'` was added in Task 1. The spec left `status` derivation implicit, so Task 2 pins it. The spec left the brief's exact shape open, so Task 5 pins it.

**Type consistency.** `AuditFlag`, `Dossier`, `CalibrationStats`, `Workspace`, and every repository signature are declared once and referenced, not redefined. `resolveStatus` is used by Tasks 3 and 5 with the same three arguments. No file name drifts between tasks.

**Proportion.** Nine tasks, one or two files each, with tests only where a wrong answer produces wrong intelligence. UI tasks are manual-verify by design, per the spec.
