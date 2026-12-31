// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listAttempts } from '../db/repos';
import type { Attempt } from '../domain/types';
import type { Pack } from '../domain/pack';
import RedTeamView from './RedTeamView';

vi.mock('../db/repos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/repos')>();
  return { ...actual, listAttempts: vi.fn(), createAttempt: vi.fn() };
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

const pack: Pack = {
  version: 1,
  id: 'pack-1',
  title: 'Cinderbrook Freight',
  subject: {
    name: 'Cinderbrook Freight & Fabrication',
    kind: 'company',
    scopeNote: 'Synthetic test subject',
  },
  claims: [],
};

describe('RedTeamView', () => {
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
    const firstLoad = deferred<Attempt[]>();
    const retryLoad = deferred<Attempt[]>();
    vi.mocked(listAttempts)
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(retryLoad.promise);

    await act(async () => {
      root.render(
        <RedTeamView
          packs={[pack]}
          packsLoading={false}
          packsError={null}
          onRetryPacks={() => {}}
          onAddPack={() => {}}
          onBack={() => {}}
        />,
      );
    });

    expect(listAttempts).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstLoad.reject(new Error('Could not read attempts: storage unavailable'));
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not read attempts: storage unavailable',
    );
    const retryButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    );
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton?.click();
    });

    expect(listAttempts).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Loading attempts…');

    await act(async () => {
      retryLoad.resolve([]);
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Cinderbrook Freight');
    expect(container.textContent).toContain('No attempts yet.');
  });

  it('shows the pack load error and recovers when Retry is clicked', async () => {
    vi.mocked(listAttempts).mockResolvedValue([]);
    const onRetryPacks = vi.fn();

    await act(async () => {
      root.render(
        <RedTeamView
          packs={[]}
          packsLoading={false}
          packsError="failed to load /packs/index.json (503)"
          onRetryPacks={onRetryPacks}
          onAddPack={() => {}}
          onBack={() => {}}
        />,
      );
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'failed to load /packs/index.json (503)',
    );
    expect(container.textContent).not.toContain('No packs loaded.');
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
        <RedTeamView
          packs={[pack]}
          packsLoading={false}
          packsError={null}
          onRetryPacks={onRetryPacks}
          onAddPack={() => {}}
          onBack={() => {}}
        />,
      );
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Cinderbrook Freight');
  });
});
