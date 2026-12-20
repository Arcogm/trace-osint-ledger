import { useRef, useState, type ChangeEvent } from 'react';
import { createClaimWithEvidence } from '../db/repos';
import { parseCaptureFile, type CaptureClaimProposal, type CaptureFile } from '../domain/capture';
import {
  captureDraftErrors,
  draftFromProposal,
  draftToClaimInput,
  type CaptureClaimDraft,
  type CaptureSourceDraft,
} from '../domain/captureReview';
import type {
  Dimension,
  Relation,
  SourceTier,
  Strength,
  Volatility,
} from '../domain/types';

const DIMENSIONS: Dimension[] = ['political', 'financial', 'behavioral', 'legal', 'affiliation'];
const VOLATILITIES: Volatility[] = ['static', 'slow', 'fast'];
const TIERS: SourceTier[] = ['primary', 'secondary', 'press_release', 'social', 'self_published'];
const RELATIONS: Relation[] = ['supports', 'contradicts'];
const STRENGTHS: Strength[] = ['direct', 'corroborating', 'circumstantial'];

export default function CaptureReview({
  subjectId,
  onAccepted,
}: {
  subjectId: string;
  onAccepted: () => void;
}) {
  const [captureFile, setCaptureFile] = useState<CaptureFile | null>(null);
  const [remaining, setRemaining] = useState<CaptureClaimProposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleActionStart() {
    setNotice(null);
    setError(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    setNotice(null);
    if (!file) {
      input.value = '';
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseCaptureFile(text);
      setCaptureFile(parsed);
      setRemaining(parsed.claims);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      input.value = '';
    }
  }

  function handleAccepted(proposal: CaptureClaimProposal) {
    setRemaining((current) => current.filter((item) => item.id !== proposal.id));
    setNotice('Claim accepted.');
    onAccepted();
  }

  function handleRejected(proposal: CaptureClaimProposal) {
    setRemaining((current) => current.filter((item) => item.id !== proposal.id));
    setNotice('Suggestion rejected.');
  }

  return (
    <section className="panel">
      <h2>Assisted capture</h2>
      <div>
        <button type="button" onClick={() => fileInputRef.current?.click()}>
          Import capture file
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Capture file"
          onChange={(event) => void handleFileChange(event)}
          style={{ display: 'none' }}
        />
      </div>
      {error ? (
        <p className="error" role="alert" style={{ marginTop: 'var(--space-3)' }}>
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="muted" role="status" style={{ marginTop: 'var(--space-3)' }}>
          {notice}
        </p>
      ) : null}
      {captureFile ? (
        <div style={{ marginTop: 'var(--space-3)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{captureFile.title}</p>
          {captureFile.subjectHint !== null ? (
            <p className="muted" style={{ marginTop: 'var(--space-1)' }}>
              Prepared for: {captureFile.subjectHint}
            </p>
          ) : null}
        </div>
      ) : null}
      {captureFile && remaining.length === 0 ? (
        <p className="muted" style={{ marginTop: 'var(--space-3)' }}>
          All suggestions reviewed.
        </p>
      ) : null}
      {captureFile && remaining.length > 0 ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-4)',
            marginTop: 'var(--space-4)',
          }}
        >
          {remaining.map((proposal) => (
            <ProposalCard
              key={`${captureFile.id}:${proposal.id}`}
              subjectId={subjectId}
              proposal={proposal}
              onActionStart={handleActionStart}
              onAccepted={handleAccepted}
              onRejected={handleRejected}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ProposalCard({
  subjectId,
  proposal,
  onActionStart,
  onAccepted,
  onRejected,
}: {
  subjectId: string;
  proposal: CaptureClaimProposal;
  onActionStart: () => void;
  onAccepted: (proposal: CaptureClaimProposal) => void;
  onRejected: (proposal: CaptureClaimProposal) => void;
}) {
  const [draft, setDraft] = useState<CaptureClaimDraft>(() => draftFromProposal(proposal));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = captureDraftErrors(draft);
  const idPrefix = `capture-${proposal.id}`;

  function updateDraft(patch: Partial<CaptureClaimDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function updateSource(index: number, patch: Partial<CaptureSourceDraft>) {
    setDraft((current) => ({
      ...current,
      sources: current.sources.map((source, sourceIndex) =>
        sourceIndex === index ? { ...source, ...patch } : source,
      ),
    }));
  }

  async function handleAccept() {
    const input = draftToClaimInput(subjectId, draft);
    if (!input) return;

    onActionStart();
    setSaving(true);
    setError(null);
    try {
      await createClaimWithEvidence(input);
      onAccepted(proposal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save claim');
    } finally {
      setSaving(false);
    }
  }

  function handleReject() {
    if (saving) return;
    onActionStart();
    onRejected(proposal);
  }

  return (
    <fieldset
      className="panel"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      <legend>Candidate claim</legend>
      <div className="field">
        <label htmlFor={`${idPrefix}-text`}>Claim text</label>
        <textarea
          id={`${idPrefix}-text`}
          rows={3}
          value={draft.text}
          onChange={(event) => updateDraft({ text: event.target.value })}
        />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-dimension`}>Dimension</label>
          <select
            id={`${idPrefix}-dimension`}
            value={draft.dimension}
            onChange={(event) => updateDraft({ dimension: event.target.value as Dimension })}
          >
            {DIMENSIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-volatility`}>Volatility</label>
          <select
            id={`${idPrefix}-volatility`}
            value={draft.volatility}
            onChange={(event) => updateDraft({ volatility: event.target.value as Volatility })}
          >
            {VOLATILITIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${idPrefix}-confidence`}>Confidence (0–100)</label>
          <input
            id={`${idPrefix}-confidence`}
            type="number"
            min={0}
            max={100}
            step={1}
            value={draft.confidence}
            onChange={(event) => updateDraft({ confidence: event.target.value })}
          />
          <span className="field-hint">
            Suggested:{' '}
            {proposal.suggestedConfidence === null ? 'none' : proposal.suggestedConfidence}
          </span>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-falsifier`}>Falsifier</label>
          <input
            id={`${idPrefix}-falsifier`}
            value={draft.falsifier}
            onChange={(event) => updateDraft({ falsifier: event.target.value })}
          />
        </div>
      </div>

      {draft.sources.map((source, index) => {
        const sourceId = `${idPrefix}-source-${index}`;
        const proposedSource = proposal.sources[index];
        return (
          <fieldset
            key={index}
            className="panel"
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
          >
            <legend>Evidence {index + 1}</legend>
            <div className="field">
              <label htmlFor={`${sourceId}-url`}>URL</label>
              <input
                id={`${sourceId}-url`}
                type="url"
                value={source.url}
                onChange={(event) => updateSource(index, { url: event.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`${sourceId}-publisher`}>Publisher</label>
                <input
                  id={`${sourceId}-publisher`}
                  value={source.publisher}
                  onChange={(event) => updateSource(index, { publisher: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${sourceId}-tier`}>Tier</label>
                <select
                  id={`${sourceId}-tier`}
                  value={source.tier}
                  onChange={(event) =>
                    updateSource(index, { tier: event.target.value as SourceTier | '' })
                  }
                >
                  <option value="">Choose tier…</option>
                  {TIERS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
                {proposedSource.suggestedTier !== null ? (
                  <span className="field-hint">
                    Suggested tier: {proposedSource.suggestedTier}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`${sourceId}-origin`}>Origin key</label>
                <input
                  id={`${sourceId}-origin`}
                  value={source.originKey}
                  onChange={(event) => updateSource(index, { originKey: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${sourceId}-published`}>Published date</label>
                <input
                  id={`${sourceId}-published`}
                  type="date"
                  value={source.publishedAt ?? ''}
                  onChange={(event) =>
                    updateSource(index, {
                      publishedAt: event.target.value === '' ? null : event.target.value,
                    })
                  }
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${sourceId}-archive`}>Archive URL</label>
              <input
                id={`${sourceId}-archive`}
                type="url"
                value={source.archiveUrl ?? ''}
                onChange={(event) =>
                  updateSource(index, {
                    archiveUrl: event.target.value === '' ? null : event.target.value,
                  })
                }
              />
            </div>
            <div className="field">
              <label htmlFor={`${sourceId}-excerpt`}>Excerpt</label>
              <textarea
                id={`${sourceId}-excerpt`}
                rows={2}
                value={source.excerpt}
                onChange={(event) => updateSource(index, { excerpt: event.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`${sourceId}-relation`}>Relation</label>
                <select
                  id={`${sourceId}-relation`}
                  value={source.relation}
                  onChange={(event) =>
                    updateSource(index, { relation: event.target.value as Relation })
                  }
                >
                  {RELATIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`${sourceId}-strength`}>Strength</label>
                <select
                  id={`${sourceId}-strength`}
                  value={source.strength}
                  onChange={(event) =>
                    updateSource(index, { strength: event.target.value as Strength })
                  }
                >
                  {STRENGTHS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
        );
      })}

      {errors.length > 0 ? (
        <ul
          className="error"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          className="primary"
          onClick={() => void handleAccept()}
          disabled={errors.length > 0 || saving}
        >
          Accept claim
        </button>
        <button type="button" onClick={handleReject} disabled={saving}>
          Reject
        </button>
      </div>
    </fieldset>
  );
}
