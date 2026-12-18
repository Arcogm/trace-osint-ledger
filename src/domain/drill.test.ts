import { expect, it } from 'vitest';
import type {
  Claim,
  Dossier,
  DrillState,
  EvidenceLink,
  Resolution,
  Source,
  Subject,
} from './types';
import {
  BOX_INTERVAL_DAYS,
  dueCards,
  generateDrillCards,
  nextDrillState,
  type DrillCard,
} from './drill';

const now = new Date('2026-12-18T00:00:00Z');
const day = (n: number): string => new Date(now.getTime() + n * 86_400_000).toISOString();

const subject = (overrides: Partial<Subject> = {}): Subject => ({
  id: 'sub1',
  kind: 'organization',
  name: 'Synthetic Org',
  aliases: [],
  identifiers: {},
  scopeNote: 'public-interest test subject',
  createdAt: '2026-11-01T00:00:00Z',
  ...overrides,
});

const claim = (overrides: Partial<Claim> = {}): Claim => ({
  id: 'c1',
  subjectId: 'sub1',
  text: 'Claim one.',
  dimension: 'financial',
  volatility: 'slow',
  confidence: 60,
  falsifier: 'A record showing otherwise',
  createdAt: '2026-11-01T00:00:00Z',
  ...overrides,
});

const source = (id: string, overrides: Partial<Source> = {}): Source => ({
  id,
  url: `https://example.test/${id}`,
  publisher: `Publisher ${id}`,
  author: null,
  publishedAt: '2026-12-01T00:00:00Z',
  retrievedAt: '2026-12-18T00:00:00Z',
  archiveUrl: null,
  tier: 'primary',
  originKey: `${id}.test`,
  notes: null,
  ...overrides,
});

const link = (id: string, sourceId: string, overrides: Partial<EvidenceLink> = {}): EvidenceLink => ({
  id,
  claimId: 'c1',
  sourceId,
  excerpt: `Excerpt ${id}`,
  relation: 'supports',
  strength: 'direct',
  ...overrides,
});

const res = (id: string, overrides: Partial<Resolution> = {}): Resolution => ({
  id,
  claimId: 'c1',
  kind: 'outcome',
  outcome: true,
  rationale: 'Confirmed by public record',
  decidedAt: '2026-12-17T00:00:00Z',
  supersedesId: null,
  ...overrides,
});

it('generates an evidence card for every claim listing linked sources with tier and excerpt', () => {
  const dossier: Dossier = {
    subject: subject(),
    claims: [claim({ id: 'c1', text: 'Claim one.' }), claim({ id: 'c2', text: 'Claim two.' })],
    evidence: [
      link('e1', 's1', { claimId: 'c1', excerpt: 'First excerpt' }),
      link('eMissing', 'ghost', { claimId: 'c1', excerpt: 'Missing source excerpt' }),
      link('e2', 's2', { claimId: 'c1', excerpt: 'Second excerpt' }),
      link('e3', 's1', { claimId: 'c2', excerpt: 'Third excerpt' }),
    ],
    sources: [
      source('s1', { tier: 'secondary', publisher: 'Org Record' }),
      source('s2', { tier: 'social', publisher: 'Forum Post' }),
    ],
    resolutions: [],
  };

  const cards = generateDrillCards(dossier, now);

  expect(cards[0]).toEqual({
    key: 'claim:c1:evidence',
    kind: 'claim-evidence',
    prompt: 'What is the strongest evidence for this claim?\n\nClaim: Claim one.',
    answer: '- secondary — Org Record: "First excerpt"\n- social — Forum Post: "Second excerpt"',
  });
  expect(cards.filter((c) => c.kind === 'claim-evidence').map((c) => c.key)).toEqual([
    'claim:c1:evidence',
    'claim:c2:evidence',
  ]);
  expect(cards.find((c) => c.key === 'claim:c2:evidence')).toEqual({
    key: 'claim:c2:evidence',
    kind: 'claim-evidence',
    prompt: 'What is the strongest evidence for this claim?\n\nClaim: Claim two.',
    answer: '- secondary — Org Record: "Third excerpt"',
  });
});

