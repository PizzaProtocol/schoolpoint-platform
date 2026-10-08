import { afterEach, describe, expect, it, vi } from 'vitest';
import { installGlobalErrorHandlers } from './globalErrorHandlers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('installGlobalErrorHandlers', () => {
  it('adds listeners once for overlapping installs and removes them after the last release', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const releaseFirst = installGlobalErrorHandlers();
    const releaseSecond = installGlobalErrorHandlers();

    const errorAdds = addSpy.mock.calls.filter((c) => c[0] === 'error');
    const rejectionAdds = addSpy.mock.calls.filter((c) => c[0] === 'unhandledrejection');
    expect(errorAdds).toHaveLength(1);
    expect(rejectionAdds).toHaveLength(1);

    // Listeners must survive until the LAST holder releases.
    releaseFirst();
    expect(removeSpy).not.toHaveBeenCalled();

    releaseSecond();
    const errorRemoves = removeSpy.mock.calls.filter((c) => c[0] === 'error');
    const rejectionRemoves = removeSpy.mock.calls.filter((c) => c[0] === 'unhandledrejection');
    expect(errorRemoves).toHaveLength(1);
    expect(rejectionRemoves).toHaveLength(1);
    expect(errorRemoves[0][1]).toBe(errorAdds[0][1]);
    expect(rejectionRemoves[0][1]).toBe(rejectionAdds[0][1]);
  });

  it('removes the real listeners when the first holder releases before the second', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const releaseFirst = installGlobalErrorHandlers();
    const releaseSecond = installGlobalErrorHandlers();

    // Dangerous order: the first-installed holder releases while the second
    // is still active, then the second releases last.
    releaseFirst();
    expect(removeSpy).not.toHaveBeenCalled();

    releaseSecond();
    const errorAdds = addSpy.mock.calls.filter((c) => c[0] === 'error');
    const errorRemoves = removeSpy.mock.calls.filter((c) => c[0] === 'error');
    expect(errorRemoves).toHaveLength(1);
    // The removed listener must be the one that was actually added —
    // with per-call closures this pair mismatched and the listener leaked.
    expect(errorRemoves[0][1]).toBe(errorAdds[0][1]);
  });

  it('ignores a double release without dropping the ref-count below zero', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const release = installGlobalErrorHandlers();
    release();
    release();
    const errorRemoves = removeSpy.mock.calls.filter((c) => c[0] === 'error');
    expect(errorRemoves).toHaveLength(1);
  });

  it('suppresses only extension-signature errors and leaves ours alone', () => {
    const release = installGlobalErrorHandlers();
    try {
    // NOTE: the page-level handler classifies `event.error ?? event.message`,
    // so the signature must be inside the message itself for a bare event.
    const extensionEvent = new ErrorEvent('error', {
      message: 'Script error at chrome-extension://abc/content.js:18:3',
    });
    const preventSpy = vi.spyOn(extensionEvent, 'preventDefault');
    window.dispatchEvent(extensionEvent);
    expect(preventSpy).toHaveBeenCalled();

    const ownEvent = new ErrorEvent('error', { message: 'our bug', filename: 'https://app/main.tsx' });
    const ownPreventSpy = vi.spyOn(ownEvent, 'preventDefault');
    window.dispatchEvent(ownEvent);
    expect(ownPreventSpy).not.toHaveBeenCalled();
    } finally {
      release();
    }
  });
});
