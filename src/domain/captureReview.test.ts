import { expect, it } from 'vitest';
import type { CaptureClaimProposal, CaptureSourceProposal } from './capture';
import {
  captureDraftErrors,
  draftFromProposal,
  draftToClaimInput,
  type CaptureClaimDraft,
  type CaptureSourceDraft,
} from './captureReview';

const proposalSource = (overrides: Partial<CaptureSourceProposal> = {}): CaptureSourceProposal => ({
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

const proposal = (
  overrides: Partial<CaptureClaimProposal> = {},
): CaptureClaimProposal => ({
  id: 'claim-1',
  text: 'Acme paid a foreign subsidiary.',
  dimension: 'financial',
  volatility: 'slow',
  falsifier: 'A filing showing no payment.',
  suggestedConfidence: 70,
  sources: [proposalSource()],
  ...overrides,
});

const draftSource = (overrides: Partial<CaptureSourceDraft> = {}): CaptureSourceDraft => ({
  url: 'https://sec.example/filing-2026',
  publisher: 'Securities Filing Office',
  publishedAt: '2026-01-15',
  archiveUrl: 'https://archive.example/filing-2026',
  excerpt: 'The filing records a payment of 2 million.',
  originKey: 'acme-filing-2026',
  relation: 'supports',
  strength: 'direct',
  tier: 'primary',
  ...overrides,
});

const draft = (overrides: Partial<CaptureClaimDraft> = {}): CaptureClaimDraft => ({
  text: 'Acme paid a foreign subsidiary.',
  dimension: 'financial',
  volatility: 'slow',
  falsifier: 'A filing showing no payment.',
  confidence: '70',
  sources: [draftSource()],
  ...overrides,
});

it('builds a draft from a proposal but leaves confidence and every tier empty', () => {
  const source = proposal({ sources: [proposalSource(), proposalSource({ suggestedTier: null })] });
  const built = draftFromProposal(source);
  expect(built).toEqual({
    text: 'Acme paid a foreign subsidiary.',
    dimension: 'financial',
    volatility: 'slow',
    falsifier: 'A filing showing no payment.',
    confidence: '',
    sources: [
      {
        url: 'https://sec.example/filing-2026',
        publisher: 'Securities Filing Office',
        publishedAt: '2026-01-15',
        archiveUrl: 'https://archive.example/filing-2026',
        excerpt: 'The filing records a payment of 2 million.',
        originKey: 'acme-filing-2026',
        relation: 'supports',
        strength: 'direct',
        tier: '',
      },
      {
        url: 'https://sec.example/filing-2026',
        publisher: 'Securities Filing Office',
        publishedAt: '2026-01-15',
        archiveUrl: 'https://archive.example/filing-2026',
        excerpt: 'The filing records a payment of 2 million.',
        originKey: 'acme-filing-2026',
        relation: 'supports',
        strength: 'direct',
        tier: '',
      },
    ],
  });
  expect(built.confidence).toBe('');
  expect(built.sources.every((entry) => entry.tier === '')).toBe(true);
});

it('does not copy suggestedConfidence or suggestedTier into the draft', () => {
  const built = draftFromProposal(
    proposal({
      suggestedConfidence: 95,
      sources: [proposalSource({ suggestedTier: 'secondary' })],
    }),
  );
  expect(built.confidence).toBe('');
  expect(built.sources[0].tier).toBe('');
  expect(captureDraftErrors(built)).toEqual([
    'confidence must be an integer 0-100',
    'evidence 1: choose a tier.',
  ]);
});

it('returns a complete ClaimWithEvidenceInput once confidence and all tiers are set', () => {
  const complete = draft({
    sources: [
      draftSource(),
      draftSource({
        url: 'https://gazette.example/acme-payment',
        publisher: 'Example Gazette',
        publishedAt: null,
        archiveUrl: null,
        excerpt: 'Two people confirmed the payment.',
        originKey: 'acme-payment-story',
        relation: 'contradicts',
        strength: 'corroborating',
        tier: 'secondary',
      }),
    ],
  });
  expect(captureDraftErrors(complete)).toEqual([]);
  expect(draftToClaimInput('subject-1', complete)).toEqual({
    subjectId: 'subject-1',
    text: 'Acme paid a foreign subsidiary.',
    dimension: 'financial',
    volatility: 'slow',
    confidence: 70,
    falsifier: 'A filing showing no payment.',
    evidence: [
      {
        url: 'https://sec.example/filing-2026',
        publisher: 'Securities Filing Office',
        publishedAt: '2026-01-15',
        archiveUrl: 'https://archive.example/filing-2026',
        tier: 'primary',
        originKey: 'acme-filing-2026',
        excerpt: 'The filing records a payment of 2 million.',
        relation: 'supports',
        strength: 'direct',
      },
      {
        url: 'https://gazette.example/acme-payment',
        publisher: 'Example Gazette',
        publishedAt: null,
        archiveUrl: null,
        tier: 'secondary',
        originKey: 'acme-payment-story',
        excerpt: 'Two people confirmed the payment.',
        relation: 'contradicts',
        strength: 'corroborating',
      },
    ],
  });
});

it('returns null when confidence or any source tier is missing and reports the pinned errors', () => {
  const missingConfidence = draft({ confidence: '' });
  expect(captureDraftErrors(missingConfidence)).toEqual(['confidence must be an integer 0-100']);
  expect(draftToClaimInput('subject-1', missingConfidence)).toBeNull();

  const twoSourcesOneTier = draft({
    sources: [
      draftSource(),
      draftSource({ url: 'https://gazette.example/acme-payment', tier: '' }),
    ],
  });
  expect(captureDraftErrors(twoSourcesOneTier)).toEqual(['evidence 2: choose a tier.']);
  expect(draftToClaimInput('subject-1', twoSourcesOneTier)).toBeNull();

  const everythingWrong: CaptureClaimDraft = {
    text: '   ',
    dimension: 'financial',
    volatility: 'slow',
    falsifier: '',
    confidence: 'abc',
    sources: [
      {
        url: 'ftp://bad.example/x',
        publisher: '   ',
        publishedAt: '2026/01/15',
        archiveUrl: 'not a url',
        excerpt: '',
        originKey: ' ',
        relation: 'supports',
        strength: 'direct',
        tier: '',
      },
    ],
  };
  expect(captureDraftErrors(everythingWrong)).toEqual([
    'claim text is required',
    'falsifier is required',
    'confidence must be an integer 0-100',
    'evidence 1: choose a tier.',
    'evidence 1: enter an http(s) URL.',
    'evidence 1: publisher is required.',
    'evidence 1: excerpt is required.',
    'evidence 1: origin key is required.',
    'evidence 1: published date must be YYYY-MM-DD.',
    'evidence 1: archive URL must be an http(s) URL.',
  ]);
  expect(draftToClaimInput('subject-1', everythingWrong)).toBeNull();
});

it('rejects non-integer, negative, and over-100 confidence values', () => {
  for (const confidence of ['', '  ', '50.5', '-1', '101', '1000', '1e2', 'abc', '50%', '+50']) {
    expect(captureDraftErrors(draft({ confidence }))).toEqual([
      'confidence must be an integer 0-100',
    ]);
    expect(draftToClaimInput('subject-1', draft({ confidence }))).toBeNull();
  }
  expect(captureDraftErrors(draft({ confidence: '0' }))).toEqual([]);
  expect(captureDraftErrors(draft({ confidence: '100' }))).toEqual([]);
  expect(captureDraftErrors(draft({ confidence: ' 50 ' }))).toEqual([]);
  expect(draftToClaimInput('subject-1', draft({ confidence: '0' }))?.confidence).toBe(0);
  expect(draftToClaimInput('subject-1', draft({ confidence: '100' }))?.confidence).toBe(100);
});

it('requires non-blank claim text, falsifier, publisher, excerpt, and origin key', () => {
  for (const text of ['', '   ']) {
    expect(captureDraftErrors(draft({ text }))).toEqual(['claim text is required']);
  }
  for (const falsifier of ['', '   ']) {
    expect(captureDraftErrors(draft({ falsifier }))).toEqual(['falsifier is required']);
  }
  for (const publisher of ['', '   ']) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ publisher })] }))).toEqual([
      'evidence 1: publisher is required.',
    ]);
  }
  for (const excerpt of ['', '   ']) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ excerpt })] }))).toEqual([
      'evidence 1: excerpt is required.',
    ]);
  }
  for (const originKey of ['', '   ']) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ originKey })] }))).toEqual([
      'evidence 1: origin key is required.',
    ]);
  }
  expect(captureDraftErrors(draft({ text: '  Acme paid.  ', falsifier: '  No payment.  ' }))).toEqual(
    [],
  );
});

