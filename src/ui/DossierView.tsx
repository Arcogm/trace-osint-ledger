import { useState, type FormEvent } from 'react';
import { createResolution } from '../db/repos';
import { auditDossier, type AuditFlag } from '../domain/audit';
import { briefFilename, renderBrief } from '../domain/brief';
import { latestResolution, resolveStatus } from '../domain/status';
import type {
  Claim,
  Dimension,
  EvidenceLink,
  Resolution,
  Severity,
  Source,
} from '../domain/types';
import CalibrationPanel from './CalibrationPanel';
import CaptureReview from './CaptureReview';
import ClaimEntry from './ClaimEntry';
import { useDossier } from './useDossier';

const DIMENSIONS: Dimension[] = ['political', 'financial', 'behavioral', 'legal', 'affiliation'];

const SEVERITY_COLOR: Record<Severity, string> = {
  error: 'var(--danger)',
  warning: '#9a6700',
  note: 'var(--text-muted)',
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
  const { dossier, reload } = useDossier(subjectId);
  const [exportReminder, setExportReminder] = useState<string | null>(null);

  if (!dossier) {
    return (
      <main className="app-main">
        <div className="dossier-header">
          <button type="button" onClick={onBack}>
            Back
          </button>
          <h2>Loading…</h2>
        </div>
        <p className="muted">Loading dossier…</p>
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
        <button type="button" style={{ marginLeft: 'auto' }} onClick={handleExportBrief}>
          Export brief
        </button>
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
            <h2>{dimensionLabel(dimension)}</h2>
            {dimensionClaims.length === 0 ? (
              <p className="muted">No claims yet</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {dimensionClaims.map((claim) => (
                  <ClaimCard
                    key={claim.id}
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
  claim,
  evidence,
  sourceById,
  flags,
  resolutions,
  onResolved,
}: {
  claim: Claim;
  evidence: EvidenceLink[];
  sourceById: Map<string, Source>;
  flags: AuditFlag[];
  resolutions: Resolution[];
  onResolved: () => void;
}) {
  const status = resolveStatus(claim.id, evidence, resolutions);

  return (
    <article className="claim" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <p style={{ margin: 0, fontWeight: 600 }}>{claim.text}</p>
      <p className="muted">
        Confidence: {claim.confidence} · {status}
      </p>
      {evidence.length > 0 ? (
        <ul
          style={{
            margin: 0,
            paddingLeft: 'var(--space-5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          {evidence.map((link) => {
            const source = sourceById.get(link.sourceId);
            if (!source) return null;
            const published = source.publishedAt ? dateOnly(source.publishedAt) : 'undated';
            return (
              <li key={link.id}>
                <div>
                  {source.tier} —{' '}
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.publisher}
                  </a>{' '}
                  — {published} — {link.relation}
                </div>
                <div>Excerpt: "{link.excerpt}"</div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {flags.length > 0 ? (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
          }}
        >
          {flags.map((flag) => (
            <li
              key={flag.code}
              className={`flag flag-${flag.severity}`}
              style={{ color: SEVERITY_COLOR[flag.severity], fontWeight: 600 }}
            >
              {flag.code} ({flag.severity}): {flag.message}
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
