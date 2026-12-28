import type { PageViewport } from 'pdfjs-dist';
import type { PdfPageBounds, PdfRect } from '../model/types';
import type { PdfPoint } from '../model/annotationTypes';

export interface ViewportBounds {
  width: number;
  height: number;
}

export type PageBounds = PdfPageBounds;

function isPageBoundsObject(value: unknown): value is PdfPageBounds {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PdfPageBounds).x === 'number' &&
    typeof (value as PdfPageBounds).y === 'number' &&
    typeof (value as PdfPageBounds).width === 'number' &&
    typeof (value as PdfPageBounds).height === 'number'
  );
}

function resolvePageBounds(
  pageWidthOrBounds: number | PdfPageBounds | undefined | null,
  pageHeight?: number,
  explicitBounds?: PdfPageBounds | null,
): PdfPageBounds {
  if (isPageBoundsObject(pageWidthOrBounds)) {
    return { ...pageWidthOrBounds };
  }
  if (isPageBoundsObject(explicitBounds)) {
    return { ...explicitBounds };
  }
  const width = typeof pageWidthOrBounds === 'number' ? pageWidthOrBounds : 0;
  const height = typeof pageHeight === 'number' ? pageHeight : 0;
  return { x: 0, y: 0, width, height };
}

/** DOM/CSS pixels — unified minimum hit area for every valid field, document-independent. */
export const MIN_FIELD_HIT_SIZE_PX = 24;

/** Floating-point epsilon for PDF rect roundtrip/in-bounds checks. */
export const PDF_EPSILON = 0.5;

/**
 * Correct Bottom-Left (PDF) → Top-Left (CSS) conversion.
 * PDF rect uses bottom-left origin: rect.y is the BOTTOM edge, rect.y+height is the TOP.
 * CSS/DOM uses top-left origin. Correct mapping requires:
 *   top  = (pageHeight - (y + height)) * scale  → viewport.convertToViewportPoint(x, y+height)
 *   bottom = (pageHeight - y) * scale            → viewport.convertToViewportPoint(x, y)
 * Never use `pageHeight - y` as `top` — that is the BOTTOM edge and makes fields hang below the line.
 */
export function pdfRectToDomRect(
  rect: PdfRect,
  viewport: PageViewport
): { left: number; top: number; width: number; height: number } {
  // Top-left corner in PDF coords is (x, y+height); bottom-right is (x+width, y)
  const [domX1, domY1] = viewport.convertToViewportPoint(rect.x, rect.y + rect.height);
  const [domX2, domY2] = viewport.convertToViewportPoint(rect.x + rect.width, rect.y);

  return {
    left: Math.min(domX1, domX2),
    top: Math.min(domY1, domY2),
    width: Math.abs(domX2 - domX1),
    height: Math.abs(domY2 - domY1),
  };
}

export function domRectToPdfRect(
  domRect: { left: number; top: number; width: number; height: number },
  viewport: PageViewport
): PdfRect {
  const [pdfX1, pdfY1] = viewport.convertToPdfPoint(domRect.left, domRect.top);
  const [pdfX2, pdfY2] = viewport.convertToPdfPoint(
    domRect.left + domRect.width,
    domRect.top + domRect.height
  );

  return {
    x: Math.min(pdfX1, pdfX2),
    y: Math.min(pdfY1, pdfY2),
    width: Math.abs(pdfX2 - pdfX1),
    height: Math.abs(pdfY2 - pdfY1),
  };
}

