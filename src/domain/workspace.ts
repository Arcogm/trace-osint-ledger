import type {
  Attempt,
  Claim,
  DrillState,
  EvidenceLink,
  Resolution,
  Source,
  Subject,
} from './types';

export interface Workspace {
  version: 2;
  exportedAt: string;
  subjects: Subject[];
  claims: Claim[];
  sources: Source[];
  evidence: EvidenceLink[];
  resolutions: Resolution[];
  drillStates: DrillState[];
  attempts: Attempt[];
}

const CORE_TABLES = ['subjects', 'claims', 'sources', 'evidence', 'resolutions'] as const;
const V2_TABLES = [...CORE_TABLES, 'drillStates', 'attempts'] as const;

export function serializeWorkspace(w: Workspace): string {
  return JSON.stringify(w, null, 2);
}

export function parseWorkspace(text: string): Workspace {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('malformed workspace');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('malformed workspace');
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== 1 && record.version !== 2) {
    throw new Error('unsupported workspace version');
  }

  if (typeof record.exportedAt !== 'string') throw new Error('malformed workspace');

  const tables = record.version === 1 ? CORE_TABLES : V2_TABLES;
  for (const key of tables) {
    if (!Array.isArray(record[key])) throw new Error('malformed workspace');
  }

  if (record.version === 1) {
    return {
      version: 2,
      exportedAt: record.exportedAt,
      subjects: record.subjects as Subject[],
      claims: record.claims as Claim[],
      sources: record.sources as Source[],
      evidence: record.evidence as EvidenceLink[],
      resolutions: record.resolutions as Resolution[],
      drillStates: [],
      attempts: [],
    };
  }

  return record as unknown as Workspace;
}
