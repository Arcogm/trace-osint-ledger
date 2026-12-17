import { useEffect, useState } from 'react';
import SubjectList from './SubjectList';
import { getSubject } from '../db/repos';
import type { Subject } from '../domain/types';

type View = { kind: 'list' } | { kind: 'dossier'; subjectId: string };

export default function App() {
  const [view, setView] = useState<View>({ kind: 'list' });

  return (
    <div className="app">
      <header className="app-header">
        <h1>Trace</h1>
        <div className="header-actions">
          <button type="button" disabled>
            Export workspace
          </button>
          <button type="button" disabled>
            Import workspace
          </button>
        </div>
      </header>
      {view.kind === 'list' ? (
        <SubjectList onOpen={(subjectId) => setView({ kind: 'dossier', subjectId })} />
      ) : (
        <DossierStub subjectId={view.subjectId} onBack={() => setView({ kind: 'list' })} />
      )}
    </div>
  );
}

function DossierStub({ subjectId, onBack }: { subjectId: string; onBack: () => void }) {
  const [subject, setSubject] = useState<Subject | null>(null);

  useEffect(() => {
    let active = true;
    getSubject(subjectId).then((found) => {
      if (active) setSubject(found ?? null);
    });
    return () => {
      active = false;
    };
  }, [subjectId]);

  return (
    <main className="app-main">
      <div className="dossier-header">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <h2>{subject ? subject.name : 'Subject'}</h2>
      </div>
    </main>
  );
}
