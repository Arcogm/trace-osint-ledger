import { useEffect, useState, type FormEvent } from 'react';
import { db } from '../db/db';
import { createSubject, deleteSubject, listSubjects } from '../db/repos';
import type { Subject, SubjectKind } from '../domain/types';

const SUBJECT_KINDS: SubjectKind[] = ['company', 'organization', 'politician', 'government_body'];

interface SubjectItem {
  subject: Subject;
  claimCount: number;
}

function parseIdentifiers(raw: string): Record<string, string> {
  const identifiers: Record<string, string> = {};
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry) continue;
    const equals = entry.indexOf('=');
    if (equals === -1) continue;
    const key = entry.slice(0, equals).trim();
    const value = entry.slice(equals + 1).trim();
    if (key) identifiers[key] = value;
  }
  return identifiers;
}

export default function SubjectList({
  onOpen,
  refreshKey = 0,
}: {
  onOpen: (id: string) => void;
  refreshKey?: number;
}) {
  const [items, setItems] = useState<SubjectItem[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SubjectKind>('company');
  const [aliases, setAliases] = useState('');
  const [identifiers, setIdentifiers] = useState('');
  const [scopeNote, setScopeNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  async function load() {
    setListError(null);
    try {
      const [subjects, claims] = await Promise.all([listSubjects(), db.claims.toArray()]);
      const counts = new Map<string, number>();
      for (const claim of claims) {
        counts.set(claim.subjectId, (counts.get(claim.subjectId) ?? 0) + 1);
      }
      setItems(
        subjects.map((subject) => ({
          subject,
          claimCount: counts.get(subject.id) ?? 0,
        })),
      );
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load subjects');
    }
  }

  useEffect(() => {
    void load();
  }, [refreshKey]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedScopeNote = scopeNote.trim();
    if (!trimmedName || !trimmedScopeNote) return;

    setError(null);
    try {
      await createSubject({
        kind,
        name: trimmedName,
        aliases: aliases
          .split(',')
          .map((alias) => alias.trim())
          .filter(Boolean),
        identifiers: parseIdentifiers(identifiers),
        scopeNote: trimmedScopeNote,
      });
      setName('');
      setAliases('');
      setIdentifiers('');
      setScopeNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create subject');
    }
  }

  async function handleDelete(subject: Subject, claimCount: number) {
    const claimLabel = `${claimCount} ${claimCount === 1 ? 'claim' : 'claims'}`;
    const confirmed = window.confirm(
      `Delete "${subject.name}"? This permanently removes the subject, its ${claimLabel}, evidence, resolutions, and drill progress.`,
    );
    if (!confirmed) return;

    setListError(null);
    try {
      await deleteSubject(subject.id);
      await load();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not delete subject');
    }
  }

  const canSubmit = name.trim().length > 0 && scopeNote.trim().length > 0;

  return (
    <main className="app-main">
      <section className="panel">
        <div className="panel-heading">
          <h2>New subject</h2>
          <span className="stamp stamp-amber">Unfiled</span>
        </div>
        <p className="panel-note">
          Open a case file on a public entity. Every claim needs a source you can trace.
        </p>
        <form className="subject-form" onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="subject-name">Name</label>
              <input
                id="subject-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="subject-kind">Kind</label>
              <select
                id="subject-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as SubjectKind)}
              >
                {SUBJECT_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="subject-aliases">Aliases</label>
            <input
              id="subject-aliases"
              value={aliases}
              onChange={(event) => setAliases(event.target.value)}
            />
            <span className="field-hint">Comma-separated.</span>
          </div>
          <div className="field">
            <label htmlFor="subject-identifiers">Identifiers</label>
            <input
              id="subject-identifiers"
              value={identifiers}
              onChange={(event) => setIdentifiers(event.target.value)}
            />
            <span className="field-hint">Comma-separated key=value pairs.</span>
          </div>
          <div className="field">
            <label htmlFor="subject-scope">Scope note</label>
            <input
              id="subject-scope"
              value={scopeNote}
              onChange={(event) => setScopeNote(event.target.value)}
              required
            />
            <span className="field-hint">One line on why this subject is in the public interest.</span>
          </div>
          {error ? <p className="error">{error}</p> : null}
          <div>
            <button className="primary" type="submit" disabled={!canSubmit}>
              Create subject
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <h2>Subjects</h2>
          <span className={`stamp ${items.length > 0 ? 'stamp-red' : 'stamp-muted'}`}>
            {items.length} {items.length === 1 ? 'file' : 'files'}
          </span>
        </div>
        {listError ? (
          <>
            <p className="error" role="alert">
              {listError}
            </p>
            <button type="button" onClick={() => void load()}>
              Retry
            </button>
          </>
        ) : null}
        {items.length === 0 ? (
          listError ? null : (
            <p className="muted">No subjects yet. The filing cabinet is empty.</p>
          )
        ) : (
          <ul className="subject-list">
            {items.map(({ subject, claimCount }, index) => (
              <li key={subject.id} className="subject-item">
                <button
                  type="button"
                  className="subject-row"
                  onClick={() => onOpen(subject.id)}
                >
                  <span className="case-number">File // {String(index + 1).padStart(2, '0')}</span>
                  <span className="subject-name">{subject.name}</span>
                  <span className="subject-kind">{subject.kind}</span>
                  <span className="subject-count">
                    {claimCount} {claimCount === 1 ? 'claim' : 'claims'}
                  </span>
                </button>
                <button
                  type="button"
                  className="subject-delete"
                  aria-label={`Delete ${subject.name}`}
                  onClick={() => void handleDelete(subject, claimCount)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
