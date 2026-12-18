import { useCallback, useEffect, useState } from 'react';
import { parsePack, parsePackManifest, type Pack } from '../domain/pack';

async function fetchText(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`failed to load ${path} (${response.status})`);
  return response.text();
}

export function usePacks(): {
  packs: Pack[];
  loading: boolean;
  error: string | null;
  addPack: (pack: Pack) => void;
} {
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const manifest = parsePackManifest(await fetchText('/packs/index.json'));
        const loaded: Pack[] = [];
        for (const filename of manifest) {
          loaded.push(parsePack(await fetchText(`/packs/${filename}`)));
        }
        if (!active) return;
        setPacks(loaded);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, []);

  const addPack = useCallback((pack: Pack) => {
    setPacks((current) => {
      if (current.some((existing) => existing.id === pack.id)) {
        return current.map((existing) => (existing.id === pack.id ? pack : existing));
      }
      return [...current, pack];
    });
  }, []);

  return { packs, loading, error, addPack };
}
