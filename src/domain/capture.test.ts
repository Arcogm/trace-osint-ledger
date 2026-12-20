import { expect, it } from 'vitest';
import { parseCaptureFile } from './capture';

const baseSource = (overrides: Record<string, unknown> = {}) => ({
  url: 'https://sec.example/filing-2026',
  publisher: 'Securities Filing Office',
  publishedAt: '2026-01-15',
  archiveUrl: 'https://archive.example/filing-2026',
  excerpt: 'The filing records a payment of 2 million.',
  originKey: 'acme-filing-2026',
  relation: 'supports',
  strength: 'direct',
  suggestedTier: 'primary',
  ...overrides,
});

const baseClaim = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  text: 'Acme paid a foreign subsidiary.',
  dimension: 'financial',
  volatility: 'slow',
  falsifier: 'A filing showing no payment.',
  suggestedConfidence: 70,
  sources: [baseSource()],
  ...overrides,
});

const baseCapture = (overrides: Record<string, unknown> = {}) => ({
  version: 1,
  id: 'capture-001',
  title: 'Acme candidate capture',
  subjectHint: 'Acme Corp',
  claims: [baseClaim('c1')],
  ...overrides,
});

const validCapture = baseCapture({
  claims: [
    baseClaim('claim-1', {
      suggestedConfidence: 65,
      sources: [
        baseSource(),
        baseSource({
          url: 'https://gazette.example/acme-payment',
          publisher: 'Example Gazette',
          publishedAt: null,
          archiveUrl: null,
          excerpt: 'Two people familiar with the matter confirmed the payment.',
          originKey: 'acme-payment-story',
          relation: 'contradicts',
          strength: 'corroborating',
          suggestedTier: null,
        }),
      ],
    }),
    baseClaim('claim-2', {
      text: 'Acme lobbied on the bill.',
      dimension: 'political',
      volatility: 'fast',
      suggestedConfidence: null,
      sources: [
        baseSource({
          url: 'https://lobby.example/registry-entry',
          publisher: 'Lobby Registry',
          publishedAt: '2025-11-02',
          archiveUrl: 'https://archive.example/lobby-entry',
          excerpt: 'Acme appears as a registered client.',
          originKey: 'acme-lobbying-2025',
          relation: 'supports',
          strength: 'circumstantial',
          suggestedTier: 'social',
        }),
      ],
    }),
  ],
});

const captureWithClaim = (claimOverrides: Record<string, unknown>) =>
  JSON.stringify(
    baseCapture({
      claims: [baseClaim('c1', claimOverrides)],
    }),
  );

const captureWithSource = (sourceOverrides: Record<string, unknown>) =>
  JSON.stringify(
    baseCapture({
      claims: [baseClaim('c1', { sources: [baseSource(sourceOverrides)] })],
    }),
  );

it('parses a valid capture file with multiple claims, sources, nulls, and suggestions', () => {
  expect(parseCaptureFile(JSON.stringify(validCapture))).toEqual(validCapture);
});

it('throws "unsupported capture version" for a version of 2', () => {
  expect(() => parseCaptureFile(JSON.stringify(baseCapture({ version: 2 })))).toThrow(
    'unsupported capture version',
  );
});

it('throws "malformed capture file" for invalid JSON, non-object roots, or missing/empty claims', () => {
  expect(() => parseCaptureFile('not json')).toThrow('malformed capture file');
  expect(() => parseCaptureFile('[]')).toThrow('malformed capture file');
  expect(() => parseCaptureFile('"text"')).toThrow('malformed capture file');
  expect(() => parseCaptureFile('42')).toThrow('malformed capture file');
  expect(() => parseCaptureFile('null')).toThrow('malformed capture file');

  const missingClaims = baseCapture();
  delete (missingClaims as Record<string, unknown>).claims;
  expect(() => parseCaptureFile(JSON.stringify(missingClaims))).toThrow('malformed capture file');
  expect(() => parseCaptureFile(JSON.stringify(baseCapture({ claims: [] })))).toThrow(
    'malformed capture file',
  );
});

it('throws "malformed capture file" for blank id, title, claim id, text, falsifier, publisher, excerpt, or origin key', () => {
  for (const value of ['', '   ', null, 7]) {
    expect(() => parseCaptureFile(JSON.stringify(baseCapture({ id: value })))).toThrow(
      'malformed capture file',
    );
    expect(() => parseCaptureFile(JSON.stringify(baseCapture({ title: value })))).toThrow(
      'malformed capture file',
    );
  }
  const missingId = baseCapture();
  delete (missingId as Record<string, unknown>).id;
  expect(() => parseCaptureFile(JSON.stringify(missingId))).toThrow('malformed capture file');
  const missingTitle = baseCapture();
  delete (missingTitle as Record<string, unknown>).title;
  expect(() => parseCaptureFile(JSON.stringify(missingTitle))).toThrow('malformed capture file');

  for (const field of ['id', 'text', 'falsifier']) {
    for (const value of ['', '   ', null]) {
      expect(() => parseCaptureFile(captureWithClaim({ [field]: value }))).toThrow(
        'malformed capture file',
      );
    }
  }
  for (const field of ['publisher', 'excerpt', 'originKey']) {
    for (const value of ['', '   ', null]) {
      expect(() => parseCaptureFile(captureWithSource({ [field]: value }))).toThrow(
        'malformed capture file',
      );
    }
  }
});