export function isValidPdfRect(rect: PdfRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

export function isRectInsidePage(
  rect: PdfRect,
  pageWidth: number | PdfPageBounds,
  pageHeight?: number,
  epsilon: number = PDF_EPSILON,
  explicitBounds?: PdfPageBounds | null
): boolean {
  const bounds = resolvePageBounds(pageWidth, pageHeight, explicitBounds);
  return (
    rect.x >= bounds.x - epsilon &&
    rect.y >= bounds.y - epsilon &&
    rect.x + rect.width <= bounds.x + bounds.width + epsilon &&
    rect.y + rect.height <= bounds.y + bounds.height + epsilon
  );
}

export function assertValidPdfField(
  rect: PdfRect,
  pageIndex: number,
  pageWidth?: number | PdfPageBounds,
  pageHeight?: number,
  explicitBounds?: PdfPageBounds | null
): string | null {
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return `non-finite rect ${JSON.stringify(rect)}`;
  }
  if (rect.width <= 0 || rect.height <= 0) return `non-positive size w=${rect.width} h=${rect.height}`;
  if (!Number.isInteger(pageIndex) || pageIndex < 0) return `invalid pageIndex ${pageIndex}`;
  if (pageWidth != null && (pageHeight != null || isPageBoundsObject(pageWidth))) {
    const bounds = resolvePageBounds(pageWidth, pageHeight, explicitBounds);
    if (bounds.width <= 0 || bounds.height <= 0) {
      return `invalid page dimensions ${bounds.width}x${bounds.height}`;
    }
    if (!isRectInsidePage(rect, bounds)) {
      return `rect outside page bounds ${JSON.stringify(rect)} vs ${JSON.stringify(bounds)}`;
    }
  }
  return null;
}

export function clampRectToPage(
  rect: PdfRect,
  pageWidth: number | PdfPageBounds,
  pageHeight?: number,
  minSize: number = MIN_FIELD_SIZE,
  explicitBounds?: PdfPageBounds | null
): PdfRect {
  const bounds = isPageBoundsObject(pageWidth)
    ? { ...pageWidth }
    : resolvePageBounds(pageWidth, pageHeight, explicitBounds);
  // Backward-compatible call form: clampRectToPage(rect, bounds, minSize)
  const effectiveMinSize = isPageBoundsObject(pageWidth) && typeof pageHeight === 'number'
    ? pageHeight
    : minSize;
  let { x, y, width, height } = rect;
  width = Math.max(width, effectiveMinSize);
  height = Math.max(height, effectiveMinSize);
  const minX = bounds.x;
  const minY = bounds.y;
  const maxX = bounds.x + bounds.width;
  const maxY = bounds.y + bounds.height;
  x = Math.min(Math.max(x, minX), Math.max(minX, maxX - width));
  y = Math.min(Math.max(y, minY), Math.max(minY, maxY - height));
  return { x, y, width, height };
}

/**
 * Normalizes a field rect safely:
 * - validates finiteness/positive size (>0, not >=20);
 * - if page dimensions are known, clamps to page bounds WITHOUT inflating valid dimensions;
 * - preserves detector geometry: 8pt → 8pt, 13pt → 13pt, 20pt → 20pt;
 * - if page dimensions unknown, only validates (never invents A4/default).
 * Returns null for irrecoverably invalid rects.
 * Interaction minimum (24px) is handled separately in getFieldInteractionDomRect, not here.
 */
export function normalizePdfRect(
  rect: PdfRect,
  pageWidth?: number | PdfPageBounds,
  pageHeight?: number,
  minSize: number = 0,
  explicitBounds?: PdfPageBounds | null
): PdfRect | null {
  if (!isValidPdfRect(rect)) return null;
  const boundsProvided = isPageBoundsObject(pageWidth) || (pageWidth != null && pageHeight != null);
  if (boundsProvided) {
    const bounds = resolvePageBounds(pageWidth, pageHeight, explicitBounds);
    const effectiveMinSize = isPageBoundsObject(pageWidth) && typeof pageHeight === 'number'
      ? pageHeight
      : minSize;
    if (bounds.width > 0 && bounds.height > 0) {
      // Preserve valid detector geometry — only clamp to page bounds, do not inflate via minSize
      if (effectiveMinSize > 0) {
        return clampRectToPage(rect, bounds, effectiveMinSize);
      }
      let { x, y, width, height } = rect;
      const minX = bounds.x;
      const minY = bounds.y;
      const maxX = bounds.x + bounds.width;
      const maxY = bounds.y + bounds.height;
      x = Math.min(Math.max(x, minX), Math.max(minX, maxX - width));
      y = Math.min(Math.max(y, minY), Math.max(minY, maxY - height));
      return { x, y, width, height };
    }
  }
  return { ...rect };
}

export function getPageDimensions(viewport: PageViewport): ViewportBounds {
  return {
    width: viewport.width,
    height: viewport.height,
  };
}