it('requires http(s) URLs, valid non-null archive URLs, and YYYY-MM-DD published dates', () => {
  for (const url of ['', '   ', 'ftp://sec.example/x', 'mailto:press@sec.example', 'not a url']) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ url })] }))).toEqual([
      'evidence 1: enter an http(s) URL.',
    ]);
  }
  expect(
    captureDraftErrors(draft({ sources: [draftSource({ url: 'http://sec.example/x' })] })),
  ).toEqual([]);
  expect(
    captureDraftErrors(draft({ sources: [draftSource({ url: ' https://sec.example/x ' })] })),
  ).toEqual([]);

  for (const archiveUrl of ['', '   ', 'ftp://archive.example/x', 'not a url']) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ archiveUrl })] }))).toEqual([
      'evidence 1: archive URL must be an http(s) URL.',
    ]);
  }
  expect(captureDraftErrors(draft({ sources: [draftSource({ archiveUrl: null })] }))).toEqual([]);
  expect(
    captureDraftErrors(
      draft({ sources: [draftSource({ archiveUrl: 'http://archive.example/x' })] }),
    ),
  ).toEqual([]);

  for (const publishedAt of [
    '2026/01/15',
    '2026-1-5',
    '15-01-2026',
    '2026-01-15T00:00:00Z',
    'not a date',
  ]) {
    expect(captureDraftErrors(draft({ sources: [draftSource({ publishedAt })] }))).toEqual([
      'evidence 1: published date must be YYYY-MM-DD.',
    ]);
  }
  expect(captureDraftErrors(draft({ sources: [draftSource({ publishedAt: null })] }))).toEqual([]);
  expect(captureDraftErrors(draft({ sources: [draftSource({ publishedAt: '' })] }))).toEqual([]);
  expect(
    captureDraftErrors(draft({ sources: [draftSource({ publishedAt: ' 2026-01-15 ' })] })),
  ).toEqual([]);
});

