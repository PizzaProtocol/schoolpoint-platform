import {
  CONTENT_ORIGIN_POSITION,
  STACK_GAP,
  loadBlockLayouts,
  saveBlockLayout,
  visiblePaneInterior,
  blockFootprint,
  conservativeRects,
  firstFreeRowAtX,
  firstFreeSlotInPane,
} from '../../model/blockLayout';
import type { BlockRect, BlockSize, BlockFootprint } from '../../model/blockLayout';
import { isPinnedAudioBlock } from '../../model/canvasAdapter';
import { useEditorStore } from '../../model/editorStore';
import type { LessonBlock } from '../../model/types';

/** Geometry input for move-to-top: canonical position + footprint. */
export interface MoveToTopRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MoveToTopTarget {
  x: number;
  y: number;
}

/**
 * Footprint of ONE canvas block for the move-to-top collision scan.
 *
 * Re-exported from the shared geometry module (`model/blockLayout.ts`) so the
 * Add flow and the move-to-top command reserve the SAME rectangles.
 */
export type { BlockFootprint };

/**
 * Optional caller context for `commitMoveToTop`.
 *
 * `pinned` marks a card that renders in the editor-level pinned flex band
 * (SENTENCE_BUILDER), not as a canvas node. Its visual order is
 * `block.position.y` (flex `order`), so "up" means a strictly smaller `y` —
 * the canvas first-free-row rule would move it BELOW the top block instead.
 * The pinned branch therefore places it above the current top row and keeps
 * `x` unchanged (the band is flex-centred; the hidden canvas anchor must not
 * be shifted horizontally).
 */
export interface MoveToTopOptions {
  pinned?: boolean;
  /**
   * Visible React Flow pane in FLOW coordinates at the moment of the click
   * (`visiblePaneRect(reactFlow.getViewport(), paneWidthPx, paneHeightPx)`).
   * The canvas command starts at this rectangle's padded top-left corner, so
   * its result is independent of the card's previous x, the current pan/zoom
   * and the editor page/sidebar geometry. `null`/omitted (preview, unit
   * surfaces without a live viewport) keeps the legacy content-origin
   * fallback.
   */
  visible?: BlockRect | null;
  /**
   * FALSE when a block paints NO card in the canvas flow space.
   *
   * Three planes share the document: the canvas (React Flow nodes), the
   * overlay (the interactive PDF/Image cards painted outside the transformed
   * viewport) and the editor-level pinned band (a flex sibling of the canvas).
   * A block that only lives in the pinned band — or the panel's expanded PDF,
   * whose canvas node is `display: none` — keeps a DOCUMENT position that
   * describes nothing in the working area. Such a block must not act as a
   * collision obstacle, otherwise the moved card is pushed down by an obstacle
   * the user cannot see.
   *
   * Default: every block is treated as a canvas block (the legacy behaviour —
   * preview / unit surfaces have no canvas geometry at all).
   */
  isCanvasBlock?: (blockId: string) => boolean;
}

/**
 * Live rendered footprint of a canvas block (React Flow internal
 * `nodeLookup[id].measured`, in flow units), exposed by the canvas surface.
 *
 * Geometry commands use it so the target is computed from the size of the card
 * the user actually sees — not the per-type floor. A content-driven card
 * taller than its floor would otherwise be placed from a smaller assumed
 * height and overlap its neighbour once painted. Surfaces rendered outside the
 * editor (preview) have no lookup and fall back to the overlay size / floor.
 */
export type MoveToTopMeasure = (blockId: string) => BlockSize | undefined;

function isFiniteRect(rect: MoveToTopRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width >= 0 &&
    rect.height >= 0
  );
}

/**
 * Returns the commit target, or `null` when the card already sits there.
 * A non-finite stored position is always corrected (never treated as a no-op).
 */
function targetOrNull(moving: MoveToTopRect, x: number, y: number): MoveToTopTarget | null {
  const hasFinitePosition = Number.isFinite(moving.x) && Number.isFinite(moving.y);
  if (hasFinitePosition && x === moving.x && y === moving.y) return null;
  return { x, y };
}

