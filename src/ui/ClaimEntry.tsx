import { useState, type FormEvent } from 'react';
import { createClaimWithEvidence } from '../db/repos';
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

const SECOND_LEVEL_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'gov.uk',
  'ac.uk',
  'com.au',
  'org.au',
  'net.au',
  'co.jp',
  'co.nz',
  'com.br',
  'com.cn',
  'co.in',
]);

const DEFAULT_DIMENSION: Dimension = 'political';
const DEFAULT_VOLATILITY: Volatility = 'slow';
const DEFAULT_CONFIDENCE = '50';
const DEFAULT_TIER: SourceTier = 'primary';

function registrableDomain(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';

  let candidate: string;
  if (trimmed.includes('://')) {
    candidate = trimmed;
  } else if (trimmed.includes('.') && !/\s/.test(trimmed)) {
    candidate = `https://${trimmed}`;
  } else {
    return '';
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';

  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const labels = hostname.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');

  const lastTwo = labels.slice(-2).join('.');
  if (SECOND_LEVEL_SUFFIXES.has(lastTwo)) return labels.slice(-3).join('.');
  return lastTwo;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface EvidenceDraft {
  url: string;
  publisher: string;
  tier: SourceTier;
  originKey: string;
  originKeyEdited: boolean;
  publishedAt: string;
  archiveUrl: string;
  excerpt: string;
  relation: Relation;
  strength: Strength;
}

function emptyRow(tier: SourceTier): EvidenceDraft {
  return {
    url: '',
    publisher: '',
    tier,
    originKey: '',
    originKeyEdited: false,
    publishedAt: '',
    archiveUrl: '',
    excerpt: '',
    relation: 'supports',
    strength: 'direct',
  };
}

export default function ClaimEntry({
  subjectId,
  onSaved,
}: {
  subjectId: string;
  onSaved: () => void;
}) {
  const [text, setText] = useState('');
  const [dimension, setDimension] = useState<Dimension>(DEFAULT_DIMENSION);
  const [volatility, setVolatility] = useState<Volatility>(DEFAULT_VOLATILITY);
  const [confidence, setConfidence] = useState(DEFAULT_CONFIDENCE);
  const [falsifier, setFalsifier] = useState('');
  const [rows, setRows] = useState<EvidenceDraft[]>([emptyRow(DEFAULT_TIER)]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confidenceNumber = Number(confidence);
  const confidenceValid =
    confidence.trim() !== '' &&
    Number.isInteger(confidenceNumber) &&
    confidenceNumber >= 0 &&
    confidenceNumber <= 100;
  const rowsReady =
    rows.length > 0 &&
    rows.every(
      (row) =>
        isHttpUrl(row.url) &&
        row.excerpt.trim() !== '' &&
        (row.archiveUrl.trim() === '' || isHttpUrl(row.archiveUrl)),
    );
  const canSave =
    !saving &&
    text.trim() !== '' &&
    falsifier.trim() !== '' &&
    confidenceValid &&
    rowsReady;

  function addRow() {
    setRows((current) => [
      ...current,
      emptyRow(current.length ? current[current.length - 1].tier : DEFAULT_TIER),
    ]);
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  }

  function updateRow(index: number, patch: Partial<EvidenceDraft>) {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)),
    );
  }

  function handleUrlChange(index: number, value: string) {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              url: value,
              originKey: row.originKeyEdited ? row.originKey : registrableDomain(value),
            }
          : row,
      ),
    );
  }

  function handleOriginKeyChange(index: number, value: string) {
    updateRow(index, { originKey: value, originKeyEdited: true });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;

    setSaving(true);
    setError(null);
    try {
      await createClaimWithEvidence({
        subjectId,
        text: text.trim(),
        dimension,
        volatility,
        confidence: confidenceNumber,
        falsifier: falsifier.trim(),
        evidence: rows.map((row) => ({
          url: row.url.trim(),
          publisher: row.publisher.trim(),
          publishedAt: row.publishedAt || null,
          archiveUrl: row.archiveUrl.trim() || null,
          tier: row.tier,
          originKey: row.originKey.trim(),
          excerpt: row.excerpt.trim(),
          relation: row.relation,
          strength: row.strength,
        })),
      });

      const lastTier = rows[rows.length - 1].tier;
      setText('');
      setDimension(DEFAULT_DIMENSION);
      setVolatility(DEFAULT_VOLATILITY);
      setConfidence(DEFAULT_CONFIDENCE);
      setFalsifier('');
      setRows([emptyRow(lastTier)]);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save claim');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>New claim</h2>
        <span className="stamp stamp-amber">Intake</span>
      </div>
      <p className="panel-note">
        Log a piece of intelligence with at least one source. No excerpt, no evidence.
      </p>
      <form className="subject-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="claim-text">Claim text</label>
          <textarea
            id="claim-text"
            rows={3}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="claim-dimension">Dimension</label>
            <select
              id="claim-dimension"
              value={dimension}
              onChange={(event) => setDimension(event.target.value as Dimension)}
            >
              {DIMENSIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="claim-volatility">Volatility</label>
            <select
              id="claim-volatility"
              value={volatility}
              onChange={(event) => setVolatility(event.target.value as Volatility)}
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
            <label htmlFor="claim-confidence">Confidence (0–100)</label>
            <input
              id="claim-confidence"
              type="number"
              min={0}
              max={100}
              step={1}
              value={confidence}
              onChange={(event) => setConfidence(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="claim-falsifier">Falsifier</label>
            <input
              id="claim-falsifier"
              value={falsifier}
              onChange={(event) => setFalsifier(event.target.value)}
            />
            <span className="field-hint">What would change your mind?</span>
          </div>
        </div>

        {rows.map((row, index) => (
          <fieldset
            key={index}
            className="panel"
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
          >
            <legend>Evidence {index + 1}</legend>
            <div className="field">
              <label htmlFor={`evidence-${index}-url`}>URL</label>
              <input
                id={`evidence-${index}-url`}
                type="url"
                value={row.url}
                onChange={(event) => handleUrlChange(index, event.target.value)}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`evidence-${index}-publisher`}>Publisher</label>
                <input
                  id={`evidence-${index}-publisher`}
                  value={row.publisher}
                  onChange={(event) => updateRow(index, { publisher: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor={`evidence-${index}-tier`}>Tier</label>
                <select
                  id={`evidence-${index}-tier`}
                  value={row.tier}
                  onChange={(event) =>
                    updateRow(index, { tier: event.target.value as SourceTier })
                  }
                >
                  {TIERS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`evidence-${index}-origin`}>Origin key</label>
                <input
                  id={`evidence-${index}-origin`}
                  value={row.originKey}
                  onChange={(event) => handleOriginKeyChange(index, event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`evidence-${index}-published`}>Published date</label>
                <input
                  id={`evidence-${index}-published`}
                  type="date"
                  value={row.publishedAt}
                  onChange={(event) => updateRow(index, { publishedAt: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`evidence-${index}-archive`}>Archive URL</label>
              <input
                id={`evidence-${index}-archive`}
                type="url"
                value={row.archiveUrl}
                onChange={(event) => updateRow(index, { archiveUrl: event.target.value })}
              />
              <span className="field-hint">Optional; must be an http(s) URL.</span>
            </div>
            <div className="field">
              <label htmlFor={`evidence-${index}-excerpt`}>Excerpt</label>
              <textarea
                id={`evidence-${index}-excerpt`}
                rows={2}
                value={row.excerpt}
                onChange={(event) => updateRow(index, { excerpt: event.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor={`evidence-${index}-relation`}>Relation</label>
                <select
                  id={`evidence-${index}-relation`}
                  value={row.relation}
                  onChange={(event) =>
                    updateRow(index, { relation: event.target.value as Relation })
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
                <label htmlFor={`evidence-${index}-strength`}>Strength</label>
                <select
                  id={`evidence-${index}-strength`}
                  value={row.strength}
                  onChange={(event) =>
                    updateRow(index, { strength: event.target.value as Strength })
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
            <div>
              <button type="button" onClick={() => removeRow(index)}>
                Remove evidence row
              </button>
            </div>
          </fieldset>
        ))}

        <div>
          <button type="button" onClick={addRow}>
            Add evidence row
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div>
          <button className="primary" type="submit" disabled={!canSave}>
            Save claim
          </button>
        </div>
      </form>
    </section>
  );
}
