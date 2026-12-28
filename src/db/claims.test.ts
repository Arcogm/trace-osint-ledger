import { beforeEach, expect, it, vi } from 'vitest';
import { db } from './db';
import * as repos from './repos';
import type { ClaimWithEvidenceInput, Subject } from '../domain/types';

beforeEach(async () => { await db.delete(); await db.open(); });

async function addSubject(): Promise<Subject> {
  return repos.createSubject({
    kind: 'company',
    name: 'Acme',
    aliases: [],
    identifiers: {},
    scopeNote: 'test',
  });
}

function validInput(subjectId: string): ClaimWithEvidenceInput {
  return {
    subjectId,
    text: 'Acme funds the XYZ PAC',
    dimension: 'political',
    volatility: 'slow',
    confidence: 75,
    falsifier: 'A filing showing otherwise',
    evidence: [
      {
        url: 'https://fec.gov/x',
        publisher: 'FEC',
        publishedAt: '2024-03-01',
        archiveUrl: null,
        tier: 'primary',
        originKey: 'fec.gov',
        excerpt: 'XYZ PAC received $250,000',
        relation: 'supports',
        strength: 'direct',
      },
    ],
  };
}

it('creates a claim, its sources, and its evidence links in one transaction and loadDossier wires them back', async () => {
  const subject = await addSubject();
  const input: ClaimWithEvidenceInput = {
    subjectId: subject.id,
    text: '  Acme funds the XYZ PAC  ',
    dimension: 'political',
    volatility: 'slow',
    confidence: 75,
    falsifier: '  A filing showing otherwise  ',
    evidence: [
      {
        url: '  https://fec.gov/x  ',
        publisher: '  FEC  ',
        publishedAt: '2024-03-01',
        archiveUrl: '  https://web.archive.org/x  ',
        tier: 'primary',
        originKey: '  fec.gov  ',
        excerpt: '  XYZ PAC received $250,000  ',
        relation: 'supports',
        strength: 'direct',
      },
      {
        url: 'https://example.invalid/second',
        publisher: 'Example News',
        publishedAt: null,
        archiveUrl: null,
        tier: 'secondary',
        originKey: 'example.invalid',
        excerpt: 'Second excerpt',
        relation: 'contradicts',
        strength: 'corroborating',
      },
    ],
  };

  const claim = await repos.createClaimWithEvidence(input);

  expect(claim.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect(new Date(claim.createdAt).toISOString()).toBe(claim.createdAt);
  expect(claim.subjectId).toBe(subject.id);
  expect(claim.text).toBe('Acme funds the XYZ PAC');
  expect(claim.falsifier).toBe('A filing showing otherwise');
  expect(claim.dimension).toBe('political');
  expect(claim.volatility).toBe('slow');
  expect(claim.confidence).toBe(75);

  const dossier = await repos.loadDossier(subject.id);
  expect(dossier.claims).toEqual([claim]);
  expect(dossier.sources).toHaveLength(2);
  expect(dossier.evidence).toHaveLength(2);
  expect(dossier.resolutions).toEqual([]);

  const sourcesById = new Map(dossier.sources.map((source) => [source.id, source]));
  const fecEvidence = dossier.evidence.find((e) => e.excerpt === 'XYZ PAC received $250,000');
  expect(fecEvidence).toBeDefined();
  expect(fecEvidence?.claimId).toBe(claim.id);
  expect(fecEvidence?.relation).toBe('supports');
  expect(fecEvidence?.strength).toBe('direct');

  const fecSource = sourcesById.get(fecEvidence!.sourceId);
  expect(fecSource).toMatchObject({
    url: 'https://fec.gov/x',
    publisher: 'FEC',
    author: null,
    publishedAt: '2024-03-01',
    archiveUrl: 'https://web.archive.org/x',
    tier: 'primary',
    originKey: 'fec.gov',
    notes: null,
  });
  expect(new Date(fecSource!.retrievedAt).toISOString()).toBe(fecSource!.retrievedAt);

  const secondEvidence = dossier.evidence.find((e) => e.excerpt === 'Second excerpt');
  const secondSource = sourcesById.get(secondEvidence!.sourceId);
  expect(secondEvidence).toMatchObject({ claimId: claim.id, relation: 'contradicts', strength: 'corroborating' });
  expect(secondSource).toMatchObject({
    url: 'https://example.invalid/second',
    publisher: 'Example News',
    author: null,
    publishedAt: null,
    archiveUrl: null,
    tier: 'secondary',
    originKey: 'example.invalid',
    notes: null,
  });
});

it('rejects missing evidence, blank text, blank falsifier, blank publisher/origin/excerpt, non-http URLs, bad dates, and invalid confidence without writing any rows', async () => {
  const subject = await addSubject();
  const base = validInput(subject.id);
  const baseEvidence = base.evidence[0];

  await expect(
    repos.createClaimWithEvidence({ ...base, text: '   ' }),
  ).rejects.toThrow(new Error('claim text is required'));
  await expect(
    repos.createClaimWithEvidence({ ...base, falsifier: '   ' }),
  ).rejects.toThrow(new Error('falsifier is required'));
  await expect(
    repos.createClaimWithEvidence({ ...base, confidence: 101 }),
  ).rejects.toThrow(new Error('confidence must be an integer 0-100'));
  await expect(
    repos.createClaimWithEvidence({ ...base, confidence: -1 }),
  ).rejects.toThrow(new Error('confidence must be an integer 0-100'));
  await expect(
    repos.createClaimWithEvidence({ ...base, confidence: 50.5 }),
  ).rejects.toThrow(new Error('confidence must be an integer 0-100'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [] }),
  ).rejects.toThrow(new Error('claim requires at least one evidence link'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, url: 'ftp://fec.gov/x' }] }),
  ).rejects.toThrow(new Error('evidence URL must be an http(s) URL'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, url: 'not a url' }] }),
  ).rejects.toThrow(new Error('evidence URL must be an http(s) URL'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, publisher: '   ' }] }),
  ).rejects.toThrow(new Error('evidence publisher is required'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, originKey: '   ' }] }),
  ).rejects.toThrow(new Error('evidence origin key is required'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, excerpt: '   ' }] }),
  ).rejects.toThrow(new Error('excerpt is required'));
  await expect(
    repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, publishedAt: '2024/03/01' }] }),
  ).rejects.toThrow(new Error('published date must be YYYY-MM-DD'));

  expect(await db.claims.count()).toBe(0);
  expect(await db.sources.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
});

