import type { Attempt, SubjectKind, Verdict } from './types';
import type { DrillCard } from './drill';

export type TellKind =
  | 'citation-mismatch'
  | 'impossible-date'
  | 'circular-sourcing'
  | 'uncited-statistic'
  | 'fabricated-headline'
  | 'retracted-claim';

export interface PackSubject {
  name: string;
  kind: SubjectKind;
  scopeNote: string;
}
export interface PackSource {
  publisher: string;
  url: string;
  publishedAt: string | null;
  excerpt: string;
}
export interface PackClaim {
  id: string;
  text: string;
  source: PackSource;
  truth: Verdict;
  tellKind: TellKind | null;
  tell: string;
}
export interface Pack {
  version: 1;
  id: string;
  title: string;
  subject: PackSubject;
  claims: PackClaim[];
}
export interface AttemptSummary {
  total: number;
  correct: number;
  accuracy: number;
}

const SUBJECT_KINDS: readonly SubjectKind[] = [
  'company',
  'organization',
  'politician',
  'government_body',
];
const TELL_KINDS: readonly TellKind[] = [
  'citation-mismatch',
  'impossible-date',
  'circular-sourcing',
  'uncited-statistic',
  'fabricated-headline',
  'retracted-claim',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonBlankString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const malformedPack = (): Error => new Error('malformed pack');
const malformedManifest = (): Error => new Error('malformed pack manifest');

function parseSubject(raw: unknown): PackSubject {
  if (!isRecord(raw)) throw malformedPack();
  if (!nonBlankString(raw.name) || !nonBlankString(raw.scopeNote)) throw malformedPack();
  if (typeof raw.kind !== 'string' || !SUBJECT_KINDS.includes(raw.kind as SubjectKind)) {
    throw malformedPack();
  }
  return {
    name: raw.name,
    kind: raw.kind as SubjectKind,
    scopeNote: raw.scopeNote,
  };
}

function parseSource(raw: unknown): PackSource {
  if (!isRecord(raw)) throw malformedPack();
  if (!nonBlankString(raw.publisher) || !nonBlankString(raw.url) || !nonBlankString(raw.excerpt)) {
    throw malformedPack();
  }
  if (raw.publishedAt !== null && !nonBlankString(raw.publishedAt)) throw malformedPack();
  return {
    publisher: raw.publisher,
    url: raw.url,
    publishedAt: raw.publishedAt,
    excerpt: raw.excerpt,
  };
}

function parseClaim(raw: unknown): PackClaim {
  if (!isRecord(raw)) throw malformedPack();
  if (!nonBlankString(raw.id) || !nonBlankString(raw.text) || !nonBlankString(raw.tell)) {
    throw malformedPack();
  }
  if (raw.truth !== 'real' && raw.truth !== 'fake') throw malformedPack();

  let tellKind: TellKind | null;
  if (raw.truth === 'fake') {
    if (
      typeof raw.tellKind !== 'string' ||
      !TELL_KINDS.includes(raw.tellKind as TellKind)
    ) {
      throw malformedPack();
    }
    tellKind = raw.tellKind as TellKind;
  } else {
    if (raw.tellKind !== null) throw malformedPack();
    tellKind = null;
  }

  return {
    id: raw.id,
    text: raw.text,
    source: parseSource(raw.source),
    truth: raw.truth,
    tellKind,
    tell: raw.tell,
  };
}

export function parsePack(text: string): Pack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw malformedPack();
  }
  if (!isRecord(parsed)) throw malformedPack();
  if (parsed.version !== 1) throw new Error('unsupported pack version');
  if (!nonBlankString(parsed.id) || !nonBlankString(parsed.title)) throw malformedPack();

  const subject = parseSubject(parsed.subject);
  if (!Array.isArray(parsed.claims) || parsed.claims.length === 0) throw malformedPack();

  const seen = new Set<string>();
  const claims: PackClaim[] = [];
  for (const rawClaim of parsed.claims) {
    const claim = parseClaim(rawClaim);
    if (seen.has(claim.id)) throw malformedPack();
    seen.add(claim.id);
    claims.push(claim);
  }

  return {
    version: 1,
    id: parsed.id,
    title: parsed.title,
    subject,
    claims,
  };
}

export function parsePackManifest(text: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw malformedManifest();
  }
  if (!Array.isArray(parsed)) throw malformedManifest();

  const files: string[] = [];
  for (const entry of parsed) {
    if (typeof entry !== 'string' || !nonBlankString(entry)) throw malformedManifest();
    if (entry !== entry.trim()) throw malformedManifest();
    if (entry.includes('/') || entry.includes('\\') || entry.startsWith('..')) {
      throw malformedManifest();
    }
    if (!entry.endsWith('.json') || entry.length <= '.json'.length) throw malformedManifest();
    files.push(entry);
  }
  return files;
}

export function summarizeAttempts(attempts: Attempt[]): AttemptSummary {
  const total = attempts.length;
  const correct = attempts.filter((attempt) => attempt.correct).length;
  const accuracy = total === 0 ? 0 : Math.round((correct / total) * 10000) / 10000;
  return { total, correct, accuracy };
}

export function packDrillCards(packs: Pack[], attempts: Attempt[]): DrillCard[] {
  const wrongByPack = new Map<string, Map<string, true>>();
  for (const attempt of attempts) {
    if (attempt.correct !== false) continue;
    let wrongClaims = wrongByPack.get(attempt.packId);
    if (!wrongClaims) {
      wrongClaims = new Map();
      wrongByPack.set(attempt.packId, wrongClaims);
    }
    wrongClaims.set(attempt.packClaimId, true);
  }

  const cards: DrillCard[] = [];
  for (const pack of packs) {
    const wrongClaims = wrongByPack.get(pack.id);
    if (!wrongClaims) continue;
    for (const claim of pack.claims) {
      if (!wrongClaims.has(claim.id)) continue;
      cards.push({
        key: `pack:${pack.id}:${claim.id}:tell`,
        kind: 'pack-tell',
        prompt: `What is the tell in this red-team claim?\n\nClaim: ${claim.text}\nSource: ${claim.source.publisher} — ${claim.source.url}`,
        answer: `Truth: ${claim.truth}\nTell: ${claim.tell}`,
      });
    }
  }
  return cards;
}
