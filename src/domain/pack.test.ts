import { expect, it } from 'vitest';
import type { Attempt, Verdict } from './types';
import { packDrillCards, parsePack, parsePackManifest, summarizeAttempts, type Pack } from './pack';

const baseSource = (overrides: Record<string, unknown> = {}) => ({
  publisher: 'Example Gazette',
  url: 'https://gazette.example/story',
  publishedAt: '2026-01-15',
  excerpt: 'The filing lists the payment in full.',
  ...overrides,
});

const realClaim = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  text: `Real claim ${id}.`,
  source: baseSource(),
  truth: 'real' as Verdict,
  tellKind: null,
  tell: 'A primary filing matches the excerpt exactly.',
  ...overrides,
});

const fakeClaim = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  text: `Fake claim ${id}.`,
  source: baseSource({
    publisher: 'Synthetic Wire',
    url: 'https://wire.invalid/story',
    excerpt: 'The page does not contain this statement.',
  }),
  truth: 'fake' as Verdict,
  tellKind: 'citation-mismatch',
  tell: 'The excerpt does not appear in the cited page.',
  ...overrides,
});

const basePack = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  id: 'test-pack',
  title: 'Test Pack',
  subject: {
    name: 'Synthetic Subject',
    kind: 'organization',
    scopeNote: 'Fictional entity for calibration practice.',
  },
  claims: [realClaim('c1'), fakeClaim('c2')],
  ...overrides,
});

const attempt = (
  id: string,
  packId: string,
  packClaimId: string,
  correct: boolean,
  at: string,
  verdict: Verdict = correct ? 'real' : 'fake',
): Attempt => ({ id, packId, packClaimId, verdict, correct, at });

it('parses a valid pack with real and fake claims', () => {
  const json = JSON.stringify(basePack());

  expect(parsePack(json)).toEqual(basePack());
});

it('throws "unsupported pack version" for a version of 2', () => {
  expect(() => parsePack(JSON.stringify(basePack({ version: 2 })))).toThrow(
    'unsupported pack version',
  );
});

it('throws "malformed pack" for invalid JSON, a missing claims array, or a bad truth value', () => {
  expect(() => parsePack('not json')).toThrow('malformed pack');

  const missingClaims = basePack();
  delete (missingClaims as Record<string, unknown>).claims;
  expect(() => parsePack(JSON.stringify(missingClaims))).toThrow('malformed pack');

  expect(() =>
    parsePack(JSON.stringify(basePack({ claims: [realClaim('c1', { truth: 'maybe' })] }))),
  ).toThrow('malformed pack');

  expect(() => parsePack(JSON.stringify(basePack({ claims: [] })))).toThrow('malformed pack');
  expect(() => parsePack('[]')).toThrow('malformed pack');
});

it('throws "malformed pack" for a fake claim without a valid tellKind or a real claim with one', () => {
  expect(() =>
    parsePack(
      JSON.stringify(basePack({ claims: [fakeClaim('c1', { tellKind: null })] })),
    ),
  ).toThrow('malformed pack');

  expect(() =>
    parsePack(
      JSON.stringify(basePack({ claims: [fakeClaim('c1', { tellKind: 'bogus-tell' })] })),
    ),
  ).toThrow('malformed pack');

  expect(() =>
    parsePack(
      JSON.stringify(basePack({ claims: [realClaim('c1', { tellKind: 'impossible-date' })] })),
    ),
  ).toThrow('malformed pack');
});

it('throws "malformed pack" for duplicate claim ids', () => {
  expect(() =>
    parsePack(JSON.stringify(basePack({ claims: [realClaim('c1'), fakeClaim('c1')] }))),
  ).toThrow('malformed pack');
});

it('parses a manifest of json filenames and throws "malformed pack manifest" for non-json or path entries', () => {
  expect(parsePackManifest('["starter.json","extra.json"]')).toEqual([
    'starter.json',
    'extra.json',
  ]);

  for (const bad of [
    'not json',
    '{"files":["starter.json"]}',
    '["starter.txt"]',
    '["sub/starter.json"]',
    '["../starter.json"]',
    '["sub\\\\starter.json"]',
    '[""]',
    '[42]',
  ]) {
    expect(() => parsePackManifest(bad)).toThrow('malformed pack manifest');
  }
});

it('summarizes attempts with zero-safe accuracy, rounded to 4 decimals', () => {
  expect(summarizeAttempts([])).toEqual({ total: 0, correct: 0, accuracy: 0 });

  const attempts = [
    attempt('a1', 'p1', 'c1', true, '2026-12-01T00:00:00Z'),
    attempt('a2', 'p1', 'c2', true, '2026-12-02T00:00:00Z', 'fake'),
    attempt('a3', 'p1', 'c3', false, '2026-12-03T00:00:00Z', 'fake'),
  ];
  expect(summarizeAttempts(attempts)).toEqual({ total: 3, correct: 2, accuracy: 0.6667 });
});

it('creates one stable-key pack drill card per wrongly answered pack claim', () => {
  const claims = [
    fakeClaim('c1', { text: 'Synthetic Wire reported the payment.' }),
    realClaim('c2', { text: 'The filing confirms the payment.' }),
  ];
  const pack: Pack = JSON.parse(JSON.stringify(basePack({ id: 'pack-a', claims }))) as Pack;
  const attempts = [
    attempt('a1', 'pack-a', 'c1', false, '2026-12-01T00:00:00Z', 'real'),
    attempt('a2', 'pack-a', 'c1', false, '2026-12-02T00:00:00Z', 'real'),
    attempt('a3', 'pack-a', 'c2', true, '2026-12-03T00:00:00Z'),
    attempt('a4', 'unknown-pack', 'c1', false, '2026-12-04T00:00:00Z', 'real'),
    attempt('a5', 'pack-a', 'unknown-claim', false, '2026-12-05T00:00:00Z', 'real'),
  ];

  const cards = packDrillCards([pack], attempts);

  expect(cards).toEqual([
    {
      key: 'pack:pack-a:c1:tell',
      kind: 'pack-tell',
      prompt:
        'What is the tell in this red-team claim?\n\nClaim: Synthetic Wire reported the payment.\nSource: Synthetic Wire — https://wire.invalid/story',
      answer: 'Truth: fake\nTell: The excerpt does not appear in the cited page.',
    },
  ]);
});
