import { db } from './db';
import type {
  Claim,
  Dossier,
  EvidenceLink,
  Resolution,
  Source,
  Subject,
} from '../domain/types';

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

export async function createSubject(i: Omit<Subject, 'id' | 'createdAt'>): Promise<Subject> {
  const subject: Subject = { ...i, id: newId(), createdAt: now() };
  await db.subjects.add(subject);
  return subject;
}

export async function listSubjects(): Promise<Subject[]> {
  return db.subjects.orderBy('name').toArray();
}

export async function getSubject(id: string): Promise<Subject | undefined> {
  return db.subjects.get(id);
}

export async function createClaim(i: Omit<Claim, 'id' | 'createdAt'>): Promise<Claim> {
  const claim: Claim = { ...i, id: newId(), createdAt: now() };
  await db.claims.add(claim);
  return claim;
}

export async function createSource(i: Omit<Source, 'id' | 'retrievedAt'>): Promise<Source> {
  const source: Source = { ...i, id: newId(), retrievedAt: now() };
  await db.sources.add(source);
  return source;
}

export async function createEvidence(i: Omit<EvidenceLink, 'id'>): Promise<EvidenceLink> {
  const evidence: EvidenceLink = { ...i, id: newId() };
  await db.evidence.add(evidence);
  return evidence;
}

export async function createResolution(i: Omit<Resolution, 'id' | 'decidedAt'>): Promise<Resolution> {
  const resolution: Resolution = { ...i, id: newId(), decidedAt: now() };
  await db.resolutions.add(resolution);
  return resolution;
}

export async function loadDossier(subjectId: string): Promise<Dossier> {
  const subject = await db.subjects.get(subjectId);
  if (!subject) throw new Error(`Unknown subject: ${subjectId}`);

  const claims = await db.claims.where('subjectId').equals(subjectId).toArray();
  const claimIds = claims.map((c) => c.id);

  const evidence = claimIds.length
    ? await db.evidence.where('claimId').anyOf(claimIds).toArray()
    : [];
  const resolutions = claimIds.length
    ? await db.resolutions.where('claimId').anyOf(claimIds).toArray()
    : [];

  const sourceIds = [...new Set(evidence.map((e) => e.sourceId))];
  const sources = sourceIds.length
    ? await db.sources.where('id').anyOf(sourceIds).toArray()
    : [];

  return { subject, claims, evidence, sources, resolutions };
}

export async function deleteSubject(subjectId: string): Promise<void> {
  await db.transaction('rw', db.subjects, db.claims, db.evidence, db.resolutions, async () => {
    const claimIds = (await db.claims.where('subjectId').equals(subjectId).primaryKeys()) as string[];

    if (claimIds.length) {
      await db.evidence.where('claimId').anyOf(claimIds).delete();
      await db.resolutions.where('claimId').anyOf(claimIds).delete();
      await db.claims.bulkDelete(claimIds);
    }

    await db.subjects.delete(subjectId);
  });
}
