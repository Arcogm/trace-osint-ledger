import Dexie, { type Table } from 'dexie';
import type {
  Subject,
  Claim,
  Source,
  EvidenceLink,
  Resolution,
  DrillState,
  Attempt,
} from '../domain/types';

export class TraceDB extends Dexie {
  subjects!: Table<Subject, string>;
  claims!: Table<Claim, string>;
  sources!: Table<Source, string>;
  evidence!: Table<EvidenceLink, string>;
  resolutions!: Table<Resolution, string>;
  drillStates!: Table<DrillState, string>;
  attempts!: Table<Attempt, string>;
  constructor(name = 'trace') {
    super(name);
    this.version(1).stores({
      subjects: 'id, name',
      claims: 'id, subjectId',
      sources: 'id, url',
      evidence: 'id, claimId, sourceId',
      resolutions: 'id, claimId',
    });
    this.version(2).stores({
      subjects: 'id, name',
      claims: 'id, subjectId',
      sources: 'id, url',
      evidence: 'id, claimId, sourceId',
      resolutions: 'id, claimId',
      drillStates: 'cardKey, dueAt',
      attempts: 'id, packId, packClaimId, at',
    });
  }
}
export const db = new TraceDB();
