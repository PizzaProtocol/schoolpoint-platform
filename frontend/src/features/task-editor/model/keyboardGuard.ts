/**
 * Returns true when the keyboard event originates from a text editing surface
 * where Delete/Backspace should modify text, not delete the canvas node.
 *
 * Covers: <input>, <textarea>, and [contenteditable] elements.
 */
export function isTextEditingTarget(e: KeyboardEvent): boolean {
  const target = e.target as HTMLElement | null;
  if (target == null) return false;
  if (target instanceof HTMLInputElement) return true;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target.getAttribute('contenteditable') != null) return true;
  return false;
}
