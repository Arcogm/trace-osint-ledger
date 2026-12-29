import { expect, it } from 'vitest';
import type { AuditFlag } from './audit';
import type { Claim, Dimension, Dossier, EvidenceLink, Resolution, Source, Subject } from './types';
import { briefFilename, renderBrief } from './brief';

const subject = (overrides: Partial<Subject> = {}): Subject => ({
  id: 'sub1',
  kind: 'company',
  name: 'Acme Corp',
  aliases: ['ACME'],
  identifiers: { ticker: 'ACME' },
  scopeNote: 'Federal contractor.',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const claim = (id: string, overrides: Partial<Claim> = {}): Claim => ({
  id,
  subjectId: 'sub1',
  text: 'Acme donated $250,000 to the XYZ PAC in 2024.',
  dimension: 'political',
  volatility: 'slow',
  confidence: 75,
  falsifier: 'A filing showing otherwise',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const source = (id: string, overrides: Partial<Source> = {}): Source => ({
  id,
  url: 'https://fec.gov/x',
  publisher: 'Federal Election Commission',
  author: null,
  publishedAt: '2024-03-01',
  retrievedAt: '2026-12-16T00:00:00Z',
  archiveUrl: null,
  tier: 'primary',
  originKey: 'fec.gov',
  notes: null,
  ...overrides,
});

const link = (id: string, sourceId: string, overrides: Partial<EvidenceLink> = {}): EvidenceLink => ({
  id,
  claimId: 'c1',
  sourceId,
  excerpt: 'XYZ PAC received $250,000',
  relation: 'supports',
  strength: 'direct',
  ...overrides,
});

const res = (id: string, overrides: Partial<Resolution> = {}): Resolution => ({
  id,
  claimId: 'c1',
  kind: 'outcome',
  outcome: true,
  rationale: 'confirmed by filing',
  decidedAt: '2026-12-16T00:00:00Z',
  supersedesId: null,
  ...overrides,
});

const dossier = (overrides: Partial<Dossier> = {}): Dossier => ({
  subject: subject(),
  claims: [],
  evidence: [],
  sources: [],
  resolutions: [],
  ...overrides,
});

const flag = (code: AuditFlag['code'], severity: AuditFlag['severity']): AuditFlag => ({
  code,
  severity,
  message: `${code} message`,
});

const generatedOn = '2026-12-16';

const section = (out: string, heading: string): string => {
  const lines = out.split('\n');
  const start = lines.indexOf(heading);
  if (start === -1) return '';
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith('## '));
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
};

it('starts with the subject name as an h1 and the subject facts', () => {
  const out = renderBrief({ dossier: dossier(), flags: new Map(), generatedOn });
  expect(out.split('\n').slice(0, 6)).toEqual([
    '# Acme Corp',
    '- Kind: company',
    '- Aliases: ACME',
    '- Identifiers: ticker=ACME',
    '- Scope: Federal contractor.',
    'Generated 2026-12-16.',
  ]);

  const bare = renderBrief({
    dossier: dossier({ subject: subject({ aliases: [], identifiers: {} }) }),
    flags: new Map(),
    generatedOn,
  });
  expect(bare).not.toContain('- Aliases:');
  expect(bare).not.toContain('- Identifiers:');
});

it('renders one section per dimension that has claims, in the fixed order political, financial, behavioral, legal, affiliation', () => {
  const d = dossier({
    claims: [
      claim('c1', { dimension: 'legal', text: 'Legal claim' }),
      claim('c2', { dimension: 'affiliation', text: 'Affiliation claim' }),
      claim('c3', { dimension: 'political', text: 'Political claim' }),
      claim('c4', { dimension: 'financial', text: 'Financial claim' }),
      claim('c5', { dimension: 'behavioral', text: 'Behavioral claim' }),
    ],
  });
  const out = renderBrief({ dossier: d, flags: new Map(), generatedOn });
  expect(out.split('\n').filter((l) => l.startsWith('## '))).toEqual([
    '## Political',
    '## Financial',
    '## Behavioral',
    '## Legal',
    '## Affiliation',
    '## Gaps',
    '## Open questions',
  ]);
});

it('renders a claim line, confidence and status line, one evidence line per link, and flag codes', () => {
  const d = dossier({
    claims: [claim('c1')],
    evidence: [
      link('e1', 's1'),
      link('e2', 's2', { excerpt: 'Second excerpt' }),
    ],
    sources: [
      source('s1', { archiveUrl: 'https://web.archive.org/x' }),
      source('s2', {
        url: 'https://reuters.test/y',
        publisher: 'Reuters',
        publishedAt: '2024-02-01',
        tier: 'secondary',
      }),
    ],
  });
  const flags = new Map([['c1', [flag('single-origin', 'warning')]]]);
  const out = renderBrief({ dossier: d, flags, generatedOn });
  const lines = out.split('\n');
  const start = lines.indexOf('**Acme donated $250,000 to the XYZ PAC in 2024.**');
  expect(start).toBeGreaterThan(-1);
  expect(lines.slice(start, start + 11)).toEqual([
    '**Acme donated $250,000 to the XYZ PAC in 2024.**',
    '- Confidence: 75 · supported',
    '- Evidence:',
    '  - primary — Federal Election Commission — 2024-03-01',
    '    - https://fec.gov/x',
    '    - archived: https://web.archive.org/x',
    '    - excerpt: "XYZ PAC received $250,000"',
    '  - secondary — Reuters — 2024-02-01',
    '    - https://reuters.test/y',
    '    - excerpt: "Second excerpt"',
    '- Flags: single-origin (warning)',
  ]);
});

it('renders "undated" when a source has no publishedAt', () => {
  const d = dossier({
    claims: [claim('c1')],
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: null })],
  });
  const out = renderBrief({ dossier: d, flags: new Map(), generatedOn });
  expect(out).toContain('  - primary — Federal Election Commission — undated');
});

