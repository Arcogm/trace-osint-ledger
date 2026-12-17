import { expect, it } from 'vitest';
import type { Claim, Dossier, EvidenceLink, Resolution, Source, Subject } from './types';
import { auditClaim, auditDossier, type AuditFlag } from './audit';

const now = new Date('2026-12-16T00:00:00Z');
const ago = (days: number): string => new Date(now.getTime() - days * 86_400_000).toISOString();

const codes = (flags: AuditFlag[]) => flags.map((f) => f.code);
const severityOf = (flags: AuditFlag[], code: AuditFlag['code']) =>
  flags.find((f) => f.code === code)?.severity;

const claim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'c1',
  subjectId: 'sub1',
  text: 'Acme donated $250,000 to the XYZ PAC in 2024.',
  dimension: 'political',
  volatility: 'slow',
  confidence: 60,
  falsifier: 'A filing showing otherwise',
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const source = (id: string, overrides: Partial<Source> = {}): Source => ({
  id,
  url: `https://example.test/${id}`,
  publisher: `Publisher ${id}`,
  author: null,
  publishedAt: '2026-12-01T00:00:00Z',
  retrievedAt: '2026-12-16T00:00:00Z',
  archiveUrl: null,
  tier: 'primary',
  originKey: `${id}.test`,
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

const audit = (input: {
  claim?: Partial<Claim>;
  evidence?: EvidenceLink[];
  sources?: Source[];
  resolutions?: Resolution[];
}) =>
  auditClaim({
    claim: claim(input.claim),
    evidence: input.evidence ?? [],
    sources: input.sources ?? [],
    resolutions: input.resolutions ?? [],
    now,
  });

it('marks a claim with no evidence as unsupported and returns only that flag', () => {
  const flags = audit({ evidence: [], sources: [] });
  expect(codes(flags)).toEqual(['unsupported']);
  expect(severityOf(flags, 'unsupported')).toBe('error');
});

it('marks an evidence link with a whitespace-only excerpt as unexcerpted', () => {
  const flags = audit({
    evidence: [link('e1', 's1', { excerpt: '   \n\t ' })],
    sources: [source('s1')],
  });
  expect(codes(flags)).toContain('unexcerpted');
  expect(severityOf(flags, 'unexcerpted')).toBe('error');
});

it('marks a claim whose links all share one origin as single-origin', () => {
  const flags = audit({
    evidence: [link('e1', 's1'), link('e2', 's2'), link('e3', 's3')],
    sources: [
      source('s1', { originKey: 'apnews.com', tier: 'primary' }),
      source('s2', { originKey: 'apnews.com', tier: 'secondary' }),
      source('s3', { originKey: 'apnews.com', tier: 'secondary' }),
    ],
  });
  expect(codes(flags)).toEqual(['single-origin']);
  expect(severityOf(flags, 'single-origin')).toBe('warning');
});

it('does not mark single-origin when two distinct origin keys exist', () => {
  const flags = audit({
    evidence: [link('e1', 's1'), link('e2', 's2')],
    sources: [source('s1'), source('s2')],
  });
  expect(codes(flags)).not.toContain('single-origin');
});

it('marks tier-weak when no link is primary or secondary', () => {
  const flags = audit({
    evidence: [link('e1', 's1'), link('e2', 's2')],
    sources: [source('s1', { tier: 'social' }), source('s2', { tier: 'self_published' })],
  });
  expect(codes(flags)).toEqual(['tier-weak']);
  expect(severityOf(flags, 'tier-weak')).toBe('warning');
});

it('does not mark tier-weak when one link is secondary', () => {
  const flags = audit({
    evidence: [link('e1', 's1'), link('e2', 's2')],
    sources: [source('s1', { tier: 'secondary' }), source('s2', { tier: 'social' })],
  });
  expect(codes(flags)).not.toContain('tier-weak');
});

it('marks stale at 91 days for fast volatility and not at 89 days', () => {
  const staleFlags = audit({
    claim: { volatility: 'fast' },
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: ago(91) })],
  });
  expect(codes(staleFlags)).toContain('stale');
  expect(severityOf(staleFlags, 'stale')).toBe('warning');

  const freshFlags = audit({
    claim: { volatility: 'fast' },
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: ago(89) })],
  });
  expect(codes(freshFlags)).not.toContain('stale');
});

