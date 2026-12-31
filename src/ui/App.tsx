import { useRef, useState, type ChangeEvent } from 'react';
import { exportWorkspace, importWorkspace } from '../db/repos';
import { parseWorkspace, serializeWorkspace } from '../domain/workspace';
import DossierView from './DossierView';
import DrillView from './DrillView';
import RedTeamView from './RedTeamView';
import SubjectList from './SubjectList';
import { usePacks } from './usePacks';

type View =
  | { kind: 'list' }
  | { kind: 'dossier'; subjectId: string }
  | { kind: 'drills' }
  | { kind: 'redteam' };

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

export default function App() {
  const { packs, loading: packsLoading, error: packsError, addPack, retry } = usePacks();
  const [view, setView] = useState<View>({ kind: 'list' });
  const [listRefresh, setListRefresh] = useState(0);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeSection: 'subjects' | 'drills' | 'redteam' =
    view.kind === 'drills' ? 'drills' : view.kind === 'redteam' ? 'redteam' : 'subjects';

  async function handleExportWorkspace() {
    setWorkspaceError(null);
    setWorkspaceNotice(null);
    try {
      const workspace = await exportWorkspace();
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(
        `tracey-workspace-${date}.json`,
        serializeWorkspace(workspace),
        'application/json',
      );
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      input.value = '';
      return;
    }

    setWorkspaceError(null);
    setWorkspaceNotice(null);
    try {
      const text = await file.text();
      const workspace = parseWorkspace(text);
      await importWorkspace(workspace);
      setView({ kind: 'list' });
      setListRefresh((count) => count + 1);
      setWorkspaceNotice('Workspace imported.');
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : String(err));
    } finally {
      input.value = '';
    }
  }

  return (
    <div className="app">
      <div className="app-topbar">
        <p className="classification-banner">Top secret // Eyes only // Noforn // Station 7</p>
        <header className="app-header">
          <div className="brand">
            <p className="brand-eyebrow">Central Archive · Station 7 · Est. 1963</p>
            <div className="brand-line">
              <h1>Tracey</h1>
              <span className="stamp stamp-gold">Field Ledger</span>
            </div>
            <p className="brand-tagline">
              OSINT evidence dossiers · Eyes only · Do not remove from station
            </p>
          </div>
          <div className="header-actions">
            <nav className="nav-cluster" aria-label="Sections">
              <button
                type="button"
                className={activeSection === 'subjects' ? 'nav-active' : undefined}
                aria-current={activeSection === 'subjects' ? 'page' : undefined}
                onClick={() => setView({ kind: 'list' })}
              >
                Subjects
              </button>
              <button
                type="button"
                className={activeSection === 'drills' ? 'nav-active' : undefined}
                aria-current={activeSection === 'drills' ? 'page' : undefined}
                onClick={() => setView({ kind: 'drills' })}
              >
                Drills
              </button>
              <button
                type="button"
                className={activeSection === 'redteam' ? 'nav-active' : undefined}
                aria-current={activeSection === 'redteam' ? 'page' : undefined}
                onClick={() => setView({ kind: 'redteam' })}
              >
                Red team
              </button>
            </nav>
            <div className="io-cluster">
              <button type="button" onClick={() => void handleExportWorkspace()}>
                Export workspace
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                Import workspace
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(event) => void handleImportFile(event)}
                style={{ display: 'none' }}
                aria-label="Workspace file"
              />
            </div>
          </div>
        </header>
      </div>
      {workspaceError || workspaceNotice ? (
        <div className="app-alerts">
          {workspaceError ? (
            <p className="error app-alert" role="alert">
              {workspaceError}
            </p>
          ) : null}
          {workspaceNotice ? (
            <p className="muted app-alert" role="status">
              {workspaceNotice}
            </p>
          ) : null}
        </div>
      ) : null}
      {view.kind === 'list' ? (
        <SubjectList
          refreshKey={listRefresh}
          onOpen={(subjectId) => setView({ kind: 'dossier', subjectId })}
        />
      ) : view.kind === 'drills' ? (
        <DrillView
          packs={packs}
          packsLoading={packsLoading}
          packsError={packsError}
          onRetryPacks={retry}
          onBack={() => setView({ kind: 'list' })}
        />
      ) : view.kind === 'redteam' ? (
        <RedTeamView
          packs={packs}
          packsLoading={packsLoading}
          packsError={packsError}
          onRetryPacks={retry}
          onAddPack={addPack}
          onBack={() => setView({ kind: 'list' })}
        />
      ) : (
        <DossierView subjectId={view.subjectId} onBack={() => setView({ kind: 'list' })} />
      )}
      <footer className="app-footer">
        <span>Property of Tracey Station // File 00-7-3</span>
        <span>Shred after reading</span>
      </footer>
    </div>
  );
}