/**
 * Pure resolver for «Переместить наверх» (canvas working-area contract).
 *
 * The command places the card at the START of the CURRENTLY VISIBLE canvas:
 * `visible.x + INSERTION_PADDING`, `visible.y + INSERTION_PADDING` in flow
 * coordinates (`visiblePaneInterior`), then scans DOWN for the first free row.
 *
 * Why not the canonical content origin (`x = 0`): that is a DOCUMENT
 * coordinate, not a screen coordinate. After a pan/zoom the content origin can
 * sit off-screen (often under the global sidebar), so a card moved to `x = 0`
 * looked "left" but was partially hidden. The live visible-pane rectangle is
 * derived from the React Flow pane DOM (`visiblePaneRect`), which already
 * excludes the sidebar, lesson header, pinned dock and toolbar; inverting the
 * viewport transform makes the result independent of the card's previous x,
 * the current pan and the zoom.
 *
 * Collision handling without moving other blocks: starting at the visible
 * top-left inset, the candidate is pushed below the bottom edge of every rect
 * it overlaps, plus `STACK_GAP` (16), and the check repeats. The card therefore
 * lands on the first free row:
 * - start free → the visible top-left inset;
 * - start occupied → directly below the lowest block that would be overlapped,
 *   with the standard gap;
 * - a lower block inside the candidate's span → below that block too;
 * - the first free row would leave the pane → search the visible interior
 *   top-left-first (including free columns created by different card widths)
 *   so the whole card stays inside when such a slot exists.
 *
 * If the pane physically cannot hold the footprint without overlapping a
 * neighbour (for example a card taller than the pane), the resolver keeps the
 * free row BELOW the existing content instead of clamping the card back into
 * the neighbour above it. The flow canvas is unbounded/pannable, so this keeps
 * the no-overlap invariant; a clamped coordinate is the original defect.
 *
 * Existing blocks are never moved (the command owns only the selected card).
 * The scan is bounded by the finite rect set plus the in-pane candidate grid.
 *
 * Without `visible` geometry (preview/unit surfaces) the legacy content-origin
 * fallback is preserved. `moving.width/height` are the REAL rendered footprint
 * (live measurement → overlay → per-type floor). Height and width both matter:
 * collisions use the full rectangle, not the top-left point.
 *
 * Already at the computed target (same finite x AND y) → `null` (no state
 * churn; repeated presses are a no-op). Non-finite candidate rects are ignored;
 * an invalid `gap` falls back to `STACK_GAP`.
 */
export function resolveMoveToTopPosition(
  moving: MoveToTopRect,
  others: ReadonlyArray<MoveToTopRect>,
  gap: number = STACK_GAP,
  visible?: BlockRect | null,
): MoveToTopTarget | null {
  const moverW = Number.isFinite(moving.width) && moving.width >= 0 ? moving.width : 0;
  const moverH = Number.isFinite(moving.height) && moving.height >= 0 ? moving.height : 0;
  const g = Number.isFinite(gap) && gap >= 0 ? gap : STACK_GAP;

  const validOthers = others.filter(isFiniteRect);
  const interior = visiblePaneInterior(visible, { width: moverW, height: moverH });

  // Start of the visible working area (padded). The legacy content origin is
  // used only when no live pane geometry is available.
  const targetX = interior != null ? interior.minX : CONTENT_ORIGIN_POSITION.x;
  const startY = interior != null ? interior.minY : CONTENT_ORIGIN_POSITION.y;

  // First free row in the left column. This is deliberately NOT clamped to
  // the pane: a clamp can rewind the candidate into the block above it.
  const targetY = firstFreeRowAtX(targetX, startY, moverW, moverH, validOthers, g);

  if (interior != null && targetY > interior.maxY) {
    // The left column has no free row that keeps the full card inside the
    // pane. Before walking below the viewport, try a top-left-first slot
    // elsewhere in the pane (another column, narrower neighbours, …).
    const inPane = firstFreeSlotInPane(interior, moverW, moverH, validOthers, g);
    if (inPane != null) return targetOrNull(moving, inPane.x, inPane.y);
  }

  return targetOrNull(moving, targetX, targetY);
}

