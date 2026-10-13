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

import type { LessonBlock } from './types';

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
 * Vertical gap kept between a block's bottom edge and the next block placed
 * strictly below it (palette `insertAfterSelection` and the Push-Down flow).
 * Positive by construction: blocks never touch edge-to-edge after a flow
 * placement. Grounded in the cascade rhythm (`PLACEMENT_STEP` = 40 is the
 * coarse escape step; this is the fine resting gap).
 */
export const VERTICAL_FLOW_GAP = 24;

/**
 * Fixed stack gap of the Vertical Stack Flow: every block snaps exactly
 * `STACK_GAP` below the previous block's bottom edge. Uniform for the whole
 * chain (a player below a collapsed PDF strip lands at
 * `anchor.y + 48 + 16`).
 */
export const STACK_GAP = 16;

/**
 * Canonical anchor for a fresh AUDIO block: the content origin (top-left of
 * the canvas working area in flow coordinates). It coincides with the visible
 * corner at the default viewport, and is used ONLY as the last-resort base
 * when the live viewport is unavailable (headless tests); the live Add flow
 * derives the VISIBLE top-left corner from the viewport state (see
 * `handleCreateBlock`), so a panned/zoomed canvas still births the block
 * where the user looks instead of off-screen.
 */
export const AUDIO_ORIGIN_POSITION: BlockLayout = { x: 0, y: 0 };

/**
 * Visible top-left corner of the canvas working area in flow coordinates,
 * derived from the live React Flow viewport.
 *
 * React Flow renders a node at flow `(x, y)` at pane-relative
 * `(x * zoom + viewport.x, y * zoom + viewport.y)` (default `nodeOrigin`
 * `[0, 0]` — the app never sets a custom origin — with the viewport div
 * `transform: translate(x, y) scale(zoom)` and origin `0 0`; verified against
 * `@xyflow/system` `pointToRendererPoint`/`rendererPointToPoint` +
 * `screenToFlowPosition`). Inverting for pane-relative `(0, 0)` gives
 * `(-viewport.x / zoom, -viewport.y / zoom)`, so a node born at the returned
 * coordinates touches the pane's top-left corner (delta 0) at any pan/zoom.
 * Returns `null` when no usable viewport is available (caller falls back to
 * `AUDIO_ORIGIN_POSITION`). Pure — unit-tested.
 */
export function viewportTopLeftCorner(
  viewport: { x: number; y: number; zoom: number } | null | undefined,
): BlockLayout | null {
  if (viewport == null || !(viewport.zoom > 0)) return null;
  if (!Number.isFinite(viewport.x) || !Number.isFinite(viewport.y)) return null;
  // Normalize -0 (a zero offset negates to -0) to +0: positions flow into
  // strict equality checks and persisted JSON, where -0 is a needless anomaly.
  return { x: -viewport.x / viewport.zoom + 0, y: -viewport.y / viewport.zoom + 0 };
}

/**
 * Base placement for a NEW Audio block: the visible top-left corner of the
 * canvas working area (flow coordinates), cascaded vertically by
 * `findFreeAudioPlacement` when occupied. Falls back to the content origin
 * when no viewport is available. Returns a fresh object.
 */
export function audioInitialBase(viewportTopLeft: BlockLayout | null): BlockLayout {
  const base = viewportTopLeft ?? AUDIO_ORIGIN_POSITION;
  return { x: base.x, y: base.y };
}

/**
 * Full-width node width for an AUDIO block in flow coordinates.
 *
 * The canonical canvas content width is the React Flow pane width (which
 * already excludes the sidebar, lesson header, pinned PDF dock and toolbar —
 * never `window.innerWidth`), divided by the live zoom so the result is
 * zoom-independent: the node renders at `width * zoom` screen pixels, i.e.
 * exactly the pane width at any zoom. Returns `null` when no usable geometry
 * is available (caller keeps the content-driven width).
 *
 * The result is DERIVED presentation state, never persisted: writing a
 * viewport-specific physical width into the document/overlay would make every
 * window resize or zoom step a save (autosave churn) and would corrupt the
 * width across zooms. `minWidth` floors pathological sub-content panes at the
 * node's existing minimum (the same floor the resize controls enforce).
 *
 * This is the SINGLE source of AUDIO node width on the canvas: no parallel
 * capped/compact derivation exists. An explicit manual-resize overlay width
 * always wins over this default.
 */
