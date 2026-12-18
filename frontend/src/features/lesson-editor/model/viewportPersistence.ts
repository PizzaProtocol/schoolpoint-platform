/**
 * Canvas viewport constraints (client-side, TRANSIENT state).
 *
 * The lesson editor viewport is never persisted — not in the lesson draft and
 * not in localStorage. Every page open / lesson switch starts from the
 * identity viewport `{ x: 0, y: 0, zoom: 1 }`. Block positions stay in the
 * document coordinate system and are persisted separately (see blockLayout.ts
 * and editorStore.ts).
 */

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

/** Axis-aligned rectangle in document (flow) coordinates. */
export interface ContentRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Simple pan offset in screen pixels. */
export interface PanOffset {
  x: number;
  y: number;
}

/** Visible canvas pane size in CSS pixels. */
export interface ViewportSize {
  width: number;
  height: number;
}

/** Block rectangle input for content bounds calculation. */
export interface ContentBoundsRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Allowed zoom range for the lesson editor viewport. */
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3.0;

/**
 * Legacy fixed pan limit. Kept as a safety fallback when there is no content
 * geometry at all; the primary clamp is content-based (`clampPanToContent`).
 */
export const MAX_VIEW_OFFSET = 300;

/** Default viewport padding around content bounds (CSS pixels). */
export const CONTENT_VIEW_PADDING = 24;

/**
 * Moderate blank canvas kept reachable BELOW the content (CSS pixels).
 *
 * The bottom content edge must be able to move above the viewport's bottom
 * edge, otherwise a shrink (e.g. «↑» pulls an IMAGE up and contentBounds.bottom
 * drops) leaves no room to pan, marquee-select or add a block below the
 * content. The reserve is deliberately bounded so panning never drifts into
 * empty space: ~35% of the viewport height, clamped to 240–300px (see
 * `contentBottomPanReserve`). Only the bottom is relaxed: the top/left pan
 * clamps stay intact so the content cannot be dragged beyond its origin.
 */
export const BOTTOM_OVERSCROLL = 240;

/** Fraction of the viewport height reserved below content for panning. */
export const BOTTOM_OVERSCROLL_RATIO = 0.35;

/** Upper bound of the bottom overscroll, regardless of viewport size. */
export const MAX_BOTTOM_OVERSCROLL = 300;

/** Backwards-compatible alias for the base bottom overscroll. */
export const CONTENT_BOTTOM_PAN_RESERVE = BOTTOM_OVERSCROLL;

/** Backwards-compatible alias for the bottom overscroll ratio. */
export const CONTENT_BOTTOM_PAN_RESERVE_RATIO = BOTTOM_OVERSCROLL_RATIO;

/** Screen-pixel bottom overscroll for a given visible viewport height. */
export function contentBottomPanReserve(viewportHeight: number): number {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return BOTTOM_OVERSCROLL;
  }
  return Math.min(
    MAX_BOTTOM_OVERSCROLL,
    Math.max(BOTTOM_OVERSCROLL, viewportHeight * BOTTOM_OVERSCROLL_RATIO),
  );
}

/** Pan step when grid snapping is requested. */
export const PAN_GRID_STEP = 10;

/** Canonical viewport used on page load and by «Сбросить вид». */
export const IDENTITY_VIEWPORT: CanvasViewport = { x: 0, y: 0, zoom: 1 };

export function clampPanOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, -MAX_VIEW_OFFSET), MAX_VIEW_OFFSET);
}

export function snapPanOffset(value: number, step: number = PAN_GRID_STEP): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return 0;
  return Math.round(value / step) * step;
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return IDENTITY_VIEWPORT.zoom;
  return Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM);
}

/**
 * Bounding box of all block rectangles in document coordinates.
 * Returns `null` for an empty list.
 */
export function getContentBounds(
  rects: ReadonlyArray<ContentBoundsRect>,
): ContentRect | null {
  if (rects.length === 0) return null;
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;

  for (const rect of rects) {
    const x = Number.isFinite(rect.x) ? rect.x : 0;
    const y = Number.isFinite(rect.y) ? rect.y : 0;
    const width = Number.isFinite(rect.width) ? Math.max(0, rect.width) : 0;
    const height = Number.isFinite(rect.height) ? Math.max(0, rect.height) : 0;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }

  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  return { left, top, right, bottom };
}

