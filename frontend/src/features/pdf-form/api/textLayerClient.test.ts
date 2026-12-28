import { afterEach, describe, expect, it, vi } from 'vitest';

describe('textLayerClient E3 — backend proxy, auth, timeout/abort, errors', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    localStorage.clear();
  });

  it('calls same-origin /api/detect-text with Authorization header (never localhost:8000)', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    localStorage.setItem('sp.auth.access-token.v1', 'jwt-text-token');
    vi.resetModules();
    const payload = { document: { pageCount: 1, source: 'PDF_NATIVE', language: null }, pages: [], diagnostics: {} };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const { fetchTextLayer } = await import('./textLayerClient');
    const result = await fetchTextLayer(new Uint8Array([1, 2, 3]), 'doc.pdf');

    expect(result).toEqual(payload);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/detect-text');
    expect(url).not.toContain('localhost:8000');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer jwt-text-token' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('aborts on timeout and returns a user-facing timeout error', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    let observedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      observedSignal = init?.signal ?? undefined;
      observedSignal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);

    const { fetchTextLayer } = await import('./textLayerClient');
    await expect(fetchTextLayer(new Uint8Array([1]), 'doc.pdf', { timeoutMs: 10 }))
      .rejects.toMatchObject({
        name: 'DetectorRequestError',
        code: 'DETECTOR_TIMEOUT',
        message: expect.stringContaining('не ответил вовремя'),
      });
    expect(observedSignal?.aborted).toBe(true);
  });

  it('supports external cancellation via AbortSignal', async () => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    const { fetchTextLayer } = await import('./textLayerClient');
    const promise = fetchTextLayer(new Uint8Array([1]), 'doc.pdf', { signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });

  it.each([
    [413, 'FILE_TOO_LARGE', 'Файл слишком большой'],
    [422, 'INVALID_DOCUMENT', 'Файл повреждён'],
    [429, 'RATE_LIMITED', 'Слишком много запросов'],
    [502, 'DETECTOR_UNAVAILABLE', 'временно недоступен'],
    [504, 'DETECTOR_TIMEOUT', 'не ответил вовремя'],
  ])('maps HTTP %i to a clear error', async (status, code, expectedText) => {
    vi.stubEnv('VITE_PDF_DETECTOR_URL', '');
    vi.resetModules();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code, message: 'internal' }), { status }),
    ));
    const { fetchTextLayer } = await import('./textLayerClient');
    await expect(fetchTextLayer(new Uint8Array([1]), 'doc.pdf')).rejects.toMatchObject({
      status,
      code,
      message: expect.stringContaining(expectedText),
    });
  });
});
