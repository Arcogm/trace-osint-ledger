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

it('cascades deletes from subject to claims, evidence and resolutions', async () => {
  const subject = await repos.createSubject({ kind: 'company', name: 'Acme', aliases: [], identifiers: {}, scopeNote: 'test' });
  const claim = await repos.createClaim({ subjectId: subject.id, text: 't', dimension: 'financial', volatility: 'static', confidence: 50, falsifier: 'f' });
  const source = await repos.createSource({ url: 'https://a.test', publisher: 'A', author: null, publishedAt: null, archiveUrl: null, tier: 'secondary', originKey: 'a.test', notes: null });
  await repos.createEvidence({ claimId: claim.id, sourceId: source.id, excerpt: 'e', relation: 'supports', strength: 'direct' });
  await repos.createResolution({ claimId: claim.id, kind: 'retraction', outcome: null, rationale: 'pulled', supersedesId: null });

  await repos.deleteSubject(subject.id);
  expect(await db.claims.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
  expect(await db.resolutions.count()).toBe(0);
});
