// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAttempts, listDrillStates, listSubjects, loadDossier } from '../db/repos';
import type { Subject } from '../domain/types';
import DrillView from './DrillView';

vi.mock('../db/repos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/repos')>();
  return {
    ...actual,
    listSubjects: vi.fn(),
    loadDossier: vi.fn(),
    listAttempts: vi.fn(),
    listDrillStates: vi.fn(),
  };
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

const subject: Subject = {
  id: 'subject-1',
  kind: 'company',
  name: 'Acme Holdings',
  aliases: [],
  identifiers: {},
  scopeNote: 'Public company test subject',
  createdAt: '2026-12-01T00:00:00.000Z',
};

describe('DrillView', () => {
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
    const firstLoad = deferred<Subject[]>();
    const retryLoad = deferred<Subject[]>();
    vi.mocked(listAttempts).mockResolvedValue([]);
    vi.mocked(listDrillStates).mockResolvedValue([]);
    vi.mocked(loadDossier).mockResolvedValue({
      subject,
      claims: [],
      evidence: [],
      sources: [],
      resolutions: [],
    });
    vi.mocked(listSubjects)
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(retryLoad.promise);

    await act(async () => {
      root.render(
        <DrillView
          packs={[]}
          packsLoading={false}
          packsError={null}
          onRetryPacks={() => {}}
          onBack={() => {}}
        />,
      );
    });

    expect(listSubjects).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Loading drills…');

    await act(async () => {
      firstLoad.reject(new Error('Could not read drills: storage unavailable'));
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not read drills: storage unavailable',
    );
    expect(container.textContent).not.toContain('Nothing due.');
    const retryButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    );
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton?.click();
    });

    expect(listSubjects).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Loading drills…');

    await act(async () => {
      retryLoad.resolve([]);
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Nothing due. The training deck is clear, Agent.');
  });

  it('shows the pack load error and recovers when Retry is clicked', async () => {
    vi.mocked(listAttempts).mockResolvedValue([]);
    vi.mocked(listDrillStates).mockResolvedValue([]);
    vi.mocked(listSubjects).mockResolvedValue([]);
    const onRetryPacks = vi.fn();

    await act(async () => {
      root.render(
        <DrillView
          packs={[]}
          packsLoading={false}
          packsError="failed to load /packs/index.json (503)"
          onRetryPacks={onRetryPacks}
          onBack={() => {}}
        />,
      );
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'failed to load /packs/index.json (503)',
    );
    expect(container.textContent).not.toContain('Nothing due.');
    const retryButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    );
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton?.click();
    });

    expect(onRetryPacks).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.render(
        <DrillView
          packs={[]}
          packsLoading={false}
          packsError={null}
          onRetryPacks={onRetryPacks}
          onBack={() => {}}
        />,
      );
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Nothing due. The training deck is clear, Agent.');
  });
});
