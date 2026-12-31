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
  onRetryPacks,
  onAddPack,
  onBack,
}: {
  packs: Pack[];
  packsLoading: boolean;
  packsError: string | null;
  onRetryPacks: () => void;
  onAddPack: (pack: Pack) => void;
  onBack: () => void;
}) {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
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
  }, [reloadToken]);

  useEffect(() => {
    setRevealed({});
  }, [selectedPackId]);

  function handleRetryLoad() {
    setLoadError(null);
    setLoadingAttempts(true);
    setReloadToken((token) => token + 1);
  }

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
        <p className="dossier-meta">
          Counter-intelligence // Disinformation triage // Synthetic subjects only
        </p>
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
      {packsLoading ? (
        <p className="muted">Loading packs…</p>
      ) : !selectedPack ? (
        packsError ? null : <p className="muted">No packs loaded.</p>
      ) : (
        <>
          <section className="panel">
            <div className="panel-heading">
              <h2>{selectedPack.title}</h2>
              <span className="stamp stamp-red">Active operation</span>
            </div>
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
            <div className="redteam-briefing">
              <p className="redteam-subject">
                {selectedPack.subject.name} · {selectedPack.subject.kind}
              </p>
              <p className="redteam-scope">{selectedPack.subject.scopeNote}</p>
              <p className="redteam-accuracy">
                {summary.total > 0
                  ? `Accuracy: ${Math.round(summary.accuracy * 100)}% (${summary.correct} of ${summary.total} attempts correct)`
                  : loadingAttempts
                    ? 'Loading attempts…'
                    : 'No attempts yet.'}
              </p>
            </div>
          </section>

          <div className="intercept-list">
            {selectedPack.claims.map((claim) => {
              const reveal = revealed[claim.id];
              return (
                <article key={claim.id} className="panel intercept-card">
                  <div className="intercept-topline">
                    <span className="claim-ref">Intercept // Claim {claim.id}</span>
                    <span
                      className={`stamp ${
                        reveal
                          ? claim.truth === 'real'
                            ? 'stamp-green'
                            : 'stamp-red'
                          : 'stamp-amber'
                      }`}
                    >
                      {reveal ? `Truth: ${claim.truth}` : 'Evaluate'}
                    </span>
                  </div>
                  <p className="claim-text">{claim.text}</p>
                  <div className="source-sheet">
                    <div>
                      <span className="source-label">Publisher</span>
                      {claim.source.publisher}
                    </div>
                    <div>
                      <span className="source-label">URL</span>
                      {claim.source.url}
                    </div>
                    <div>
                      <span className="source-label">Published</span>
                      {claim.source.publishedAt ?? 'undated'}
                    </div>
                    <blockquote className="evidence-excerpt">"{claim.source.excerpt}"</blockquote>
                  </div>
                  {reveal ? (
                    <div
                      className={`verdict-panel ${reveal.correct ? 'verdict-hit' : 'verdict-miss'}`}
                    >
                      <p className="verdict-line">
                        <span className={`stamp ${reveal.correct ? 'stamp-green' : 'stamp-red'}`}>
                          {reveal.correct ? 'Correct' : 'Wrong'}
                        </span>
                        <span>
                          Truth: {claim.truth}. You were {reveal.correct ? 'correct' : 'wrong'}.
                        </span>
                      </p>
                      <p>{claim.tell}</p>
                      {reveal.correct ? null : (
                        <p className="muted">This claim now appears as a drill card in Drills.</p>
                      )}
                      <div>
                        <button type="button" onClick={() => handleTryAgain(claim.id)}>
                          Try again
                        </button>
                      </div>
                    </div>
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
