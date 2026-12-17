import type { Claim, EvidenceLink, Resolution, Source, Subject } from './types';

export interface Workspace {
  version: 1;
  exportedAt: string;
  subjects: Subject[];
  claims: Claim[];
  sources: Source[];
  evidence: EvidenceLink[];
  resolutions: Resolution[];
}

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
  if (record.version !== 1) throw new Error('unsupported workspace version');

  if (typeof record.exportedAt !== 'string') throw new Error('malformed workspace');
  for (const key of ['subjects', 'claims', 'sources', 'evidence', 'resolutions']) {
    if (!Array.isArray(record[key])) throw new Error('malformed workspace');
  }

  return record as unknown as Workspace;
}