function normalizeRotationDegrees(rotation: unknown): number {
  const value = Number(rotation ?? 0);
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value / 90) * 90;
  return ((rounded % 360) + 360) % 360;
}

/**
 * Canonical page bounds in unrotated PDF user space.
 *
 * `viewport.viewBox` is `[xMin, yMin, xMax, yMax]` from `page.view` (CropBox
 * intersected with MediaBox). It is independent of page `/Rotate`, whereas
 * `viewport.width/height` swap axes for 90/270 and never carry `xMin/yMin`.
 *
 * For legacy/mock viewports without `viewBox`, falls back to `[0, 0, w, h]`
 * (un-swapping viewport dimensions for 90/270 so canonical axes stay stable).
 */
export function pdfPageDimensions(
  viewport: PageViewport,
  explicitBounds?: PdfPageBounds | readonly [number, number, number, number] | null
): PdfPageBounds {
  if (isPageBoundsObject(explicitBounds)) {
    if (explicitBounds.width > 0 && explicitBounds.height > 0) return { ...explicitBounds };
  } else if (Array.isArray(explicitBounds) && explicitBounds.length === 4) {
    const [x0, y0, x1, y1] = explicitBounds.map(Number);
    if ([x0, y0, x1, y1].every(Number.isFinite) && x1 > x0 && y1 > y0) {
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
  }

  const viewBox = (viewport as unknown as { viewBox?: unknown }).viewBox;
  if (Array.isArray(viewBox) && viewBox.length === 4) {
    const [x0, y0, x1, y1] = viewBox.map(Number);
    if ([x0, y0, x1, y1].every(Number.isFinite) && x1 > x0 && y1 > y0) {
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
    }
  }

  const scale = viewport.scale || 1;
  const displayWidth = viewport.width / scale;
  const displayHeight = viewport.height / scale;
  const rotation = normalizeRotationDegrees((viewport as { rotation?: number }).rotation);
  if (rotation === 90 || rotation === 270) {
    return { x: 0, y: 0, width: displayHeight, height: displayWidth };
  }
  return { x: 0, y: 0, width: displayWidth, height: displayHeight };
}

export function pdfPageBounds(viewport: PageViewport): PdfPageBounds {
  return pdfPageDimensions(viewport);
}

export function domDragToPdfRect(
  domStart: { x: number; y: number },
  domCurrent: { x: number; y: number },
  viewport: PageViewport,
  fieldOffsetPdf: { x: number; y: number }
): PdfRect {
  const [pdfX1, pdfY1] = viewport.convertToPdfPoint(domStart.x, domStart.y);
  const [pdfX2, pdfY2] = viewport.convertToPdfPoint(domCurrent.x, domCurrent.y);
  return {
    x: pdfX2 - fieldOffsetPdf.x,
    y: pdfY2 - fieldOffsetPdf.y,
    width: Math.abs(pdfX2 - pdfX1),
    height: Math.abs(pdfY2 - pdfY1),
  };
}

export function domMoveToPdfRect(
  startPdfRect: PdfRect,
  dxDom: number,
  dyDom: number,
  viewport: PageViewport
): PdfRect {
  const [startDomX, startDomY] = viewport.convertToViewportPoint(
    startPdfRect.x,
    startPdfRect.y + startPdfRect.height
  );

  const [newPdfX, newPdfTopY] = viewport.convertToPdfPoint(
    startDomX + dxDom,
    startDomY + dyDom
  );

  return {
    x: newPdfX,
    y: newPdfTopY - startPdfRect.height,
    width: startPdfRect.width,
    height: startPdfRect.height,
  };
}

/** PDF-space minima — single source of truth for geometry. Width 20pt per spec, height 8pt for inline 8pt blanks (preserve detector geometry).
 * Re-exported from fieldConstraints.ts — single source of truth. */
import {
  MIN_FIELD_WIDTH_PDF,
  MIN_FIELD_HEIGHT_PDF,
  MIN_FIELD_SIZE,
} from '../model/fieldConstraints';
export { MIN_FIELD_WIDTH_PDF, MIN_FIELD_HEIGHT_PDF };

export function domResizeToPdfRect(
  startDomRect: { left: number; top: number; width: number; height: number },
  dx: number,
  dy: number,
  handle: string,
  viewport: PageViewport,
  minSizeDom?: number
): PdfRect {
  const scale = viewport.scale || 1;
  const minWidthDom = minSizeDom != null ? minSizeDom : MIN_FIELD_WIDTH_PDF * scale;
  const minHeightDom = minSizeDom != null ? minSizeDom : MIN_FIELD_HEIGHT_PDF * scale;
  let { left, top, width, height } = startDomRect;
  const right = left + width;
  const bottom = top + height;

  if (handle.includes('e')) {
    width = Math.max(minWidthDom, width + dx);
  } else if (handle.includes('w')) {
    const rawLeft = left + dx;
    const maxLeft = right - minWidthDom;
    left = Math.min(rawLeft, maxLeft);
    width = right - left;
  }

  if (handle.includes('s')) {
    height = Math.max(minHeightDom, height + dy);
  } else if (handle.includes('n')) {
    const rawTop = top + dy;
    const maxTop = bottom - minHeightDom;
    top = Math.min(rawTop, maxTop);
    height = bottom - top;
  }

  // ── Clamp to page bounds in DOM space, preserving anchor per handle ──
  const vpW = viewport.width;
  const vpH = viewport.height;
  if (handle.includes('e')) {
    // east: left anchored
    if (left + width > vpW) {
      width = Math.max(minWidthDom, vpW - left);
    }
    if (left < 0) left = 0;
  } else if (handle.includes('w')) {
    // west: right anchored
    if (left < 0) {
      left = 0;
      width = right - left;
    }
    width = Math.max(minWidthDom, width);
    if (left + width > vpW) {
      // should not happen for w (right fixed), but guard
      width = Math.min(width, vpW - left);
    }
  } else {
    // no horizontal handle (should not occur), ensure inside
    left = Math.max(0, Math.min(left, vpW - width));
  }

  if (handle.includes('s')) {
    // south: top anchored
    if (top + height > vpH) {
      height = Math.max(minHeightDom, vpH - top);
    }
    if (top < 0) top = 0;
  } else if (handle.includes('n')) {
    // north: bottom anchored
    if (top < 0) {
      top = 0;
      height = bottom - top;
    }
    height = Math.max(minHeightDom, height);
    if (top + height > vpH) {
      height = Math.min(height, vpH - top);
    }
  } else {
    top = Math.max(0, Math.min(top, vpH - height));
  }

  return domRectToPdfRect({ left, top, width, height }, viewport);
}

// ── Unified visual vs interaction rect (document-independent, DOM CSS pixels) ──

export interface DomRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function getFieldVisualDomRect(rect: PdfRect, viewport: PageViewport): DomRect {
  return pdfRectToDomRect(rect, viewport);
}

/**
 * Interaction rect: guarantees minimum hit area in DOM pixels while keeping
 * visual rect centered. No PDF-side inflation — usability is DOM-pixel based.
 * Clamped to viewport bounds to avoid unbounded overflow.
 */
export function getFieldInteractionDomRect(rect: PdfRect, viewport: PageViewport, minHitSize: number = MIN_FIELD_HIT_SIZE_PX): DomRect {
  const visual = pdfRectToDomRect(rect, viewport);
  let { left, top, width, height } = visual;

  if (width < minHitSize) {
    const pad = (minHitSize - width) / 2;
    left -= pad;
    width = minHitSize;
  }
  if (height < minHitSize) {
    const pad = (minHitSize - height) / 2;
    top -= pad;
    height = minHitSize;
  }

  // Clamp interaction rect to viewport bounds (never negative, never beyond page)
  left = Math.max(0, Math.min(left, viewport.width - width));
  top = Math.max(0, Math.min(top, viewport.height - height));
  // If viewport smaller than minHitSize, shrink to fit
  width = Math.min(width, viewport.width);
  height = Math.min(height, viewport.height);

  return { left, top, width, height };
}

export function isPointInDomRect(point: { x: number; y: number }, rect: DomRect): boolean {
  return point.x >= rect.left && point.x <= rect.left + rect.width && point.y >= rect.top && point.y <= rect.top + rect.height;
}

export function distancePointToDomRect(point: { x: number; y: number }, rect: DomRect): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = point.x - cx;
  const dy = point.y - cy;
  // Euclidean distance to rect center; if inside rect, distance is 0
  if (isPointInDomRect(point, rect)) return 0;
  const closestX = Math.max(rect.left, Math.min(point.x, rect.left + rect.width));
  const closestY = Math.max(rect.top, Math.min(point.y, rect.top + rect.height));
  const ddx = point.x - closestX;
  const ddy = point.y - closestY;
  void dx; void dy;
  return Math.sqrt(ddx * ddx + ddy * ddy);
}

