// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDossier } from '../db/repos';
import type { Dossier } from '../domain/types';
import DossierView from './DossierView';

vi.mock('../db/repos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/repos')>();
  return { ...actual, loadDossier: vi.fn() };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const dossier: Dossier = {
  subject: {
    id: 'subject-1',
    kind: 'company',
    name: 'Acme Holdings',
    aliases: [],
    identifiers: {},
    scopeNote: 'Public company test subject',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  claims: [],
  evidence: [],
  sources: [],
  resolutions: [],
};

describe('DossierView', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it('shows the load error and recovers when Retry succeeds', async () => {
    const firstLoad = deferred<Dossier>();
    const retryLoad = deferred<Dossier>();
    vi.mocked(loadDossier)
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(retryLoad.promise);

    await act(async () => {
      root.render(<DossierView subjectId="subject-1" onBack={() => {}} />);
    });

    expect(loadDossier).toHaveBeenCalledWith('subject-1');
    expect(container.textContent).toContain('Loading dossier…');

    await act(async () => {
      firstLoad.reject(new Error('Unknown subject: subject-1'));
    });

    expect(container.querySelector('h2')?.textContent).toBe('Dossier unavailable');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Unknown subject: subject-1',
    );
    const retryButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    );
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton?.click();
    });

    expect(loadDossier).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Loading dossier…');

    await act(async () => {
      retryLoad.resolve(dossier);
    });

    expect(container.querySelector('h2')?.textContent).toBe('Acme Holdings');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