/**
 * Pinned-overlay variant of the move-to-top resolver.
 *
 * A pinned SENTENCE_BUILDER renders in the editor-level column flex band, not
 * as a canvas node, and its visual order is `block.position.y` (flex `order`).
 * The canvas rule (first free row from the origin) would put the card BELOW an
 * existing top block and therefore move it DOWN the pinned order. Here “up”
 * means a strictly smaller y: place the card above the current top row with the
 * same real height + `STACK_GAP`, and keep `x` unchanged (the band is
 * flex-centred; the hidden canvas anchor must not be shifted horizontally).
 *
 * Pure; already-at-target → null.
 */
function resolvePinnedMoveToTopPosition(
  moving: MoveToTopRect,
  others: ReadonlyArray<MoveToTopRect>,
  gap: number = STACK_GAP,
): MoveToTopTarget | null {
  const moverH = Number.isFinite(moving.height) && moving.height >= 0 ? moving.height : 0;
  const g = Number.isFinite(gap) && gap >= 0 ? gap : STACK_GAP;
  const validOthers = others.filter(isFiniteRect);

  let topY = Number.POSITIVE_INFINITY;
  for (const rect of validOthers) {
    if (rect.y < topY) topY = rect.y;
  }

  const targetY = Number.isFinite(topY) ? topY - moverH - g : CONTENT_ORIGIN_POSITION.y;
  const targetX = Number.isFinite(moving.x) ? moving.x : CONTENT_ORIGIN_POSITION.x;

  const hasFinitePosition = Number.isFinite(moving.x) && Number.isFinite(moving.y);
  if (hasFinitePosition && targetX === moving.x && targetY === moving.y) return null;
  return { x: targetX, y: targetY };
}

/**
 * Builds a MoveToTopRect from a canonical block + optional size sources.
 * Size precedence mirrors the placement path (`documentBlocksToRects` in
 * `blockLayout.ts`): live-measured node size (render truth — the card the user
 * sees) → stored layout-overlay size (manual resize) → per-type floor. Without
 * the live size a content-driven card taller than its floor makes the computed
 * `y` and the painted card disagree, so the move overlaps its neighbour.
 */
export function blockToMoveToTopRect(
  block: LessonBlock,
  layout?: { width?: number; height?: number } | null,
  measured?: BlockSize | null,
): MoveToTopRect {
  return blockToMoveToTopFootprint(block, layout, measured).rect;
}

/**
 * Footprint of one canvas block + whether its painted size is KNOWN.
 *
 * Thin adapter over the SHARED footprint builder (`blockFootprint` in
 * `model/blockLayout.ts`) so the move-to-top command and the Add flow resolve
 * the same rectangle for the same block — two implementations of "how big is
 * this card" is exactly how the two paths drifted apart.
 */
export function blockToMoveToTopFootprint(
  block: LessonBlock,
  layout?: { width?: number; height?: number } | null,
  measured?: BlockSize | null,
): BlockFootprint {
  return (
    blockFootprint(
      block as unknown as { id: string; type: string; position: { x: number; y: number } },
      layout,
      measured,
    ) ?? {
      rect: { x: block.position.x, y: block.position.y, width: 0, height: 0 },
      sizeKnown: false,
      type: block.type,
    }
  );
}

/**
 * Safe placement for a content-driven card whose live footprint is not known
 * yet (React Flow has not measured it).
 *
 * A per-type floor is not an upper bound for a QUESTION_REFERENCE: its height
 * depends on the full question text, math and answer fields. Planning from the
 * floor could therefore put the card at a top row that its painted body later
 * overlaps. Without measurement, the only safe anchor is BELOW the lowest known
 * canvas rect (all neighbours are then above the card's top edge, regardless of
 * its eventual height). The horizontal coordinate stays on the visible left
 * inset / canonical origin.
 *
 * Pure; already at the target → null.
 */