export function audioFlowWidth(
  paneWidthPx: number | null | undefined,
  zoom: number | null | undefined,
  minWidth: number,
): number | null {
  if (
    paneWidthPx == null ||
    zoom == null ||
    !Number.isFinite(paneWidthPx) ||
    !Number.isFinite(zoom) ||
    paneWidthPx <= 0 ||
    !(zoom > 0)
  ) {
    return null;
  }
  return Math.max(paneWidthPx / zoom, minWidth);
}

/**
 * Picks an actual position for a NEW AUDIO block: `base` (the visible
 * top-left corner) when free, otherwise the first free step STRAIGHT DOWN
 * (`base.x` fixed, `base.y + n * step`).
 *
 * Unlike the shared diagonal cascade, the x coordinate never shifts, so every
 * Audio block stays left-flush with the canvas edge and the derived full
 * width (`audioFlowWidth`) never overflows the pane's right edge — while also
 * staying independent of later pan (the width needs no per-node anchor).
 * Returns a fresh object.
 */
export function findFreeAudioPlacement(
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
  while (occupied(base.x, base.y + ring * PLACEMENT_STEP)) ring += 1;
  return { x: base.x, y: base.y + ring * PLACEMENT_STEP };
}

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

/**
 * Canvas-space rectangle (flow coordinates) of an existing block.
 *
 * `width`/`height` are the block's canvas footprint: the layout overlay size
 * when the user (or the canonical creation path) stored one, otherwise the
 * per-type floor below. Built from `document.blocks` positions (canonical —
 * pinned AUDIO excluded, it has no ReactFlow node) so placement never
 * depends on which nodes happen to be rendered.
 */
export interface BlockRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlockSize {
  width: number;
  height: number;
}

/**
 * Deterministic bound for the cascade scan: the step is fixed
 * (`PLACEMENT_STEP`), so a pathological wall of blocks terminates at a
 * reproducible fallback instead of looping forever.
 */
export const PLACEMENT_SCAN_LIMIT = 1000;

/**
 * Strict area overlap: edge-touching rectangles are FREE (no shared area).
 */
