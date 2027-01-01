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
