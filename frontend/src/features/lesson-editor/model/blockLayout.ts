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
import { DIVIDER_BLOCK_HEIGHT, DIVIDER_BLOCK_WIDTH } from './constants';
import { MAX_IMAGE_DISPLAY_HEIGHT, MAX_IMAGE_DISPLAY_WIDTH } from '../blocks/image/imageSizing';

export interface BlockLayout {
  x: number;
  y: number;
  width?: number;
  height?: number;
  /**
   * QUESTION_REFERENCE proportional scale (1 = natural card). Persisted in
   * the client-side layout overlay only — never in the document block data.
   */
  scale?: number;
  /**
   * Unscaled natural width of the QUESTION_REFERENCE card captured when the
   * proportional resize starts. Together with `scale` it yields the exact
   * rendered (scaled) width/height stored in `width`/`height`.
   */
  baseWidth?: number;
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
  if ((a.scale ?? undefined) !== (b.scale ?? undefined)) return false;
  if ((a.baseWidth ?? undefined) !== (b.baseWidth ?? undefined)) return false;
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
 * Horizontal breathing room (in FLOW units) between a TEXT block and the
 * visible working-area edges. A TEXT block's rendered width is capped at
 * `paneWidth - TEXT_BLOCK_PANE_MARGIN` so long text always wraps inside the
 * pane instead of overflowing to the right at any zoom level.
 */
export const TEXT_BLOCK_PANE_MARGIN = 48;

/**
 * Maximum visible width (FLOW units) for a TEXT block in a pane of
 * `paneWidth` flow units: `paneWidth - TEXT_BLOCK_PANE_MARGIN`.
 * Returns `null` when the pane width is unknown/not yet measured (jsdom,
 * headless, first frame) — callers then keep their existing size cap.
 * Pure — unit-tested.
 */
export function maxTextBlockFlowWidth(
  paneWidth: number | null | undefined,
): number | null {
  if (
    typeof paneWidth !== 'number' ||
    !Number.isFinite(paneWidth) ||
    paneWidth <= 0
  ) {
    return null;
  }
  return Math.max(1, paneWidth - TEXT_BLOCK_PANE_MARGIN);
}

/**
 * Clamp a TEXT block width to the visible pane width:
 * `min(width, paneWidth - TEXT_BLOCK_PANE_MARGIN)`.
 *
 * - `width` missing/invalid → `undefined` (content-driven block stays
 *   content-driven; the renderer still caps it by the pane via CSS).
 * - pane width unknown → `width` unchanged.
 * - a block narrower than the pane keeps its own width (manual resize /
 *   pasted width preserved).
 *
 * Used by Add TEXT, Cmd/Ctrl+V paste and Cmd/Ctrl+drag clone, and by the
 * canvas projection so legacy overlays with an oversized width adapt at
 * render time without rewriting the stored layout.
 * Pure — unit-tested.
 */
export function clampTextBlockWidth(
  width: number | null | undefined,
  paneWidth: number | null | undefined,
): number | undefined {
  if (
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    width <= 0
  ) {
    return undefined;
  }
  const maxWidth = maxTextBlockFlowWidth(paneWidth);
  return maxWidth == null ? width : Math.min(width, maxWidth);
}

/**
 * Canonical content origin: the top-left of the document content in flow
 * coordinates. The vertical arrangement starts its left-flush column here
 * (`alignBlocksVertically`: `x = 0`, first block at `y = 0`), and the Add
 * flow appends a new block in this column when it is visible — never in a
 * neighbour's arbitrary column.
 *
 * This is a DOCUMENT coordinate, not the visible camera corner: after panning
 * or zooming, the same `x = 0` can sit off-screen. Commands that mean "the
 * beginning of the VISIBLE working area" (notably «Переместить наверх») must
 * derive their target from `visiblePaneRect` + `visiblePaneInterior` instead.
 */
export const CONTENT_ORIGIN_POSITION: BlockLayout = { x: 0, y: 0 };

/**
 * Canonical anchor for a fresh AUDIO block: the same content origin. It
 * coincides with the visible corner at the default viewport, and is used ONLY
 * as the last-resort base when the live viewport is unavailable (headless
 * tests); the live Add flow derives the VISIBLE top-left corner from the
 * viewport state (see `handleCreateBlock`), so a panned/zoomed canvas still
 * births the block where the user looks instead of off-screen.
 */
export const AUDIO_ORIGIN_POSITION: BlockLayout = CONTENT_ORIGIN_POSITION;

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

/** CSS pixels → flow units for a pane edge; `null` when the reading is unusable. */
function paneEdgeInFlow(px: number | null | undefined, zoom: number): number | null {
  if (px == null || !Number.isFinite(px) || px <= 0) return null;
  const size = px / zoom;
  return Number.isFinite(size) && size > 0 ? size : null;
}

/**
 * The VISIBLE pane as a rectangle in flow coordinates.
 *
 * Origin from the viewport transform (`viewportTopLeftCorner`: pane-relative
 * (0, 0) ↔ flow `(-viewport.x / zoom, -viewport.y / zoom)`) and size from the
 * pane's CSS pixels divided by the live zoom — the same px→flow contract as
 * `audioFlowWidth`. The React Flow pane IS the working area: it already
 * excludes the sidebar, lesson header, pinned PDF dock and toolbar, but NOT
 * the browser window. Returns `null` when no usable geometry exists (caller
 * keeps its previous base). Pure — unit-tested.
 */
export function visiblePaneRect(
  viewport: { x: number; y: number; zoom: number } | null | undefined,
  paneWidthPx: number | null | undefined,
  paneHeightPx: number | null | undefined,
): BlockRect | null {
  const corner = viewportTopLeftCorner(viewport);
  if (corner == null || viewport == null) return null;
  const width = paneEdgeInFlow(paneWidthPx, viewport.zoom);
  const height = paneEdgeInFlow(paneHeightPx, viewport.zoom);
  if (width == null || height == null) return null;
  return { x: corner.x, y: corner.y, width, height };
}

/**
 * Visible-pane rect with a client-size fallback for the pre-measurement frame.
 *
 * `visiblePaneRect` returns `null` until React Flow reports the pane's
 * `width`/`height` through `useStore` (first render, ResizeObserver not yet
 * fired). Creation gestures must still centre the new block in the visible
 * area instead of falling back to the document chain, so each unusable pane
 * dimension is replaced independently with the supplied CSS-px fallback
 * (container rect / window viewport). The viewport transform still comes from
 * the live React Flow viewport, so pan and zoom remain exact.
 */
export function visiblePaneRectWithFallback(
  viewport: { x: number; y: number; zoom: number } | null | undefined,
  paneWidthPx: number | null | undefined,
  paneHeightPx: number | null | undefined,
  fallbackWidthPx: number | null | undefined,
  fallbackHeightPx: number | null | undefined,
): BlockRect | null {
  const usable = (value: number | null | undefined): value is number =>
    value != null && Number.isFinite(value) && value > 0;
  const width = usable(paneWidthPx) ? paneWidthPx : fallbackWidthPx;
  const height = usable(paneHeightPx) ? paneHeightPx : fallbackHeightPx;
  return visiblePaneRect(viewport, width, height);
}

/**
 * Live painted size of an overlay card (INTERACTIVE_PDF / INTERACTIVE_IMAGE
 * QUESTION_REFERENCE) as a FLOW-space `BlockSize`, or `undefined` when nothing
 * usable is available.
 *
 * The floating interactive card is NOT a React Flow node: it renders in the
 * canvas overlay plane (`[data-testid="interactive-pdf-overlay"]`), which sits
 * OUTSIDE the transformed React Flow viewport. Its `getBoundingClientRect()` is
 * therefore in SCREEN pixels (never rescaled by the canvas zoom), and its
 * flow-space footprint is `screen px / zoom` — the same px→flow contract every
 * geometry command already uses (`paneEdgeInFlow`, `visiblePaneRect`,
 * `audioFlowWidth`). Because the divisor is the LIVE zoom, the same painting
 * covers different flow extents at 80% / 100% / 150% — no static constant can
 * substitute for the real measurement.
 *
 * Callers must probe a NON-ZERO, finite painted size first (a hidden/unmounted
 * card measures 0) and pass `undefined` values straight through: `undefined`
 * keeps the geometry contract "size unknown → conservative placement".
 * Pure — unit-tested.
 */
export function paintedCardFlowSize(
  widthPx: number | null | undefined,
  heightPx: number | null | undefined,
  zoom: number,
): BlockSize | undefined {
  const ratio = Number.isFinite(zoom) && zoom > 0 ? zoom : null;
  if (ratio == null) return undefined;
  if (typeof widthPx !== 'number' || !Number.isFinite(widthPx) || widthPx <= 0) return undefined;
  if (typeof heightPx !== 'number' || !Number.isFinite(heightPx) || heightPx <= 0) return undefined;
  const width = widthPx / ratio;
  const height = heightPx / ratio;
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    return undefined;
  }
  return { width, height };
}

