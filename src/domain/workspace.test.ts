import { expect, it } from 'vitest';
import type { Workspace } from './workspace';
import { parseWorkspace, serializeWorkspace } from './workspace';

const workspace = (): Workspace => ({
  version: 1,
  exportedAt: '2026-12-16T00:00:00.000Z',
  subjects: [
    {
      id: 's1',
      kind: 'company',
      name: 'Acme Corp',
      aliases: ['ACME'],
      identifiers: { ticker: 'ACME' },
      scopeNote: 'Federal contractor.',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  claims: [
    {
      id: 'c1',
      subjectId: 's1',
      text: 'Acme donated $250,000 to the XYZ PAC in 2024.',
      dimension: 'political',
      volatility: 'slow',
      confidence: 75,
      falsifier: 'A filing showing otherwise',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ],
  sources: [
    {
      id: 'src1',
      url: 'https://fec.gov/x',
      publisher: 'Federal Election Commission',
      author: null,
      publishedAt: '2024-03-01',
      retrievedAt: '2026-01-03T00:00:00.000Z',
      archiveUrl: 'https://web.archive.org/x',
      tier: 'primary',
      originKey: 'fec.gov',
      notes: null,
    },
  ],
  evidence: [
    {
      id: 'e1',
      claimId: 'c1',
      sourceId: 'src1',
      excerpt: 'XYZ PAC received $250,000',
      relation: 'supports',
      strength: 'direct',
    },
  ],
  resolutions: [
    {
      id: 'r1',
      claimId: 'c1',
      kind: 'outcome',
      outcome: true,
      rationale: 'confirmed by filing',
      decidedAt: '2026-02-01T00:00:00.000Z',
      supersedesId: null,
    },
  ],
});

it('round-trips a workspace through serialize and parse', () => {
  const w = workspace();
  expect(parseWorkspace(serializeWorkspace(w))).toEqual(w);
});

it('throws "unsupported workspace version" for a version of 2', () => {
  const text = JSON.stringify({ ...workspace(), version: 2 });
  expect(() => parseWorkspace(text)).toThrow('unsupported workspace version');
});

it('throws "malformed workspace" when a table is missing', () => {
  const { claims: _claims, ...rest } = workspace();
  expect(() => parseWorkspace(JSON.stringify(rest))).toThrow('malformed workspace');
});

it('throws "malformed workspace" for invalid JSON', () => {
  expect(() => parseWorkspace('{not json')).toThrow('malformed workspace');
});
