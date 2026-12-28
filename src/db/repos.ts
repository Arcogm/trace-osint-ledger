import { db } from './db';
import type {
  Claim,
  ClaimWithEvidenceInput,
  Dossier,
  EvidenceLink,
  Resolution,
  Source,
  Subject,
  DrillState,
  Attempt,
} from '../domain/types';
import type { Workspace } from '../domain/workspace';

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

const isHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const trimOptional = (value: string | null): string | null => {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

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

export async function createClaimWithEvidence(input: ClaimWithEvidenceInput): Promise<Claim> {
  const text = input.text.trim();
  if (!text) throw new Error('claim text is required');
  const falsifier = input.falsifier.trim();
  if (!falsifier) throw new Error('falsifier is required');
  if (!Number.isInteger(input.confidence) || input.confidence < 0 || input.confidence > 100) {
    throw new Error('confidence must be an integer 0-100');
  }
  if (input.evidence.length === 0) throw new Error('claim requires at least one evidence link');

  const evidence = input.evidence.map((item) => {
    const url = item.url.trim();
    if (!isHttpUrl(url)) throw new Error('evidence URL must be an http(s) URL');
    const publisher = item.publisher.trim();
    if (!publisher) throw new Error('evidence publisher is required');
    const originKey = item.originKey.trim();
    if (!originKey) throw new Error('evidence origin key is required');
    const excerpt = item.excerpt.trim();
    if (!excerpt) throw new Error('excerpt is required');
    const publishedAt = trimOptional(item.publishedAt);
    if (publishedAt !== null && !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) {
      throw new Error('published date must be YYYY-MM-DD');
    }
    const archiveUrl = trimOptional(item.archiveUrl);
    if (archiveUrl !== null && !isHttpUrl(archiveUrl)) {
      throw new Error('archive URL must be an http(s) URL');
    }
    return {
      url,
      publisher,
      publishedAt,
      archiveUrl,
      tier: item.tier,
      originKey,
      excerpt,
      relation: item.relation,
      strength: item.strength,
    };
  });

  const claim: Claim = {
    id: newId(),
    subjectId: input.subjectId,
    text,
    dimension: input.dimension,
    volatility: input.volatility,
    confidence: input.confidence,
    falsifier,
    createdAt: now(),
  };

  await db.transaction('rw', db.claims, db.sources, db.evidence, async () => {
    await db.claims.add(claim);
    for (const item of evidence) {
      const source: Source = {
        id: newId(),
        url: item.url,
        publisher: item.publisher,
        author: null,
        publishedAt: item.publishedAt,
        retrievedAt: now(),
        archiveUrl: item.archiveUrl,
        tier: item.tier,
        originKey: item.originKey,
        notes: null,
      };
      await db.sources.add(source);
      await db.evidence.add({
        id: newId(),
        claimId: claim.id,
        sourceId: source.id,
        excerpt: item.excerpt,
        relation: item.relation,
        strength: item.strength,
      });
    }
  });

  return claim;
}

export async function createResolution(i: Omit<Resolution, 'id' | 'decidedAt'>): Promise<Resolution> {
  const resolution: Resolution = { ...i, id: newId(), decidedAt: now() };
  await db.resolutions.add(resolution);
  return resolution;
}

export async function getDrillState(cardKey: string): Promise<DrillState | undefined> {
  return db.drillStates.get(cardKey);
}

export async function listDrillStates(): Promise<DrillState[]> {
  return db.drillStates.toArray();
}

export async function saveDrillState(state: DrillState): Promise<void> {
  await db.drillStates.put(state);
}

export async function createAttempt(i: Omit<Attempt, 'id' | 'at'>): Promise<Attempt> {
  const attempt: Attempt = { ...i, id: newId(), at: now() };
  await db.attempts.add(attempt);
  return attempt;
}

export async function listAttempts(): Promise<Attempt[]> {
  return db.attempts.orderBy('at').toArray();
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
  await db.transaction(
    'rw',
    [db.subjects, db.claims, db.sources, db.evidence, db.resolutions, db.drillStates],
    async () => {
      const claimIds = (await db.claims.where('subjectId').equals(subjectId).primaryKeys()) as string[];

      if (claimIds.length) {
        const evidence = await db.evidence.where('claimId').anyOf(claimIds).toArray();
        const sourceIds = [...new Set(evidence.map((e) => e.sourceId))];
        await db.evidence.where('claimId').anyOf(claimIds).delete();
        if (sourceIds.length) {
          const stillReferenced = new Set(
            (await db.evidence.where('sourceId').anyOf(sourceIds).toArray()).map((e) => e.sourceId),
          );
          const orphaned = sourceIds.filter((id) => !stillReferenced.has(id));
          if (orphaned.length) await db.sources.bulkDelete(orphaned);
        }
        await db.resolutions.where('claimId').anyOf(claimIds).delete();
        await db.claims.bulkDelete(claimIds);
      }

      await db.drillStates.bulkDelete([
        ...claimIds.flatMap((claimId) => [
          `claim:${claimId}:evidence`,
          `claim:${claimId}:source-tier`,
        ]),
        `subject:${subjectId}:single-origin`,
      ]);

      await db.subjects.delete(subjectId);
    },
  );
}

export async function exportWorkspace(): Promise<Workspace> {
  const [subjects, claims, sources, evidence, resolutions, drillStates, attempts] = await Promise.all([
    db.subjects.toArray(),
    db.claims.toArray(),
    db.sources.toArray(),
    db.evidence.toArray(),
    db.resolutions.toArray(),
    db.drillStates.toArray(),
    db.attempts.toArray(),
  ]);
  return {
    version: 2,
    exportedAt: now(),
    subjects,
    claims,
    sources,
    evidence,
    resolutions,
    drillStates,
    attempts,
  };
}

export async function importWorkspace(w: Workspace): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.subjects,
      db.claims,
      db.sources,
      db.evidence,
      db.resolutions,
      db.drillStates,
      db.attempts,
    ],
    async () => {
      await db.subjects.clear();
      await db.claims.clear();
      await db.sources.clear();
      await db.evidence.clear();
      await db.resolutions.clear();
      await db.drillStates.clear();
      await db.attempts.clear();

      if (w.subjects.length) await db.subjects.bulkAdd(w.subjects);
      if (w.claims.length) await db.claims.bulkAdd(w.claims);
      if (w.sources.length) await db.sources.bulkAdd(w.sources);
      if (w.evidence.length) await db.evidence.bulkAdd(w.evidence);
      if (w.resolutions.length) await db.resolutions.bulkAdd(w.resolutions);
      if (w.drillStates.length) await db.drillStates.bulkAdd(w.drillStates);
      if (w.attempts.length) await db.attempts.bulkAdd(w.attempts);
    },
  );
}
