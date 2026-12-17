import type { Claim, Dossier, EvidenceLink, FlagCode, Resolution, Severity, Source, Volatility } from './types';
import { resolveStatus } from './status';

export interface AuditFlag {
  code: FlagCode;
  severity: Severity;
  message: string;
}

const DAY_MS = 86_400_000;
const STALE_DAYS: Record<Exclude<Volatility, 'static'>, number> = { fast: 90, slow: 730 };

const flag = (code: FlagCode, severity: Severity, message: string): AuditFlag => ({
  code,
  severity,
  message,
});

export function auditClaim(input: {
  claim: Claim;
  evidence: EvidenceLink[];
  sources: Source[];
  resolutions: Resolution[];
  now: Date;
}): AuditFlag[] {
  const { claim, evidence, sources, resolutions, now } = input;
  const links = evidence.filter((e) => e.claimId === claim.id);
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const linkedSources = links
    .map((e) => sourceById.get(e.sourceId))
    .filter((s): s is Source => s !== undefined);

  if (links.length === 0) {
    return [flag('unsupported', 'error', 'Claim has no evidence links.')];
  }

  const flags: AuditFlag[] = [];

  if (links.some((e) => e.excerpt.trim() === '')) {
    flags.push(flag('unexcerpted', 'error', 'An evidence link has no excerpt; a link alone is not evidence.'));
  }

  const origins = new Set(linkedSources.map((s) => s.originKey));
  if (origins.size < 2) {
    flags.push(
      flag('single-origin', 'warning', 'Evidence resolves to fewer than two distinct origins; corroborate independently.'),
    );
  }

  if (!linkedSources.some((s) => s.tier === 'primary' || s.tier === 'secondary')) {
    flags.push(flag('tier-weak', 'warning', 'No evidence link points to a primary or secondary source.'));
  }

  if (claim.volatility !== 'static') {
    const dates = linkedSources
      .map((s) => s.publishedAt)
      .filter((d): d is string => d !== null)
      .map((d) => new Date(d).getTime());
    if (dates.length === 0) {
      flags.push(flag('stale', 'warning', 'No source has a publication date, so freshness is unknown.'));
    } else {
      const ageDays = (now.getTime() - Math.max(...dates)) / DAY_MS;
      if (ageDays > STALE_DAYS[claim.volatility]) {
        flags.push(flag('stale', 'warning', 'The best source is older than the freshness window for this volatility.'));
      }
    }
  }

  if (resolveStatus(claim.id, evidence, resolutions) === 'contested') {
    flags.push(
      flag('contradicted', 'warning', 'Evidence both supports and contradicts this claim with no resolution recorded.'),
    );
  }

  const hasWarning = flags.some((f) => f.severity === 'warning');
  if ((claim.confidence >= 80 && hasWarning) || (claim.confidence >= 90 && origins.size < 2)) {
    flags.push(flag('overconfident', 'note', 'Confidence is high relative to the evidence this claim rests on.'));
  }

  return flags;
}

export function auditDossier(d: Dossier, now: Date): Map<string, AuditFlag[]> {
  const map = new Map<string, AuditFlag[]>();
  for (const claim of d.claims) {
    map.set(
      claim.id,
      auditClaim({
        claim,
        evidence: d.evidence,
        sources: d.sources,
        resolutions: d.resolutions,
        now,
      }),
    );
  }
  return map;
}
