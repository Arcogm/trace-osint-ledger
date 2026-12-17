import { expect, it } from 'vitest';
import type { EvidenceLink, Resolution } from './types';
import { latestResolution, resolveStatus } from './status';

const res = (
  id: string,
  overrides: Partial<Resolution> = {},
): Resolution => ({
  id,
  claimId: 'c1',
  kind: 'outcome',
  outcome: true,
  rationale: 'r',
  decidedAt: '2026-01-01T00:00:00Z',
  supersedesId: null,
  ...overrides,
});

const link = (
  id: string,
  overrides: Partial<EvidenceLink> = {},
): EvidenceLink => ({
  id,
  claimId: 'c1',
  sourceId: 's1',
  excerpt: 'e',
  relation: 'supports',
  strength: 'direct',
  ...overrides,
});

it('returns the resolution nothing else supersedes', () => {
  const r1 = res('r1');
  const r2 = res('r2', { supersedesId: 'r1' });
  const r3 = res('r3', { supersedesId: 'r2' });
  expect(latestResolution([r1, r2, r3])).toBe(r3);
});

it('returns retracted when the latest resolution is a retraction', () => {
  const r1 = res('r1');
  const r2 = res('r2', { kind: 'retraction', outcome: null, supersedesId: 'r1' });
  expect(resolveStatus('c1', [], [r1, r2])).toBe('retracted');
});

it('returns contested when evidence both supports and contradicts', () => {
  const evidence = [link('e1'), link('e2', { relation: 'contradicts' })];
  expect(resolveStatus('c1', evidence, [])).toBe('contested');
});

it('returns contested when all evidence contradicts', () => {
  const evidence = [link('e1', { relation: 'contradicts' })];
  expect(resolveStatus('c1', evidence, [])).toBe('contested');
});

it('returns supported when only supports links exist', () => {
  const evidence = [link('e1'), link('e2')];
  expect(resolveStatus('c1', evidence, [])).toBe('supported');
});

it('returns open when there is no evidence and no resolution', () => {
  expect(resolveStatus('c1', [], [])).toBe('open');
});

it('returns resolved_true and resolved_false from the latest outcome', () => {
  expect(resolveStatus('c1', [], [res('r1', { outcome: true })])).toBe('resolved_true');
  expect(resolveStatus('c1', [], [res('r1', { outcome: false })])).toBe('resolved_false');
});
