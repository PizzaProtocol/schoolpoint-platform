import '@testing-library/jest-dom/vitest';

// jsdom does not provide ResizeObserver. React Flow uses it internally to
// measure nodes. Without this polyfill, CanvasViewport's ResizeObserver
// effect throws ReferenceError which surfaces as test failures.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

/**
 * Подмена fetch в тестовом окружении (vitest/jsdom) для загрузки
 * встраиваемого шрифта PT Sans. В браузере fetch работает с ?url-импортом
 * нативно; в vitest нет HTTP-сервера, поэтому перехватываем вызов fetch
 * к URL шрифта и читаем файл через fs.
 */
void (async () => {
  const fs = await import('fs');
  const path = await import('path');

  const FONT_PATH = path.resolve(
    process.cwd(),
    'src/features/pdf-form/assets/fonts/PT-Sans-Regular.ttf'
  );
  const FONT_BUFFER = fs.readFileSync(FONT_PATH);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes('PT-Sans-Regular.ttf')) {
      return Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        arrayBuffer: async () => FONT_BUFFER,
        headers: new Headers(),
      } as unknown as Response);
    }
    // Fall back to original fetch for other URLs
    if (originalFetch) {
      return originalFetch(input as RequestInfo);
    }
    return Promise.reject(new Error(`fetch not implemented for: ${url}`));
  }) as unknown as typeof fetch;
})();