it('requires at least one source and emits only the no-sources error for an empty list', () => {
  const empty = draft({ sources: [] });
  expect(captureDraftErrors(empty)).toEqual(['at least one evidence source is required']);
  expect(draftToClaimInput('subject-1', empty)).toBeNull();
});

it('trims text fields and converts the confidence string to a number', () => {
  const padded = draft({
    text: '  Acme paid a subsidiary.  ',
    falsifier: '  A filing showing no payment.  ',
    confidence: ' 42 ',
    sources: [
      draftSource({
        url: '  https://sec.example/filing-2026  ',
        publisher: '  Securities Filing Office  ',
        publishedAt: ' 2026-01-15 ',
        archiveUrl: '  https://archive.example/filing-2026  ',
        excerpt: '  The filing records a payment.  ',
        originKey: '  acme-filing-2026  ',
        tier: 'secondary',
      }),
    ],
  });
  expect(captureDraftErrors(padded)).toEqual([]);
  expect(draftToClaimInput('subject-1', padded)).toEqual({
    subjectId: 'subject-1',
    text: 'Acme paid a subsidiary.',
    dimension: 'financial',
    volatility: 'slow',
    confidence: 42,
    falsifier: 'A filing showing no payment.',
    evidence: [
      {
        url: 'https://sec.example/filing-2026',
        publisher: 'Securities Filing Office',
        publishedAt: '2026-01-15',
        archiveUrl: 'https://archive.example/filing-2026',
        tier: 'secondary',
        originKey: 'acme-filing-2026',
        excerpt: 'The filing records a payment.',
        relation: 'supports',
        strength: 'direct',
      },
    ],
  });

  const noDate = draft({
    sources: [draftSource({ publishedAt: '', archiveUrl: 'https://archive.example/filing-2026' })],
  });
  expect(draftToClaimInput('subject-1', noDate)?.evidence[0].publishedAt).toBeNull();
});