export function rectsOverlap(a: BlockRect, b: BlockRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Canonical canvas footprint floors per block type.
 *
 * Every value is grounded in an existing node constant — never invented:
 * TEXT uses the canonical initial size the creation path stores in the
 * overlay (`TEXT_NODE_INITIAL_*` in components/TextNode.tsx); all other
 * entries use the node minimums their resize controls enforce
 * (`*_NODE_MIN_*` in components/*Node.tsx; PDF width is the fixed first-page
 * width `PDF_NODE_PAGE_WIDTH`). These are FLOORS, not measurements: a block
 * WITH a stored overlay size always uses the stored size (exact), a block
 * without one is at least this big. Unknown/future types fall back to the
 * TEXT initial size (the most common canvas block).
 */
export function defaultBlockSizeForType(type: string): BlockSize {
  switch (type) {
    case 'TEXT':
      return { width: 320, height: 120 };
    case 'AUDIO':
      return { width: 260, height: 72 };
    case 'PDF':
      return { width: 480, height: 200 };
    case 'EPUB':
      // Grounded in the EpubNode resize minimums (`EPUB_NODE_MIN_*` in
      // components/EpubNode.tsx), same grounding rule as every other entry.
      return { width: 260, height: 200 };
    case 'IMAGE':
      return { width: 320, height: 240 };
    case 'MATH':
      return { width: 160, height: 80 };
    case 'HEADING':
      return { width: 160, height: 40 };
    case 'DIVIDER':
      return { width: 280, height: 24 };
    default:
      return { width: 320, height: 120 };
  }
}

/**
 * Compact height of a PDF rendered as a narrow strip: the non-expanded
 * inline placeholder OR the panel-collapsed dock header. Grounded in the
 * collapsed strip geometry (single row). Shared by the anchor-rect path
 * (`blockToRect` collapsed option) and the chain-stack path below.
 */
export const COLLAPSED_PDF_HEIGHT = 48;

/**
 * Default height of an EXPANDED PDF viewer for stack math, used only when
 * no live measurement exists (the expanded canvas node is hidden, so its
 * measured height is unavailable — the running viewer lives in the panel).
 * Grounded in the first-page raster scale (`PDF_NODE_PAGE_WIDTH` = 480 →
 * a full page renders ≈ 620–700 flow units tall with chrome).
 */
export const EXPANDED_PDF_HEIGHT = 700;

/**
 * Stack height of an AUDIO block without a live measurement. The committed
 * player alone renders ≈ 118–122 flow units (see
 * `AUDIO_RENDERED_FALLBACK_HEIGHT`), but the chain acceptance pins the
 * compact 64: with a live measurement the render truth always wins, so this
 * default only positions blocks below an unmeasured (offscreen/legacy)
 * player — erring compact keeps the chain tight instead of punching holes.
 */
export const AUDIO_STACK_HEIGHT = 64;

/**
 * Builds the rect of one existing block: canonical document position plus the
 * stored overlay size when present, otherwise the per-type floor. Non-finite
 * coordinates degrade to `DEFAULT_BLOCK_POSITION` (same contract as the
 * overlay loader); non-positive stored sizes are ignored.
 *
 * `options.collapsed` marks a PDF/EPUB rendering as its compact strip
 * (non-expanded placeholder or panel-collapsed dock): with no stored height
 * the compact `COLLAPSED_PDF_HEIGHT` applies instead of the full-page floor,
 * so the next block docks right under the narrow strip. A stored
 * (manual-resize) height always wins; callers pass the live measurement as
 * `layout` when they have it (it then wins over everything).
 */
export function blockToRect(
  position: { x: number; y: number },
  type: string,
  layout?: Pick<BlockLayout, 'width' | 'height'> | null,
  options?: { collapsed?: boolean },
): BlockRect {
  const fallback = defaultBlockSizeForType(type);
  const x = Number.isFinite(position.x) ? position.x : DEFAULT_BLOCK_POSITION.x;
  const y = Number.isFinite(position.y) ? position.y : DEFAULT_BLOCK_POSITION.y;
  const width =
    layout?.width != null && Number.isFinite(layout.width) && layout.width > 0 ? layout.width : fallback.width;
  const collapsedHeight =
    options?.collapsed === true && (type === 'PDF' || type === 'EPUB') ? COLLAPSED_PDF_HEIGHT : null;
  const height =
    layout?.height != null && Number.isFinite(layout.height) && layout.height > 0
      ? layout.height
      : (collapsedHeight ?? fallback.height);
  return { x, y, width, height };
}

/**
 * Picks a free position for a NEW block using GEOMETRY, not point equality:
 * `base` when the candidate rect (`base` + `size`) overlaps no existing
 * rect, otherwise the first cascade offset `base + n * step` (diagonal — the
 * same deterministic strategy as `findFreeBlockPlacement`) that is free.
 * Returns a fresh object. Pure — unit-tested.
 */
export function findFreeRectPlacement(
  existing: ReadonlyArray<BlockRect>,
  base: BlockLayout,
  size: BlockSize,
): BlockLayout {
  const overlaps = (x: number, y: number): boolean => {
    const candidate: BlockRect = { x, y, width: size.width, height: size.height };
    for (const rect of existing) {
      if (rectsOverlap(candidate, rect)) return true;
    }
    return false;
  };
  let ring = 0;
  while (ring < PLACEMENT_SCAN_LIMIT && overlaps(base.x + ring * PLACEMENT_STEP, base.y + ring * PLACEMENT_STEP)) {
    ring += 1;
  }
  return { x: base.x + ring * PLACEMENT_STEP, y: base.y + ring * PLACEMENT_STEP };
}

/**
 * Geometry-aware AUDIO placement: `base` (the visible top-left corner) when
 * free, otherwise the first free step STRAIGHT DOWN (`base.x` fixed,
 * `base.y + n * step`) — the same direction contract as
 * `findFreeAudioPlacement`, but escaping real rectangle overlap instead of
 * only exact point matches. Returns a fresh object. Pure — unit-tested.
 */
export function findFreeAudioRectPlacement(
  existing: ReadonlyArray<BlockRect>,
  base: BlockLayout,
  size: BlockSize,
): BlockLayout {
  const overlaps = (x: number, y: number): boolean => {
    const candidate: BlockRect = { x, y, width: size.width, height: size.height };
    for (const rect of existing) {
      if (rectsOverlap(candidate, rect)) return true;
    }
    return false;
  };
  let ring = 0;
  while (ring < PLACEMENT_SCAN_LIMIT && overlaps(base.x, base.y + ring * PLACEMENT_STEP)) {
    ring += 1;
  }
  return { x: base.x, y: base.y + ring * PLACEMENT_STEP };
}

/**
 * Единое правило начального размещения нового блока (SSOT).
 *
 * Единственная точка выбора между двумя направлениями каскада — никаких
 * специальных смещений для отдельных типов (PDF, TEXT, IMAGE, MATH и другие
 * обычные блоки делят одно универсальное правило):
 * - `AUDIO` — от базы у верхнего края видимой области, каскад строго вниз
 *   (`base.x` фиксирован, `findFreeAudioRectPlacement`), чтобы записи
 *   оставались у левого края и широкая панель не вылезала за край;
 * - все остальные типы — от базы (центр viewport в canvas-потоке или
 *   дефолтная позиция вне canvas), диагональный каскад
 *   (`findFreeRectPlacement`) до первого прямоугольника без наложений.
 *
 * `size` — footprint нового блока; по умолчанию per-type floor
 * (`defaultBlockSizeForType`). Вызыватели с точным знанием (canvas Add:
 * live full-pane ширина AUDIO) передают его явно. Чистая функция.
 *
 * NOTE: якорное размещение («строго под предыдущим») НЕ идёт через эту
 * функцию: якорь ставится ТОЧНО (`placeBelowRect`, без поиска свободного
 * места) — любой escape (даже строго вниз) при IMPLEMENTATION-дефекте
 * якорной высоты отбрасывает блок на сотни пикселей. Escape-каскад живёт
 * только на безъякорном пути (пустой документ).
 */
export function computeNewBlockPlacement(
  type: string,
  base: BlockLayout,
  existing: ReadonlyArray<BlockRect>,
  size?: BlockSize,
): BlockLayout {
  const footprint = size ?? defaultBlockSizeForType(type);
  if (type === 'AUDIO') {
    return findFreeAudioRectPlacement(existing, base, footprint);
  }
  return findFreeRectPlacement(existing, base, footprint);
}

/**
 * Universal vertical Push-Down / Pull-Up (Dynamic Flow), type-agnostic.
 *
 * When block `changedBlockId` grows (`deltaHeight > 0`, expand/resize) or
 * shrinks (`deltaHeight < 0`, collapse), every block STRICTLY below it
 * (`block.position.y > changed.position.y`) moves vertically by exactly
 * `deltaHeight`, keeping `x` unchanged:
 * `newY = currentY + deltaHeight`.
 *
 * Pure and immutable: blocks above (or level with) the changed block keep
 * their references; moved blocks are recreated with a fresh `position`
 * object. No-ops (same array reference returned) when the id is unknown,
 * `deltaHeight` is 0 / non-finite, or nothing sits below. Works for ANY
 * block type (Audio, PDF, Text, Image, …) — geometry only, no type branches.
 */
export function shiftBlocksBelow<
  TBlock extends { id: string; position: { x: number; y: number } },
>(blocks: ReadonlyArray<TBlock>, changedBlockId: string, deltaHeight: number): TBlock[] {
  if (!Number.isFinite(deltaHeight) || deltaHeight === 0) return blocks as TBlock[];
  const changed = blocks.find((block) => block.id === changedBlockId);
  if (changed == null) return blocks as TBlock[];
  const anchorY = changed.position.y;
  if (!Number.isFinite(anchorY)) return blocks as TBlock[];
  let moved = false;
  const next = blocks.map((block) => {
    if (block.id === changedBlockId) return block;
    if (!Number.isFinite(block.position.y) || block.position.y <= anchorY) return block;
    moved = true;
    return { ...block, position: { x: block.position.x, y: block.position.y + deltaHeight } };
  });
  return moved ? (next as TBlock[]) : (blocks as TBlock[]);
}

/**
 * Content-driven height shift (audio density-toggle precedent).
 *
 * Pure resolver for the CanvasViewport measurement path: React Flow
 * re-measures a content-grown node through its ResizeObserver and reports
 * `dimensions` with `resizing` UNSET. The caller keeps the per-block
 * `previousHeight` baseline (first sighting only ESTABLISHES it — a
 * mount-time measurement must never shift, its position was already
 * resolved at placement); every later sighting shifts the blocks below by
 * the exact `nextHeight - previousHeight` delta through the universal
 * `shiftBlocksBelow` / `applyBlockHeightDelta` (x unchanged, free layout
 * preserved, debounced history). Invalid sightings (non-finite,
 * non-positive — transient rebuild dips) keep the old baseline and shift
 * nothing. The caller feeds `delta` to `applyBlockHeightDelta`, which
 * no-ops on zero — a steady re-measure is a fixed point, never a write.
 */
export function resolveContentHeightShift(
  previousHeight: number | undefined,
  nextHeight: number,
): { delta: number; baseline: number | undefined } {
  if (!Number.isFinite(nextHeight) || nextHeight <= 0) {
    return { delta: 0, baseline: previousHeight };
  }
  if (previousHeight == null || !Number.isFinite(previousHeight) || previousHeight <= 0) {
    return { delta: 0, baseline: nextHeight };
  }
  return { delta: nextHeight - previousHeight, baseline: nextHeight };
}

/**
 * Strict "place below" anchor: the top edge of a new block docked under the
 * bottom edge of `prev` with `VERTICAL_FLOW_GAP` clearance, keeping the
 * column (`x = prev.x`):
 * `newBlock.y = prev.y + prev.height + GAP`.
 *
 * Pure — returns a fresh object. Callers run the result through the usual
 * cascade escape (`findFreeRectPlacement` / `findFreeAudioRectPlacement`) so
 * a strict anchor that lands inside a third block still ends overlap-free;
 * when the anchor is free the block lands EXACTLY on the formula.
 */
export function placeBelowRect(
  prev: Pick<BlockRect, 'x' | 'y' | 'height'>,
  gap: number = VERTICAL_FLOW_GAP,
): BlockLayout {
  const safeGap = Number.isFinite(gap) && gap >= 0 ? gap : VERTICAL_FLOW_GAP;
  return { x: prev.x, y: prev.y + prev.height + safeGap };
}

/**
 * Previous-block anchor for insert-after flows (palette + canvas Add).
 *
 * Resolution order: the explicit selection when it still exists in the
 * document, otherwise the LAST canvas block (document order, pinned AUDIO
 * skipped — it has no canvas node and its stored position is stale). A
 * selected pinned block is treated as no selection (same reason). Returns
 * `null` for an empty (or pinned-only) document — callers then fall back to
 * their legacy viewport base. Pure — unit-tested.
 */
export function findAnchorBlock<
  TBlock extends { id: string; type: string; data?: unknown },
>(
  blocks: ReadonlyArray<TBlock>,
  selectedBlockId: string | null | undefined,
): TBlock | null {
  if (selectedBlockId != null) {
    const selected = blocks.find((block) => block.id === selectedBlockId);
    if (selected != null && !(selected.type === 'AUDIO' && isPinnedAudioData(selected.data))) {
      return selected;
    }
  }
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const candidate = blocks[index];
    if (candidate.type === 'AUDIO' && isPinnedAudioData(candidate.data)) continue;
    return candidate;
  }
  return null;
}

/**
 * Vertical Stack Flow: snap every visible canvas block into one left-flush
 * column starting at y = 0 (`y[i] = prevY + prevHeight + STACK_GAP`,
 * `x = 0` for every block, document order kept — never re-sorted).
 *
 * Stack-height resolution per block:
 * - expanded document (`id === expandedBlockId`, PDF or EPUB): live
 *   `measuredHeights` entry, else `EXPANDED_PDF_HEIGHT` (its canvas node is
 *   hidden, the running viewer lives in the panel);
 * - collapsed (non-expanded) PDF/EPUB: strictly `COLLAPSED_PDF_HEIGHT`;
 * - AUDIO: live entry, else `AUDIO_STACK_HEIGHT`;
 * - every other type: live entry, else the per-type floor
 *   (`defaultBlockSizeForType`).
 *
 * Callers bake what they know into `measuredHeights` (live React Flow
 * measurements with overlay-size fallback); only finite positive values
 * are honoured. Pinned AUDIO blocks have no canvas node: they are passed
 * through untouched (same reference, excluded from the math). Pure and
 * immutable otherwise; returns the input reference when nothing moved.
 */
export function alignBlocksVertically(
  blocks: ReadonlyArray<LessonBlock>,
  expandedBlockId: string | null | undefined,
  measuredHeights: ReadonlyMap<string, number>,
): LessonBlock[] {
  const heightOf = (block: LessonBlock): number => {
    const measured = measuredHeights.get(block.id);
    const live =
      typeof measured === 'number' && Number.isFinite(measured) && measured > 0 ? measured : null;
    if (block.type === 'PDF' || block.type === 'EPUB') {
      if (expandedBlockId != null && block.id === expandedBlockId) return live ?? EXPANDED_PDF_HEIGHT;
      // Non-expanded document: live measurement wins when present (a compact
      // node renders placeholder + controls, taller than the 48px
      // pre-measure floor) — otherwise positions baked from the floor
      // overlap once the live DOM settles. Same "render truth wins" rule
      // as every other type; hidden nodes contribute no live entry, so
      // the floor still applies pre-measure.
      return live ?? COLLAPSED_PDF_HEIGHT;
    }
    if (block.type === 'AUDIO') return live ?? AUDIO_STACK_HEIGHT;
    return live ?? defaultBlockSizeForType(block.type).height;
  };
  let moved = false;
  let cursorY = 0;
  const next = blocks.map((block) => {
    // Pinned AUDIO renders outside the canvas: never restack it and never
    // let it consume chain space.
    if (block.type === 'AUDIO' && isPinnedAudioData((block as { data?: unknown }).data)) {
      return block;
    }
    const height = heightOf(block);
    const slot = { x: 0, y: cursorY };
    cursorY = cursorY + height + STACK_GAP;
    if (block.position.x === slot.x && block.position.y === slot.y) return block;
    moved = true;
    return { ...block, position: { x: slot.x, y: slot.y } };
  });
  return moved ? (next as LessonBlock[]) : (blocks as LessonBlock[]);
}

/**
 * Vertical Stack Flow correction diff: replays `alignBlocksVertically` and
 * returns only the blocks whose canonical position actually differs
 * (`{id, x, y}` entries ready for `setBlockPositions`). Empty array = the
 * chain already matches the given heights (store-level no-op — safe to
 * call unconditionally).
 *
 * Why a separate pass exists at all: placements are computed from
 * pre-measure floors (compact AUDIO/PDF estimates), while the live DOM
 * often renders taller (player chrome, placeholder + controls). Positions
 * baked from floors then overlap once live heights settle — and nothing
 * re-runs the chain on measurement change. Callers re-invoke this after
 * paint (e.g. one deferred pass per expand/collapse toggle) with fresh
 * live heights; an empty diff commits nothing (no revision bump, no
 * autosave, no undo step). Pure and immutable.
 */
export function computeVerticalStackCorrections(
  blocks: ReadonlyArray<LessonBlock>,
  expandedBlockId: string | null | undefined,
  measuredHeights: ReadonlyMap<string, number>,
): Array<{ id: string; x: number; y: number }> {
  const aligned = alignBlocksVertically(blocks, expandedBlockId, measuredHeights);
  const currentById = new Map(blocks.map((block) => [block.id, block.position]));
  const entries: Array<{ id: string; x: number; y: number }> = [];
  for (const block of aligned) {
    const current = currentById.get(block.id);
    if (current != null && (current.x !== block.position.x || current.y !== block.position.y)) {
      entries.push({ id: block.id, x: block.position.x, y: block.position.y });
    }
  }
  return entries;
}

/**
 * Bounded settle poll over animation frames: re-invokes `needsAnotherFrame`
 * after paint until it reports settled (`false`) or `maxFrames` frames pass.
 * Returns a cancel function (cleanup on lesson switch / unmount / replay).
 *
 * Why polling at all: React Flow publishes node measurements asynchronously
 * after paint, so a single deferred pass still races them — a toggle-time
 * restack then bakes floors again and the overlap persists. The poll keeps
 * re-checking with settled measurements until the diff is empty AND every
 * chain block is measured (or the cap hits — never infinite). The scheduler
 * is injectable so unit tests drive frames manually without timers.
 */
export function createSettlePoll(
  needsAnotherFrame: () => boolean,
  schedule: (callback: () => void) => void = (callback) => {
    requestAnimationFrame(callback);
  },
  maxFrames = 10,
): () => void {
  let cancelled = false;
  let frames = 0;
  const step = (): void => {
    if (cancelled) return;
    if (frames >= maxFrames) return;
    frames += 1;
    schedule(() => {
      if (cancelled) return;
      if (needsAnotherFrame()) step();
    });
  };
  step();
  return () => {
    cancelled = true;
  };
}

/**
 * Historical screen→flow size conversion. NOTE — do NOT use for placement
 * geometry: React Flow internal `measured` (`getInternalNode(id)?.measured`)
 * is the DOM `offsetWidth`/`offsetHeight`, i.e. layout pixels in the
 * untransformed flow space, already flow units (an ancestor `scale(zoom)`
 * never changes layout; vendored `@xyflow/system` proves it: `getDimensions`
 * uses offset sizes raw while only `getBoundingClientRect` deltas are
 * divided by zoom in `getHandleBounds`, and `getNodeDimensions`
 * interchanges `measured` with `node.width`). Dividing by zoom shrinks every
 * footprint at zoom != 1 and the cascade stops inside the true rects.
 * Production placement reads raw `measured` values as flow units; this
 * helper is kept byte-identical for existing unit coverage only.
 */
export function measuredToFlowSize(
  measured: { width?: number | null; height?: number | null } | null | undefined,
  zoom: number | null | undefined,
): BlockSize | null {
  if (zoom == null || !Number.isFinite(zoom) || !(zoom > 0)) return null;
  const { width, height } = measured ?? {};
  if (
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    width <= 0 ||
    typeof height !== 'number' ||
    !Number.isFinite(height) ||
    height <= 0
  ) {
    return null;
  }
  return { width: width / zoom, height: height / zoom };
}

/**
 * Honest placement height for an AUDIO block whose true size cannot be
 * observed: pinned AUDIO has no canvas node (no `measured`), and neither a
 * manual-resize overlay height nor the live full-pane width path carries a
 * height. The 72px type floor is the resize minimum (`AUDIO_NODE_MIN_WIDTH` /
 * `AUDIO_NODE_MIN_HEIGHT` in `components/AudioNode.tsx`), not a rendered
 * size: the committed player alone renders two rows (32px badge row +
 * transport row ≈ 36–40px, panel `py: 1.5` + `gap: 1` + border ≈ 34px, i.e.
 * ≈ 102–106px — see `SchoolPointAudioPlayer.tsx`) inside the node padding
 * (`p: 1` = 16px), i.e. ≈ 118–122px at regular density. Conservative ceil:
 * over-reserving only adds free space, under-reserving overlaps the bar.
 * Used ONLY as the last-resort AUDIO height for placement (existing-rect
 * fallback in `documentBlocksToRects` on the canvas path, new-AUDIO
 * candidate footprint); live-measured and manual-resize sizes always win,
 * and `defaultBlockSizeForType('AUDIO')` (pinned by unit tests) is
 * unchanged. Known limits: compact density renders shorter (gains space,
 * harmless); transient asset-less shells / error alerts can exceed it
 * (shells are local-only and short-lived).
 */
export const AUDIO_RENDERED_FALLBACK_HEIGHT = 120;

/**
 * Reads the presentation-only `pinned` flag off a block's `data` payload
 * without constraining the payload shape. Block `data` is a per-type union of
 * interfaces (`TextBlockData`, `PdfBlockData`, …) and only AUDIO carries
 * `pinned`; a weak `{ pinned?: boolean }` field would be rejected by the
 * compiler, so the payload stays `unknown` and is narrowed here. Only an
 * explicit `true` counts — a legacy block without the key stays on canvas.
 */
function isPinnedAudioData(data: unknown): boolean {
  return typeof data === 'object' && data !== null && (data as { pinned?: boolean }).pinned === true;
}

/**
 * Builds the geometry snapshot for placement from the CANONICAL document
 * blocks (positions) plus sizes. A PINNED AUDIO block is EXCLUDED: it has no
 * canvas node and its card renders in the editor-level pinned band ABOVE the
 * canvas, so its stored position does not occupy canvas flow space and must
 * not reserve a rectangle there (an UNPINNED AUDIO, including a legacy block
 * without the `pinned` key, participates like any other canvas block).
 * Size precedence per block: live-measured node size, already IN FLOW
 * COORDINATES (render truth — a TEXT edited longer than its stored size, a
 * rendered PDF page, a derived full-width AUDIO bar; React Flow reports DOM
 * offset sizes unaffected by camera zoom, so callers pass them through
 * without conversion) → stored overlay size (manual resize /
 * offscreen blocks) → per-type floor. `excludeId` skips the block being
 * placed (it already sits in the document at its factory default when
 * callers insert-then-place). `liveAudioWidth` overrides the AUDIO floor
 * with the frame's derived full-pane width when the caller knows it
 * (CanvasViewport); without it the AUDIO minimum applies. Pure —
 * unit-tested.
 */
export function documentBlocksToRects(
  blocks: ReadonlyArray<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data?: unknown;
  }>,
  layouts: ReadonlyMap<string, Pick<BlockLayout, 'width' | 'height'>>,
  options?: {
    excludeId?: string;
    liveAudioWidth?: number | null;
    measuredSizes?: ReadonlyMap<string, BlockSize>;
  },
): BlockRect[] {
  const rects: BlockRect[] = [];
  const liveAudioWidth =
    options?.liveAudioWidth != null &&
    Number.isFinite(options.liveAudioWidth) &&
    (options.liveAudioWidth as number) > 0
      ? (options.liveAudioWidth as number)
      : null;
  const finitePositive = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  for (const block of blocks) {
    if (options?.excludeId != null && block.id === options.excludeId) continue;
    // Pinned AUDIO has no canvas node (it renders in the editor-level pinned
    // band above the canvas), so it occupies no canvas flow space here.
    // `=== true` keeps legacy blocks without the key on the canvas path.
    if (block.type === 'AUDIO' && isPinnedAudioData(block.data)) continue;
    const layout = layouts.get(block.id);
    const measured = options?.measuredSizes?.get(block.id);
    const x = Number.isFinite(block.position.x) ? block.position.x : DEFAULT_BLOCK_POSITION.x;
    const y = Number.isFinite(block.position.y) ? block.position.y : DEFAULT_BLOCK_POSITION.y;
    if (block.type === 'AUDIO' && liveAudioWidth != null && layout?.width === undefined) {
      rects.push({
        x,
        y,
        width: finitePositive(measured?.width) ?? liveAudioWidth,
        height:
          finitePositive(measured?.height) ?? finitePositive(layout?.height) ?? AUDIO_RENDERED_FALLBACK_HEIGHT,
      });
      continue;
    }
    const fallback = defaultBlockSizeForType(block.type);
    rects.push({
      x,
      y,
      width: finitePositive(measured?.width) ?? finitePositive(layout?.width) ?? fallback.width,
      height: finitePositive(measured?.height) ?? finitePositive(layout?.height) ?? fallback.height,
    });
  }
  return rects;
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
