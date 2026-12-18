import { loadBlockLayouts, placementFootprintForType } from './blockLayout';
import type { BlockLayout } from './blockLayout';
import { useEditorStore } from './editorStore';
import { usePdfPanelStore } from './pdfPanelStore';
import type { LessonBlock } from './types';

export {
  canMoveBlockDown,
  canMoveBlockUp,
  moveBlockUp,
  moveBlockDown,
} from './blockLayout';

/**
 * «Переместить выше / ниже» for canvas blocks (the move-up/move-down arrows).
 *
 * Position-only: the document order is NEVER changed. An earlier version
 * reordered the array, which made the moved card the FIRST block — the chain
 * then anchored it at `y = 0`, above the text/heading (the reported screenshot
 * bug). The arrow now keeps the card in its slot and docks its `position.y`
 * to the neighbour, exactly like the TEXT/HEADING chain formula:
 *  - «выше»: `y = prev.y + prev.height + STACK_GAP` (under the previous block);
 *  - «ниже»: `y = next.y - height - STACK_GAP` (above the next block).
 * The blocks after the card follow it (pull-up / push-down), so the chain
 * below stays attached instead of leaving the gap that started this task.
 *
 * Geometry lives in the pure `dockBlockToNeighbour` (`model/blockLayout`);
 * this module only resolves the REAL rendered heights and the current panel
 * expansion, then commits through one store action (one revision → one
 * autosave/undo step).
 */

/** Live rendered-size lookup (React Flow internal measurement). */
export interface StackMoveMeasure {
  (blockId: string): { width?: number | null; height?: number | null } | undefined;
}

type StackLayout = Pick<BlockLayout, 'width' | 'height'>;

/**
 * Conservative painted height of an IMAGE whose node has not been measured
 * yet: `MAX_IMAGE_DISPLAY_HEIGHT` + the editing-card chrome. This is the same
 * footprint the Add flow reserves (`placementFootprintForType('IMAGE')`), and
 * it is deliberately NOT the 320 × 240 collision floor — that floor is a
 * placeholder and would under-state a real picture by hundreds of pixels.
 */
export const MAX_IMAGE_STACK_FALLBACK_HEIGHT = placementFootprintForType('IMAGE', null).height;

export interface StackMoveOptions {
  /** Live rendered sizes from the canvas surface (`useBlockMeasurement`). */
  measure?: StackMoveMeasure;
  /**
   * Layout-overlay entries (manual resize / stored sizes). Defaults to the
   * current lesson's overlay; callers without a lesson switch to `null`.
   */
  layouts?: ReadonlyMap<string, StackLayout> | null;
}

function finitePositive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Per-block heights for `alignBlocksVertically`.
 *
 * Resolution order matches the rest of the layout code: LIVE measurement
 * (what the user actually sees) → stored overlay size → per-type floor. For
 * IMAGE the floor (320 × 240) is a placeholder, NOT the painted card — a
 * 760-wide landscape picture paints up to ~580 px tall. When the node has not
 * been measured yet the module bakes the documented max IMAGE footprint
 * instead of the floor, so the gap computed under the picture is never
 * several hundred pixels short.
 *
 * Pinned AUDIO passes through untouched in `alignBlocksVertically`; an entry
 * for it here is harmless (it consumes no chain space).
 */
export function collectStackHeights(
  blocks: ReadonlyArray<LessonBlock>,
  layouts: ReadonlyMap<string, StackLayout> | null | undefined,
  measure?: StackMoveMeasure,
): Map<string, number> {
  const heights = new Map<string, number>();
  for (const block of blocks) {
    const live = finitePositive(measure?.(block.id)?.height);
    const stored = finitePositive(layouts?.get(block.id)?.height);
    const height =
      live ??
      stored ??
      (block.type === 'IMAGE' ? MAX_IMAGE_STACK_FALLBACK_HEIGHT : null);
    if (height != null) heights.set(block.id, height);
  }
  return heights;
}

/**
 * Commits «Переместить выше» (`direction = -1`) / «Переместить ниже»
 * (`direction = 1`) for `blockId`.
 *
 * The document order is not touched: the card docks under its previous block
 * or above its next block inside its current slot. Read-only is a no-op (the
 * store action refuses too). `lessonId` is optional so preview/unit surfaces
 * without a lesson still work from live measurements; when it is absent
 * nothing is read from the overlay.
 */
export function commitMoveBlockVertically(
  blockId: string,
  delta: -1 | 1,
  lessonId?: number | string | null,
  options?: StackMoveOptions,
): void {
  const store = useEditorStore.getState();
  if (store.readOnly) return;
  const blocks = store.document.blocks;
  const layouts =
    options?.layouts ?? (lessonId != null ? loadBlockLayouts(lessonId) : null);
  const heights = collectStackHeights(blocks, layouts, options?.measure);
  // Expanded PDF/EPUB is painted in the side panel, not in the canvas chain:
  // its canvas node is hidden and the stack must use the expanded height.
  // Collapsed-inline returns the node to the canvas, so the id is cleared.
  const panel = usePdfPanelStore.getState();
  const expandedBlockId = panel.isCollapsed ? null : panel.expandedBlockId;
  store.dockBlockVertically(blockId, delta, heights, expandedBlockId);
}

/**
 * «Поднять блок выше» (↑): position-only — docks the block under its previous
 * VISUAL canvas neighbour (skipping DIVIDER and pinned AUDIO) and pulls the
 * suffix under its new bottom edge. The document array order is NOT changed
 * and there is no baselineY re-stack from the top of the document.
 */
export function commitMoveBlockUp(
  blockId: string,
  lessonId?: number | string | null,
  options?: StackMoveOptions,
): void {
  const store = useEditorStore.getState();
  if (store.readOnly) return;
  const blocks = store.document.blocks;
  const layouts =
    options?.layouts ?? (lessonId != null ? loadBlockLayouts(lessonId) : null);
  const heights = collectStackHeights(blocks, layouts, options?.measure);
  const panel = usePdfPanelStore.getState();
  const expandedBlockId = panel.isCollapsed ? null : panel.expandedBlockId;
  store.moveBlockUp(blockId, heights, expandedBlockId);
}

/**
 * «Опустить блок ниже» (↓): position-only — docks the block above its next
 * VISUAL canvas neighbour (skipping DIVIDER and pinned AUDIO) and pushes the
 * suffix down. The document array order is NOT changed and there is no
 * baselineY re-stack from the top of the document.
 */
export function commitMoveBlockDown(
  blockId: string,
  lessonId?: number | string | null,
  options?: StackMoveOptions,
): void {
  const store = useEditorStore.getState();
  if (store.readOnly) return;
  const blocks = store.document.blocks;
  const layouts =
    options?.layouts ?? (lessonId != null ? loadBlockLayouts(lessonId) : null);
  const heights = collectStackHeights(blocks, layouts, options?.measure);
  const panel = usePdfPanelStore.getState();
  const expandedBlockId = panel.isCollapsed ? null : panel.expandedBlockId;
  store.moveBlockDown(blockId, heights, expandedBlockId);
}
