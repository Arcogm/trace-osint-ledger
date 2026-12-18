import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePack, parsePackManifest, type TellKind } from './pack';

const starterText = readFileSync('public/packs/starter.json', 'utf8');
const manifestText = readFileSync('public/packs/index.json', 'utf8');

const TELL_KINDS: readonly TellKind[] = [
  'citation-mismatch',
  'impossible-date',
  'circular-sourcing',
  'uncited-statistic',
  'fabricated-headline',
  'retracted-claim',
];

describe('starter pack', () => {
  it('parses the bundled starter pack with at least 25 claims', () => {
    const pack = parsePack(starterText);
    expect(pack.version).toBe(1);
    expect(pack.id).toBe('starter');
    expect(pack.claims.length).toBeGreaterThanOrEqual(25);
    expect(pack.claims).toHaveLength(25);
  });

  it('covers all six fake tell kinds', () => {
    const pack = parsePack(starterText);
    const fake = pack.claims.filter((claim) => claim.truth === 'fake');
    const real = pack.claims.filter((claim) => claim.truth === 'real');

    expect(fake).toHaveLength(18);
    expect(real).toHaveLength(7);
    expect(real.every((claim) => claim.tellKind === null)).toBe(true);

    for (const kind of TELL_KINDS) {
      const matching = fake.filter((claim) => claim.tellKind === kind);
      expect(matching).toHaveLength(3);
    }
  });

  it('uses only reserved .invalid or .example hosts and .invalid for every fake claim', () => {
    const pack = parsePack(starterText);

    for (const claim of pack.claims) {
      const { hostname } = new URL(claim.source.url);
      const reserved =
        hostname.endsWith('.invalid') || hostname.endsWith('.example');
      expect(reserved, `${claim.id}: ${claim.source.url}`).toBe(true);

      if (claim.truth === 'fake') {
        expect(hostname.endsWith('.invalid'), `${claim.id}: ${claim.source.url}`).toBe(true);
      }
    }
  });

  it('has unique claim ids and lists starter.json in the manifest', () => {
    const pack = parsePack(starterText);
    const ids = pack.claims.map((claim) => claim.id);
    const expectedIds = Array.from(
      { length: 25 },
      (_, index) => `starter-${String(index + 1).padStart(2, '0')}`,
    );

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expectedIds);

    const manifest = parsePackManifest(manifestText);
    expect(manifest).toContain('starter.json');
  });
});
