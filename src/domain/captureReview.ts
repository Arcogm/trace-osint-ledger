import type { CaptureClaimProposal } from './capture';
import type {
  ClaimWithEvidenceInput,
  Dimension,
  Relation,
  SourceTier,
  Strength,
  Volatility,
} from './types';

export interface CaptureSourceDraft {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  excerpt: string;
  originKey: string;
  relation: Relation;
  strength: Strength;
  tier: SourceTier | '';
}
export interface CaptureClaimDraft {
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  falsifier: string;
  confidence: string;
  sources: CaptureSourceDraft[];
}

const SOURCE_TIERS: readonly SourceTier[] = [
  'primary',
  'secondary',
  'press_release',
  'social',
  'self_published',
];

const nonBlank = (value: string): boolean => value.trim().length > 0;

const isConfidenceString = (value: string): boolean => {
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return false;
  const parsed = Number(trimmed);
  return parsed >= 0 && parsed <= 100;
};

const isHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const isDateString = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value.trim());

export function draftFromProposal(proposal: CaptureClaimProposal): CaptureClaimDraft {
  return {
    text: proposal.text,
    dimension: proposal.dimension,
    volatility: proposal.volatility,
    falsifier: proposal.falsifier,
    confidence: '',
    sources: proposal.sources.map((source) => ({
      url: source.url,
      publisher: source.publisher,
      publishedAt: source.publishedAt,
      archiveUrl: source.archiveUrl,
      excerpt: source.excerpt,
      originKey: source.originKey,
      relation: source.relation,
      strength: source.strength,
      tier: '',
    })),
  };
}

export function captureDraftErrors(draft: CaptureClaimDraft): string[] {
  const errors: string[] = [];

  if (!nonBlank(draft.text)) errors.push('claim text is required');
  if (!nonBlank(draft.falsifier)) errors.push('falsifier is required');
  if (!isConfidenceString(draft.confidence)) errors.push('confidence must be an integer 0-100');
  if (draft.sources.length === 0) {
    errors.push('at least one evidence source is required');
    return errors;
  }

  draft.sources.forEach((source, index) => {
    const label = `evidence ${index + 1}`;
    if (!SOURCE_TIERS.includes(source.tier as SourceTier)) {
      errors.push(`${label}: choose a tier.`);
    }
    if (!isHttpUrl(source.url)) errors.push(`${label}: enter an http(s) URL.`);
    if (!nonBlank(source.publisher)) errors.push(`${label}: publisher is required.`);
    if (!nonBlank(source.excerpt)) errors.push(`${label}: excerpt is required.`);
    if (!nonBlank(source.originKey)) errors.push(`${label}: origin key is required.`);
    if (
      source.publishedAt !== null &&
      source.publishedAt.trim() !== '' &&
      !isDateString(source.publishedAt)
    ) {
      errors.push(`${label}: published date must be YYYY-MM-DD.`);
    }
    if (source.archiveUrl !== null && !isHttpUrl(source.archiveUrl)) {
      errors.push(`${label}: archive URL must be an http(s) URL.`);
    }
  });

  return errors;
}

export function draftToClaimInput(
  subjectId: string,
  draft: CaptureClaimDraft,
): ClaimWithEvidenceInput | null {
  if (captureDraftErrors(draft).length > 0) return null;

  return {
    subjectId,
    text: draft.text.trim(),
    dimension: draft.dimension,
    volatility: draft.volatility,
    confidence: Number(draft.confidence.trim()),
    falsifier: draft.falsifier.trim(),
    evidence: draft.sources.map((source) => {
      const publishedAt = source.publishedAt === null ? null : source.publishedAt.trim();
      const archiveUrl = source.archiveUrl === null ? null : source.archiveUrl.trim();
      return {
        url: source.url.trim(),
        publisher: source.publisher.trim(),
        publishedAt: publishedAt === '' ? null : publishedAt,
        archiveUrl: archiveUrl === '' ? null : archiveUrl,
        tier: source.tier as SourceTier,
        originKey: source.originKey.trim(),
        excerpt: source.excerpt.trim(),
        relation: source.relation,
        strength: source.strength,
      };
    }),
  };
}