it('rejects a non-http(s) archive URL without writing any rows', async () => {
  const subject = await addSubject();
  const base = validInput(subject.id);
  const baseEvidence = base.evidence[0];

  for (const archiveUrl of ['not a url', 'ftp://archive.example/x', 'javascript:alert(1)']) {
    await expect(
      repos.createClaimWithEvidence({ ...base, evidence: [{ ...baseEvidence, archiveUrl }] }),
    ).rejects.toThrow(new Error('archive URL must be an http(s) URL'));
  }

  expect(await db.claims.count()).toBe(0);
  expect(await db.sources.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
});

it('treats a whitespace-only archive URL as absent', async () => {
  const subject = await addSubject();
  const base = validInput(subject.id);

  await repos.createClaimWithEvidence({
    ...base,
    evidence: [{ ...base.evidence[0], archiveUrl: '   ' }],
  });

  const dossier = await repos.loadDossier(subject.id);
  expect(dossier.sources).toHaveLength(1);
  expect(dossier.sources[0].archiveUrl).toBeNull();
});

it('rolls back the claim and any earlier source rows when an inner write fails', async () => {
  const subject = await addSubject();
  const input = validInput(subject.id);
  input.evidence.push({
    url: 'https://example.invalid/second',
    publisher: 'Example News',
    publishedAt: null,
    archiveUrl: null,
    tier: 'secondary',
    originKey: 'example.invalid',
    excerpt: 'Second excerpt',
    relation: 'supports',
    strength: 'corroborating',
  });

  const spy = vi.spyOn(db.evidence, 'add').mockRejectedValueOnce(new Error('boom'));
  try {
    await expect(repos.createClaimWithEvidence(input)).rejects.toThrow(new Error('boom'));
  } finally {
    spy.mockRestore();
  }

  expect(await db.claims.count()).toBe(0);
  expect(await db.sources.count()).toBe(0);
  expect(await db.evidence.count()).toBe(0);
});