/**
 * Padded interior of the visible pane in flow coordinates: the only area a new
 * card may occupy. `maxX`/`maxY` are the largest allowed TOP-LEFT coordinates,
 * so `x <= maxX` means `x + width <= visible.right - padding`. A footprint
 * wider/taller than the padded pane collapses to the inset (the card's top-left
 * — header and controls — stays reachable instead of being pushed outside).
 */
export interface PaneInterior {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function paneInterior(visible: BlockRect, size: BlockSize, padding: number): PaneInterior {
  const width = Number.isFinite(size.width) && size.width > 0 ? size.width : 0;
  const height = Number.isFinite(size.height) && size.height > 0 ? size.height : 0;
  const minX = visible.x + padding;
  const minY = visible.y + padding;
  return {
    minX,
    minY,
    maxX: Math.max(minX, visible.x + visible.width - width - padding),
    maxY: Math.max(minY, visible.y + visible.height - height - padding),
  };
}

/**
 * Padded interior for a footprint in the visible pane, or `null` when the
 * pane geometry is unusable. Public wrapper for commands that must resolve
 * their start point from the SAME visible-area contract as the Add flow
 * («Переместить наверх»): the pane's top-left in flow units plus the standard
 * `INSERTION_PADDING` inset, never a raw content/window coordinate.
 */
export function visiblePaneInterior(
  visible: BlockRect | null | undefined,
  size: BlockSize,
  padding: number = INSERTION_PADDING,
): PaneInterior | null {
  if (visible == null) return null;
  if (!Number.isFinite(visible.x) || !Number.isFinite(visible.y)) return null;
  if (!Number.isFinite(visible.width) || !Number.isFinite(visible.height)) return null;
  if (!(visible.width > 0) || !(visible.height > 0)) return null;
  const pad = Number.isFinite(padding) && padding >= 0 ? padding : INSERTION_PADDING;
  return paneInterior(visible, size, pad);
}

/**
 * Base position for a NEW block that keeps its WHOLE footprint inside the
 * visible pane.
 *
 * Horizontal: the footprint is centred in the pane and then clamped into the
 * padded interior, so neither edge can leave the pane — a footprint wider than
 * the pane collapses to the left inset, which keeps the card's left edge (and
 * its header/controls) visible instead of pushing it further right. This
 * replaces the old "the pane CENTRE is the block's top-left corner" rule,
 * which shifted every new block right by half its own width.
 *
 * Vertical: the block is anchored at the pane's TOP inset — the same top-edge
 * contract AUDIO already uses (`audioInitialBase`) — which keeps the whole
 * card visible whenever it fits and leaves the free space below for the
 * cascade (a vertically centred base would waste it). The bottom edge is
 * guaranteed by `paneInterior` / `findFreePlacementInPane`; this base is
 * always inside the padded interior on both axes.
 *
 * Pure; returns `null` without usable pane geometry so the caller can keep its
 * previous base (never a silent fallback to a wrong coordinate system).
 */
export function fitBaseInVisiblePane(
  visible: BlockRect | null,
  size: BlockSize,
  padding: number = INSERTION_PADDING,
): BlockLayout | null {
  if (visible == null) return null;
  if (!Number.isFinite(visible.x) || !Number.isFinite(visible.y)) return null;
  if (!Number.isFinite(visible.width) || !Number.isFinite(visible.height)) return null;
  if (!(visible.width > 0) || !(visible.height > 0)) return null;
  const pad = Number.isFinite(padding) && padding >= 0 ? padding : INSERTION_PADDING;
  const width = Number.isFinite(size.width) && size.width > 0 ? size.width : 0;
  const { minX, maxX, minY } = paneInterior(visible, size, pad);
  const centeredX = visible.x + (visible.width - width) / 2;
  return {
    x: Math.min(Math.max(centeredX, minX), maxX),
    y: minY,
  };
}

/** Area of the intersection of two rects (0 when they do not overlap). */
function overlapArea(a: BlockRect, b: BlockRect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

function clampTo(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * First free row at a FIXED x, scanning DOWN.
 *
 * Every overlapping rect pushes the candidate below its bottom edge plus
 * `gap`; the loop is finite because a cleared rect stays above the candidate.
 *
 * NO PANE CLAMP: clamping the result back to the pane's last valid row is
 * exactly what made a tall card overlap the neighbour above it (the reported
 * defect — a new question card was placed ON TOP of the SENTENCE_BUILDER
 * above it). The flow canvas is unbounded and pannable, so a card may sit
 * below the visible area instead of on top of another block.
 *
 * SHARED primitive: the Add placement and the move-to-top resolver
 * («Переместить наверх») must agree on what "free" means — one implementation,
 * two consumers.
 */
export function firstFreeRowAtX(
  x: number,
  startY: number,
  width: number,
  height: number,
  others: ReadonlyArray<BlockRect>,
  gap: number = STACK_GAP,
): number {
  let y = startY;
  for (let step = 0; step <= others.length; step += 1) {
    const candidate: BlockRect = { x, y, width, height };
    let lowestBottom = Number.NEGATIVE_INFINITY;
    for (const rect of others) {
      if (!rectsOverlap(candidate, rect)) continue;
      const bottom = rect.y + rect.height;
      if (bottom > lowestBottom) lowestBottom = bottom;
    }
    if (!Number.isFinite(lowestBottom)) return y;
    const nextY = lowestBottom + gap;
    // Overlap guarantees bottom > y; this guard only rejects malformed input.
    if (!(nextY > y)) return y;
    y = nextY;
  }
  return y;
}

/**
 * Top-left-first free slot INSIDE the pane, considering both axes.
 *
 * Candidate left edges are the pane inset and each neighbour's right edge +
 * `gap`; candidate top edges are the pane inset and each neighbour's bottom
 * edge + `gap`. For a leftmost/topmost first fit these are sufficient: a free
 * interval can only start at the pane edge or immediately after an occupied
 * rect. `null` means the pane cannot hold the footprint without an overlap.
 *
 * SHARED primitive (see `firstFreeRowAtX`).
 */
export function firstFreeSlotInPane(
  interior: PaneInterior,
  width: number,
  height: number,
  others: ReadonlyArray<BlockRect>,
  gap: number = STACK_GAP,
): BlockLayout | null {
  const xs = new Set<number>([interior.minX]);
  const ys = new Set<number>([interior.minY]);
  for (const rect of others) {
    const right = rect.x + rect.width + gap;
    if (right >= interior.minX && right <= interior.maxX) xs.add(right);
    const bottom = rect.y + rect.height + gap;
    if (bottom >= interior.minY && bottom <= interior.maxY) ys.add(bottom);
  }

  const sortedXs = Array.from(xs).sort((a, b) => a - b);
  const sortedYs = Array.from(ys).sort((a, b) => a - b);
  for (const y of sortedYs) {
    for (const x of sortedXs) {
      const candidate: BlockRect = { x, y, width, height };
      if (others.some((rect) => rectsOverlap(candidate, rect))) continue;
      return { x, y };
    }
  }
  return null;
}

/**
 * Cascade that is BOUNDED by the visible pane's padded interior.
 *
 * Same direction contract as the unbounded helpers (`down` for wide types,
 * `diagonal` otherwise), but the candidates are clamped into `interior`, so a
 * cascade can never walk a card past the pane's RIGHT edge.
 *
 * The VERTICAL axis is NOT clamped: a card that does not fit into the pane
 * walks DOWN past it (the canvas is unbounded/pannable) instead of being
 * forced back onto an existing block. The previous least-overlap fallback
 * ("stay inside the pane at any cost") put a new QUESTION_REFERENCE card
 * right on top of the SENTENCE_BUILDER above it — the reported defect.
 *
 * `origin` is already fitted (`fitBaseInVisiblePane`), hence ring 0 is always a
 * fully visible candidate. Pure — unit-tested.
 */
function findFreePlacementInPane(
  existing: ReadonlyArray<BlockRect>,
  origin: BlockLayout,
  size: BlockSize,
  interior: PaneInterior,
  direction: 'down' | 'diagonal',
): BlockLayout {
  // A FIXED column (the wide types: AUDIO, QUESTION_REFERENCE): the first
  // free row below the origin, exactly `STACK_GAP` under the blocking block.
  if (direction === 'down') {
    const x = clampTo(origin.x, interior.minX, interior.maxX);
    return { x, y: firstFreeRowAtX(x, origin.y, size.width, size.height, existing, STACK_GAP) };
  }

  const seen = new Set<string>();
  let lastX = origin.x;
  let lastY = origin.y;
  for (let ring = 0; ring < PLACEMENT_SCAN_LIMIT; ring += 1) {
    const x = clampTo(origin.x + ring * PLACEMENT_STEP, interior.minX, interior.maxX);
    const y = origin.y + ring * PLACEMENT_STEP;
    const key = `${x}|${y}`;
    if (seen.has(key)) break;
    seen.add(key);
    lastX = x;
    lastY = y;
    const candidate: BlockRect = { x, y, width: size.width, height: size.height };
    let area = 0;
    for (const rect of existing) area += overlapArea(candidate, rect);
    if (area === 0) return { x, y };
  }
  // No free row on the cascade path → the first free row in that column.
  // NEVER the least-overlap slot: an overlap is a defect.
  return {
    x: lastX,
    y: firstFreeRowAtX(lastX, lastY, size.width, size.height, existing, STACK_GAP),
  };
}


/**
 * QUESTION_REFERENCE footprint floor: the WIDEST card the type can paint.
 *
 * Width is grounded in the node's own layout, never invented: the
 * SENTENCE_BUILDER card AND the overlay cards of the interactive variants
 * (PDF/Image) all declare `minWidth: 260, width: min(640px, 92vw),
 * maxWidth: none` (`blocks/question-reference/QuestionReferenceBlock.tsx`,
 * `InteractivePdfCard.tsx`, `InteractiveImageCard.tsx`), so 640 flow units is
 * the exact width at zoom 1 and the only width that matters for a horizontal
 * fit. Height 400 is the SENTENCE_BUILDER card measured from its own box
 * (`p = 24px`, header 28 + 10 + instruction 20 + 24 + the player's
 * `min-height: 32 + 28 + 20 + 12 + 120` in `SentenceBuilderPlayer.tsx`); an
 * interactive card draws taller in the OVERLAY, but its canvas footprint is
 * the small anchor node, so 400 is the honest canvas reservation.
 *
 * Why a MAX, not a minimum: placement runs BEFORE the card is measured, and
 * the picker hands over IDs only (the question variant is unknown at that
 * moment), so the type floor is the only honest size available. Reserving the
 * widest variant is what keeps a new question card inside the pane — with the
 * previous accidental 320 × 120 fallback the fit/collision math under-reserved
 * a 640-wide card by half its width and the card hung past the pane's right
 * edge.
 *
 * NOT AN UPPER BOUND: the card is content-driven (the full question text plus
 * the inline answer fields), so it routinely paints TALLER than the 400 px
 * floor. The geometry layer therefore never treats this floor as the painted
 * size of an unmeasured card — an unknown footprint is handled conservatively
 * (`conservativeRects` in `model/blockLayout.ts`).
 *
 * The 640 px WIDTH is a MINIMUM too: the SENTENCE_BUILDER variant is that
 * wide, while the TEXT question card uses the Canvas working area capped at
 * 860 px (the pane width in flow units) — the measured width of a real card
 * is what the placement reserves.
 */
export const QUESTION_REFERENCE_CARD_WIDTH = 640;
export const QUESTION_REFERENCE_CARD_HEIGHT = 400;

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
      return { width: 600, height: 120 };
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
      // The divider is a real flow block: 1px line + 24px margins top/bottom
      // (see DividerBlockRenderer). The footprint must include those margins
      // so the next block and content bounds never collapse onto it.
      return { width: DIVIDER_BLOCK_WIDTH, height: DIVIDER_BLOCK_HEIGHT };
    case 'QUESTION_REFERENCE':
      // The NARROWEST variant of the type (`QUESTION_REFERENCE_CARD_*` above):
      // the SENTENCE_BUILDER card is that wide, while the TEXT question card
      // uses the Canvas working area capped at 860 px. The floor is a MINIMUM
      // — the measured size of a real card is what the placement reserves.
      return { width: QUESTION_REFERENCE_CARD_WIDTH, height: QUESTION_REFERENCE_CARD_HEIGHT };
    default:
      return { width: 320, height: 120 };
  }
}

/**
 * Footprint to reserve for a NEW block of `type`, using the render truth when
 * it is available.
 *
 * `defaultBlockSizeForType` is only a FLOOR: a content-driven card can paint
 * taller (or wider) than the floor, and reserving the floor would then place
 * the next block INSIDE the already painted one. `measuredSameType` carries the
 * live measured sizes (flow units) of already rendered nodes of the same type,
 * so the reservation grows to the largest card the type actually paints on this
 * canvas. Per axis `Math.max`, so a single unusually tall card does not widen
 * the footprint and vice versa.
 *
 * Growth is one-directional (never below the floor): the floor is grounded in
 * the node's own layout, so a smaller measurement (interactive anchor node,
 * manually shrunk card) must not shrink the reservation. Invalid entries are
 * ignored. Pure — unit-tested.
 */
export function footprintForNewBlock(
  type: string,
  measuredSameType?: Iterable<BlockSize> | null,
): BlockSize {
  const floor = defaultBlockSizeForType(type);
  let { width, height } = floor;
  if (measuredSameType == null) return { width, height };
  for (const size of measuredSameType) {
    if (Number.isFinite(size.width) && size.width > width) width = size.width;
    if (Number.isFinite(size.height) && size.height > height) height = size.height;
  }
  return { width, height };
}

/**
 * Chrome drawn by the IMAGE editing card around the picture itself (padding,
 * «Заменить»/size row, caption/alt fields and gaps). Placement reserves this
 * on top of `MAX_IMAGE_DISPLAY_HEIGHT` so centring an IMAGE keeps the whole
 * visible card inside the working area, not just the bitmap.
 */
export const IMAGE_PLACEMENT_UI_OVERHEAD = 60;

/**
 * Real footprint reserved for a NEW block of `type` when centring it in the
 * working area.
 *
 * `defaultBlockSizeForType` stays the conservative COLLISION floor (and is
 * unchanged for IMAGE: 320 × 240). IMAGE, however, paints up to
 * `MAX_IMAGE_DISPLAY_WIDTH` × (`MAX_IMAGE_DISPLAY_HEIGHT` + editing chrome)
 * right after upload, so centring the tiny floor put the real 760-wide card
 * off the right/bottom edge. This helper returns that REAL footprint for
 * IMAGE — clamped per axis into the visible pane minus `INSERTION_PADDING`
 * (a pane narrower than the card shrinks the reserved footprint, matching
 * what the upload sizing fits into the pane). Every other type keeps its
 * canonical `defaultBlockSizeForType` footprint. Pure — unit-tested.
 */
export function placementFootprintForType(
  type: string,
  visible?: BlockRect | null,
): BlockSize {
  const base = defaultBlockSizeForType(type);
  if (type !== 'IMAGE') return { width: base.width, height: base.height };

  let width = MAX_IMAGE_DISPLAY_WIDTH;
  let height = MAX_IMAGE_DISPLAY_HEIGHT + IMAGE_PLACEMENT_UI_OVERHEAD;

  if (
    visible != null &&
    Number.isFinite(visible.x) &&
    Number.isFinite(visible.y) &&
    Number.isFinite(visible.width) &&
    Number.isFinite(visible.height) &&
    visible.width > 0 &&
    visible.height > 0
  ) {
    const maxWidth = visible.width - 2 * INSERTION_PADDING;
    const maxHeight = visible.height - 2 * INSERTION_PADDING;
    if (maxWidth > 0) width = Math.min(width, maxWidth);
    if (maxHeight > 0) height = Math.min(height, maxHeight);
  }

  return { width, height };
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
 * - ШИРОКИЕ типы (`AUDIO`, `QUESTION_REFERENCE` — карточка вопроса рисуется
 *   `min(640px, 92vw)`) — каскад строго вниз (`origin.x` фиксирован,
 *   `findFreeAudioRectPlacement`), чтобы карточка не уползала вправо за край
 *   панели: диагональный шаг 40px на каждый занятый слот выносит 640-широкую
 *   карточку за правую границу уже на втором добавлении;
 * - все остальные типы — от базы (центр viewport в canvas-потоке или
 *   дефолтная позиция вне canvas), диагональный каскад
 *   (`findFreeRectPlacement`) до первого прямоугольника без наложений.
 *
 * `size` — footprint нового блока; по умолчанию per-type floor
 * (`defaultBlockSizeForType`). Вызыватели с точным знанием (canvas Add:
 * live full-pane ширина AUDIO) передают его явно. Чистая функция.
 *
 * `visible` — видимый прямоугольник панели в canvas-потоке
 * (`visiblePaneRect`). Когда он известен, база ПЕРВОГО кандидата — не сырая
 * точка `base` (центр панели), а `fitBaseInVisiblePane`, т.е. слот, в котором
 * карточка целиком помещается в рабочей области с учётом её размеров и
 * текущего зума. Каскад при этом ОГРАНИЧЕН внутренней областью панели
 * (`findFreePlacementInPane`): и правый, и НИЖНИЙ край карточки остаются
 * внутри рабочей области. Без геометрии панели `base` используется как
 * раньше — поведение вне canvas не меняется.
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
  visible?: BlockRect | null,
): BlockLayout {
  const footprint = size ?? defaultBlockSizeForType(type);
  const fitted = fitBaseInVisiblePane(visible ?? null, footprint);
  if (fitted != null && visible != null) {
    const interior = paneInterior(visible, footprint, INSERTION_PADDING);
    const placed = findFreePlacementInPane(
      existing,
      fitted,
      footprint,
      interior,
      type === 'AUDIO' || type === 'QUESTION_REFERENCE' ? 'down' : 'diagonal',
    );
    return snapBelowPaneToContentBottom(placed, existing, footprint, visible);
  }
  const origin = fitted ?? base;
  if (type === 'AUDIO' || type === 'QUESTION_REFERENCE') {
    return findFreeAudioRectPlacement(existing, origin, footprint);
  }
  return findFreeRectPlacement(existing, origin, footprint);
}

/** Lowest bottom edge of all reserved rects, or `null` when there are none. */
function lowestContentBottom(existing: ReadonlyArray<BlockRect>): number | null {
  let lowest: number | null = null;
  for (const rect of existing) {
    if (!Number.isFinite(rect.y) || !Number.isFinite(rect.height)) continue;
    const bottom = rect.y + rect.height;
    if (lowest == null || bottom > lowest) lowest = bottom;
  }
  return lowest;
}

/**
 * A cascade candidate that leaves the visible pane BELOW should land at the
 * canonical `contentBottom + STACK_GAP` row instead of an arbitrary ring
 * offset. The canvas is unbounded and pannable, so the card is allowed to sit
 * outside the current viewport — it just must not cover existing content and
 * must keep the same stack gap the appended contract uses.
 */
function snapBelowPaneToContentBottom(
  placed: BlockLayout,
  existing: ReadonlyArray<BlockRect>,
  footprint: BlockSize,
  visible: BlockRect,
): BlockLayout {
  const lowest = lowestContentBottom(existing);
  if (lowest == null) return placed;
  // Either the cascade has left the visible pane below, or it already sits
  // under the whole content: use the canonical bottom row with STACK_GAP
  // instead of an arbitrary cascade step that may leave a smaller gap.
  const belowPane = placed.y > visible.y + visible.height;
  const belowContent = placed.y >= lowest;
  if (!belowPane && !belowContent) return placed;
  const y = lowest + STACK_GAP;
  const candidate: BlockRect = {
    x: placed.x,
    y,
    width: footprint.width,
    height: footprint.height,
  };
  if (existing.some((rect) => rectsOverlap(candidate, rect))) return placed;
  return { x: placed.x, y };
}

/**
 * Placement for a NEW block that prefers the CENTRE of the visible pane
 * (both axes), clamped so the whole footprint stays inside `visible`.
 *
 * Unlike `computeNewBlockPlacement` (generic contract: horizontally centred,
 * vertically anchored at the pane's top inset), this helper is for block
 * creation gestures that must land where the user is looking (palette / Add
 * toolbar). When the centred slot overlaps an existing rect, it escapes with
 * the same bounded in-pane cascade as `computeNewBlockPlacement`. Without
 * usable pane geometry it falls back to the legacy `computeNewBlockPlacement`
 * base/cascade (cameras unavailable in headless tests).
 *
 * Pure — returns a fresh object.
 */
export function computeCenteredBlockPlacement(
  type: string,
  center: BlockLayout,
  existing: ReadonlyArray<BlockRect>,
  size?: BlockSize,
  visible?: BlockRect | null,
): BlockLayout {
  const fallback = size ?? defaultBlockSizeForType(type);
  const width = Number.isFinite(fallback.width) && fallback.width > 0 ? fallback.width : 0;
  const height = Number.isFinite(fallback.height) && fallback.height > 0 ? fallback.height : 0;
  const footprint: BlockSize = { width, height };
  const usableVisible =
    visible != null &&
    Number.isFinite(visible.x) &&
    Number.isFinite(visible.y) &&
    Number.isFinite(visible.width) &&
    Number.isFinite(visible.height) &&
    visible.width > 0 &&
    visible.height > 0;

  if (!usableVisible || visible == null) {
    return computeNewBlockPlacement(type, center, existing, footprint, null);
  }

  const centerX = Number.isFinite(center.x) ? center.x : visible.x + visible.width / 2;
  const centerY = Number.isFinite(center.y) ? center.y : visible.y + visible.height / 2;
  const minX = visible.x;
  const minY = visible.y;
  const maxX = Math.max(minX, visible.x + visible.width - width);
  const maxY = Math.max(minY, visible.y + visible.height - height);
  const base: BlockLayout = {
    x: clampTo(centerX - width / 2, minX, maxX),
    y: clampTo(centerY - height / 2, minY, maxY),
  };

  const candidate: BlockRect = { x: base.x, y: base.y, width, height };
  if (!existing.some((rect) => rectsOverlap(candidate, rect))) return base;

  const interior = paneInterior(visible, footprint, 0);
  const rawEscaped = findFreePlacementInPane(
    existing,
    base,
    footprint,
    interior,
    type === 'AUDIO' || type === 'QUESTION_REFERENCE' ? 'down' : 'diagonal',
  );
  const escaped = snapBelowPaneToContentBottom(rawEscaped, existing, footprint, visible);
  // Post-clamp safety for the REAL footprint: if the escape result can be
  // pulled back inside the pane without overlapping anything, do so. When the
  // pane is genuinely too small, no-overlap wins (the canvas is pannable).
  const clampedX = clampTo(escaped.x, minX, maxX);
  const clampedY = clampTo(escaped.y, minY, maxY);
  if (clampedX === escaped.x && clampedY === escaped.y) return escaped;
  const clampedRect: BlockRect = { x: clampedX, y: clampedY, width, height };
  if (!existing.some((rect) => rectsOverlap(clampedRect, rect))) {
    return { x: clampedX, y: clampedY };
  }
  return escaped;
}

/**
 * Placement for a new block that must be APPENDED BELOW the existing canvas
 * content, inside the currently visible working area.
 *
 * This is the QUESTION_REFERENCE / SENTENCE_BUILDER Add contract:
 * - column: the canonical chain column (`CONTENT_ORIGIN_POSITION.x`, the same
 *   `x = 0` the vertical arrangement uses) when that column is inside the
 *   visible pane; otherwise the visible LEFT edge. A panned/zoomed viewport can
 *   put the content origin off-screen in either direction, and clamping to the
 *   right edge would reproduce the reported \"new card in the right part\"
 *   defect. The card is NOT centred horizontally.
 * - row: below the LOWEST existing canvas rect plus `STACK_GAP`, so the card
 *   never covers an existing block. With no canvas content it starts at the
 *   pane's top inset.
 * - bounds: the row is NEVER reset to the pane's top inset and the row is
 *   never clamped to the pane's last valid row. Both used to push the scan
 *   back over the existing blocks, and the least-overlap fallback then
 *   returned a slot ON TOP of the block above — the reported defect (a new
 *   INPUT/FILL_GAPS question card covered the lower part of the
 *   SENTENCE_BUILDER above it). When the content is taller than the visible
 *   pane the new card lands BELOW it (the canvas is unbounded/pannable);
 *   an overlap is never acceptable.
 *
 * The size is the caller's footprint estimate (type floor grown by measured
 * same-type cards), so a tall SENTENCE_BUILDER is reserved before paint. The
 * `existing` rects must be the CONSERVATIVE ones (`documentBlocksToRects`), so
 * an unmeasured block is reserved at its real size instead of the small
 * per-type floor. Only the SELECTED/new block is positioned; `existing` is
 * never mutated. Without usable pane geometry the legacy below/cascade
 * behaviour is preserved.
 */
export function computeAppendedBlockPlacement(
  existing: ReadonlyArray<BlockRect>,
  size: BlockSize,
  visible?: BlockRect | null,
  direction: 'down' | 'diagonal' = 'down',
): BlockLayout {
  const footprint: BlockSize = {
    width: Number.isFinite(size.width) && size.width > 0 ? size.width : 0,
    height: Number.isFinite(size.height) && size.height > 0 ? size.height : 0,
  };

  let lowestBottom: number | null = null;
  for (const rect of existing) {
    if (!Number.isFinite(rect.y) || !Number.isFinite(rect.height)) continue;
    const bottom = rect.y + rect.height;
    if (lowestBottom == null || bottom > lowestBottom) lowestBottom = bottom;
  }
  const belowY = lowestBottom == null ? CONTENT_ORIGIN_POSITION.y : lowestBottom + STACK_GAP;

  const interior = visiblePaneInterior(visible, footprint);
  if (interior != null && visible != null) {
    // Horizontal: keep the chain column when it is visible. If the content
    // origin is off-screen (panned left OR right), fall back to the visible
    // LEFT edge — never to the right edge, otherwise a panned-right camera
    // would reproduce the reported \"new card in the right part\" defect.
    // No horizontal padding here: x = 0 is the canonical column and is already
    // flush with the working-area edge at the default viewport.
    const minX = visible.x;
    const maxX = Math.max(minX, visible.x + visible.width - footprint.width);
    const originX =
      CONTENT_ORIGIN_POSITION.x >= minX && CONTENT_ORIGIN_POSITION.x <= maxX
        ? CONTENT_ORIGIN_POSITION.x
        : minX;
    // Vertical: ALWAYS below the content (the chain never grows upwards).
    // The row is NOT reset to the pane's top inset when it does not fit:
    // that reset sent the scan back over the existing blocks, and the
    // least-overlap fallback then placed the new card ON TOP of the block
    // above it (the reported defect). When the content is taller than the
    // visible pane the new card simply lands below it — the canvas is
    // unbounded and pannable, and an overlap is never acceptable.
    const originY = belowY;
    // `down` means a FIXED chain column: keep `originX` exactly (x = 0 at the
    // default viewport) instead of the centred-cascade inset used by
    // `paneInterior`. The diagonal branch keeps the regular padded interior.
    const columnInterior =
      direction === 'down' ? { ...interior, minX: originX, maxX: originX } : interior;
    return findFreePlacementInPane(
      existing,
      { x: originX, y: Math.max(originY, interior.minY) },
      footprint,
      columnInterior,
      direction,
    );
  }

  const origin = { x: CONTENT_ORIGIN_POSITION.x, y: belowY };
  return direction === 'diagonal'
    ? findFreeRectPlacement(existing, origin, footprint)
    : findFreeAudioRectPlacement(existing, origin, footprint);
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
 * Stack height of ONE chain block. Shared by `alignBlocksVertically` and the
 * «Переместить выше/ниже» dock so both resolve the same size for the same
 * block (live measurement → type-specific floor; expanded PDF/EPUB uses the
 * expanded height, pinned AUDIO never reaches this helper).
 */
function chainHeightOf(
  block: LessonBlock,
  expandedBlockId: string | null | undefined,
  measuredHeights: ReadonlyMap<string, number>,
): number {
  // DIVIDER has a fixed flow footprint (1px line + 24px margins). A stale
  // stored size or a transient DOM measurement must never change the chain
  // slot reserved for the separator.
  if (block.type === 'DIVIDER') return DIVIDER_BLOCK_HEIGHT;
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
}

/**
 * Vertical Stack Flow: snap every visible canvas block into one left-flush
 * column starting at y = 0 (`y[i] = prevY + prevHeight + STACK_GAP`,
 * `x = 0` for every block, document order kept — never re-sorted). This is a
 * SINGLE pass over the raw `blocks` array: DIVIDER is a full flow participant
 * (49px footprint) and is never skipped by a separate content-only pass.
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
  const heightOf = (block: LessonBlock): number =>
    chainHeightOf(block, expandedBlockId, measuredHeights);
  // Process blocks in VISUAL ORDER (by position.y) so the vertical stack
  // follows what the user sees, not the document array order. This matches
  // the behaviour of `dockBlockToNeighbour` (move up/down arrows) which also
  // uses visual order. The output array preserves the original document order.
  const visualOrder = [...blocks.keys()].sort((a, b) => compareVisualOrder(blocks, a, b));
  // ONE shared column for the whole chain: the x of the first visible block,
  // or 0 when that first block still sits at the default (unplaced) origin.
  // Previously each "placed" block kept its own x, so a moved IMAGE stayed
  // offset to the right of the text/heading column after settle/align.
  const firstIndex = visualOrder.find((index) => {
    const block = blocks[index];
    return !(block.type === 'AUDIO' && isPinnedAudioData((block as { data?: unknown }).data));
  });
  let chainX = 0;
  if (firstIndex != null) {
    const first = blocks[firstIndex];
    const firstIsUnplaced =
      first.position.x === DEFAULT_BLOCK_POSITION.x &&
      first.position.y === DEFAULT_BLOCK_POSITION.y;
    chainX =
      !firstIsUnplaced &&
      typeof first.position.x === 'number' &&
      Number.isFinite(first.position.x)
        ? first.position.x
        : 0;
  }
  let moved = false;
  let cursorY = 0;
  const positionsByIndex = new Map<number, { x: number; y: number }>();
  for (const index of visualOrder) {
    const block = blocks[index];
    // Pinned AUDIO renders outside the canvas: never restack it and never
    // let it consume chain space.
    if (block.type === 'AUDIO' && isPinnedAudioData((block as { data?: unknown }).data)) {
      continue;
    }
    const height = heightOf(block);
    const slot = { x: chainX, y: cursorY };
    cursorY = cursorY + height + STACK_GAP;
    if (block.position.x !== slot.x || block.position.y !== slot.y) {
      moved = true;
      positionsByIndex.set(index, slot);
    }
  }
  if (!moved) return blocks as LessonBlock[];
  const next = blocks.map((block, index) => {
    const slot = positionsByIndex.get(index);
    if (slot == null) return block;
    return { ...block, position: { x: slot.x, y: slot.y } };
  });
  return next as LessonBlock[];
}

/**
 * Column x for a duplicated flow block (`Cmd/Ctrl+drag` clone and
 * `Cmd/Ctrl+V` paste of TEXT/HEADING). The copy keeps its own drop/paste `y`
 * but must not hang shifted horizontally relative to the chain:
 *
 *  - the previous block is resolved by VISUAL y: the canvas block with the
 *    largest `position.y <= targetY` (nearest block above the copy);
 *  - when the copy lands above every block, the nearest block below
 *    (smallest `position.y > targetY`) is used instead;
 *  - the result is that neighbour's `position.x` (`0` when the column is
 *    left-flush, or when there is no neighbour).
 *
 * Pinned AUDIO has no canvas coordinate and is ignored. Pure.
 */
export function resolveCopyColumnX(
  blocks: ReadonlyArray<LessonBlock>,
  targetY: number,
): number {
  if (!Number.isFinite(targetY)) return 0;
  let aboveIndex = -1;
  let aboveY = -Infinity;
  let belowIndex = -1;
  let belowY = Infinity;
  for (let index = 0; index < blocks.length; index += 1) {
    const candidate = blocks[index];
    if (isPinnedAudioBlockLike(candidate)) continue;
    const y = candidate.position?.y;
    if (typeof y !== 'number' || !Number.isFinite(y)) continue;
    if (y <= targetY) {
      if (y > aboveY) {
        aboveY = y;
        aboveIndex = index;
      }
    } else if (y < belowY) {
      belowY = y;
      belowIndex = index;
    }
  }
  const neighbour = aboveIndex >= 0 ? blocks[aboveIndex] : belowIndex >= 0 ? blocks[belowIndex] : null;
  if (neighbour == null) return 0;
  const x = neighbour.position?.x;
  return typeof x === 'number' && Number.isFinite(x) ? x : 0;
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
 * Vertical dock used by the IMAGE (and other canvas blocks) «Переместить
 * выше/ниже» arrows.
 *
 * POSITION-ONLY — the document order is NEVER changed. Reordering was the
 * screenshot bug: moving an IMAGE up swapped it with its predecessor, so the
 * chain re-anchored the card at `y = 0` and it jumped ABOVE the text/heading.
 * Here the card keeps its array slot and only its `position.y` is docked to
 * the neighbour:
 *
 * - `direction === -1` («выше»): under the previous VISUAL canvas block
 *   (nearest non-pinned block with the largest `position.y` below this
 *   block's `position.y`) — `y = prev.y + prev.height + STACK_GAP`;
 *   document array order is irrelevant (a legacy document can keep the
 *   IMAGE first in the array while painting it under a TEXT);
 * - `direction === 1` («ниже»): above the next chain block —
 *   `y = next.y - height - STACK_GAP`.
 *
 * Both formulas also close an existing gap/overlap in that direction: a
 * floating card is pulled to the neighbour's edge, an already-docked card is a
 * no-op. The formula for the moved card matches the TEXT/HEADING chain
 * (`alignBlocksVertically`) exactly; the blocks AFTER it are then re-docked
 * under its new bottom edge (pull-up / push-down), so the chain below follows
 * instead of leaving a gap. Blocks before it are never moved. Pinned AUDIO
 * consumes no chain space and is never used as an anchor.
 *
 * `measuredHeights` is the same live-height map `alignBlocksVertically` takes
 * (React Flow measurement → overlay size → floor), so an IMAGE contributes its
 * real 400–580 px height instead of the 240 px placeholder when the suffix or
 * the "down" target is computed.
 *
 * Pure and immutable. Returns the INPUT reference for an unknown id, a pinned
 * AUDIO card, no neighbour in that direction, or when the dock changes
 * nothing (the store treats that as a full no-op).
 */
export function dockBlockToNeighbour(
  blocks: ReadonlyArray<LessonBlock>,
  movedId: string,
  direction: -1 | 1,
  expandedBlockId: string | null | undefined,
  measuredHeights: ReadonlyMap<string, number>,
): LessonBlock[] {
  const index = blocks.findIndex((block) => block.id === movedId);
  if (index < 0) return blocks as LessonBlock[];

  const moved = blocks[index];
  // Pinned AUDIO renders outside the canvas; its stored position is not a
  // canvas coordinate, so it has nothing to dock.
  if (moved.type === 'AUDIO' && isPinnedAudioData(moved.data)) return blocks as LessonBlock[];

  const movedHeight = chainHeightOf(moved, expandedBlockId, measuredHeights);
  const oldY = moved.position.y;
  let neighbourIndex = -1;
  let targetY: number;
  let targetX: number;

  if (direction < 0) {
    // Previous block in VISUAL order: nearest canvas block above this one
    // (strictly smaller position.y, largest such y). DIVIDER is a fixed
    // boundary marker that does not move, but it IS a geometric anchor for
    // «выше»: docking under it reserves its footprint so the moved card lands
    // strictly below the separator instead of on top of it. Pinned AUDIO
    // consumes no chain space and is never an anchor. Array order is not
    // consulted — legacy documents may keep the IMAGE first in the array
    // while it is painted under the TEXT.
    let bestY = -Infinity;
    for (let i = 0; i < blocks.length; i += 1) {
      if (i === index) continue;
      const candidate = blocks[i];
      if (isPinnedAudioBlockLike(candidate)) continue;
      const y = candidate.position?.y;
      if (typeof y !== 'number' || !Number.isFinite(y)) continue;
      if (y < oldY && y > bestY) {
        bestY = y;
        neighbourIndex = i;
      }
    }
    if (neighbourIndex < 0) return blocks as LessonBlock[];
    const neighbour = blocks[neighbourIndex];
    const neighbourHeight = chainHeightOf(neighbour, expandedBlockId, measuredHeights);
    targetY = neighbour.position.y + neighbourHeight + STACK_GAP;
    targetX =
      typeof neighbour.position.x === 'number' && Number.isFinite(neighbour.position.x)
        ? neighbour.position.x
        : 0;
  } else {
    // Next block in VISUAL order: nearest canvas block below this one
    // (strictly larger position.y, smallest such y). DIVIDER is a valid
    // geometric anchor here too (a moved DIVIDER docks above the next block
    // with its fixed 49px footprint); pinned AUDIO consumes no chain space
    // and is never an anchor. The moved card is docked just above this
    // neighbour.
    let bestY = Infinity;
    for (let i = 0; i < blocks.length; i += 1) {
      if (i === index) continue;
      const candidate = blocks[i];
      if (isPinnedAudioBlockLike(candidate)) continue;
      const y = candidate.position?.y;
      if (typeof y !== 'number' || !Number.isFinite(y)) continue;
      if (y > oldY && y < bestY) {
        bestY = y;
        neighbourIndex = i;
      }
    }
    if (neighbourIndex < 0) return blocks as LessonBlock[];
    const neighbour = blocks[neighbourIndex];
    targetY = neighbour.position.y - movedHeight - STACK_GAP;
    targetX =
      typeof neighbour.position.x === 'number' && Number.isFinite(neighbour.position.x)
        ? neighbour.position.x
        : 0;
  }
  if (!Number.isFinite(targetY)) return blocks as LessonBlock[];

  let changed = targetY !== moved.position.y || targetX !== moved.position.x;
  const next: LessonBlock[] = [...blocks];
  if (changed) {
    // The moved card joins its neighbour's column as well as its vertical
    // slot (left edge of the chain when the neighbour sits at x = 0).
    next[index] = { ...moved, position: { ...moved.position, x: targetX, y: targetY } };
  }

  // Keep the chain below attached: re-stack every block VISUALLY below the
  // moved card's pre-drag position, in VISUAL y order — never array order.
  // Array order can drift from the painted layout (a DIVIDER or another block
  // stored at a different array slot than its y); walking `index + 1` leaves
  // those blocks in place while squeezing the rest under the moved card, so
  // they overlap. Blocks visually above/equal to oldY are never touched.
  // DIVIDER participates with its fixed 49px slot + STACK_GAP; pinned AUDIO
  // consumes no cursor space. x is preserved; only y changes.
  const suffixIndexes: number[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    if (i === index) continue;
    const block = blocks[i];
    if (isPinnedAudioBlockLike(block)) continue;
    const y = block.position?.y;
    if (typeof y !== 'number' || !Number.isFinite(y) || y <= oldY) continue;
    suffixIndexes.push(i);
  }
  suffixIndexes.sort((a, b) => compareVisualOrder(blocks, a, b));

  let cursorY = targetY + movedHeight + STACK_GAP;
  for (const suffixIndex of suffixIndexes) {
    const block = blocks[suffixIndex];
    const height = chainHeightOf(block, expandedBlockId, measuredHeights);
    if (block.position.y !== cursorY) {
      next[suffixIndex] = { ...block, position: { ...block.position, y: cursorY } };
      changed = true;
    }
    cursorY = cursorY + height + STACK_GAP;
  }

  return changed ? next : (blocks as LessonBlock[]);
}

function isDividerBlock(block: { type: string }): boolean {
  return block.type === 'DIVIDER';
}

function isPinnedAudioBlockLike(block: { type: string; data?: unknown }): boolean {
  return block.type === 'AUDIO' && isPinnedAudioData(block.data);
}

function visualYOf(block: LessonBlock): number {
  const y = block.position?.y;
  return typeof y === 'number' && Number.isFinite(y) ? y : Number.POSITIVE_INFINITY;
}

/**
 * Visual order: `position.y` ascending. Blocks sharing the same y (or lacking
 * a finite y, e.g. an un-laid-out fixture) fall back to their array order so
 * the previous deterministic behaviour is preserved when y carries no signal.
 */
function compareVisualOrder(
  blocks: ReadonlyArray<LessonBlock>,
  aIndex: number,
  bIndex: number,
): number {
  const ay = visualYOf(blocks[aIndex]);
  const by = visualYOf(blocks[bIndex]);
  if (ay !== by) return ay < by ? -1 : 1;
  return aIndex - bIndex;
}

function findVisualContentNeighbourIndex(
  blocks: ReadonlyArray<LessonBlock>,
  fromIndex: number,
  direction: -1 | 1,
  includeDivider = false,
): number {
  let neighbourIndex = -1;
  for (let i = 0; i < blocks.length; i += 1) {
    if (i === fromIndex) continue;
    const candidate = blocks[i];
    // Pinned AUDIO occupies no canvas flow slot. DIVIDER is a fixed boundary
    // marker; it is still a valid anchor for «выше» (moved card docks under
    // it), but never a target in the down direction unless asked for.
    if (isPinnedAudioBlockLike(candidate)) continue;
    if (!includeDivider && isDividerBlock(candidate)) continue;
    const relation = compareVisualOrder(blocks, i, fromIndex);
    if (direction < 0) {
      // Strictly before the moved block in visual order; keep the closest one.
      if (relation >= 0) continue;
      if (neighbourIndex < 0 || compareVisualOrder(blocks, i, neighbourIndex) > 0) {
        neighbourIndex = i;
      }
    } else {
      // Strictly after the moved block in visual order; keep the closest one.
      if (relation <= 0) continue;
      if (neighbourIndex < 0 || compareVisualOrder(blocks, i, neighbourIndex) < 0) {
        neighbourIndex = i;
      }
    }
  }
  return neighbourIndex;
}

export function canMoveBlockUp(
  blocks: ReadonlyArray<LessonBlock>,
  movedId: string,
): boolean {
  const fromIndex = blocks.findIndex((block) => block.id === movedId);
  if (fromIndex < 0) return false;
  const moved = blocks[fromIndex];
  // Pinned AUDIO has no canvas chain. DIVIDER itself may move up: any block
  // above it (content or another DIVIDER) is a valid visual anchor.
  if (isPinnedAudioBlockLike(moved)) return false;
  return findVisualContentNeighbourIndex(blocks, fromIndex, -1, true) >= 0;
}

export function canMoveBlockDown(
  blocks: ReadonlyArray<LessonBlock>,
  movedId: string,
): boolean {
  const fromIndex = blocks.findIndex((block) => block.id === movedId);
  if (fromIndex < 0) return false;
  const moved = blocks[fromIndex];
  if (isPinnedAudioBlockLike(moved)) return false;
  return findVisualContentNeighbourIndex(blocks, fromIndex, 1, true) >= 0;
}

export function moveBlockUp(
  blocks: ReadonlyArray<LessonBlock>,
  movedId: string,
  measuredHeights: ReadonlyMap<string, number> = new Map(),
  expandedBlockId: string | null | undefined = null,
): LessonBlock[] {
  // Position-only «переместить выше»: docks the block under its previous
  // VISUAL content block (skipping DIVIDER and pinned AUDIO) and pulls the
  // suffix under its new bottom edge. The document array order is NOT changed
  // and there is no baselineY re-stack from the top of the document — this is
  // exactly what `dockBlockToNeighbour` does.
  return dockBlockToNeighbour(blocks, movedId, -1, expandedBlockId, measuredHeights);
}

export function moveBlockDown(
  blocks: ReadonlyArray<LessonBlock>,
  movedId: string,
  measuredHeights: ReadonlyMap<string, number> = new Map(),
  expandedBlockId: string | null | undefined = null,
): LessonBlock[] {
  // Position-only «переместить ниже»: docks the block above its next VISUAL
  // content block (skipping DIVIDER and pinned AUDIO) and pushes the suffix
  // down. The document array order is NOT changed and there is no baselineY
  // re-stack from the top of the document.
  return dockBlockToNeighbour(blocks, movedId, 1, expandedBlockId, measuredHeights);
}

/**
 * Dock every canvas block after `anchorId` in ONE flow pass below the anchor
 * (document order kept, DIVIDER included with its fixed footprint).
 *
 * Used by the Add flows after inserting a new block right after the selected
 * (or last) canvas block: the new block gets
 * `y = anchor.y + anchor.height + STACK_GAP`, and every following block is
 * re-stacked under it so inserting in the middle pushes the tail down instead
 * of overlapping it. Blocks before the anchor keep their positions. The
 * optional `newBlockId` is aligned to the anchor column (`x = anchor.x`).
 * Pinned AUDIO occupies no canvas flow space and is passed through.
 */
export function restackBlocksBelowAnchor(
  blocks: ReadonlyArray<LessonBlock>,
  anchorId: string,
  expandedBlockId: string | null | undefined,
  measuredHeights: ReadonlyMap<string, number>,
  options?: { newBlockId?: string },
): LessonBlock[] {
  const anchorIndex = blocks.findIndex((block) => block.id === anchorId);
  if (anchorIndex < 0) return blocks as LessonBlock[];
  const anchor = blocks[anchorIndex];
  if (isPinnedAudioBlockLike(anchor)) return blocks as LessonBlock[];
  const anchorY = anchor.position?.y;
  if (typeof anchorY !== 'number' || !Number.isFinite(anchorY)) return blocks as LessonBlock[];
  const anchorX = Number.isFinite(anchor.position?.x) ? anchor.position.x : 0;
  let cursorY = anchorY + chainHeightOf(anchor, expandedBlockId, measuredHeights) + STACK_GAP;
  let changed = false;
  const next = blocks.map((block, index) => {
    if (index <= anchorIndex) return block;
    if (isPinnedAudioBlockLike(block)) return block;
    const height = chainHeightOf(block, expandedBlockId, measuredHeights);
    const y = cursorY;
    cursorY = y + height + STACK_GAP;
    const x =
      options?.newBlockId != null && block.id === options.newBlockId
        ? anchorX
        : Number.isFinite(block.position?.x)
          ? block.position.x
          : 0;
    if (block.position?.x === x && block.position?.y === y) return block;
    changed = true;
    return { ...block, position: { x, y } };
  });
  return changed ? next : (blocks as LessonBlock[]);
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
 * Types whose painted size is NEVER canonical.
 *
 * The QUESTION_REFERENCE card grows with its content (the full question text
 * plus the inline answer fields): its node box is content-driven, so neither
 * the per-type floor nor a stored overlay size describes the card the user
 * sees. Only the live measurement does.
 */
const CONTENT_DRIVEN_TYPES: ReadonlySet<string> = new Set(['QUESTION_REFERENCE']);

/**
 * Footprint of ONE canvas block for the placement geometry.
 *
 * `sizeKnown` is FALSE when the painted size could not be determined (the
 * canvas has not measured the node and the block stores no canonical size).
 * The per-type floor is NOT an upper bound for a content-driven card — the
 * question card paints the full question text plus N inline answer fields, far
 * taller than its 640 × 400 floor — so an unknown footprint must never be
 * planned against that floor (the new card would land ON TOP of the block).
 */
export interface BlockFootprint {
  rect: BlockRect;
  sizeKnown: boolean;
  type: string;
}

/**
 * Footprint of ONE canvas block: its rectangle plus whether the painted size
 * is KNOWN.
 *
 * Size precedence: live-measured node size, already IN FLOW COORDINATES
 * (render truth — a TEXT edited longer than its stored size, a rendered PDF
 * page, a derived full-width AUDIO bar; React Flow reports DOM offset sizes
 * unaffected by camera zoom, so callers pass them through without conversion)
 * → stored overlay size (manual resize / offscreen blocks) → per-type floor.
 *
 * `sizeKnown` is FALSE when neither the measurement nor a stored size
 * describes the painted card — for a CONTENT-DRIVEN type (the question card)
 * only the live measurement does (its content overflows a fixed box). A block
 * with an unknown size must never be planned against the per-type floor: the
 * floor is smaller than the painted card, so a new block would land ON TOP of
 * it (see `conservativeRects`).
 *
 * Returns `null` for a block that occupies no canvas space (a PINNED AUDIO:
 * it has no canvas node and its card renders in the editor-level pinned band
 * above the canvas). Pure — unit-tested.
 */
export function blockFootprint(
  block: { id: string; type: string; position: { x: number; y: number }; data?: unknown },
  layout?: { width?: number; height?: number } | null,
  measured?: BlockSize | null,
  options?: { liveAudioWidth?: number | null },
): BlockFootprint | null {
  // Pinned AUDIO has no canvas node (it renders in the editor-level pinned
  // band above the canvas), so it occupies no canvas flow space.
  // `=== true` keeps legacy blocks without the key on the canvas path.
  if (block.type === 'AUDIO' && isPinnedAudioData(block.data)) return null;

  const finitePositive = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  const x = Number.isFinite(block.position.x) ? block.position.x : DEFAULT_BLOCK_POSITION.x;
  const y = Number.isFinite(block.position.y) ? block.position.y : DEFAULT_BLOCK_POSITION.y;
  const measuredWidth = finitePositive(measured?.width);
  const measuredHeight = finitePositive(measured?.height);
  const layoutWidth = finitePositive(layout?.width);
  const layoutHeight = finitePositive(layout?.height);
  const contentDriven = CONTENT_DRIVEN_TYPES.has(block.type);

  if (
    block.type === 'AUDIO' &&
    options?.liveAudioWidth != null &&
    Number.isFinite(options.liveAudioWidth) &&
    (options.liveAudioWidth as number) > 0 &&
    layout?.width === undefined
  ) {
    // The AUDIO height without a measurement is a deliberate conservative
    // estimate (`AUDIO_RENDERED_FALLBACK_HEIGHT`), not a floor guess.
    return {
      rect: {
        x,
        y,
        width: measuredWidth ?? (options.liveAudioWidth as number),
        height: measuredHeight ?? layoutHeight ?? AUDIO_RENDERED_FALLBACK_HEIGHT,
      },
      sizeKnown: true,
      type: block.type,
    };
  }

  const fallback = defaultBlockSizeForType(block.type);
  const width = measuredWidth ?? layoutWidth ?? fallback.width;
  // DIVIDER always occupies its canonical line + vertical margins footprint,
  // regardless of stale stored layout sizes or a transient measurement.
  const height =
    block.type === 'DIVIDER'
      ? DIVIDER_BLOCK_HEIGHT
      : measuredHeight ?? layoutHeight ?? fallback.height;
  if (block.type === 'DIVIDER') {
    return {
      rect: { x, y, width, height },
      sizeKnown: true,
      type: block.type,
    };
  }
  return {
    rect: { x, y, width, height },
    sizeKnown:
      (measuredWidth != null && measuredHeight != null) ||
      (!contentDriven && layoutWidth != null && layoutHeight != null),
    type: block.type,
  };
}

/**
 * Footprints of the CANONICAL document blocks (positions) plus their sizes.
 *
 * A PINNED AUDIO block is EXCLUDED (it occupies no canvas flow space — see
 * `blockFootprint`). `excludeId` skips the block being placed (it already
 * sits in the document at its factory default when callers insert-then-place).
 * `liveAudioWidth` overrides the AUDIO floor with the frame's derived
 * full-pane width when the caller knows it (CanvasViewport); without it the
 * AUDIO minimum applies.
 */
export function blockFootprints(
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
): BlockFootprint[] {
  const footprints: BlockFootprint[] = [];
  for (const block of blocks) {
    if (options?.excludeId != null && block.id === options.excludeId) continue;
    const footprint = blockFootprint(
      block,
      layouts.get(block.id),
      options?.measuredSizes?.get(block.id),
      { liveAudioWidth: options?.liveAudioWidth ?? null },
    );
    if (footprint != null) footprints.push(footprint);
  }
  return footprints;
}


/**
 * Collision rects from the footprints — CONSERVATIVE for UNKNOWN sizes.
 *
 * A footprint whose painted size is unknown is reserved as TALL as the
 * tallest KNOWN footprint of the same type (a card of a type paints at least
 * as tall as the tallest measured card of that type — the same rule the Add
 * flow uses in `footprintForNewBlock`). The per-type floor alone is NOT a safe
 * stand-in: the question card paints the full question text plus N inline
 * answer fields, far taller than its 640 × 400 floor, and planning against
 * the floor puts a new card ON TOP of it.
 *
 * `hints` are additional KNOWN footprints that only inform the type estimate
 * (the move-to-top command passes the card it is moving: a card of a type
 * paints at least as tall as the tallest known card of that type). They are
 * not part of the result.
 *
 * The estimate is deliberately direction-agnostic (a footprint extends DOWN
 * from its top edge): reserving an unknown card down to the bottom of the
 * known content would push every new card far below the content without
 * making the placement any safer.
 */
export function conservativeRects(
  footprints: ReadonlyArray<BlockFootprint>,
  hints?: ReadonlyArray<BlockFootprint>,
): BlockRect[] {
  const largestByType = new Map<string, BlockSize>();
  for (const footprint of [...(hints ?? []), ...footprints]) {
    if (!footprint.sizeKnown) continue;
    const current = largestByType.get(footprint.type);
    largestByType.set(footprint.type, {
      width: current == null ? footprint.rect.width : Math.max(current.width, footprint.rect.width),
      height: current == null ? footprint.rect.height : Math.max(current.height, footprint.rect.height),
    });
  }
  return footprints.map((footprint) => {
    if (footprint.sizeKnown) return footprint.rect;
    const heights = [footprint.rect.height];
    const typeHint = largestByType.get(footprint.type);
    if (typeHint != null) heights.push(typeHint.height);
    const height = Math.max(...heights);
    if (!(height > footprint.rect.height)) return footprint.rect;
    return { ...footprint.rect, height };
  });
}

/**
 * Builds the geometry snapshot for placement from the CANONICAL document
 * blocks (positions) plus sizes — the CONSERVATIVE rects (see
 * `conservativeRects`).
 *
 * Shared by the Add flow and the move-to-top resolver: both must reserve the
 * SAME rectangles, otherwise a card can be placed exactly where another one
 * lives. A PINNED AUDIO block is EXCLUDED (see `blockFootprints`).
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
  return conservativeRects(blockFootprints(blocks, layouts, options));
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
  let parsed: unknown;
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
      const { x, y, width, height, scale, baseWidth, insertion } = value as {
        x?: unknown;
        y?: unknown;
        width?: unknown;
        height?: unknown;
        scale?: unknown;
        baseWidth?: unknown;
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
        if (typeof scale === 'number' && Number.isFinite(scale) && scale > 0) layout.scale = scale;
        if (typeof baseWidth === 'number' && Number.isFinite(baseWidth) && baseWidth > 0) layout.baseWidth = baseWidth;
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
    const previous = loadBlockLayouts(lessonId);
    const prevEntry = previous.get(blockId);
    const scale = layout.scale !== undefined
      ? (typeof layout.scale === 'number' && Number.isFinite(layout.scale) && layout.scale > 0 ? layout.scale : undefined)
      : prevEntry?.scale;
    const baseWidth = layout.baseWidth !== undefined
      ? (typeof layout.baseWidth === 'number' && Number.isFinite(layout.baseWidth) && layout.baseWidth > 0 ? layout.baseWidth : undefined)
      : prevEntry?.baseWidth;
    const sanitized: BlockLayout = {
      x: Number.isFinite(layout.x) ? layout.x : DEFAULT_BLOCK_POSITION.x,
      y: Number.isFinite(layout.y) ? layout.y : DEFAULT_BLOCK_POSITION.y,
      ...(typeof layout.width === 'number' && Number.isFinite(layout.width) && layout.width >= 0 ? { width: layout.width } : {}),
      ...(typeof layout.height === 'number' && Number.isFinite(layout.height) && layout.height >= 0 ? { height: layout.height } : {}),
      ...(scale !== undefined ? { scale } : {}),
      ...(baseWidth !== undefined ? { baseWidth } : {}),
      ...(layout.insertion !== undefined ? { insertion: layout.insertion } : {}),
    };
    // Дополнительная проверка на экстремальный дрейф
    if (sanitized.x < -10000 || sanitized.y < -10000 || sanitized.x > 50000 || sanitized.y > 50000) {
      sanitized.x = DEFAULT_BLOCK_POSITION.x;
      sanitized.y = DEFAULT_BLOCK_POSITION.y;
    }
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
