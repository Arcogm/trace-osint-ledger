import { useEffect, useState } from 'react';
import {
  listAttempts,
  listDrillStates,
  listSubjects,
  loadDossier,
  saveDrillState,
} from '../db/repos';
import { dueCards, generateDrillCards, nextDrillState, type DrillCard } from '../domain/drill';
import { packDrillCards, type Pack } from '../domain/pack';
import type { DrillResult, DrillState } from '../domain/types';

export default function DrillView({
  packs,
  packsLoading,
  packsError,
  onRetryPacks,
  onBack,
}: {
  packs: Pack[];
  packsLoading: boolean;
  packsError: string | null;
  onRetryPacks: () => void;
  onBack: () => void;
}) {
  const [due, setDue] = useState<DrillCard[]>([]);
  const [states, setStates] = useState<DrillState[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const subjects = await listSubjects();
        const dossiers = await Promise.all(subjects.map((subject) => loadDossier(subject.id)));
        const [attempts, drillStates] = await Promise.all([listAttempts(), listDrillStates()]);
        const now = new Date();

        const byKey = new Map<string, DrillCard>();
        for (const dossier of dossiers) {
          for (const card of generateDrillCards(dossier, now)) {
            if (!byKey.has(card.key)) byKey.set(card.key, card);
          }
        }
        for (const card of packDrillCards(packs, attempts)) {
          if (!byKey.has(card.key)) byKey.set(card.key, card);
        }

        const allCards = Array.from(byKey.values());
        if (!active) return;
        setStates(drillStates);
        setDue(dueCards(allCards, drillStates, now));
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [packs, reloadToken]);

  function handleRetryLoad() {
    setLoadError(null);
    setLoading(true);
    setReloadToken((token) => token + 1);
  }

  function handleReveal(cardKey: string) {
    setActionError(null);
    setRevealed((current) => {
      const next = new Set(current);
      next.add(cardKey);
      return next;
    });
  }

  async function handleAnswer(card: DrillCard, result: DrillResult) {
    if (saving) return;
    setSaving(true);
    setActionError(null);
    try {
      const currentState = states.find((state) => state.cardKey === card.key);
      const next = nextDrillState(card.key, currentState, result, new Date());
      await saveDrillState(next);
      setStates((current) => [
        ...current.filter((state) => state.cardKey !== next.cardKey),
        next,
      ]);
      setDue((current) => current.filter((dueCard) => dueCard.key !== card.key));
      setRevealed((current) => {
        const updated = new Set(current);
        updated.delete(card.key);
        return updated;
      });
      setNotice(`Recorded box ${next.box} · due ${next.dueAt.slice(0, 10)}.`);
      setReloadToken((token) => token + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="app-main">
      <div className="dossier-header">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <h2>Drills</h2>
        <p className="dossier-meta">Retention protocol // Memory drills // Eyes only</p>
      </div>
      {packsError ? (
        <>
          <p className="error" role="alert">
            {packsError}
          </p>
          <button type="button" onClick={onRetryPacks}>
            Retry
          </button>
        </>
      ) : null}
      {loadError ? (
        <>
          <p className="error" role="alert">
            {loadError}
          </p>
          <button type="button" onClick={handleRetryLoad}>
            Retry
          </button>
        </>
      ) : null}
      {actionError ? (
        <p className="error" role="alert">
          {actionError}
        </p>
      ) : null}
      {notice ? (
        <p className="muted" role="status">
          {notice}
        </p>
      ) : null}
      {loading ? (
        <p className="muted">Loading drills…</p>
      ) : due.length === 0 ? (
        loadError || packsError ? null : packsLoading ? (
          <p className="muted">Loading packs…</p>
        ) : (
          <p className="muted">Nothing due. The training deck is clear, Agent.</p>
        )
      ) : (
        <div className="drill-list">
          {due.map((card) => (
            <article key={card.key} className="panel drill-card">
              <div className="drill-card-top">
                <span className="claim-ref">Retention drill // Recall check</span>
                <span className="stamp stamp-amber">Eyes only</span>
              </div>
              <p className="drill-prompt">{card.prompt}</p>
              {revealed.has(card.key) ? (
                <>
                  <p className="drill-answer">{card.answer}</p>
                  <div className="header-actions">
                    <button
                      type="button"
                      className="primary"
                      disabled={saving}
                      onClick={() => void handleAnswer(card, 'correct')}
                    >
                      Correct
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleAnswer(card, 'wrong')}
                    >
                      Wrong
                    </button>
                  </div>
                </>
              ) : (
                <div>
                  <button type="button" onClick={() => handleReveal(card.key)}>
                    Show answer
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