it('marks stale at 731 days for slow volatility and not at 729 days', () => {
  const staleFlags = audit({
    claim: { volatility: 'slow' },
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: ago(731) })],
  });
  expect(codes(staleFlags)).toContain('stale');

  const freshFlags = audit({
    claim: { volatility: 'slow' },
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: ago(729) })],
  });
  expect(codes(freshFlags)).not.toContain('stale');
});

it('never marks stale for static volatility', () => {
  const flags = audit({
    claim: { volatility: 'static' },
    evidence: [link('e1', 's1')],
    sources: [source('s1', { publishedAt: ago(5000) })],
  });
  expect(codes(flags)).not.toContain('stale');
});

it('marks stale when every source lacks publishedAt', () => {
  const flags = audit({
    evidence: [link('e1', 's1'), link('e2', 's2')],
    sources: [
      source('s1', { publishedAt: null }),
      source('s2', { publishedAt: null }),
    ],
  });
  expect(codes(flags)).toContain('stale');
  expect(severityOf(flags, 'stale')).toBe('warning');
});

it('marks contradicted when supports and contradicts links coexist with no resolution', () => {
  const flags = audit({
    evidence: [
      link('e1', 's1', { relation: 'supports' }),
      link('e2', 's2', { relation: 'contradicts' }),
    ],
    sources: [source('s1'), source('s2')],
  });
  expect(codes(flags)).toEqual(['contradicted']);
  expect(severityOf(flags, 'contradicted')).toBe('warning');
});

it('does not mark contradicted once a resolution exists', () => {
  const flags = audit({
    evidence: [
      link('e1', 's1', { relation: 'supports' }),
      link('e2', 's2', { relation: 'contradicts' }),
    ],
    sources: [source('s1'), source('s2')],
    resolutions: [res('r1')],
  });
  expect(codes(flags)).not.toContain('contradicted');
});

it('marks overconfident at confidence 80 with a warning present', () => {
  const flags = audit({
    claim: { confidence: 80 },
    evidence: [link('e1', 's1')],
    sources: [source('s1')],
  });
  expect(codes(flags)).toEqual(['single-origin', 'overconfident']);
  expect(severityOf(flags, 'overconfident')).toBe('note');
});

it('does not mark overconfident at confidence 79 with a warning present', () => {
  const flags = audit({
    claim: { confidence: 79 },
    evidence: [link('e1', 's1')],
    sources: [source('s1')],
  });
  expect(codes(flags)).toEqual(['single-origin']);
});

it('marks overconfident at confidence 90 with a single origin', () => {
  const flags = audit({
    claim: { confidence: 90 },
    evidence: [link('e1', 's1')],
    sources: [source('s1')],
  });
  expect(codes(flags)).toContain('overconfident');
  expect(severityOf(flags, 'overconfident')).toBe('note');
});

it('returns flags in the documented order', () => {
  const flags = audit({
    claim: { confidence: 95, volatility: 'fast' },
    evidence: [
      link('e1', 's1', { excerpt: '   ', relation: 'supports' }),
      link('e2', 's2', { excerpt: '\n\t', relation: 'contradicts' }),
    ],
    sources: [
      source('s1', { tier: 'social', originKey: 'wire.test', publishedAt: ago(200) }),
      source('s2', { tier: 'self_published', originKey: 'wire.test', publishedAt: ago(200) }),
    ],
  });
  expect(codes(flags)).toEqual([
    'unexcerpted',
    'single-origin',
    'tier-weak',
    'stale',
    'contradicted',
    'overconfident',
  ]);
  expect(flags.map((f) => f.severity)).toEqual([
    'error',
    'warning',
    'warning',
    'warning',
    'warning',
    'note',
  ]);
});

it('auditDossier maps every claim id to its own flags', () => {
  const subject: Subject = {
    id: 'sub1',
    kind: 'company',
    name: 'Acme',
    aliases: [],
    identifiers: {},
    scopeNote: 'test',
    createdAt: '2026-01-01T00:00:00Z',
  };
  const dossier: Dossier = {
    subject,
    claims: [claim({ id: 'c1' }), claim({ id: 'c2' })],
    evidence: [link('e1', 's1', { claimId: 'c2' })],
    sources: [source('s1')],
    resolutions: [],
  };
  const flags = auditDossier(dossier, now);
  expect([...flags.keys()]).toEqual(['c1', 'c2']);
  expect(codes(flags.get('c1') ?? [])).toEqual(['unsupported']);
  expect(codes(flags.get('c2') ?? [])).toEqual(['single-origin']);
});
