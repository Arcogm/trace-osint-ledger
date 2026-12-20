import type { Dimension, Relation, SourceTier, Strength, Volatility } from './types';

export interface CaptureSourceProposal {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  excerpt: string;
  originKey: string;
  relation: Relation;
  strength: Strength;
  suggestedTier: SourceTier | null;
}
export interface CaptureClaimProposal {
  id: string;
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  falsifier: string;
  suggestedConfidence: number | null;
  sources: CaptureSourceProposal[];
}
export interface CaptureFile {
  version: 1;
  id: string;
  title: string;
  subjectHint: string | null;
  claims: CaptureClaimProposal[];
}

const DIMENSIONS: readonly Dimension[] = [
  'political',
  'financial',
  'behavioral',
  'legal',
  'affiliation',
];
const VOLATILITIES: readonly Volatility[] = ['static', 'slow', 'fast'];
const RELATIONS: readonly Relation[] = ['supports', 'contradicts'];
const STRENGTHS: readonly Strength[] = ['direct', 'corroborating', 'circumstantial'];
const SOURCE_TIERS: readonly SourceTier[] = [
  'primary',
  'secondary',
  'press_release',
  'social',
  'self_published',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonBlankString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isHttpUrl = (value: unknown): value is string => {
  if (!nonBlankString(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const isDateString = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isConfidence = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;

const malformedCapture = (): Error => new Error('malformed capture file');

function parseSource(raw: unknown): CaptureSourceProposal {
  if (!isRecord(raw)) throw malformedCapture();
  if (!isHttpUrl(raw.url)) throw malformedCapture();
  if (
    !nonBlankString(raw.publisher) ||
    !nonBlankString(raw.excerpt) ||
    !nonBlankString(raw.originKey)
  ) {
    throw malformedCapture();
  }
  if (raw.publishedAt !== null && !isDateString(raw.publishedAt)) throw malformedCapture();
  if (raw.archiveUrl !== null && !isHttpUrl(raw.archiveUrl)) throw malformedCapture();
  if (typeof raw.relation !== 'string' || !RELATIONS.includes(raw.relation as Relation)) {
    throw malformedCapture();
  }
  if (typeof raw.strength !== 'string' || !STRENGTHS.includes(raw.strength as Strength)) {
    throw malformedCapture();
  }
  if (
    raw.suggestedTier !== null &&
    (typeof raw.suggestedTier !== 'string' ||
      !SOURCE_TIERS.includes(raw.suggestedTier as SourceTier))
  ) {
    throw malformedCapture();
  }

  return {
    url: raw.url,
    publisher: raw.publisher,
    publishedAt: raw.publishedAt,
    archiveUrl: raw.archiveUrl,
    excerpt: raw.excerpt,
    originKey: raw.originKey,
    relation: raw.relation as Relation,
    strength: raw.strength as Strength,
    suggestedTier: raw.suggestedTier as SourceTier | null,
  };
}

function parseClaim(raw: unknown): CaptureClaimProposal {
  if (!isRecord(raw)) throw malformedCapture();
  if (!nonBlankString(raw.id) || !nonBlankString(raw.text) || !nonBlankString(raw.falsifier)) {
    throw malformedCapture();
  }
  if (
    typeof raw.dimension !== 'string' ||
    !DIMENSIONS.includes(raw.dimension as Dimension)
  ) {
    throw malformedCapture();
  }
  if (
    typeof raw.volatility !== 'string' ||
    !VOLATILITIES.includes(raw.volatility as Volatility)
  ) {
    throw malformedCapture();
  }
  if (raw.suggestedConfidence !== null && !isConfidence(raw.suggestedConfidence)) {
    throw malformedCapture();
  }
  if (!Array.isArray(raw.sources) || raw.sources.length === 0) throw malformedCapture();

  return {
    id: raw.id,
    text: raw.text,
    dimension: raw.dimension as Dimension,
    volatility: raw.volatility as Volatility,
    falsifier: raw.falsifier,
    suggestedConfidence: raw.suggestedConfidence,
    sources: raw.sources.map(parseSource),
  };
}

export function parseCaptureFile(text: string): CaptureFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw malformedCapture();
  }
  if (!isRecord(parsed)) throw malformedCapture();
  if (parsed.version !== 1) throw new Error('unsupported capture version');
  if (!nonBlankString(parsed.id) || !nonBlankString(parsed.title)) throw malformedCapture();
  if (parsed.subjectHint !== null && !nonBlankString(parsed.subjectHint)) {
    throw malformedCapture();
  }
  if (!Array.isArray(parsed.claims) || parsed.claims.length === 0) throw malformedCapture();

  const seen = new Set<string>();
  const claims: CaptureClaimProposal[] = [];
  for (const rawClaim of parsed.claims) {
    const claim = parseClaim(rawClaim);
    if (seen.has(claim.id)) throw malformedCapture();
    seen.add(claim.id);
    claims.push(claim);
  }

  return {
    version: 1,
    id: parsed.id,
    title: parsed.title,
    subjectHint: parsed.subjectHint,
    claims,
  };
}
