import { PDF_FILE_ACCEPT } from './pdfValidation';

/**
 * One-click PDF flow: the palette/canvas toolbar creates an empty PDF block
 * and opens the native file picker immediately, so the user does not need a
 * second click inside the block.
 *
 * Browser user activation is mandatory for the native file picker: the
 * programmatic `input.click()` MUST run synchronously inside the toolbar
 * click handler. A deferred click (mount `useEffect`, `setTimeout`,
 * `requestAnimationFrame`, promise continuation) runs outside the transient
 * activation and Chrome rejects it with "File chooser dialog can only be
 * shown with a user activation."
 *
 * Therefore the picker input is owned by this module, not by the block
 * editor: `requestPdfPick` creates an ephemeral hidden `<input type="file">`,
 * clicks it synchronously, and records a per-block promise with the outcome.
 * The freshly created shell editor mounts (as before) and consumes that
 * promise — starting validation/upload needs no user activation, and the
 * editor itself never calls `input.click()` outside explicit user gestures
 * (dropzone click, Replace button).
 *
 * IMAGE/AUDIO keep their own `*PickRequest` modules untouched (out of scope).
 */

export type PdfPickOutcome = { readonly status: 'file'; readonly file: File } | { readonly status: 'cancelled' };

const pendingOutcomes = new Map<string, Promise<PdfPickOutcome>>();

function settle(input: HTMLInputElement, outcome: PdfPickOutcome, resolve: (outcome: PdfPickOutcome) => void): void {
  input.remove();
  resolve(outcome);
}

/**
 * Toolbar side: open the native PDF picker for the new block. MUST be called
 * synchronously from the user-gesture handler (palette / canvas Add menu) —
 * the `input.click()` below is the user-activation-sensitive call.
 *
 * Cancel semantics: dismissing the dialog resolves `{status: 'cancelled'}`;
 * the shell editor deletes the block only while it is still asset-less, so a
 * committed PDF is never affected.
 */
export function requestPdfPick(blockId: string): void {
  if (typeof document === 'undefined') return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = PDF_FILE_ACCEPT;
  input.hidden = true;
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;

  let settled = false;

  const outcome = new Promise<PdfPickOutcome>((resolve) => {
    const cleanup = (): void => {
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel as EventListener);
      window.removeEventListener('focus', onFocus, { once: true } as AddEventListenerOptions);
      if (input.isConnected) input.remove();
    };
    const onChange = (): void => {
      const file = input.files?.[0];
      cleanup();
      // Some browsers fire `change` with an empty file list on dismiss —
      // treat it exactly like the `cancel` event.
      if (settled) return;
      settled = true;
      settle(input, file != null ? { status: 'file', file } : { status: 'cancelled' }, resolve);
    };
    const onCancel = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      settle(input, { status: 'cancelled' }, resolve);
    };
    // Fallback for browsers that don't fire `cancel`: when the window
    // regains focus after the picker opens, assume the dialog was dismissed
    // without a selection. The delay allows `change` to fire first in
    // browsers that do support it.
    const onFocus = (): void => {
      setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          settle(input, { status: 'cancelled' }, resolve);
        }
      }, 300);
    };
    input.addEventListener('change', onChange);
    // `cancel` fires when the native dialog is dismissed without a choice.
    // If an exotic browser fires neither `change` nor `cancel`, the shell
    // simply stays as a clickable dropzone (retry or delete) — no crash, no
    // data loss.
    input.addEventListener('cancel', onCancel as EventListener);
    window.addEventListener('focus', onFocus, { once: true } as AddEventListenerOptions);
  });

  // A re-request for the same block replaces the stale one (rapid double
  // Add → PDF): each dialog owns its input, and native dialogs are modal so
  // the two picks settle strictly sequentially in practice.
  pendingOutcomes.set(blockId, outcome);
  // The input must be connected for the programmatic click to be trusted.
  document.body.appendChild(input);
  input.click();
}

/**
 * Editor side: returns the pending pick outcome for this block exactly once
 * (single-shot by construction), or `null` when no Add-flow pick was
 * requested (reload, committed block, duplicated block). Never opens the
 * picker itself.
 */
export function consumePdfPick(blockId: string): Promise<PdfPickOutcome> | null {
  const outcome = pendingOutcomes.get(blockId) ?? null;
  if (outcome != null) pendingOutcomes.delete(blockId);
  return outcome;
}