it('generates a source-tier card for every claim with a source, picking the highest tier and earliest tie', () => {
  const dossier: Dossier = {
    subject: subject(),
    claims: [
      claim({ id: 'c1', text: 'Tied tier claim.' }),
      claim({ id: 'c2', text: 'Primary tier claim.' }),
    ],
    evidence: [
      link('e1', 'sSocial', { claimId: 'c1' }),
      link('e2', 'sAlpha', { claimId: 'c1' }),
      link('e3', 'sBeta', { claimId: 'c1' }),
      link('e4', 'sPress', { claimId: 'c1' }),
      link('e5', 'sSecondary', { claimId: 'c2' }),
      link('e6', 'sPrimary', { claimId: 'c2' }),
    ],
    sources: [
      source('sSocial', {
        tier: 'social',
        publisher: 'Chat Forum',
        url: 'https://forum.example.org/thread',
        originKey: 'forum.example.org',
      }),
      source('sAlpha', {
        tier: 'secondary',
        publisher: 'Alpha News',
        url: 'https://alpha.example.org/report',
        originKey: 'alpha.example.org',
      }),
      source('sBeta', {
        tier: 'secondary',
        publisher: 'Beta News',
        url: 'https://beta.example.org/report',
        originKey: 'beta.example.org',
      }),
      source('sPress', {
        tier: 'press_release',
        publisher: 'Press Desk',
        url: 'https://press.example.org/release',
        originKey: 'press.example.org',
      }),
      source('sSecondary', {
        tier: 'secondary',
        publisher: 'Secondary Journal',
        url: 'https://journal.example.org/a',
        originKey: 'journal.example.org',
      }),
      source('sPrimary', {
        tier: 'primary',
        publisher: 'Registry Filing',
        url: 'https://registry.example.org/filing',
        originKey: 'registry.example.org',
      }),
    ],
    resolutions: [],
  };

  const cards = generateDrillCards(dossier, now);
  const tierCards = cards.filter((c) => c.kind === 'claim-source-tier');
  expect(tierCards).toHaveLength(2);

  expect(cards.find((c) => c.key === 'claim:c1:source-tier')).toEqual({
    key: 'claim:c1:source-tier',
    kind: 'claim-source-tier',
    prompt:
      'What tier is this source, and what would corroborate it?\n\nClaim: Tied tier claim.\nSource: Alpha News — https://alpha.example.org/report',
    answer:
      'Tier: secondary\nOrigin key: alpha.example.org\nCorroborate with an independent primary or secondary source that does not share this origin key.',
  });

  expect(cards.find((c) => c.key === 'claim:c2:source-tier')).toEqual({
    key: 'claim:c2:source-tier',
    kind: 'claim-source-tier',
    prompt:
      'What tier is this source, and what would corroborate it?\n\nClaim: Primary tier claim.\nSource: Registry Filing — https://registry.example.org/filing',
    answer:
      'Tier: primary\nOrigin key: registry.example.org\nCorroborate with an independent primary or secondary source that does not share this origin key.',
  });
});

it('skips the source-tier card when a claim has no linked source', () => {
  const dossier: Dossier = {
    subject: subject(),
    claims: [
      claim({ id: 'c1', text: 'No links.' }),
      claim({ id: 'c2', text: 'Ghost source.' }),
    ],
    evidence: [link('e1', 'ghost', { claimId: 'c2', excerpt: 'Dangling excerpt' })],
    sources: [],
    resolutions: [],
  };

  const cards = generateDrillCards(dossier, now);

  expect(cards.map((c) => c.key)).toEqual([
    'claim:c1:evidence',
    'claim:c2:evidence',
    'subject:sub1:single-origin',
  ]);
  expect(cards.some((c) => c.kind === 'claim-source-tier')).toBe(false);
  expect(cards.find((c) => c.key === 'claim:c1:evidence')?.answer).toBe('- No evidence recorded.');
  expect(cards.find((c) => c.key === 'claim:c2:evidence')?.answer).toBe('- No evidence recorded.');
});

it('generates one single-origin card per subject listing open claims flagged single-origin', () => {
  const dossier: Dossier = {
    subject: subject({ id: 'sub1' }),
    claims: [
      claim({ id: 'c1', text: 'Open single-origin claim.' }),
      claim({ id: 'c2', text: 'Resolved single-origin claim.' }),
      claim({ id: 'c3', text: 'Corroborated claim.' }),
    ],
    evidence: [
      link('e1', 's1', { claimId: 'c1', excerpt: 'Only outlet on claim one' }),
      link('e2', 's2', { claimId: 'c2', excerpt: 'Only outlet on claim two' }),
      link('e3', 's3', { claimId: 'c3', excerpt: 'Independent origin A' }),
      link('e4', 's4', { claimId: 'c3', excerpt: 'Independent origin B' }),
    ],
    sources: [
      source('s1', { originKey: 'wire.example', publisher: 'Outlet One' }),
      source('s2', { originKey: 'other.example', publisher: 'Outlet Two' }),
      source('s3', { originKey: 'origin-a.example', publisher: 'Primary A' }),
      source('s4', { originKey: 'origin-b.example', publisher: 'Primary B' }),
    ],
    resolutions: [res('r1', { claimId: 'c2', outcome: true })],
  };

  const cards = generateDrillCards(dossier, now);
  const subjectCards = cards.filter((c) => c.kind === 'subject-single-origin');

  expect(subjectCards).toHaveLength(1);
  expect(subjectCards[0]).toEqual({
    key: 'subject:sub1:single-origin',
    kind: 'subject-single-origin',
    prompt: 'Which of your open claims are single-origin?',
    answer: '- Open single-origin claim. — single-origin',
  });
  expect(cards[cards.length - 1]).toBe(subjectCards[0]);
});