/**
 * Clamps a single axis of pan:
 *  - the start/top/left edge can never leave the viewport padding
 *    (`pan <= padding - contentStart * zoom`, the existing upper bound);
 *  - the end/bottom/right edge keeps the content inside the padded viewport,
 *    optionally extended by `endReservePx` screen pixels of blank canvas.
 *
 * Without a reserve a content axis that fits the viewport is pinned to the
 * start edge (no free backlash). With a reserve the axis may pan past the
 * content end until the reserved blank area is visible; the start clamp still
 * wins when the content is short enough that the blank area already fits.
 */
function clampPanAxis(
  pan: number,
  contentStart: number,
  contentEnd: number,
  viewportExtent: number,
  zoom: number,
  padding: number,
  endReservePx: number = 0,
): number {
  const startBound = padding - contentStart * zoom;
  const endBound = viewportExtent - padding - contentEnd * zoom - endReservePx;
  // The allowed pan range starts at the end bound (extended by the reserve)
  // but never above the start bound: very short content stays pinned to the
  // top/left instead of allowing an inverted range.
  const minPan = Math.min(startBound, endBound);
  const maxPan = startBound;
  return Math.min(Math.max(pan, minPan), maxPan);
}

/**
 * Clamps pan ({ x, y }, screen px) against the document content bounding box.
 *
 * Screen position of a document coordinate `c` is `c * zoom + pan`. The pan
 * bounds are therefore recomputed whenever zoom, viewport size or content
 * bounds change. The vertical axis keeps an extra bottom reserve
 * (`contentBottomPanReserve`) so the blank canvas below the content remains
 * reachable for marquee selection and appending new blocks; the top/left
 * clamp is unchanged.
 */
export function clampPanToContent(
  pan: PanOffset,
  zoom: number,
  viewportSize: ViewportSize,
  content: ContentRect,
  padding: number = CONTENT_VIEW_PADDING,
): PanOffset {
  if (
    !Number.isFinite(viewportSize.width) ||
    !Number.isFinite(viewportSize.height) ||
    viewportSize.width <= 0 ||
    viewportSize.height <= 0
  ) {
    return { x: pan.x, y: pan.y };
  }
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const safePadding = Number.isFinite(padding) && padding >= 0 ? padding : 0;
  return {
    x: clampPanAxis(
      pan.x,
      content.left,
      content.right,
      viewportSize.width,
      safeZoom,
      safePadding,
    ),
    y: clampPanAxis(
      pan.y,
      content.top,
      content.bottom,
      viewportSize.height,
      safeZoom,
      safePadding,
      contentBottomPanReserve(viewportSize.height),
    ),
  };
}

/** Clamps a full viewport (pan + zoom) against content bounds. */
export function clampViewportToContent(
  viewport: CanvasViewport,
  viewportSize: ViewportSize,
  content: ContentRect,
  padding: number = CONTENT_VIEW_PADDING,
): CanvasViewport {
  const zoom = clampZoom(viewport.zoom);
  const pan = clampPanToContent(viewport, zoom, viewportSize, content, padding);
  return { x: pan.x, y: pan.y, zoom };
}

/**
 * Clamps a viewport to the allowed pan range and zoom bounds. Pan values can
 * optionally be snapped to the editor grid step (multiples of 10px).
 */
export function clampViewport(
  viewport: CanvasViewport,
  options?: { snapToGrid?: boolean },
): CanvasViewport {
  let x = clampPanOffset(viewport.x);
  let y = clampPanOffset(viewport.y);
  if (options?.snapToGrid === true) {
    x = clampPanOffset(snapPanOffset(x));
    y = clampPanOffset(snapPanOffset(y));
  }
  return { x, y, zoom: clampZoom(viewport.zoom) };
}

export function isViewportWithinBounds(viewport: CanvasViewport): boolean {
  return (
    Number.isFinite(viewport.x) &&
    Number.isFinite(viewport.y) &&
    Number.isFinite(viewport.zoom) &&
    Math.abs(viewport.x) <= MAX_VIEW_OFFSET &&
    Math.abs(viewport.y) <= MAX_VIEW_OFFSET &&
    viewport.zoom >= MIN_ZOOM &&
    viewport.zoom <= MAX_ZOOM
  );
}