/**
 * PDF point ↔ viewport point conversion.
 * Reuses viewport.convertToViewportPoint / convertToPdfPoint — single source of truth.
 * No new coordinate system.
 */
export function pdfPointToViewportPoint(point: PdfPoint, viewport: PageViewport): { x: number; y: number } {
  const [vx, vy] = viewport.convertToViewportPoint(point.x, point.y);
  return { x: vx, y: vy };
}

export function viewportPointToPdfPoint(point: { x: number; y: number }, viewport: PageViewport): PdfPoint {
  const [px, py] = viewport.convertToPdfPoint(point.x, point.y);
  return { x: px, y: py };
}

/**
 * PDF point ↔ DOM client conversion via page container rect.
 * Chain for Range.getClientRects():
 *   clientRect (viewport-fixed) → page-viewport point → PDF point
 *   PDF point → viewport point → client-agnostic (no scroll magic — caller supplies containerRect).
 */
export function clientPointToPdfPoint(
  clientPoint: { x: number; y: number },
  containerRect: { left: number; top: number },
  viewport: PageViewport
): PdfPoint {
  const viewportPoint = {
    x: clientPoint.x - containerRect.left,
    y: clientPoint.y - containerRect.top,
  };
  return viewportPointToPdfPoint(viewportPoint, viewport);
}

