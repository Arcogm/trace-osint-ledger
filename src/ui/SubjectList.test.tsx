// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSubject, listSubjects } from '../db/repos';
import type { Subject } from '../domain/types';
import SubjectList from './SubjectList';

vi.mock('../db/repos', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/repos')>();
  return { ...actual, listSubjects: vi.fn(), deleteSubject: vi.fn() };
});

vi.mock('../db/db', () => ({
  db: { claims: { toArray: vi.fn(async () => []) } },
}));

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

describe('SubjectList', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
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
    vi.restoreAllMocks();
  });

  it('shows the load error and recovers when Retry succeeds', async () => {
    const firstLoad = deferred<Subject[]>();
    const retryLoad = deferred<Subject[]>();
    vi.mocked(listSubjects)
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(retryLoad.promise);

    await act(async () => {
      root.render(<SubjectList onOpen={() => {}} />);
    });

    expect(listSubjects).toHaveBeenCalledTimes(1);

    await act(async () => {
      firstLoad.reject(new Error('Could not read subjects: storage unavailable'));
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not read subjects: storage unavailable',
    );
    expect(container.textContent).not.toContain('No subjects yet. The filing cabinet is empty.');
    const retryButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    );
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton?.click();
    });

    expect(listSubjects).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await act(async () => {
      retryLoad.resolve([subject]);
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Acme Holdings');
    expect(container.textContent).toContain('0 claims');
  });

  it('shows the delete error and recovers when a later delete succeeds', async () => {
    const initialLoad = deferred<Subject[]>();
    vi.mocked(listSubjects).mockReturnValueOnce(initialLoad.promise);

    await act(async () => {
      root.render(<SubjectList onOpen={() => {}} />);
    });

    expect(container.textContent).toContain('No subjects yet. The filing cabinet is empty.');

    await act(async () => {
      initialLoad.resolve([subject]);
    });

    expect(container.textContent).toContain('Acme Holdings');
    expect(container.textContent).toContain('0 claims');

    const deleteButton = () =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Delete Acme Holdings"]');

    const failedDelete = deferred<void>();
    vi.mocked(deleteSubject).mockReturnValueOnce(failedDelete.promise);

    await act(async () => {
      deleteButton()?.click();
    });

    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(deleteSubject).toHaveBeenCalledWith('subject-1');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Acme Holdings');

    await act(async () => {
      failedDelete.reject(new Error('Could not delete subject: storage unavailable'));
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not delete subject: storage unavailable',
    );
    expect(container.textContent).toContain('Acme Holdings');

    const succeededDelete = deferred<void>();
    const reload = deferred<Subject[]>();
    vi.mocked(deleteSubject).mockReturnValueOnce(succeededDelete.promise);
    vi.mocked(listSubjects).mockReturnValueOnce(reload.promise);

    await act(async () => {
      deleteButton()?.click();
    });

    expect(deleteSubject).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await act(async () => {
      succeededDelete.resolve(undefined);
    });

    expect(listSubjects).toHaveBeenCalledTimes(2);

    await act(async () => {
      reload.resolve([]);
    });

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).not.toContain('Acme Holdings');
    expect(container.textContent).toContain('No subjects yet. The filing cabinet is empty.');
  });
});
