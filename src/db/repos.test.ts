import { beforeEach, expect, it } from 'vitest';
import { db } from './db';
import * as repos from './repos';

beforeEach(async () => { await db.delete(); await db.open(); });

it('loads a dossier with claims, evidence, sources and resolutions wired together', async () => {
  const subject = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const claim = await repos.createClaim({ subjectId: subject.id, text: 'Acme funds the XYZ PAC', dimension: 'political', volatility: 'slow', confidence: 75, falsifier: 'A filing showing otherwise' });
  const source = await repos.createSource({ url: 'https://fec.gov/x', publisher: 'FEC', author: null, publishedAt: '2024-03-01', archiveUrl: null, tier: 'primary', originKey: 'fec.gov', notes: null });
  await repos.createEvidence({ claimId: claim.id, sourceId: source.id, excerpt: 'XYZ PAC received $250,000', relation: 'supports', strength: 'direct' });
  await repos.createResolution({ claimId: claim.id, kind: 'outcome', outcome: true, rationale: 'confirmed by filing', supersedesId: null });

  const d = await repos.loadDossier(subject.id);
  expect(d.subject.name).toBe('Acme');
  expect(d.claims).toHaveLength(1);
  expect(d.evidence[0].claimId).toBe(claim.id);
  expect(d.sources[0].publisher).toBe('FEC');
  expect(d.resolutions[0].outcome).toBe(true);
});

it('cascades deletes from subject to claims, evidence, resolutions and orphaned sources', async () => {
  const subject = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const claim = await repos.createClaim({ subjectId: subject.id, text: 't', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });
  const source = await repos.createSource({ url: 'https://a.test', publisher: 'A', author: null, publishedAt: null, archiveUrl: null, tier: 'secondary', originKey: 'a.test', notes: null });
  await repos.createEvidence({ claimId: claim.id, sourceId: source.id, excerpt: 'e', relation: 'supports', strength: 'direct' });
  await repos.createResolution({ claimId: claim.id, kind: 'retraction', outcome: null, rationale: 'pulled', supersedesId: null });

  await repos.deleteSubject(subject.id);
  expect(await db.subjects.count()).toBe(0);
  expect(await db.claims.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
  expect(await db.resolutions.count()).toBe(0);
  expect(await db.sources.count()).toBe(0);
});

it('keeps sources that are still referenced by another subject when deleting a subject', async () => {
  const doomed = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const doomedClaim = await repos.createClaim({ subjectId: doomed.id, text: 'doomed', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });
  const keeper = await repos.createSubject({ kind: 'company', name: 'Globex', aliases: [], identifiers: {}, scopeNote: 'test' });
  const keeperClaim = await repos.createClaim({ subjectId: keeper.id, text: 'kept', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });

  const sharedSource = await repos.createSource({ url: 'https://shared.test', publisher: 'Shared', author: null, publishedAt: null, archiveUrl: null, tier: 'primary', originKey: 'shared.test', notes: null });
  const doomedSource = await repos.createSource({ url: 'https://doomed.test', publisher: 'Doomed', author: null, publishedAt: null, archiveUrl: null, tier: 'secondary', originKey: 'doomed.test', notes: null });
  await repos.createEvidence({ claimId: doomedClaim.id, sourceId: sharedSource.id, excerpt: 's', relation: 'supports', strength: 'direct' });
  await repos.createEvidence({ claimId: doomedClaim.id, sourceId: doomedSource.id, excerpt: 'd', relation: 'supports', strength: 'direct' });
  await repos.createEvidence({ claimId: keeperClaim.id, sourceId: sharedSource.id, excerpt: 'k', relation: 'supports', strength: 'direct' });

  await repos.deleteSubject(doomed.id);

  expect(await db.claims.count()).toBe(1);
  expect(await db.evidence.count()).toBe(1);
  const remainingSources = await db.sources.toArray();
  expect(remainingSources.map((s) => s.id)).toEqual([sharedSource.id]);
});

it('deletes a subject with zero claims cleanly and treats a repeat delete as a no-op', async () => {
  const empty = await repos.createSubject({ kind: 'company', name: 'Empty', aliases: [], identifiers: {}, scopeNote: 'test' });
  const keeper = await repos.createSubject({ kind: 'company', name: 'Globex', aliases: [], identifiers: {}, scopeNote: 'test' });
  const keeperClaim = await repos.createClaim({ subjectId: keeper.id, text: 'kept', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });
  const keeperSource = await repos.createSource({ url: 'https://kept.test', publisher: 'Kept', author: null, publishedAt: null, archiveUrl: null, tier: 'primary', originKey: 'kept.test', notes: null });
  const keeperEvidence = await repos.createEvidence({ claimId: keeperClaim.id, sourceId: keeperSource.id, excerpt: 'k', relation: 'supports', strength: 'direct' });
  const keeperResolution = await repos.createResolution({ claimId: keeperClaim.id, kind: 'outcome', outcome: true, rationale: 'kept', supersedesId: null });

  await repos.saveDrillState({ cardKey: `subject:${empty.id}:single-origin`, box: 1, dueAt: '2026-12-19T00:00:00.000Z', lastResult: 'wrong' });
  await repos.saveDrillState({ cardKey: `claim:${keeperClaim.id}:evidence`, box: 2, dueAt: '2026-12-19T00:00:00.000Z', lastResult: 'correct' });

  await repos.deleteSubject(empty.id);

  expect(await db.subjects.toArray()).toEqual([keeper]);
  expect(await db.claims.toArray()).toEqual([keeperClaim]);
  expect(await db.sources.toArray()).toEqual([keeperSource]);
  expect(await db.evidence.toArray()).toEqual([keeperEvidence]);
  expect(await db.resolutions.toArray()).toEqual([keeperResolution]);
  expect(await repos.listDrillStates()).toEqual([
    { cardKey: `claim:${keeperClaim.id}:evidence`, box: 2, dueAt: '2026-12-19T00:00:00.000Z', lastResult: 'correct' },
  ]);

  await repos.deleteSubject(empty.id);

  expect(await db.subjects.toArray()).toEqual([keeper]);
  expect(await db.claims.toArray()).toEqual([keeperClaim]);
  expect(await db.sources.toArray()).toEqual([keeperSource]);
  expect(await db.evidence.toArray()).toEqual([keeperEvidence]);
  expect(await db.resolutions.toArray()).toEqual([keeperResolution]);
  expect(await repos.listDrillStates()).toEqual([
    { cardKey: `claim:${keeperClaim.id}:evidence`, box: 2, dueAt: '2026-12-19T00:00:00.000Z', lastResult: 'correct' },
  ]);
});
