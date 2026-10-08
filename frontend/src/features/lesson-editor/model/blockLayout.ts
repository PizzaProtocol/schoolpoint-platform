/**
 * Block layout overlay (client-side).
 *
 * Spatial position (x/y) is CANONICAL document state: every block in the
 * lesson document carries `position` and it is persisted in
 * lesson_document.content JSONB (see model/types.ts + model/adapters.ts), so
 * coordinates survive reload on any device. The x/y this module stores is a
 * TRANSIENT mirror ONLY: the canvas adapter positions a node from
 * block.position and consults the overlay position exclusively while a block
 * is inside an ACTIVE drag gesture (live frames, see model/canvasAdapter +
 * CanvasViewport.liveDragIdsRef) — a stale/legacy entry is never applied
 * over the document at rest. This module holds:
 *  - block size (width/height) — written at creation with the block's
 *    canonical initial size and overwritten by every user resize;
 *  - the persistent MATH insertion relation (spatial-only, derived from where
 *    a MATH block was dropped inside a TEXT block);
 *  - live drag frames (React Flow position changes arrive per frame) so a
 *    gesture tracks the pointer; drag-stop commits the final position into
 *    the document and the overlay x/y becomes irrelevant until the next
 *    gesture. Entries left by older builds (before position became document
 *    state) are inert legacy data.
 *
 * `width`/`height` are optional, and that is what makes older blocks and
 * non-canvas callers safe: a block created on the canvas always gets its
 * canonical initial size (TEXT_NODE_INITIAL_* for TEXT) written here by
 * CanvasViewport, so the exact size is part of the overlay from the first
 * frame instead of being derived from content. A block WITHOUT stored
 * dimensions (older documents, converted/duplicated blocks) keeps a
 * content-driven size, which the node renderer floors via
 * TEXT_NODE_MIN_WIDTH/TEXT_NODE_MIN_HEIGHT.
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

/**
 * Content equality for a single layout entry.
 *
 * FIX: Map identity is not a change signal — a recreated Map with identical
 * entries must be treated as a no-op, otherwise the canvas projection effect
 * (which depends on the `layouts` Map reference) retriggers on every
 * `new Map(prev)` and closes the layouts → setNodes → onNodesChange →
 * setLayouts render loop (notably on PDF provider mounts in StrictMode).
 */
export function isSameBlockLayout(a: BlockLayout | undefined, b: BlockLayout | undefined): boolean {
  if (Object.is(a, b)) return true;
  if (a == null || b == null) return false;
  if (a.x !== b.x || a.y !== b.y) return false;
  if ((a.width ?? undefined) !== (b.width ?? undefined)) return false;
  if ((a.height ?? undefined) !== (b.height ?? undefined)) return false;
  const ai = a.insertion;
  const bi = b.insertion;
  if (Object.is(ai, bi)) return true;
  if (ai == null || bi == null) return false;
  return (
    ai.textBlockId === bi.textBlockId &&
    ai.paragraphIndex === bi.paragraphIndex &&
    (ai.gapHeight ?? undefined) === (bi.gapHeight ?? undefined)
  );
}

/**
 * Deep comparison of the layout overlay content.
 *
 * FIX: ignores reactive Map recreations without real data changes, so the
 * projection effect can skip `deriveStableNodes`/`setNodes` when only the
 * Map reference changed (PDF ResizeObserver churn, StrictMode remounts).
 */
export function areLayoutMapsEqual(
  a: ReadonlyMap<string, BlockLayout>,
  b: ReadonlyMap<string, BlockLayout>,
): boolean {
  if (Object.is(a, b)) return true;
  if (a.size !== b.size) return false;
  for (const [id, la] of a) {
    const lb = b.get(id);
    if (lb === undefined || !isSameBlockLayout(la, lb)) return false;
  }
  return true;
}

/** Fallback placement for blocks without a stored layout (fresh lesson). */
export const DEFAULT_BLOCK_POSITION: BlockLayout = { x: 160, y: 120 };

/** Cascade step used to move a placement away from an occupied spot. */
export const PLACEMENT_STEP = 40;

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

export function layoutStorageKey(lessonId: number | string): string {
  return `${LAYOUT_PREFIX}${lessonId}`;
}