function resolveMoveToTopBelowContent(
  moving: MoveToTopRect,
  others: ReadonlyArray<MoveToTopRect>,
  gap: number = STACK_GAP,
  visible?: BlockRect | null,
): MoveToTopTarget | null {
  const moverW = Number.isFinite(moving.width) && moving.width >= 0 ? moving.width : 0;
  const moverH = Number.isFinite(moving.height) && moving.height >= 0 ? moving.height : 0;
  const g = Number.isFinite(gap) && gap >= 0 ? gap : STACK_GAP;
  const validOthers = others.filter(isFiniteRect);
  const interior = visiblePaneInterior(visible, { width: moverW, height: moverH });

  const targetX = interior != null ? interior.minX : CONTENT_ORIGIN_POSITION.x;
  let targetY = interior != null ? interior.minY : CONTENT_ORIGIN_POSITION.y;
  for (const rect of validOthers) {
    const bottom = rect.y + rect.height + g;
    if (bottom > targetY) targetY = bottom;
  }
  // The loop above places the top below every known bottom. The scan is kept
  // as a defensive check for malformed/zero-size entries.
  targetY = firstFreeRowAtX(targetX, targetY, moverW, moverH, validOthers, g);

  const hasFinitePosition = Number.isFinite(moving.x) && Number.isFinite(moving.y);
  if (hasFinitePosition && targetX === moving.x && targetY === moving.y) return null;
  return { x: targetX, y: targetY };
}

/**
 * Commits «Переместить наверх» through the canonical store + layout-overlay
 * path (same contract as a drag-stop). Shared by QUESTION_REFERENCE, Lesson
 * PDF, Activity and EPUB cards so the geometry logic is never duplicated.
 *
 * `measure` is the canvas's live rendered-size lookup (`MoveToTopMeasure`);
 * the computed target uses the actual painted card geometry so the card lands
 * on the first free row of the visible working area without overlapping any
 * existing block. When absent (preview / unmeasured node) the overlay size /
 * floor fallback applies.
 *
 * A QUESTION_REFERENCE is content-driven: when the canvas supplies a measure
 * lookup but it has no usable entry for the moving card, its painted height is
 * unknown and the command anchors below the known content rather than guessing
 * from the floor. The same rule protects the NEIGHBOURS: a neighbour whose
 * painted size is unknown is not represented by its per-type floor (the floor
 * of a question card is 640 × 400 while the painted card grows with the
 * question text and the inline answer fields) — it occupies its column down to
 * the bottom of the known content, so the moved card can never be planned
 * inside it (`conservativeCollisionRects`).
 *
 * `options.visible` is the live `visiblePaneRect` snapshot from the canvas.
 * Production callers inside `CanvasViewport` always provide it, making the
 * target independent of the card's previous x and the current pan/zoom.
 *
 * `options.isCanvasBlock` excludes the blocks that paint in another plane
 * (the editor-level pinned band, the panel's expanded PDF): their document
 * position describes nothing in the working area, so they must not push the
 * moved card down.
 *
 * Only the selected block is moved (one `setBlockPositions` entry); its stored
 * overlay size and `insertion` flag are mirrored unchanged. Already-at-target
 * (resolver returns null) and readOnly are no-ops.
 *
 * `options.pinned` switches to the pinned-flex-band rule (above the current top
 * row, x preserved) so the shared command cannot move a pinned SENTENCE_BUILDER
 * down the visual order. That container uses flex `order`, not canvas flow
 * coordinates, so it deliberately does not read `options.visible`.
 */
