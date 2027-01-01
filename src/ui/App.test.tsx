// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import App from './App';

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

const packError = 'failed to load /packs/index.json (503)';

function textResponse(text: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  } as Response;
}

describe('App pack wiring', () => {
  let container: HTMLDivElement;
  let root: Root;

  async function flush() {
    await act(async () => {
      for (let i = 0; i < 6; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });
  }

  function buttonByText(label: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === label,
    );
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    await db.delete();
    await db.open();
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

  it('clears the shared error across views when Retry succeeds from Drills', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    fetchMock
      .mockResolvedValueOnce(textResponse('', 503))
      .mockResolvedValueOnce(textResponse('["starter.json"]'))
      .mockResolvedValueOnce(textResponse(starterJson));

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/packs/index.json');

    await act(async () => {
      buttonByText('Red team')?.click();
    });
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(packError);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText('Drills')?.click();
    });
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(packError);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText('Retry')?.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith('/packs/starter.json');
    expect(container.querySelector('[role="alert"]')).toBeNull();

    await act(async () => {
      buttonByText('Red team')?.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Starter Pack');
  });

  it('keeps an imported pack selectable when Retry succeeds after the initial load failed', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    fetchMock
      .mockResolvedValueOnce(textResponse('', 503))
      .mockResolvedValueOnce(textResponse('["starter.json"]'))
      .mockResolvedValueOnce(textResponse(starterJson));

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText('Red team')?.click();
    });
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(packError);

    const fileInput = container.querySelector<HTMLInputElement>('input[aria-label="Pack file"]');
    if (!fileInput) throw new Error('missing pack file input');
    const importedJson = JSON.stringify({
      version: 1,
      id: 'imported',
      title: 'Imported Pack',
      subject: {
        name: 'Imported Subject',
        kind: 'company',
        scopeNote: 'Synthetic imported subject',
      },
      claims: [
        {
          id: 'imported-claim-1',
          text: 'An imported claim.',
          source: {
            publisher: 'Imported Publisher',
            url: 'https://example.invalid/imported',
            publishedAt: '2024-02-02',
            excerpt: 'An imported excerpt.',
          },
          truth: 'real',
          tellKind: null,
          tell: 'An imported tell.',
        },
      ],
    });

    await act(async () => {
      const file = new File([importedJson], 'imported.json', { type: 'application/json' });
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const selectBeforeRetry = container.querySelector<HTMLSelectElement>('#redteam-pack');
    expect(selectBeforeRetry?.value).toBe('imported');
    expect(
      Array.from(selectBeforeRetry?.options ?? []).map((option) => option.textContent),
    ).toEqual(['Imported Pack']);
    expect(container.textContent).toContain('Imported Subject');

    await act(async () => {
      buttonByText('Retry')?.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith('/packs/starter.json');
    expect(container.querySelector('[role="alert"]')).toBeNull();

    const select = container.querySelector<HTMLSelectElement>('#redteam-pack');
    expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual([
      'Starter Pack',
      'Imported Pack',
    ]);
    expect(select?.value).toBe('imported');
    expect(container.textContent).toContain('Imported Subject');

    await act(async () => {
      if (select) {
        select.value = 'starter';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await flush();

    expect(container.textContent).toContain('Cinderbrook Freight & Fabrication');

    await act(async () => {
      if (select) {
        select.value = 'imported';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await flush();

    expect(select?.value).toBe('imported');
    expect(container.textContent).toContain('Imported Subject');
  });

  it('clears the shared error across views when Retry succeeds from Red team', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    fetchMock
      .mockResolvedValueOnce(textResponse('', 503))
      .mockResolvedValueOnce(textResponse('["starter.json"]'))
      .mockResolvedValueOnce(textResponse(starterJson));

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/packs/index.json');

    await act(async () => {
      buttonByText('Drills')?.click();
    });
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(packError);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText('Red team')?.click();
    });
    await flush();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(packError);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttonByText('Retry')?.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenLastCalledWith('/packs/starter.json');
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Starter Pack');

    await act(async () => {
      buttonByText('Drills')?.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain('Nothing due. The training deck is clear, Agent.');
  });
});
