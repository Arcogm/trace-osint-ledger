// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pack } from '../domain/pack';
import { usePacks } from './usePacks';

const starterJson = JSON.stringify({
  version: 1,
  id: 'starter',
  title: 'Starter Pack',
  subject: {
    name: 'Cinderbrook Freight & Fabrication',
    kind: 'company',
    scopeNote: 'Synthetic test subject',
  },
  claims: [
    {
      id: 'claim-1',
      text: 'A test claim.',
      source: {
        publisher: 'Test Publisher',
        url: 'https://example.invalid/claim',
        publishedAt: '2024-01-01',
        excerpt: 'A test excerpt.',
      },
      truth: 'real',
      tellKind: null,
      tell: 'A test tell.',
    },
  ],
});

const importedPack: Pack = {
  version: 1,
  id: 'imported',
  title: 'Imported Pack',
  subject: {
    name: 'Imported Subject',
    kind: 'company',
    scopeNote: 'Synthetic imported subject',
  },
  claims: [],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function textResponse(text: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as Response;
}

type PacksState = ReturnType<typeof usePacks>;

describe('usePacks', () => {
  let container: HTMLDivElement;
  let root: Root;
  let state: PacksState;

  function Harness() {
    state = usePacks();
    return null;
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
  });

  it('shows the load error and loads packs when retry succeeds', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    const retryManifest = deferred<Response>();
    fetchMock
      .mockResolvedValueOnce(textResponse('', 500))
      .mockReturnValueOnce(retryManifest.promise)
      .mockResolvedValueOnce(textResponse(starterJson));

    await act(async () => {
      root.render(<Harness />);
    });

    expect(fetchMock).toHaveBeenCalledWith('/packs/index.json');
    expect(state.loading).toBe(false);
    expect(state.error).toBe('failed to load /packs/index.json (500)');
    expect(state.packs).toEqual([]);

    await act(async () => {
      state.retry();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();

    await act(async () => {
      retryManifest.resolve(textResponse('["starter.json"]'));
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith('/packs/starter.json');
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.packs).toHaveLength(1);
    expect(state.packs[0]?.id).toBe('starter');
  });

  it('keeps imported packs when a retry succeeds', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    fetchMock
      .mockResolvedValueOnce(textResponse('', 500))
      .mockResolvedValueOnce(textResponse('["starter.json"]'))
      .mockResolvedValueOnce(textResponse(starterJson));

    await act(async () => {
      root.render(<Harness />);
    });

    expect(state.error).toBe('failed to load /packs/index.json (500)');

    await act(async () => {
      state.addPack(importedPack);
    });

    expect(state.packs.map((pack) => pack.id)).toEqual(['imported']);

    await act(async () => {
      state.retry();
    });

    expect(state.error).toBeNull();
    expect(state.packs.map((pack) => pack.id)).toEqual(['starter', 'imported']);
    expect(state.packs[1]).toEqual(importedPack);
  });
});