export function commitMoveToTop(
  blockId: string,
  lessonId: number | string,
  measure?: MoveToTopMeasure,
  options?: MoveToTopOptions,
): void {
  const store = useEditorStore.getState();
  console.log('[commitMoveToTop] enter', {
    blockId,
    lessonId,
    storeReadOnly: store.readOnly,
    blockCount: store.document.blocks.length,
    pinned: options?.pinned,
    isCanvasBlock: options?.isCanvasBlock,
  });
  if (store.readOnly) {
    console.log('[commitMoveToTop] early return: store.readOnly is true');
    return;
  }
  const current = store.document.blocks.find((candidate) => candidate.id === blockId);
  if (current == null) {
    console.log('[commitMoveToTop] early return: block not found in document', { blockId });
    return;
  }
  console.log('[commitMoveToTop] current block position', {
    blockId,
    x: current.position.x,
    y: current.position.y,
    type: current.type,
  });

  const layouts = loadBlockLayouts(lessonId);
  const isCanvasBlock = options?.isCanvasBlock;
  const movingMeasured = measure?.(blockId);
  const movingFootprint = blockToMoveToTopFootprint(current, layouts.get(blockId), movingMeasured);
  const moving = movingFootprint.rect;
  // Only blocks that occupy canvas flow space supply geometry. A PINNED AUDIO
  // block has no canvas node (its card renders in the editor-level pinned band
  // above the canvas), so its stored position must not act as a colliding
  // neighbour. Same exclusion `documentBlocksToRects` and
  // `documentBlocksToCanvasNodes` apply. A block that paints in another plane
  // (the pinned band, the panel's expanded PDF) is excluded through
  // `options.isCanvasBlock` — its document position describes nothing in the
  // working area.
  const neighbourFootprints: BlockFootprint[] = [];
  for (const candidate of store.document.blocks) {
    if (candidate.id === blockId) continue;
    if (isPinnedAudioBlock(candidate)) continue;
    if (isCanvasBlock != null && !isCanvasBlock(candidate.id)) continue;
    const footprint = blockToMoveToTopFootprint(candidate, layouts.get(candidate.id), measure?.(candidate.id));
    neighbourFootprints.push(footprint);
  }
  // A neighbour whose painted size is unknown must not be planned against its
  // per-type floor (the floor is smaller than the painted card) — it occupies
  // its column down to the bottom of the known content (and at least as tall
  // as the tallest measured card of its type) instead. SHARED with the Add
  // flow (`conservativeRects`): both paths must reserve the same rectangles.
  const others = conservativeRects(neighbourFootprints, [movingFootprint]);

  const useSafeBelow =
    options?.pinned !== true &&
    measure != null &&
    !movingFootprint.sizeKnown &&
    current.type === 'QUESTION_REFERENCE';

  const target = options?.pinned
    ? resolvePinnedMoveToTopPosition(moving, others)
    : useSafeBelow
      ? resolveMoveToTopBelowContent(moving, others, STACK_GAP, options?.visible)
      : resolveMoveToTopPosition(moving, others, STACK_GAP, options?.visible);
  if (target == null) {
    console.log('[commitMoveToTop] early return: target is null', {
      movingRect: moving,
      othersCount: others.length,
    });
    return;
  }
  console.log('[commitMoveToTop] computed target', {
    targetX: target.x,
    targetY: target.y,
    currentX: current.position.x,
    currentY: current.position.y,
    samePosition: target.x === current.position.x && target.y === current.position.y,
  });
  if (target.x === current.position.x && target.y === current.position.y) {
    console.log('[commitMoveToTop] early return: target equals current coords', {
      targetX: target.x,
      targetY: target.y,
      currentX: current.position.x,
      currentY: current.position.y,
    });
    return;
  }

  store.setBlockPositions([{ id: blockId, x: target.x, y: target.y }]);
  console.log('[commitMoveToTop] setBlockPositions called', {
    blockId,
    x: target.x,
    y: target.y,
  });
  // Mirror into the layout overlay keeping sizes (drag-stop contract: the
  // entry is merged, never replaced by a bare position). At rest the adapter
  // reads block.position and overlay x/y are inert.
  const existing = layouts.get(blockId);
  saveBlockLayout(lessonId, blockId, {
    x: target.x,
    y: target.y,
    ...(existing?.width !== undefined ? { width: existing.width } : {}),
    ...(existing?.height !== undefined ? { height: existing.height } : {}),
    ...(existing?.insertion !== undefined ? { insertion: existing.insertion } : {}),
  });
  console.log('[commitMoveToTop] done', {
    blockId,
    x: target.x,
    y: target.y,
  });
}
