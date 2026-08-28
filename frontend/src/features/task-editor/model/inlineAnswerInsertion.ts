/**
 * Module-level callback registry for inserting inline answers from
 * external callers (e.g. TaskAddBlockToolbar) into the currently
 * active rich-text editor.
 *
 * The TEXT node registers its callback when it enters editing mode;
 * the toolbar triggers it when "Поле ответа" is clicked.
 */

let activeInsertCallback: (() => void) | null = null;

export function registerInlineAnswerInsertion(callback: () => void): () => void {
  activeInsertCallback = callback;
  return () => {
    if (activeInsertCallback === callback) {
      activeInsertCallback = null;
    }
  };
}

export function triggerInlineAnswerInsertion(): boolean {
  if (activeInsertCallback) {
    activeInsertCallback();
    return true;
  }
  return false;
}