export function pdfPointToClientPoint(
  pdfPoint: PdfPoint,
  containerRect: { left: number; top: number },
  viewport: PageViewport
): { x: number; y: number } {
  const vp = pdfPointToViewportPoint(pdfPoint, viewport);
  return { x: vp.x + containerRect.left, y: vp.y + containerRect.top };
}

/**
 * ClientRect (from Range.getClientRects) → PdfRect
 * Uses two corners: top-left and bottom-right via convertToPdfPoint.
 */
export function clientRectToPdfRect(
  clientRect: { left: number; top: number; width: number; height: number },
  containerRect: { left: number; top: number },
  viewport: PageViewport
): PdfRect {
  const leftTopPdf = clientPointToPdfPoint({ x: clientRect.left, y: clientRect.top }, containerRect, viewport);
  const rightBottomPdf = clientPointToPdfPoint(
    { x: clientRect.left + clientRect.width, y: clientRect.top + clientRect.height },
    containerRect,
    viewport
  );
  return {
    x: Math.min(leftTopPdf.x, rightBottomPdf.x),
    y: Math.min(leftTopPdf.y, rightBottomPdf.y),
    width: Math.abs(rightBottomPdf.x - leftTopPdf.x),
    height: Math.abs(rightBottomPdf.y - leftTopPdf.y),
  };
}

/**
 * Deterministic hit testing: visual rect wins, else interaction rect with
 * nearest-visual tie-breaker. Document/position agnostic.
 */
export function findFieldAtPoint(
  point: { x: number; y: number },
  fields: Array<{ id: string; rect: PdfRect }>,
  viewport: PageViewport
): string | null {
  // 1) Exact visual hit
  for (const f of fields) {
    const vr = getFieldVisualDomRect(f.rect, viewport);
    if (isPointInDomRect(point, vr)) return f.id;
  }
  // 2) Interaction hit — collect candidates
  const candidates: Array<{ id: string; dist: number }> = [];
  for (const f of fields) {
    const ir = getFieldInteractionDomRect(f.rect, viewport);
    if (isPointInDomRect(point, ir)) {
      const vr = getFieldVisualDomRect(f.rect, viewport);
      candidates.push({ id: f.id, dist: distancePointToDomRect(point, vr) });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));
  return candidates[0].id;
}
