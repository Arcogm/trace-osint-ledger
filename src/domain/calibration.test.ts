import { expect, it } from 'vitest';
import type { Claim, Resolution } from './types';
import { calibrate } from './calibration';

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

const res = (
  id: string,
  overrides: Partial<Resolution> = {},
): Resolution => ({
  id,
  claimId: 'c1',
  kind: 'outcome',
  outcome: true,
  rationale: 'confirmed by filing',
  decidedAt: '2026-01-01T00:00:00Z',
  supersedesId: null,
  ...overrides,
});

it('scores a single true resolution at 75 confidence as 0.0625', () => {
  const stats = calibrate([claim('c1')], [res('r1')]);
  expect(stats.scored).toBe(1);
  expect(stats.meanBrier).toBe(0.0625);
});

it('excludes retracted claims from the mean and the buckets', () => {
  const stats = calibrate(
    [claim('c1'), claim('c2', { confidence: 50 })],
    [
      res('r1', { claimId: 'c1', outcome: true }),
      res('r2', { claimId: 'c2', kind: 'retraction', outcome: null }),
    ],
  );
  expect(stats.scored).toBe(1);
  expect(stats.meanBrier).toBe(0.0625);
  expect(stats.buckets[7].n).toBe(1);
  expect(stats.buckets[5].n).toBe(0);
});

it('scores only the latest non-superseded resolution', () => {
  const stats = calibrate(
    [claim('c1', { confidence: 80 })],
    [
      res('r1', { outcome: true }),
      res('r2', { outcome: false, supersedesId: 'r1' }),
    ],
  );
  expect(stats.scored).toBe(1);
  expect(stats.meanBrier).toBe(0.64);
});

it('counts a claim with more than one resolution as revised', () => {
  const stats = calibrate(
    [claim('c1'), claim('c2')],
    [
      res('r1', { claimId: 'c1', outcome: true }),
      res('r2', { claimId: 'c1', outcome: false, supersedesId: 'r1' }),
      res('r3', { claimId: 'c2', outcome: true }),
    ],
  );
  expect(stats.revisedCount).toBe(1);
});

it('buckets confidence in ten ranges with 100 in the top bucket', () => {
  const stats = calibrate(
    [
      claim('c0', { confidence: 0 }),
      claim('c1', { confidence: 80 }),
      claim('c2', { confidence: 89 }),
      claim('c3', { confidence: 90 }),
      claim('c4', { confidence: 100 }),
    ],
    [
      res('r0', { claimId: 'c0' }),
      res('r1', { claimId: 'c1' }),
      res('r2', { claimId: 'c2' }),
      res('r3', { claimId: 'c3' }),
      res('r4', { claimId: 'c4' }),
    ],
  );
  expect(stats.buckets).toHaveLength(10);
  expect(stats.buckets.map((b) => [b.lower, b.upper])).toEqual([
    [0, 10],
    [10, 20],
    [20, 30],
    [30, 40],
    [40, 50],
    [50, 60],
    [60, 70],
    [70, 80],
    [80, 90],
    [90, 100],
  ]);
  expect(stats.buckets[0].n).toBe(1);
  expect(stats.buckets[8].n).toBe(2);
  expect(stats.buckets[9].n).toBe(2);
  expect(stats.buckets[7].n).toBe(0);
});

it('returns zeroed stats for an empty ledger', () => {
  const stats = calibrate([], []);
  expect(stats.scored).toBe(0);
  expect(stats.meanBrier).toBe(0);
  expect(stats.revisedCount).toBe(0);
  expect(stats.buckets).toHaveLength(10);
  expect(stats.buckets.every((b) => b.n === 0 && b.hitRate === 0)).toBe(true);
});

it('computes hitRate per bucket', () => {
  const stats = calibrate(
    [claim('c1'), claim('c2', { confidence: 79 }), claim('c3', { confidence: 70 })],
    [
      res('r1', { claimId: 'c1', outcome: true }),
      res('r2', { claimId: 'c2', outcome: false }),
      res('r3', { claimId: 'c3', outcome: true }),
    ],
  );
  expect(stats.buckets[7].n).toBe(3);
  expect(stats.buckets[7].hitRate).toBeCloseTo(2 / 3);
  expect(stats.buckets[6].hitRate).toBe(0);
});
