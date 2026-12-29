import { useState, type FormEvent } from 'react';
import { createResolution } from '../db/repos';
import { auditDossier, type AuditFlag } from '../domain/audit';
import { briefFilename, renderBrief } from '../domain/brief';
import { latestResolution, resolveStatus, type ClaimStatus } from '../domain/status';
import type {
  Claim,
  Dimension,
  EvidenceLink,
  Resolution,
  Source,
} from '../domain/types';
import CalibrationPanel from './CalibrationPanel';
import CaptureReview from './CaptureReview';
import ClaimEntry from './ClaimEntry';
import { useDossier } from './useDossier';

const DIMENSIONS: Dimension[] = ['political', 'financial', 'behavioral', 'legal', 'affiliation'];

const STATUS_STAMP: Record<ClaimStatus, string> = {
  open: 'stamp-amber',
  supported: 'stamp-green',
  contested: 'stamp-red',
  retracted: 'stamp-muted',
  resolved_true: 'stamp-green',
  resolved_false: 'stamp-red',
};

const dimensionLabel = (dimension: Dimension): string =>
  dimension.charAt(0).toUpperCase() + dimension.slice(1);

const dateOnly = (value: string): string => value.slice(0, 10);

function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function DossierView({
  subjectId,
  onBack,
}: {
  subjectId: string;
  onBack: () => void;
}) {
  const { dossier, error, reload } = useDossier(subjectId);
  const [exportReminder, setExportReminder] = useState<string | null>(null);

  if (!dossier) {
    return (
      <main className="app-main">
        <div className="dossier-header">
          <button type="button" onClick={onBack}>
            Back
          </button>
          <h2>{error ? 'Dossier unavailable' : 'Loading…'}</h2>
          <p className="dossier-meta">
            {error
              ? 'Classified file could not be retrieved'
              : 'Retrieving classified file // Stand by'}
          </p>
        </div>
        {error ? (
          <>
            <p className="error" role="alert">
              {error}
            </p>
            <button type="button" onClick={reload}>
              Retry
            </button>
          </>
        ) : (
          <p className="muted">Loading dossier…</p>
        )}
      </main>
    );
  }

  const { subject, claims, evidence, sources, resolutions } = dossier;
  const flags = auditDossier(dossier, new Date());
  const sourceById = new Map(sources.map((source) => [source.id, source]));

  function handleExportBrief() {
    if (!dossier) return;
    const now = new Date();
    const briefFlags = auditDossier(dossier, now);
    const markdown = renderBrief({
      dossier,
      flags: briefFlags,
      generatedOn: now.toISOString(),
    });
    const filename = briefFilename(dossier.subject, now);
    downloadFile(filename, markdown, 'text/markdown');
    setExportReminder(`Review ${filename} and commit it under briefs/.`);
  }

  return (
    <main className="app-main">
      <div className="dossier-header">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <h2>{subject.name}</h2>
        <span className="stamp stamp-gold">Subject file</span>
        <button type="button" style={{ marginLeft: 'auto' }} onClick={handleExportBrief}>
          Export brief
        </button>
        <p className="dossier-meta">
          File opened {dateOnly(subject.createdAt)} // Kind: {subject.kind} // Clearance: eyes only
        </p>
      </div>
      {exportReminder ? (
        <p className="muted" role="status">
          {exportReminder}
        </p>
      ) : null}

      <CaptureReview subjectId={subjectId} onAccepted={reload} />

      {DIMENSIONS.map((dimension) => {
        const dimensionClaims = claims.filter((claim) => claim.dimension === dimension);
        return (
          <section className="panel" key={dimension}>
            <div className="panel-heading">
              <h2>{dimensionLabel(dimension)}</h2>
              <span
                className={`stamp ${dimensionClaims.length > 0 ? 'stamp-muted' : 'stamp-amber'}`}
              >
                {dimensionClaims.length > 0
                  ? `${dimensionClaims.length} ${dimensionClaims.length === 1 ? 'entry' : 'entries'}`
                  : 'No intel'}
              </span>
            </div>
            {dimensionClaims.length === 0 ? (
              <p className="muted">No claims yet</p>
            ) : (
              <div className="claim-list">
                {dimensionClaims.map((claim, index) => (
                  <ClaimCard
                    key={claim.id}
                    index={index + 1}
                    claim={claim}
                    evidence={evidence.filter((link) => link.claimId === claim.id)}
                    sourceById={sourceById}
                    flags={flags.get(claim.id) ?? []}
                    resolutions={resolutions.filter((resolution) => resolution.claimId === claim.id)}
                    onResolved={reload}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      <ClaimEntry subjectId={subjectId} onSaved={reload} />
      <CalibrationPanel claims={claims} resolutions={resolutions} />
    </main>
  );
}

function ClaimCard({
  index,
  claim,
  evidence,
  sourceById,
  flags,
  resolutions,
  onResolved,
}: {
  index: number;
  claim: Claim;
  evidence: EvidenceLink[];
  sourceById: Map<string, Source>;
  flags: AuditFlag[];
  resolutions: Resolution[];
  onResolved: () => void;
}) {
  const status = resolveStatus(claim.id, evidence, resolutions);

  return (
    <article className="claim-card">
      <div className="claim-topline">
        <span className="claim-ref">Intel entry // {String(index).padStart(2, '0')}</span>
        <span className={`stamp ${STATUS_STAMP[status]}`}>{status.replace(/_/g, ' ')}</span>
      </div>
      <p className="claim-text">{claim.text}</p>
      <div className="claim-meta">
        <span>Confidence: {claim.confidence}%</span>
        <span className="confidence-meter" aria-hidden="true">
          <span style={{ width: `${claim.confidence}%` }} />
        </span>
        <span>Volatility: {claim.volatility}</span>
      </div>
      {evidence.length > 0 ? (
        <ul className="evidence-list">
          {evidence.map((link) => {
            const source = sourceById.get(link.sourceId);
            if (!source) return null;
            const published = source.publishedAt ? dateOnly(source.publishedAt) : 'undated';
            return (
              <li key={link.id} className="evidence-item">
                <div className="evidence-line">
                  <span className="tier-chip">{source.tier.replace(/_/g, ' ')}</span>
                  <span className={`relation-chip relation-${link.relation}`}>{link.relation}</span>
                  <span>{link.strength}</span>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.publisher}
                  </a>
                  <span>— {published}</span>
                </div>
                <blockquote className="evidence-excerpt">"{link.excerpt}"</blockquote>
              </li>
            );
          })}
        </ul>
      ) : null}
      {flags.length > 0 ? (
        <ul className="flag-list">
          {flags.map((flag) => (
            <li key={flag.code} className={`flag flag-${flag.severity}`}>
              <span className="flag-code">{flag.code}</span>
              <span className="flag-severity">[{flag.severity}]</span>
              <span className="flag-message">{flag.message}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <ResolutionForm
        claimId={claim.id}
        resolutions={resolutions}
        onResolved={onResolved}
      />
    </article>
  );
}

type ResolutionChoice = 'true' | 'false' | 'retraction';

function ResolutionForm({
  claimId,
  resolutions,
  onResolved,
}: {
  claimId: string;
  resolutions: Resolution[];
  onResolved: () => void;
}) {
  const [choice, setChoice] = useState<ResolutionChoice>('true');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSave = !saving && rationale.trim() !== '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;

    setSaving(true);
    setError(null);
    try {
      const latest = latestResolution(resolutions);
      await createResolution({
        claimId,
        kind: choice === 'retraction' ? 'retraction' : 'outcome',
        outcome: choice === 'retraction' ? null : choice === 'true',
        rationale: rationale.trim(),
        supersedesId: latest ? latest.id : null,
      });
      setChoice('true');
      setRationale('');
      onResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record resolution');
    } finally {
      setSaving(false);
    }
  }

  return (
    <details>
      <summary>Resolve</summary>
      <form
        className="subject-form"
        style={{ marginTop: 'var(--space-2)' }}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="form-grid">
          <div className="field">
            <label htmlFor={`resolution-choice-${claimId}`}>Resolution</label>
            <select
              id={`resolution-choice-${claimId}`}
              value={choice}
              onChange={(event) => setChoice(event.target.value as ResolutionChoice)}
            >
              <option value="true">Outcome: true</option>
              <option value="false">Outcome: false</option>
              <option value="retraction">Retraction</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`resolution-rationale-${claimId}`}>Rationale</label>
            <input
              id={`resolution-rationale-${claimId}`}
              value={rationale}
              onChange={(event) => setRationale(event.target.value)}
              required
            />
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div>
          <button className="primary" type="submit" disabled={!canSave}>
            Record resolution
          </button>
        </div>
      </form>
    </details>
  );
}
