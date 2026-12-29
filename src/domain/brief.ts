import type { AuditFlag } from './audit';
import { resolveStatus } from './status';
import type { Dimension, Dossier, Subject } from './types';

const DIMENSIONS: Dimension[] = ['political', 'financial', 'behavioral', 'legal', 'affiliation'];

const label = (dimension: Dimension): string =>
  dimension.charAt(0).toUpperCase() + dimension.slice(1);

const dateOnly = (value: string): string => value.slice(0, 10);

const slugify = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function renderBrief(input: {
  dossier: Dossier;
  flags: Map<string, AuditFlag[]>;
  generatedOn: string;
}): string {
  const { dossier, flags, generatedOn } = input;
  const { subject, claims, evidence, sources, resolutions } = dossier;
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const lines: string[] = [];

  lines.push(`# ${subject.name}`);
  lines.push(`- Kind: ${subject.kind}`);
  if (subject.aliases.length > 0) {
    lines.push(`- Aliases: ${subject.aliases.join(', ')}`);
  }
  const identifiers = Object.entries(subject.identifiers);
  if (identifiers.length > 0) {
    lines.push(`- Identifiers: ${identifiers.map(([key, value]) => `${key}=${value}`).join(', ')}`);
  }
  lines.push(`- Scope: ${subject.scopeNote}`);
  lines.push(`Generated ${dateOnly(generatedOn)}.`);

  for (const dimension of DIMENSIONS) {
    const dimensionClaims = claims.filter((c) => c.dimension === dimension);
    if (dimensionClaims.length === 0) continue;

    lines.push('');
    lines.push(`## ${label(dimension)}`);

    for (const claim of dimensionClaims) {
      lines.push('');
      lines.push(`**${claim.text}**`);
      lines.push(`- Confidence: ${claim.confidence} · ${resolveStatus(claim.id, evidence, resolutions)}`);
      lines.push('- Evidence:');
      for (const link of evidence.filter((e) => e.claimId === claim.id)) {
        const source = sourceById.get(link.sourceId);
        if (!source) continue;
        const published = source.publishedAt ? dateOnly(source.publishedAt) : 'undated';
        lines.push(`  - ${source.tier} — ${source.publisher} — ${published}`);
        lines.push(`    - ${source.url}`);
        if (source.archiveUrl) {
          lines.push(`    - archived: ${source.archiveUrl}`);
        }
        lines.push(`    - excerpt: "${link.excerpt}"`);
      }
      const claimFlags = flags.get(claim.id) ?? [];
      if (claimFlags.length > 0) {
        lines.push(`- Flags: ${claimFlags.map((f) => `${f.code} (${f.severity})`).join(', ')}`);
      }
    }
  }

  lines.push('');
  lines.push('## Gaps');
  lines.push('');
  const gaps: string[] = [];
  for (const dimension of DIMENSIONS) {
    const dimensionClaims = claims.filter((c) => c.dimension === dimension);
    if (dimensionClaims.length === 0) {
      gaps.push(`- ${label(dimension)}: no claims recorded.`);
      continue;
    }
    const claimIds = new Set(dimensionClaims.map((c) => c.id));
    const hasStrongTier = evidence
      .filter((e) => claimIds.has(e.claimId))
      .map((e) => sourceById.get(e.sourceId))
      .some((s) => s !== undefined && (s.tier === 'primary' || s.tier === 'secondary'));
    if (!hasStrongTier) {
      gaps.push(`- ${label(dimension)}: no primary-tier evidence.`);
    }
  }
  lines.push(...(gaps.length > 0 ? gaps : ['- None.']));

  lines.push('');
  lines.push('## Open questions');
  lines.push('');
  const questions = claims
    .filter((claim) => {
      const status = resolveStatus(claim.id, evidence, resolutions);
      return status !== 'resolved_true' && status !== 'resolved_false' && status !== 'retracted';
    })
    .map((claim) => `- ${claim.text}: ${claim.falsifier}`);
  lines.push(...(questions.length > 0 ? questions : ['- None.']));

  return `${lines.join('\n')}\n`;
}

export function briefFilename(subject: Subject, now: Date): string {
  const slug = slugify(subject.name) || 'subject';
  return `${dateOnly(now.toISOString())}-${slug}.md`;
}
