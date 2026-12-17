import { useCallback, useEffect, useState } from 'react';
import { loadDossier } from '../db/repos';
import type { Dossier } from '../domain/types';

export function useDossier(subjectId: string): { dossier: Dossier | null; reload: () => void } {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setDossier(null);
  }, [subjectId]);

  useEffect(() => {
    let active = true;
    loadDossier(subjectId).then(
      (loaded) => {
        if (active) setDossier(loaded);
      },
      () => {
        if (active) setDossier(null);
      },
    );
    return () => {
      active = false;
    };
  }, [subjectId, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { dossier, reload };
}
