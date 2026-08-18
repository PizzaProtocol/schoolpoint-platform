import { createWithEqualityFn } from 'zustand/traditional';
import { useStore } from 'zustand';

/**
 * Transient math insertion preview state.
 *
 * When a MATH node is dragged over a TEXT node, this store tracks which
 * paragraph the cursor is nearest to and the calculated gap height.
 * The state exists ONLY during drag — it is cleared on drag stop.
 *
 * The gap is rendered declaratively inside the TEXT node's content area
 * (a spacer div between paragraphs). The TEXT node itself is never moved
 * or split — it remains a single React Flow node.
 */

export interface MathInsertionPreview {
  /** The TEXT block id that is the insertion target. */
  textBlockId: string;
  /** The paragraph index BEFORE which the gap appears. */
  paragraphIndex: number;
  /** The height of the insertion gap in pixels (MATH height + padding). */
  gapHeight: number;
  /** The MATH block id being dragged. */
  mathBlockId: string;
  /**
   * Screen-space Y coordinate of the gap's top boundary, captured BEFORE the
   * gap is rendered. This is the only reliable source for the drop position
   * because the gap shifts paragraphs below it, making post-render paragraph
   * getBoundingClientRect() incorrect for middle insertions.
   */
  gapScreenY: number;
  /**
   * Flow-space X coordinate of the dragged MATH node, captured from
   * node.position.x during drag. Preserves the horizontal position on drop
   * so MATH doesn't jump to the TEXT left edge.
   */
  mathFlowX: number;
  /**
   * Screen-space rectangle of the insertion gap, computed BEFORE the gap is
   * rendered. Used for visual alignment audit.
   */
  gapRect: { left: number; top: number; width: number; height: number };
  /**
   * Flow-space position where the gap should appear, computed from
   * screenToFlowPosition(gapRect.left, gapRect.top). This is the final
   * drop position AND the visual target for the CSS-transform-based
   * preview positioning (which does NOT touch controlled node positions).
   */
  gapFlowPos: { x: number; y: number };
}

interface MathInsertionState {
  /** Current insertion preview (null when no MATH is being dragged over TEXT). */
  preview: MathInsertionPreview | null;
  /** True when a MATH node is being dragged (regardless of whether it's over TEXT). */
  isMathDragging: boolean;
  /** The id of the MATH node currently being dragged. */
  draggingMathId: string | null;
  setPreview: (preview: MathInsertionPreview | null) => void;
  setDragging: (isDragging: boolean, mathId: string | null) => void;
  clearAll: () => void;
}

export const useMathInsertionStore = createWithEqualityFn<MathInsertionState>()(
  (set) => ({
    preview: null,
    isMathDragging: false,
    draggingMathId: null,
    setPreview: (preview) => set({ preview }),
    setDragging: (isDragging, mathId) => set({ isMathDragging: isDragging, draggingMathId: mathId }),
    clearAll: () => set({ preview: null, isMathDragging: false, draggingMathId: null }),
  }),
  Object.is,
);

/** Current insertion preview. */
export function useMathInsertionPreview(): MathInsertionPreview | null {
  return useStore(useMathInsertionStore, (state) => state.preview);
}

/** Whether a MATH node is currently being dragged. */
export function useIsMathDragging(): boolean {
  return useStore(useMathInsertionStore, (state) => state.isMathDragging);
}

/** The id of the MATH node currently being dragged (null when none). */
export function useMathDraggingId(): string | null {
  return useStore(useMathInsertionStore, (state) => state.draggingMathId);
}

/** Imperative access for drag handlers. */
export function setMathInsertionPreview(preview: MathInsertionPreview | null): void {
  useMathInsertionStore.getState().setPreview(preview);
}

export function setMathDragging(isDragging: boolean, mathId: string | null): void {
  useMathInsertionStore.getState().setDragging(isDragging, mathId);
}

export function clearMathInsertionAll(): void {
  useMathInsertionStore.getState().clearAll();
}
