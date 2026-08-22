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