it('excludes resolved and retracted claims from the single-origin card and returns "- None." when empty', () => {
  const dossier: Dossier = {
    subject: subject({ id: 'sub2' }),
    claims: [
      claim({ id: 'c1', subjectId: 'sub2', text: 'Resolved true claim.' }),
      claim({ id: 'c2', subjectId: 'sub2', text: 'Resolved false claim.' }),
      claim({ id: 'c3', subjectId: 'sub2', text: 'Retracted claim.' }),
      claim({ id: 'c4', subjectId: 'sub2', text: 'Open corroborated claim.' }),
    ],
    evidence: [
      link('e1', 's1', { claimId: 'c1' }),
      link('e2', 's1', { claimId: 'c2' }),
      link('e3', 's1', { claimId: 'c3' }),
      link('e4', 's2', { claimId: 'c4' }),
      link('e5', 's3', { claimId: 'c4' }),
    ],
    sources: [
      source('s1', { originKey: 'only.example' }),
      source('s2', { originKey: 'one.example' }),
      source('s3', { originKey: 'two.example' }),
    ],
    resolutions: [
      res('r1', { claimId: 'c1', outcome: true }),
      res('r2', { claimId: 'c2', outcome: false }),
      res('r3', { claimId: 'c3', kind: 'retraction', outcome: null }),
    ],
  };

  const cards = generateDrillCards(dossier, now);

  expect(cards.find((c) => c.kind === 'subject-single-origin')).toEqual({
    key: 'subject:sub2:single-origin',
    kind: 'subject-single-origin',
    prompt: 'Which of your open claims are single-origin?',
    answer: '- None.',
  });
});

it('uses id-based card keys that do not change when claim text changes', () => {
  const base: Dossier = {
    subject: subject(),
    claims: [claim({ id: 'c1', text: 'Original wording.' })],
    evidence: [link('e1', 's1', { claimId: 'c1' })],
    sources: [source('s1')],
    resolutions: [],
  };
  const edited: Dossier = {
    ...base,
    claims: [claim({ id: 'c1', text: 'Edited wording.' })],
  };

  const originalKeys = generateDrillCards(base, now).map((c) => c.key);
  const editedKeys = generateDrillCards(edited, now).map((c) => c.key);

  expect(editedKeys).toEqual(originalKeys);
  expect(originalKeys).toEqual([
    'claim:c1:evidence',
    'claim:c1:source-tier',
    'subject:sub1:single-origin',
  ]);
});

it('treats unseen cards as due and excludes cards whose dueAt is after now', () => {
  const cards: DrillCard[] = [
    { key: 'unseen', kind: 'claim-evidence', prompt: 'p', answer: 'a' },
    { key: 'due-now', kind: 'claim-evidence', prompt: 'p', answer: 'a' },
    { key: 'past', kind: 'claim-evidence', prompt: 'p', answer: 'a' },
    { key: 'future', kind: 'claim-evidence', prompt: 'p', answer: 'a' },
  ];
  const states: DrillState[] = [
    { cardKey: 'future', box: 2, dueAt: day(1), lastResult: 'correct' },
    { cardKey: 'past', box: 1, dueAt: day(-1), lastResult: 'wrong' },
    { cardKey: 'due-now', box: 2, dueAt: day(0), lastResult: 'correct' },
  ];

  expect(dueCards(cards, states, now).map((c) => c.key)).toEqual(['unseen', 'due-now', 'past']);
});

it('promotes a correct unseen answer from box 1 to box 2 with a 3-day due date', () => {
  expect(BOX_INTERVAL_DAYS).toEqual({ 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 });

  expect(nextDrillState('claim:c1:evidence', undefined, 'correct', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 2,
    dueAt: day(3),
    lastResult: 'correct',
  });

  const boxTwo: DrillState = {
    cardKey: 'claim:c1:evidence',
    box: 2,
    dueAt: day(3),
    lastResult: 'correct',
  };
  expect(nextDrillState('claim:c1:evidence', boxTwo, 'correct', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 3,
    dueAt: day(7),
    lastResult: 'correct',
  });
});

it('resets a wrong answer to box 1 with a 1-day due date', () => {
  const current: DrillState = {
    cardKey: 'claim:c1:evidence',
    box: 3,
    dueAt: day(7),
    lastResult: 'correct',
  };

  expect(nextDrillState('claim:c1:evidence', current, 'wrong', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 1,
    dueAt: day(1),
    lastResult: 'wrong',
  });

  expect(nextDrillState('claim:c1:evidence', undefined, 'wrong', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 1,
    dueAt: day(1),
    lastResult: 'wrong',
  });
});

it('caps promotion at box 5 and resets a wrong box 4 answer to box 1', () => {
  const boxFive: DrillState = {
    cardKey: 'claim:c1:evidence',
    box: 5,
    dueAt: day(30),
    lastResult: 'correct',
  };
  expect(nextDrillState('claim:c1:evidence', boxFive, 'correct', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 5,
    dueAt: day(30),
    lastResult: 'correct',
  });

  const boxFour: DrillState = {
    cardKey: 'claim:c1:evidence',
    box: 4,
    dueAt: day(14),
    lastResult: 'correct',
  };
  expect(nextDrillState('claim:c1:evidence', boxFour, 'wrong', now)).toEqual({
    cardKey: 'claim:c1:evidence',
    box: 1,
    dueAt: day(1),
    lastResult: 'wrong',
  });
});
