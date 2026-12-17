import type { EvidenceLink, Resolution } from './types';

export type ClaimStatus =
  | 'open'
  | 'supported'
  | 'contested'
  | 'retracted'
  | 'resolved_true'
  | 'resolved_false';

export function latestResolution(resolutions: Resolution[]): Resolution | null {
  const superseded = new Set(
    resolutions
      .map((r) => r.supersedesId)
      .filter((id): id is string => id !== null),
  );
  const candidates = resolutions.filter((r) => !superseded.has(r.id));
  return candidates.length ? candidates[candidates.length - 1] : null;
}

export function resolveStatus(
  claimId: string,
  evidence: EvidenceLink[],
  resolutions: Resolution[],
): ClaimStatus {
  const latest = latestResolution(resolutions.filter((r) => r.claimId === claimId));
  if (latest) {
    if (latest.kind === 'retraction') return 'retracted';
    return latest.outcome ? 'resolved_true' : 'resolved_false';
  }

  const links = evidence.filter((e) => e.claimId === claimId);
  if (links.some((e) => e.relation === 'contradicts')) return 'contested';
  if (links.some((e) => e.relation === 'supports')) return 'supported';
  return 'open';
}
