/**
 * Keep the caret inside a block's editor.
 *
 * Entering editing happens mid-gesture (double click) or behind a closing
 * menu modal (Add flow): the autoFocus effect can be rejected or dropped —
 * React (StrictMode) and React Flow (node adoption when the block turns
 * non-draggable) may remount the editor right after it was focused, which
 * silently resets the focus to the body. `focusBlockEditor` therefore keeps
 * watching for the whole grace period: whenever the focus falls back to the
 * body it re-focuses the editor; a focus deliberately placed elsewhere (a
 * button, another editor) is never stolen.
 *
 * The editing surface may be a contenteditable (TEXT family) OR a native
 * form control (the MATH LaTeX TextField/textarea) — the first editable
 * surface inside the block host wins.
 */
export function focusBlockEditor(blockId: string, graceMs = 1500): void {
  const startedAt = performance.now();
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
      if (editable != null && active === document.body && active !== editable) {
        editable.focus();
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