/**
 * Reads the stored layout map for a lesson. Malformed/legacy payloads yield
 * an empty map (blocks fall back to `DEFAULT_BLOCK_POSITION`); entries with a
 * valid position keep it even when their optional size fields are garbage
 * (the node just keeps its content-driven size).
 * Strict sanitization: NaN / non-finite coordinates are replaced with
 * DEFAULT_BLOCK_POSITION and persisted as clean defaults on next save.
 */
export function loadBlockLayouts(lessonId: number | string): Map<string, BlockLayout> {
  const map = new Map<string, BlockLayout>();
  let needsCleanup = false;
  let parsed: unknown = null;
  try {
    const raw = localStorage.getItem(layoutStorageKey(lessonId));
    if (raw == null) return map;
    parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed == null || Array.isArray(parsed)) return map;
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'object' || value == null) {
        map.set(id, { ...DEFAULT_BLOCK_POSITION });
        needsCleanup = true;
        continue;
      }
      const { x, y, width, height, insertion } = value as {
        x?: unknown;
        y?: unknown;
        width?: unknown;
        height?: unknown;
        insertion?: unknown;
      };
      // Строгая проверка конечности — NaN === NaN даёт false, поэтому
      // без Number.isFinite на каждом кадре генерируются новые объекты нод
      // и <StoreUpdater> уходит в Maximum update depth exceeded.
      if (
        typeof x === 'number' &&
        Number.isFinite(x) &&
        typeof y === 'number' &&
        Number.isFinite(y) &&
        x > -10000 &&
        y > -10000 &&
        x < 50000 &&
        y < 50000
      ) {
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
      } else {
        // Битая координата (NaN, null, Infinity или экстремальный дрейф) — сбрасываем в дефолт
        map.set(id, { ...DEFAULT_BLOCK_POSITION });
        needsCleanup = true;
      }
    }
  } catch {
    /* unreadable storage → default layout */
    return map;
  }
  // Самовосстановление хранилища: перезаписываем битые записи дефолтами
  if (needsCleanup && parsed != null && typeof parsed === 'object') {
    try {
      const cleaned = Object.fromEntries(map);
      localStorage.setItem(layoutStorageKey(lessonId), JSON.stringify(cleaned));
    } catch {
      /* storage full/unavailable — best-effort */
    }
  }
  return map;
}

/**
 * Persists a single block layout (React Flow flow coordinates plus the
 * block's stored dimensions (canonical initial size, or a later user resize).
 * The whole entry is replaced: callers
 * that only move a block merge the stored size back in before saving (see
 * CanvasViewport), so a position drag never drops a resized width/height.
 * Санитаризация: NaN / Infinity сохраняются как DEFAULT_BLOCK_POSITION.
 */
export function saveBlockLayout(lessonId: number | string, blockId: string, layout: BlockLayout): void {
  try {
    const sanitized: BlockLayout = {
      x: Number.isFinite(layout.x) ? layout.x : DEFAULT_BLOCK_POSITION.x,
      y: Number.isFinite(layout.y) ? layout.y : DEFAULT_BLOCK_POSITION.y,
      ...(typeof layout.width === 'number' && Number.isFinite(layout.width) && layout.width >= 0 ? { width: layout.width } : {}),
      ...(typeof layout.height === 'number' && Number.isFinite(layout.height) && layout.height >= 0 ? { height: layout.height } : {}),
      ...(layout.insertion !== undefined ? { insertion: layout.insertion } : {}),
    };
    // Дополнительная проверка на экстремальный дрейф
    if (sanitized.x < -10000 || sanitized.y < -10000 || sanitized.x > 50000 || sanitized.y > 50000) {
      sanitized.x = DEFAULT_BLOCK_POSITION.x;
      sanitized.y = DEFAULT_BLOCK_POSITION.y;
    }
    const previous = loadBlockLayouts(lessonId);
    const next = new Map(previous);
    next.set(blockId, sanitized);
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
export function removeBlockLayout(lessonId: number | string, blockId: string): void {
  try {
    const previous = loadBlockLayouts(lessonId);
    const next = new Map(previous);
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

export function clearBlockLayouts(lessonId: number | string): void {
  try {
    localStorage.removeItem(layoutStorageKey(lessonId));
  } catch {
    /* ignore */
  }
}
