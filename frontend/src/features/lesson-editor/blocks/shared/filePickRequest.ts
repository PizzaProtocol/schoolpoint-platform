/**
 * Shared module-owned file picker for one-click block creation (IMAGE, PDF).
 *
 * Browser user activation is mandatory: `input.click()` MUST run synchronously
 * in the toolbar click handler. The picker input lives in module scope, not in
 * the block editor, so a node remount while the OS dialog is open cannot lose
 * the selected File.
 *
 * Some browsers (Safari, WebKit, embedded WebViews, certain Chromium builds)
 * do NOT fire the `cancel` event on `<input type="file">` when the user closes
 * the dialog without choosing a file. We add a `window.focus` fallback with a
 * delay to resolve `{ status: 'cancelled' }` if the promise is still pending.
 *
 * CRITICAL: the focus fallback MUST check `input.files?.length` before
 * resolving `cancelled`, because on slow devices/webviews the `change` event
 * may fire AFTER the focus event but before the fallback timer expires.
 */

export type FilePickOutcome =
  | { readonly status: 'file'; readonly file: File }
  | { readonly status: 'cancelled' };

/** Delay before focus-fallback resolves `cancelled` (ms). */
export const PICKER_FOCUS_FALLBACK_MS = 500;

interface FilePickOptions {
  accept: string;
}

/**
 * Opens the native file picker and returns a promise that resolves when the
 * user selects a file or dismisses the dialog.
 */
export function openModuleOwnedFilePicker(options: FilePickOptions): Promise<FilePickOutcome> {
  if (typeof document === 'undefined') {
    return Promise.resolve({ status: 'cancelled' });
  }

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = options.accept;
  input.hidden = true;
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;

  let settled = false;
  let focusTimer: ReturnType<typeof setTimeout> | undefined;

  const outcome = new Promise<FilePickOutcome>((resolve) => {
    const cleanup = (): void => {
      if (focusTimer !== undefined) {
        clearTimeout(focusTimer);
        focusTimer = undefined;
      }
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel as EventListener);
      window.removeEventListener('focus', onFocus);
      if (input.isConnected) input.remove();
    };
    const settle = (result: FilePickOutcome): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };
    const onChange = (): void => {
      const file = input.files?.[0];
      // Some browsers fire `change` with an empty list on dismissal.
      settle(file != null ? { status: 'file', file } : { status: 'cancelled' });
    };
    const onCancel = (): void => {
      settle({ status: 'cancelled' });
    };
    // Fallback for browsers that don't fire `cancel`: when the window
    // regains focus after the picker opens, assume the dialog was dismissed
    // without a selection. The delay allows `change` to fire first in
    // browsers that do support it. CRITICAL: check `input.files?.length`
    // before resolving `cancelled` because `change` may arrive late.
    const onFocus = (): void => {
      // Once is enough — the cleanup removes the listener on settle.
      window.removeEventListener('focus', onFocus);
      focusTimer = setTimeout(() => {
        focusTimer = undefined;
        if (settled) return;
        // If files are already present (change fired late or file selected
        // but change hasn't bubbled yet), do NOT resolve cancelled —
        // wait for the `change` event to settle the promise correctly.
        if (input.files != null && input.files.length > 0) return;
        settle({ status: 'cancelled' });
      }, PICKER_FOCUS_FALLBACK_MS);
    };
    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel as EventListener);
    window.addEventListener('focus', onFocus, { once: true });
  });

  // The input must be connected for the programmatic click to be trusted.
  document.body.appendChild(input);
  input.click();
  return outcome;
}
