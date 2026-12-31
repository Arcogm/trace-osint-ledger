import { useCallback, useEffect, useMemo, useState } from 'react';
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
  retry: () => void;
} {
  const [loadedPacks, setLoadedPacks] = useState<Pack[]>([]);
  const [importedPacks, setImportedPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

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
        setLoadedPacks(loaded);
        setError(null);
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
  }, [reloadToken]);

  const addPack = useCallback((pack: Pack) => {
    setImportedPacks((current) => {
      if (current.some((existing) => existing.id === pack.id)) {
        return current.map((existing) => (existing.id === pack.id ? pack : existing));
      }
      return [...current, pack];
    });
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadToken((token) => token + 1);
  }, []);

  const packs = useMemo(() => {
    const byId = new Map(loadedPacks.map((pack) => [pack.id, pack]));
    for (const pack of importedPacks) byId.set(pack.id, pack);
    return Array.from(byId.values());
  }, [loadedPacks, importedPacks]);

  return { packs, loading, error, addPack, retry };
}