it('throws "malformed capture file" for invalid dimension, volatility, relation, or strength', () => {
  expect(() => parseCaptureFile(captureWithClaim({ dimension: 'economic' }))).toThrow(
    'malformed capture file',
  );
  expect(() => parseCaptureFile(captureWithClaim({ volatility: 'medium' }))).toThrow(
    'malformed capture file',
  );
  expect(() => parseCaptureFile(captureWithSource({ relation: 'neutral' }))).toThrow(
    'malformed capture file',
  );
  expect(() => parseCaptureFile(captureWithSource({ strength: 'weak' }))).toThrow(
    'malformed capture file',
  );
});

it('throws "malformed capture file" for non-http(s) URLs, non-null bad archive URLs, or bad published dates', () => {
  for (const value of [
    'ftp://sec.example/filing',
    'mailto:press@sec.example',
    'file:///tmp/filing',
    'javascript:alert(1)',
    'not a url',
    '',
    null,
  ]) {
    expect(() => parseCaptureFile(captureWithSource({ url: value }))).toThrow(
      'malformed capture file',
    );
  }
  for (const value of ['ftp://archive.example/x', 'not a url', 'javascript:alert(1)', '', 5]) {
    expect(() => parseCaptureFile(captureWithSource({ archiveUrl: value }))).toThrow(
      'malformed capture file',
    );
  }
  for (const value of [
    '2026/01/15',
    '2026-1-5',
    '15-01-2026',
    '2026-01-15T00:00:00Z',
    '',
    'not a date',
    20260115,
  ]) {
    expect(() => parseCaptureFile(captureWithSource({ publishedAt: value }))).toThrow(
      'malformed capture file',
    );
  }

  const httpCapture = baseCapture({
    claims: [
      baseClaim('c1', {
        sources: [
          baseSource({
            url: 'http://sec.example/filing',
            archiveUrl: 'http://archive.example/filing',
          }),
        ],
      }),
    ],
  });
  expect(parseCaptureFile(JSON.stringify(httpCapture))).toEqual(httpCapture);
});

it('throws "malformed capture file" for invalid suggestedConfidence or suggestedTier', () => {
  for (const confidence of [0, 100, null]) {
    const capture = baseCapture({
      claims: [baseClaim('c1', { suggestedConfidence: confidence })],
    });
    expect(parseCaptureFile(JSON.stringify(capture))).toEqual(capture);
  }
  for (const confidence of [-1, 101, 50.5, '50', true, undefined]) {
    expect(() => parseCaptureFile(captureWithClaim({ suggestedConfidence: confidence }))).toThrow(
      'malformed capture file',
    );
  }

  for (const tier of ['primary', 'secondary', 'press_release', 'social', 'self_published', null]) {
    const capture = baseCapture({
      claims: [baseClaim('c1', { sources: [baseSource({ suggestedTier: tier })] })],
    });
    expect(parseCaptureFile(JSON.stringify(capture))).toEqual(capture);
  }
  for (const tier of ['blog', '', 'PRIMARY', 1, undefined]) {
    expect(() => parseCaptureFile(captureWithSource({ suggestedTier: tier }))).toThrow(
      'malformed capture file',
    );
  }
});

it('throws "malformed capture file" for duplicate claim ids or empty sources', () => {
  expect(() =>
    parseCaptureFile(
      JSON.stringify(
        baseCapture({
          claims: [baseClaim('c1'), baseClaim('c1')],
        }),
      ),
    ),
  ).toThrow('malformed capture file');

  expect(() => parseCaptureFile(captureWithClaim({ sources: [] }))).toThrow(
    'malformed capture file',
  );
});

it('rejects an empty-string subjectHint but accepts null or non-blank text', () => {
  for (const value of ['', '   ', 42]) {
    expect(() => parseCaptureFile(JSON.stringify(baseCapture({ subjectHint: value })))).toThrow(
      'malformed capture file',
    );
  }
  const missing = baseCapture();
  delete (missing as Record<string, unknown>).subjectHint;
  expect(() => parseCaptureFile(JSON.stringify(missing))).toThrow('malformed capture file');

  const nullHint = baseCapture({ subjectHint: null });
  expect(parseCaptureFile(JSON.stringify(nullHint))).toEqual(nullHint);
  const textHint = baseCapture({ subjectHint: 'Acme Corporation' });
  expect(parseCaptureFile(JSON.stringify(textHint))).toEqual(textHint);
});
