import { useCallback, useEffect, useState } from 'react';
import { loadDossier } from '../db/repos';
import type { Dossier } from '../domain/types';

export function useDossier(subjectId: string): {
  dossier: Dossier | null;
  error: string | null;
  reload: () => void;
} {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setDossier(null);
    setError(null);
  }, [subjectId]);

  useEffect(() => {
    let active = true;
    setError(null);
    loadDossier(subjectId).then(
      (loaded) => {
        if (active) setDossier(loaded);
      },
      (err) => {
        if (!active) return;
        setDossier(null);
        setError(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      active = false;
    };
  }, [subjectId, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { dossier, error, reload };
}
