/**
 * Block layout overlay (client-side only).
 *
 * The lesson document contract (LESSON_DOCUMENT_RFC v3, backend JSON Schema)
 * defines a block as {id, type, version, data} with `additionalProperties:
 * false` — spatial position (x/y) and user-set size (width/height) are NOT
 * part of the canonical document and must never be persisted there. The
 * document stays the single source of truth for lesson content; this module
 * holds the editor-only spatial layout of blocks (React Flow node positions
 * and, since Task "Text node resize", user-resized node dimensions) as a thin
 * per-lesson overlay in localStorage.
 *
 * Rationale for localStorage: the backend has no layout endpoint and its
 * schema forbids position fields, so a cross-device layout store would
 * require a backend contract change (out of scope). The overlay survives a
 * refresh in the same browser, which is the editor requirement.
 *
 * `width`/`height` are optional: a block without them keeps its natural
 * content-driven size on the canvas; only after the user resizes a node do
 * its dimensions become part of the overlay.
 */

export interface BlockLayout {
  x: number;
  y: number;
  width?: number;
  height?: number;
  /**
   * Persistent MATH insertion relation (spatial-only, never part of the
   * document): when a MATH block is dropped between paragraphs of a TEXT
   * block, this records WHERE it lives so the TEXT renderer can keep a
   * permanent spacer at that paragraph boundary. The document content of the
   * TEXT block stays untouched — the spacer is layout-only. Removed when the
   * MATH block is dragged out of the TEXT block.
   */
  insertion?: {
    textBlockId: string;
    paragraphIndex: number;
    /**
     * Reserved spacer height (MATH height + INSERTION_PADDING) captured at
     * drop time. Deterministic floor for the persistent spacer: the first
     * post-drop frame (and a page reload) reserves the space immediately,
     * even before React Flow re-measures the rebuilt MATH node. Recomputed
     * whenever the MATH block is resized.
     */
    gapHeight?: number;
  };
}

/** Vertical padding around an inserted MATH block (preview gap + persistent spacer). */
export const INSERTION_PADDING = 16;

/** Fallback placement for blocks without a stored layout (fresh lesson). */
export const DEFAULT_BLOCK_POSITION: BlockLayout = { x: 160, y: 120 };

/** Cascade step used to move a placement away from an occupied spot. */
const PLACEMENT_STEP = 40;

/**
 * Picks an actual position for a NEW block: `base` (the viewport center) if
 * that spot is free, otherwise the first cascade offset `base + n * step`
 * that no existing block already occupies. Every block therefore gets its
 * OWN coordinates — two blocks can never share a position — while a single
 * new block still lands at the requested center. Returns a fresh object.
 */
export function findFreeBlockPlacement(
  layouts: ReadonlyMap<string, BlockLayout>,
  base: BlockLayout,
): BlockLayout {
  const occupied = (x: number, y: number): boolean => {
    for (const layout of layouts.values()) {
      if (layout.x === x && layout.y === y) return true;
    }
    return false;
  };
  let ring = 0;
  while (occupied(base.x + ring * PLACEMENT_STEP, base.y + ring * PLACEMENT_STEP)) ring += 1;
  return { x: base.x + ring * PLACEMENT_STEP, y: base.y + ring * PLACEMENT_STEP };
}

const LAYOUT_PREFIX = 'sp.lesson-editor.layout.v1.';

export function layoutStorageKey(lessonId: number): string {
  return `${LAYOUT_PREFIX}${lessonId}`;
}

/**
 * Reads the stored layout map for a lesson. Malformed/legacy payloads yield
 * an empty map (blocks fall back to `DEFAULT_BLOCK_POSITION`); entries with a
 * valid position keep it even when their optional size fields are garbage
 * (the node just keeps its content-driven size).
 */
export function loadBlockLayouts(lessonId: number): Map<string, BlockLayout> {
  const map = new Map<string, BlockLayout>();
  try {
    const raw = localStorage.getItem(layoutStorageKey(lessonId));
    if (raw == null) return map;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null || Array.isArray(parsed)) return map;
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value == null) continue;
      const { x, y, width, height, insertion } = value as {
        x?: unknown;
        y?: unknown;
        width?: unknown;
        height?: unknown;
        insertion?: unknown;
      };
      if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
        const layout: BlockLayout = { x, y };
        if (typeof width === 'number' && Number.isFinite(width) && width >= 0) layout.width = width;
        if (typeof height === 'number' && Number.isFinite(height) && height >= 0) layout.height = height;
        if (
          typeof insertion === 'object' &&
          insertion != null &&
          typeof (insertion as { textBlockId?: unknown }).textBlockId === 'string' &&
          typeof (insertion as { paragraphIndex?: unknown }).paragraphIndex === 'number' &&
          Number.isFinite((insertion as { paragraphIndex: number }).paragraphIndex) &&
          (insertion as { paragraphIndex: number }).paragraphIndex >= 0
        ) {
          const parsedInsertion: NonNullable<BlockLayout['insertion']> = {
            textBlockId: (insertion as { textBlockId: string }).textBlockId,
            paragraphIndex: (insertion as { paragraphIndex: number }).paragraphIndex,
          };
          const gapHeight = (insertion as { gapHeight?: unknown }).gapHeight;
          if (typeof gapHeight === 'number' && Number.isFinite(gapHeight) && gapHeight > 0) {
            parsedInsertion.gapHeight = gapHeight;
          }
          layout.insertion = parsedInsertion;
        }
        map.set(id, layout);
      }
    }
  } catch {
    /* unreadable storage → default layout */
  }
  return map;
}

/**
 * Persists a single block layout (React Flow flow coordinates plus the
 * optional user-resized dimensions). The whole entry is replaced: callers
 * that only move a block merge the stored size back in before saving (see
 * CanvasViewport), so a position drag never drops a resized width/height.
 */
export function saveBlockLayout(lessonId: number, blockId: string, layout: BlockLayout): void {
  try {
    const next = new Map(loadBlockLayouts(lessonId));
    next.set(blockId, {
      x: layout.x,
      y: layout.y,
      ...(layout.width !== undefined && { width: layout.width }),
      ...(layout.height !== undefined && { height: layout.height }),
      ...(layout.insertion !== undefined && { insertion: layout.insertion }),
    });
    localStorage.setItem(layoutStorageKey(lessonId), JSON.stringify(Object.fromEntries(next)));
  } catch {
    /* storage full/unavailable — layout is best-effort */
  }
}

/**
 * Removes the layout entry of a single block (no orphan layouts for deleted
 * blocks). Unknown ids are no-ops; dropping the last entry removes the whole
 * storage key instead of leaving an empty shell.
 */
export function removeBlockLayout(lessonId: number, blockId: string): void {
  try {
    const next = new Map(loadBlockLayouts(lessonId));
    if (!next.delete(blockId)) return;
    const remaining = Object.fromEntries(next);
    if (Object.keys(remaining).length === 0) {
      localStorage.removeItem(layoutStorageKey(lessonId));
    } else {
      localStorage.setItem(layoutStorageKey(lessonId), JSON.stringify(remaining));
    }
  } catch {
    /* storage full/unavailable — layout is best-effort */
  }
}

export function clearBlockLayouts(lessonId: number): void {
  try {
    localStorage.removeItem(layoutStorageKey(lessonId));
  } catch {
    /* ignore */
  }
}
