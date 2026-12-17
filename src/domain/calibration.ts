import type { Claim, Resolution } from './types';
import { latestResolution } from './status';

export interface CalibrationBucket {
  lower: number;
  upper: number;
  n: number;
  hitRate: number;
}

export interface CalibrationStats {
  scored: number;
  meanBrier: number;
  buckets: CalibrationBucket[];
  revisedCount: number;
}

const emptyBuckets = (): CalibrationBucket[] =>
  Array.from({ length: 10 }, (_, i) => ({
    lower: i * 10,
    upper: i === 9 ? 100 : (i + 1) * 10,
    n: 0,
    hitRate: 0,
  }));

export function calibrate(claims: Claim[], resolutions: Resolution[]): CalibrationStats {
  const buckets = emptyBuckets();
  const hits = buckets.map(() => 0);
  let scored = 0;
  let brierSum = 0;
  let revisedCount = 0;

  for (const claim of claims) {
    const claimResolutions = resolutions.filter((r) => r.claimId === claim.id);
    if (claimResolutions.length > 1) revisedCount += 1;

    const latest = latestResolution(claimResolutions);
    if (!latest || latest.kind !== 'outcome' || latest.outcome === null) continue;

    const outcome = latest.outcome ? 1 : 0;
    brierSum += (claim.confidence / 100 - outcome) ** 2;
    scored += 1;

    const index = Math.min(Math.floor(claim.confidence / 10), 9);
    buckets[index].n += 1;
    if (latest.outcome) hits[index] += 1;
  }

  for (let i = 0; i < buckets.length; i += 1) {
    buckets[i].hitRate = buckets[i].n === 0 ? 0 : hits[i] / buckets[i].n;
  }

  return {
    scored,
    meanBrier: scored === 0 ? 0 : Math.round((brierSum / scored) * 10000) / 10000,
    buckets,
    revisedCount,
  };
}
