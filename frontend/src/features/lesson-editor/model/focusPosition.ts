/**
 * Temporary storage for click-to-edit caret positioning.
 *
 * When a user clicks on a block to enter editing mode, we capture the
 * click coordinates (clientX/clientY) and store them keyed by blockId.
 * The editor then consumes these coordinates once when focusing, placing
 * the caret at the click position via caretPositionFromPoint /
 * caretRangeFromPoint.
 *
 * This is intentionally NOT part of the editor store (Zustand) because:
 * - It's transient UI state, not document state
 * - It must be consumed exactly once (on first focus after click)
 * - It doesn't need to trigger React re-renders
 */

interface ClickPosition {
  clientX: number;
  clientY: number;
  timestamp: number;
}

// Map: blockId -> ClickPosition
const clickPositions = new Map<string, ClickPosition>();

/** Maximum age of a stored click position (ms) — after this it's stale. */
const MAX_AGE_MS = 500;

/**
 * Store the click coordinates for a block that is about to be edited.
 * Called from the node's click/double-click handler BEFORE focusBlock().
 */
export function setEditClickPosition(blockId: string, clientX: number, clientY: number): void {
  clickPositions.set(blockId, { clientX, clientY, timestamp: Date.now() });
}

/**
 * Consume and remove the stored click position for a block.
 * Returns the position if it exists and is fresh, otherwise null.
 * Called from focusBlockEditor / EditableRichBlock when the editor mounts.
 */
export function consumeEditClickPosition(blockId: string): { clientX: number; clientY: number } | null {
  const pos = clickPositions.get(blockId);
  if (!pos) return null;
  if (Date.now() - pos.timestamp > MAX_AGE_MS) {
    clickPositions.delete(blockId);
    return null;
  }
  clickPositions.delete(blockId);
  return { clientX: pos.clientX, clientY: pos.clientY };
}

/**
 * Clear any stored position for a block (e.g., on explicit cancel).
 */
export function clearEditClickPosition(blockId: string): void {
  clickPositions.delete(blockId);
}

/**
 * Try to create a Range at the given viewport coordinates using the
 * modern caretPositionFromPoint / caretRangeFromPoint APIs.
 * Returns a Range if successful and the position falls inside the
 * given container element, otherwise null.
 */
export function rangeFromPoint(
  clientX: number,
  clientY: number,
  container: HTMLElement
): Range | null {
  if (typeof document === 'undefined') return null;

  let caretPosition: { offsetNode: Node; offset: number } | null = null;

  // Standard API (Firefox, Chrome 60+, Safari 13+)
  if ('caretPositionFromPoint' in document) {
    const cp = (document as any).caretPositionFromPoint(clientX, clientY);
    if (cp?.offsetNode) {
      caretPosition = { offsetNode: cp.offsetNode, offset: cp.offset };
    }
  }
  // Legacy WebKit API (older Safari, some mobile)
  else if ('caretRangeFromPoint' in document) {
    const range = (document as any).caretRangeFromPoint(clientX, clientY);
    if (range?.startContainer) {
      caretPosition = { offsetNode: range.startContainer, offset: range.startOffset };
    }
  }

  if (!caretPosition) return null;

  const { offsetNode, offset } = caretPosition;

  // Verify the position is inside our editable container
  if (!container.contains(offsetNode) && offsetNode !== container) {
    return null;
  }

  const range = document.createRange();
  try {
    range.setStart(offsetNode, offset);
    range.collapse(true);
    return range;
  } catch {
    return null;
  }
}