it('lists every dimension with no claims under Gaps', () => {
  const d = dossier({
    claims: [claim('c1')],
    evidence: [link('e1', 's1')],
    sources: [source('s1')],
  });
  const out = renderBrief({ dossier: d, flags: new Map(), generatedOn });
  expect(out.split('\n').filter((l) => l.startsWith('## '))).toEqual([
    '## Political',
    '## Gaps',
    '## Open questions',
  ]);
  expect(section(out, '## Gaps')).toBe([
    '- Financial: no claims recorded.',
    '- Behavioral: no claims recorded.',
    '- Legal: no claims recorded.',
    '- Affiliation: no claims recorded.',
  ].join('\n'));

  const dimensions: Dimension[] = ['political', 'financial', 'behavioral', 'legal', 'affiliation'];
  const full = dossier({
    claims: dimensions.map((dimension, i) => claim(`c${i}`, { dimension, text: `${dimension} claim` })),
    evidence: dimensions.map((_, i) => link(`e${i}`, `s${i}`, { claimId: `c${i}` })),
    sources: dimensions.map((_, i) => source(`s${i}`)),
  });
  const fullOut = renderBrief({ dossier: full, flags: new Map(), generatedOn });
  expect(section(fullOut, '## Gaps')).toBe('- None.');
});

it('lists a dimension with claims but no primary or secondary source as lacking primary-tier evidence', () => {
  const d = dossier({
    claims: [claim('c1', { dimension: 'legal' })],
    evidence: [link('e1', 's1')],
    sources: [source('s1', { tier: 'social' })],
  });
  const out = renderBrief({ dossier: d, flags: new Map(), generatedOn });
  const gapLines = section(out, '## Gaps').split('\n');
  expect(gapLines).toContain('- Legal: no primary-tier evidence.');
  expect(gapLines).not.toContain('- Legal: no claims recorded.');

  const secondary = dossier({
    claims: [claim('c1', { dimension: 'legal' })],
    evidence: [link('e1', 's1')],
    sources: [source('s1', { tier: 'secondary' })],
  });
  const secondaryGaps = section(renderBrief({ dossier: secondary, flags: new Map(), generatedOn }), '## Gaps').split('\n');
  expect(secondaryGaps).not.toContain('- Legal: no primary-tier evidence.');
  expect(secondaryGaps).not.toContain('- Legal: no claims recorded.');
});

it('renders all five dimensions under Gaps for a subject with zero claims', () => {
  const out = renderBrief({ dossier: dossier(), flags: new Map(), generatedOn });
  expect(out.split('\n').filter((l) => l.startsWith('## '))).toEqual(['## Gaps', '## Open questions']);
  expect(section(out, '## Gaps')).toBe([
    '- Political: no claims recorded.',
    '- Financial: no claims recorded.',
    '- Behavioral: no claims recorded.',
    '- Legal: no claims recorded.',
    '- Affiliation: no claims recorded.',
  ].join('\n'));
  expect(section(out, '## Open questions')).toBe('- None.');
});

it('puts each open claim falsifier under Open questions', () => {
  const d = dossier({
    claims: [
      claim('c1'),
      claim('c4', { text: 'A supported but unresolved claim.', falsifier: 'New evidence.' }),
      claim('c2', { text: 'A resolved claim.', falsifier: 'Never shown.' }),
      claim('c3', { text: 'A retracted claim.', falsifier: 'Also never shown.' }),
    ],
    evidence: [link('e4', 's1', { claimId: 'c4' })],
    sources: [source('s1')],
    resolutions: [
      res('r1', { claimId: 'c2', outcome: true }),
      res('r2', { claimId: 'c3', kind: 'retraction', outcome: null, rationale: 'pulled' }),
    ],
  });
  const out = renderBrief({ dossier: d, flags: new Map(), generatedOn });
  expect(section(out, '## Open questions')).toBe([
    '- Acme donated $250,000 to the XYZ PAC in 2024.: A filing showing otherwise',
    '- A supported but unresolved claim.: New evidence.',
  ].join('\n'));
  expect(out).not.toContain('Never shown.');
  expect(out).toContain('- Confidence: 75 · open');
});

it('names files YYYY-MM-DD-<slug>.md and slugs non-alphanumerics to hyphens', () => {
  expect(briefFilename(subject({ name: 'Acme Corp' }), new Date('2026-12-16T00:00:00Z'))).toBe(
    '2026-12-16-acme-corp.md',
  );
  expect(briefFilename(subject({ name: 'Acme & Co. (Holdings)' }), new Date('2026-12-16T12:34:56Z'))).toBe(
    '2026-12-16-acme-co-holdings.md',
  );
});

it('strips diacritics when slugging so accented names keep their letters', () => {
  expect(briefFilename(subject({ name: 'Peña & Müller' }), new Date('2026-12-16T00:00:00Z'))).toBe(
    '2026-12-16-pena-muller.md',
  );
});

it('falls back to "subject" when a name has no ASCII alphanumerics', () => {
  const when = new Date('2026-12-16T00:00:00Z');
  expect(briefFilename(subject({ name: '株式会社' }), when)).toBe('2026-12-16-subject.md');
  expect(briefFilename(subject({ name: '!!!' }), when)).toBe('2026-12-16-subject.md');
});
