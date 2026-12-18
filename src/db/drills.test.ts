import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { db, TraceDB } from './db';
import * as repos from './repos';
import type { DrillState, Subject } from '../domain/types';

beforeEach(async () => { await db.delete(); await db.open(); });

async function addSubject(name: string): Promise<Subject> {
  return repos.createSubject({ kind: 'company', name, aliases: [], identifiers: {}, scopeNote: 'test' });
}

async function addClaim(subjectId: string, text: string): Promise<string> {
  const claim = await repos.createClaim({
    subjectId,
    text,
    dimension: 'financial',
    volatility: 'static',
    confidence: 50,
    falsifier: 'f',
  });
  return claim.id;
}

function state(cardKey: string, box: DrillState['box'] = 1): DrillState {
  return { cardKey, box, dueAt: '2026-12-19T00:00:00.000Z', lastResult: 'wrong' };
}

it('stores, updates, and lists drill states keyed by cardKey', async () => {
  const cardKey = 'claim:c1:evidence';
  const first = state(cardKey);
  await repos.saveDrillState(first);
  expect(await repos.getDrillState(cardKey)).toEqual(first);

  const updated: DrillState = {
    cardKey,
    box: 2,
    dueAt: '2026-12-21T00:00:00.000Z',
    lastResult: 'correct',
  };
  await repos.saveDrillState(updated);
  expect(await repos.getDrillState(cardKey)).toEqual(updated);
  expect(await repos.listDrillStates()).toEqual([updated]);
});

it('creates an attempt with a uuid and ISO at timestamp', async () => {
  const attempt = await repos.createAttempt({
    packId: 'starter',
    packClaimId: 'starter-01',
    verdict: 'fake',
    correct: true,
  });

  expect(attempt.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect(new Date(attempt.at).toISOString()).toBe(attempt.at);
  expect(await repos.listAttempts()).toEqual([attempt]);
});

it('lists attempts oldest first by at', async () => {
  await db.attempts.bulkAdd([
    { id: 'a3', packId: 'p', packClaimId: 'c3', verdict: 'real', correct: true, at: '2026-12-18T00:00:03.000Z' },
    { id: 'a1', packId: 'p', packClaimId: 'c1', verdict: 'real', correct: true, at: '2026-12-18T00:00:01.000Z' },
    { id: 'a2', packId: 'p', packClaimId: 'c2', verdict: 'fake', correct: false, at: '2026-12-18T00:00:02.000Z' },
  ]);

  expect((await repos.listAttempts()).map((a) => a.id)).toEqual(['a1', 'a2', 'a3']);
});

it('migrates a version 1 database to version 2 without losing existing ledger rows', async () => {
  const legacy = new Dexie('trace-migration-test');
  legacy.version(1).stores({
    subjects: 'id, name',
    claims: 'id, subjectId',
    sources: 'id, url',
    evidence: 'id, claimId, sourceId',
    resolutions: 'id, claimId',
  });
  await legacy.open();
  const subject: Subject = {
    id: 's1',
    kind: 'company',
    name: 'Acme',
    aliases: [],
    identifiers: {},
    scopeNote: 'test',
    createdAt: '2026-12-18T00:00:00.000Z',
  };
  await legacy.table('subjects').add(subject);
  legacy.close();

  const upgraded = new TraceDB('trace-migration-test');
  try {
    await upgraded.open();
    expect(await upgraded.subjects.get('s1')).toEqual(subject);
    expect(await upgraded.drillStates.count()).toBe(0);
    expect(await upgraded.attempts.count()).toBe(0);
  } finally {
    upgraded.close();
    await Dexie.delete('trace-migration-test');
  }
});

it('deletes a subject its claim and subject drill states but keeps pack states, unrelated states, and attempts', async () => {
  const subject = await addSubject('Acme');
  const claimId = await addClaim(subject.id, 'Acme funds the PAC');

  const other = await addSubject('Other');
  const otherClaimId = await addClaim(other.id, 'Other claim');

  const evidenceKey = `claim:${claimId}:evidence`;
  const sourceTierKey = `claim:${claimId}:source-tier`;
  const subjectKey = `subject:${subject.id}:single-origin`;
  const packKey = `pack:starter:${claimId}:tell`;
  const unrelatedKey = `claim:${otherClaimId}:evidence`;

  await repos.saveDrillState(state(evidenceKey));
  await repos.saveDrillState(state(sourceTierKey, 3));
  await repos.saveDrillState(state(subjectKey, 2));
  await repos.saveDrillState(state(packKey, 4));
  await repos.saveDrillState(state(unrelatedKey, 5));
  const attempt = await repos.createAttempt({
    packId: 'starter',
    packClaimId: claimId,
    verdict: 'fake',
    correct: false,
  });

  await repos.deleteSubject(subject.id);

  expect(await db.subjects.get(subject.id)).toBeUndefined();
  expect(await db.claims.get(claimId)).toBeUndefined();

  const remainingKeys = (await repos.listDrillStates()).map((s) => s.cardKey).sort();
  expect(remainingKeys).toEqual([packKey, unrelatedKey].sort());
  expect(await repos.listAttempts()).toEqual([attempt]);
});
