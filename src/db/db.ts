import Dexie, { type Table } from 'dexie';
import type { Subject, Claim, Source, EvidenceLink, Resolution } from '../domain/types';

export class TraceDB extends Dexie {
  subjects!: Table<Subject, string>;
  claims!: Table<Claim, string>;
  sources!: Table<Source, string>;
  evidence!: Table<EvidenceLink, string>;
  resolutions!: Table<Resolution, string>;
  constructor() {
    super('trace');
    this.version(1).stores({
      subjects: 'id, name',
      claims: 'id, subjectId',
      sources: 'id, url',
      evidence: 'id, claimId, sourceId',
      resolutions: 'id, claimId',
    });
  }
}
export const db = new TraceDB();
