import type { PageViewport } from 'pdfjs-dist';
import type { PdfRect } from '../model/types';
import type { PdfPoint } from '../model/annotationTypes';

export interface ViewportBounds {
  width: number;
  height: number;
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
  pageWidth: number,
  pageHeight: number,
  epsilon: number = PDF_EPSILON
): boolean {
  return (
    rect.x >= -epsilon &&
    rect.y >= -epsilon &&
    rect.x + rect.width <= pageWidth + epsilon &&
    rect.y + rect.height <= pageHeight + epsilon
  );
}

export function assertValidPdfField(
  rect: PdfRect,
  pageIndex: number,
  pageWidth?: number,
  pageHeight?: number
): string | null {
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return `non-finite rect ${JSON.stringify(rect)}`;
  }
  if (rect.width <= 0 || rect.height <= 0) return `non-positive size w=${rect.width} h=${rect.height}`;
  if (!Number.isInteger(pageIndex) || pageIndex < 0) return `invalid pageIndex ${pageIndex}`;
  if (pageWidth != null && pageHeight != null) {
    if (pageWidth <= 0 || pageHeight <= 0) return `invalid page dimensions ${pageWidth}x${pageHeight}`;
    if (!isRectInsidePage(rect, pageWidth, pageHeight)) {
      return `rect outside page bounds ${JSON.stringify(rect)} vs ${pageWidth}x${pageHeight}`;
    }
  }
  return null;
}

export function clampRectToPage(
  rect: PdfRect,
  pageWidth: number,
  pageHeight: number,
  minSize: number = 20
): PdfRect {
  let { x, y, width, height } = rect;
  width = Math.max(width, minSize);
  height = Math.max(height, minSize);
  x = Math.max(0, Math.min(x, pageWidth - width));
  y = Math.max(0, Math.min(y, pageHeight - height));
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
  pageWidth?: number,
  pageHeight?: number,
  minSize: number = 0
): PdfRect | null {
  if (!isValidPdfRect(rect)) return null;
  if (pageWidth != null && pageHeight != null && pageWidth > 0 && pageHeight > 0) {
    // Preserve valid detector geometry — only clamp to page bounds, do not inflate via minSize
    if (minSize > 0) {
      return clampRectToPage(rect, pageWidth, pageHeight, minSize);
    }
    let { x, y, width, height } = rect;
    x = Math.max(0, Math.min(x, pageWidth - width));
    y = Math.max(0, Math.min(y, pageHeight - height));
    return { x, y, width, height };
  }
  return { ...rect };
}

export function getPageDimensions(viewport: PageViewport): ViewportBounds {
  return {
    width: viewport.width,
    height: viewport.height,
  };
}

export function pdfPageDimensions(viewport: PageViewport): ViewportBounds {
  return {
    width: viewport.width / viewport.scale,
    height: viewport.height / viewport.scale,
  };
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

/** PDF-space minima — single source of truth for geometry. Width 20pt per spec, height 8pt for inline 8pt blanks (preserve detector geometry). */
export const MIN_FIELD_WIDTH_PDF = 20;
export const MIN_FIELD_HEIGHT_PDF = 8;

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
