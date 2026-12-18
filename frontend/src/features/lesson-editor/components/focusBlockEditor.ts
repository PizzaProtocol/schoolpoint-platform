import { consumeEditClickPosition, rangeFromPoint } from '../model/focusPosition';

/**
 * Keep the caret inside a block's editor.
 *
 * Entering editing happens mid-gesture (double click) or behind a closing
 * menu modal (Add flow): the autoFocus effect can be rejected or dropped —
 * React (StrictMode) and React Flow (node adoption when the block turns
 * non-draggable) may remount the editor right after it was focused, which
 * silently resets the focus to the body. `focusBlockEditor` therefore keeps
 * watching for a short grace period: whenever the focus falls back to the
 * body it re-focuses the editor; a focus deliberately placed elsewhere (a
 * button, another editor) is never stolen.
 *
 * The editing surface may be a contenteditable (TEXT family) OR a native
 * form control (the MATH LaTeX TextField/textarea) — the first editable
 * surface inside the block host wins.
 *
 * If a click position was captured for this blockId, we also try to
 * position the caret at that click location using caretPositionFromPoint /
 * caretRangeFromPoint. This is consumed exactly once — on the FIRST successful
 * focus+range application.
 */
export function focusBlockEditor(blockId: string, graceMs = 250): void {
  const startedAt = performance.now();
  let clickPos = consumeEditClickPosition(blockId);
  let caretPlaced = false;

  const attempt = (): void => {
    // Guard: the retry timer may fire after jsdom teardown (test env) or
    // outside a DOM context — never throw there, just stop retrying.
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    try {
      const host = document.querySelector<HTMLElement>(`[data-block-id="${blockId}"]`);
      const editable =
        host?.querySelector<HTMLElement>('[contenteditable="true"]') ??
        host?.querySelector<HTMLElement>('textarea, input:not([type="hidden"])');
      const active = document.activeElement;
      
      // Only act if focus fell back to body and we haven't placed caret yet
      if (editable != null && active === document.body && active !== editable) {
        // Use preventScroll to avoid page jump when focusing
        editable.focus({ preventScroll: true });

        // If we have a captured click position AND haven't placed caret yet,
        // try to place caret at click position ONCE.
        if (clickPos && editable.isConnected && !caretPlaced) {
          const range = rangeFromPoint(clickPos.clientX, clickPos.clientY, editable);
          if (range) {
            const selection = window.getSelection();
            if (selection) {
              selection.removeAllRanges();
              selection.addRange(range);
              caretPlaced = true;
              // Consume the click position so it's never used again
              clickPos = null;
            }
          } else {
            // Could not create range from point — still mark as placed to avoid retry
            caretPlaced = true;
            clickPos = null;
          }
        }
      }
      
      // If focus is already on the editable (or another intentional target) 
      // and we already placed the caret, we're done.
      if (caretPlaced && (active === editable || active !== document.body)) {
        return;
      }
    } catch {
      return;
    }
    if (performance.now() - startedAt < graceMs) {
      window.setTimeout(attempt, 16);
    }
  };
  attempt();
}
