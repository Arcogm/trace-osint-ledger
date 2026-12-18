import type {
  Dossier,
  DrillBox,
  DrillResult,
  DrillState,
  EvidenceLink,
  Source,
  SourceTier,
} from './types';
import { auditDossier } from './audit';
import { resolveStatus } from './status';

export type DrillCardKind = 'claim-evidence' | 'claim-source-tier' | 'subject-single-origin' | 'pack-tell';

export interface DrillCard {
  key: string;
  kind: DrillCardKind;
  prompt: string;
  answer: string;
}

export const BOX_INTERVAL_DAYS: Record<DrillBox, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };

const DAY_MS = 86_400_000;

const TIER_RANK: Record<SourceTier, number> = {
  primary: 0,
  secondary: 1,
  press_release: 2,
  social: 3,
  self_published: 4,
};

export function generateDrillCards(dossier: Dossier, now: Date): DrillCard[] {
  const cards: DrillCard[] = [];
  const sourceById = new Map(dossier.sources.map((s) => [s.id, s]));

  for (const claim of dossier.claims) {
    const linked: { link: EvidenceLink; source: Source }[] = [];
    for (const link of dossier.evidence) {
      if (link.claimId !== claim.id) continue;
      const source = sourceById.get(link.sourceId);
      if (source) linked.push({ link, source });
    }

    const evidenceLines = linked.map(
      ({ link, source }) => `- ${source.tier} — ${source.publisher}: "${link.excerpt}"`,
    );
    cards.push({
      key: `claim:${claim.id}:evidence`,
      kind: 'claim-evidence',
      prompt: `What is the strongest evidence for this claim?\n\nClaim: ${claim.text}`,
      answer: evidenceLines.length > 0 ? evidenceLines.join('\n') : '- No evidence recorded.',
    });

    if (linked.length > 0) {
      let best = linked[0];
      for (const pair of linked) {
        if (TIER_RANK[pair.source.tier] < TIER_RANK[best.source.tier]) best = pair;
      }
      const chosen = best.source;
      cards.push({
        key: `claim:${claim.id}:source-tier`,
        kind: 'claim-source-tier',
        prompt: `What tier is this source, and what would corroborate it?\n\nClaim: ${claim.text}\nSource: ${chosen.publisher} — ${chosen.url}`,
        answer: `Tier: ${chosen.tier}\nOrigin key: ${chosen.originKey}\nCorroborate with an independent primary or secondary source that does not share this origin key.`,
      });
    }
  }

  const flags = auditDossier(dossier, now);
  const singleOriginLines: string[] = [];
  for (const claim of dossier.claims) {
    const status = resolveStatus(claim.id, dossier.evidence, dossier.resolutions);
    const isOpen = status !== 'resolved_true' && status !== 'resolved_false' && status !== 'retracted';
    if (!isOpen) continue;
    const claimFlags = flags.get(claim.id) ?? [];
    if (claimFlags.some((f) => f.code === 'single-origin')) {
      singleOriginLines.push(`- ${claim.text} — single-origin`);
    }
  }
  cards.push({
    key: `subject:${dossier.subject.id}:single-origin`,
    kind: 'subject-single-origin',
    prompt: 'Which of your open claims are single-origin?',
    answer: singleOriginLines.length > 0 ? singleOriginLines.join('\n') : '- None.',
  });

  return cards;
}

export function dueCards(cards: DrillCard[], states: DrillState[], now: Date): DrillCard[] {
  const stateByKey = new Map(states.map((s) => [s.cardKey, s]));
  return cards.filter((card) => {
    const state = stateByKey.get(card.key);
    return state === undefined || new Date(state.dueAt).getTime() <= now.getTime();
  });
}

export function nextDrillState(
  cardKey: string,
  current: DrillState | undefined,
  result: DrillResult,
  now: Date,
): DrillState {
  const base = current?.box ?? 1;
  const box: DrillBox = result === 'correct' ? (Math.min(5, base + 1) as DrillBox) : 1;
  const dueAt = new Date(now.getTime() + BOX_INTERVAL_DAYS[box] * DAY_MS).toISOString();
  return { cardKey, box, dueAt, lastResult: result };
}
