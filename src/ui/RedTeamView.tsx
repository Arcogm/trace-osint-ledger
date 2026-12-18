import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createAttempt, listAttempts } from '../db/repos';
import {
  parsePack,
  summarizeAttempts,
  type Pack,
  type PackClaim,
} from '../domain/pack';
import type { Attempt, Verdict } from '../domain/types';

type Reveal = { verdict: Verdict; correct: boolean };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function RedTeamView({
  packs,
  packsLoading,
  packsError,
  onAddPack,
  onBack,
}: {
  packs: Pack[];
  packsLoading: boolean;
  packsError: string | null;
  onAddPack: (pack: Pack) => void;
  onBack: () => void;
}) {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [revealed, setRevealed] = useState<Record<string, Reveal>>({});
  const [savingClaimId, setSavingClaimId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPack = packs.find((pack) => pack.id === selectedId) ?? packs[0];
  const selectedPackId = selectedPack?.id ?? '';

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const rows = await listAttempts();
        if (!active) return;
        setAttempts(rows);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(errorMessage(err));
      } finally {
        if (active) setLoadingAttempts(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setRevealed({});
  }, [selectedPackId]);

  async function handleVerdict(pack: Pack, claim: PackClaim, verdict: Verdict) {
    if (savingClaimId !== null) return;
    setSavingClaimId(claim.id);
    setActionError(null);
    try {
      const correct = verdict === claim.truth;
      await createAttempt({
        packId: pack.id,
        packClaimId: claim.id,
        verdict,
        correct,
      });
      setRevealed((current) => ({ ...current, [claim.id]: { verdict, correct } }));
      const rows = await listAttempts();
      setAttempts(rows);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSavingClaimId(null);
    }
  }

  function handleTryAgain(claimId: string) {
    setRevealed((current) => {
      const next = { ...current };
      delete next[claimId];
      return next;
    });
  }

  function handleSelectChange(event: ChangeEvent<HTMLSelectElement>) {
    setSelectedId(event.target.value);
    setRevealed({});
    setActionError(null);
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      input.value = '';
      return;
    }

    setActionError(null);
    try {
      const text = await file.text();
      const pack = parsePack(text);
      onAddPack(pack);
      setSelectedId(pack.id);
      setRevealed({});
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      input.value = '';
    }
  }

  const packAttempts = selectedPack
    ? attempts.filter((attempt) => attempt.packId === selectedPack.id)
    : [];
  const summary = summarizeAttempts(packAttempts);

  return (
    <main className="app-main">
      <div className="dossier-header">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <h2>Red team</h2>
        <button
          type="button"
          style={{ marginLeft: 'auto' }}
          onClick={() => fileInputRef.current?.click()}
        >
          Import pack
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(event) => void handleImportFile(event)}
          style={{ display: 'none' }}
          aria-label="Pack file"
        />
      </div>
      {packsError ? (
        <p className="error" role="alert">
          {packsError}
        </p>
      ) : null}
      {loadError ? (
        <p className="error" role="alert">
          {loadError}
        </p>
      ) : null}
      {actionError ? (
        <p className="error" role="alert">
          {actionError}
        </p>
      ) : null}
      {packsLoading ? (
        <p className="muted">Loading packs…</p>
      ) : !selectedPack ? (
        packsError ? null : <p className="muted">No packs loaded.</p>
      ) : (
        <>
          <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div className="field">
              <label htmlFor="redteam-pack">Pack</label>
              <select id="redteam-pack" value={selectedPack.id} onChange={handleSelectChange}>
                {packs.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <h2 style={{ margin: 0 }}>{selectedPack.title}</h2>
              <p className="muted">
                {selectedPack.subject.name} · {selectedPack.subject.kind}
              </p>
              <p>{selectedPack.subject.scopeNote}</p>
              <p className="muted">
                {summary.total > 0
                  ? `Accuracy: ${Math.round(summary.accuracy * 100)}% (${summary.correct} of ${summary.total} attempts correct)`
                  : loadingAttempts
                    ? 'Loading attempts…'
                    : 'No attempts yet.'}
              </p>
            </div>
          </section>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {selectedPack.claims.map((claim) => {
              const reveal = revealed[claim.id];
              return (
                <article
                  key={claim.id}
                  className="panel"
                  style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
                >
                  <p style={{ margin: 0, fontWeight: 600 }}>{claim.text}</p>
                  <div className="muted" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                    <div>{claim.source.publisher}</div>
                    <div>{claim.source.url}</div>
                    <div>{claim.source.publishedAt ?? 'undated'}</div>
                    <div>Excerpt: "{claim.source.excerpt}"</div>
                  </div>
                  {reveal ? (
                    <>
                      <p style={{ margin: 0 }}>
                        Truth: {claim.truth}. You were {reveal.correct ? 'correct' : 'wrong'}.
                      </p>
                      <p style={{ margin: 0 }}>{claim.tell}</p>
                      {reveal.correct ? null : (
                        <p className="muted">This claim now appears as a drill card in Drills.</p>
                      )}
                      <div>
                        <button type="button" onClick={() => handleTryAgain(claim.id)}>
                          Try again
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="header-actions">
                      <button
                        type="button"
                        className="primary"
                        disabled={savingClaimId !== null}
                        onClick={() => void handleVerdict(selectedPack, claim, 'real')}
                      >
                        Real
                      </button>
                      <button
                        type="button"
                        disabled={savingClaimId !== null}
                        onClick={() => void handleVerdict(selectedPack, claim, 'fake')}
                      >
                        Fake
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
