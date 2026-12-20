export type SubjectKind = 'company' | 'organization' | 'politician' | 'government_body';
export type Dimension = 'political' | 'financial' | 'behavioral' | 'legal' | 'affiliation';
export type Volatility = 'static' | 'slow' | 'fast';
export type SourceTier = 'primary' | 'secondary' | 'press_release' | 'social' | 'self_published';
export type Relation = 'supports' | 'contradicts';
export type Strength = 'direct' | 'corroborating' | 'circumstantial';
export type Severity = 'error' | 'warning' | 'note';
export type FlagCode = 'unsupported' | 'unexcerpted' | 'single-origin' | 'tier-weak' | 'stale' | 'contradicted' | 'overconfident';

export interface Subject {
  id: string; kind: SubjectKind; name: string; aliases: string[];
  identifiers: Record<string, string>; scopeNote: string; createdAt: string;
}
export interface Claim {
  id: string; subjectId: string; text: string; dimension: Dimension;
  volatility: Volatility; confidence: number; falsifier: string; createdAt: string;
}
export interface Source {
  id: string; url: string; publisher: string; author: string | null;
  publishedAt: string | null; retrievedAt: string; archiveUrl: string | null;
  tier: SourceTier; originKey: string; notes: string | null;
}
export interface EvidenceLink {
  id: string; claimId: string; sourceId: string; excerpt: string;
  relation: Relation; strength: Strength;
}
export interface EvidenceInput {
  url: string;
  publisher: string;
  publishedAt: string | null;
  archiveUrl: string | null;
  tier: SourceTier;
  originKey: string;
  excerpt: string;
  relation: Relation;
  strength: Strength;
}
export interface ClaimWithEvidenceInput {
  subjectId: string;
  text: string;
  dimension: Dimension;
  volatility: Volatility;
  confidence: number;
  falsifier: string;
  evidence: EvidenceInput[];
}
export type ResolutionKind = 'outcome' | 'retraction';
export interface Resolution {
  id: string; claimId: string; kind: ResolutionKind; outcome: boolean | null;
  rationale: string; decidedAt: string; supersedesId: string | null;
}
export interface Dossier {
  subject: Subject; claims: Claim[]; evidence: EvidenceLink[];
  sources: Source[]; resolutions: Resolution[];
}
export type DrillBox = 1 | 2 | 3 | 4 | 5;
export type DrillResult = 'correct' | 'wrong';
export type Verdict = 'real' | 'fake';
export interface DrillState {
  cardKey: string;
  box: DrillBox;
  dueAt: string;
  lastResult: DrillResult;
}
export interface Attempt {
  id: string;
  packId: string;
  packClaimId: string;
  verdict: Verdict;
  correct: boolean;
  at: string;
}
