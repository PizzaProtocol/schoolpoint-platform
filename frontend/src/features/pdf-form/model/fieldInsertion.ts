import type { PdfRect } from './types';
import { clampRectToPage } from '../pdf/pdfCoordinates';

/**
 * Canonical PDF-space insertion point for newly created fields.
 *
 * New fields intentionally use the same position regardless of
 * mouse position, zoom, scroll or selected field.
 * The user can reposition the selected field using MOVE.
 */
export const DEFAULT_FIELD_MARGIN = 36;

export const DEFAULT_TEXT_FIELD_SIZE = { width: 150, height: 20 } as const;
export const DEFAULT_INPUT_FIELD_SIZE = { width: 100, height: 15 } as const;

export function getDefaultFieldInsertionRect(params: {
  pageWidth: number;
  pageHeight: number;
  width: number;
  height: number;
  pageX?: number;
  pageY?: number;
}): PdfRect {
  const { pageWidth, pageHeight, width, height, pageX = 0, pageY = 0 } = params;
  // PDF y is bottom-origin: to place at visual top-left with margin, y = pageHeight - margin - height
  const maxY = pageY + pageHeight;
  const y = pageHeight > 0
    ? maxY - DEFAULT_FIELD_MARGIN - height
    : pageY + DEFAULT_FIELD_MARGIN;
  const rect: PdfRect = {
    x: pageX + DEFAULT_FIELD_MARGIN,
    y: Math.max(pageY, y),
    width,
    height,
  };
  if (pageWidth > 0 && pageHeight > 0) {
    return clampRectToPage(rect, { x: pageX, y: pageY, width: pageWidth, height: pageHeight });
  }
  return rect;
}

/**
 * Helper to create a rect for a new field on a given page.
 * Falls back to DEFAULT margin when page dimensions are unknown.
 */
export function getDefaultFieldRectForPage(
  pageDimensions: Record<number, { x?: number; y?: number; width: number; height: number }> | undefined,
  pageIndex: number,
  fieldWidth: number,
  fieldHeight: number
): PdfRect {
  const dims = pageDimensions?.[pageIndex];
  if (dims && dims.width > 0 && dims.height > 0) {
    return getDefaultFieldInsertionRect({
      pageWidth: dims.width,
      pageHeight: dims.height,
      pageX: dims.x ?? 0,
      pageY: dims.y ?? 0,
      width: fieldWidth,
      height: fieldHeight,
    });
  }
  return {
    x: DEFAULT_FIELD_MARGIN,
    y: DEFAULT_FIELD_MARGIN,
    width: fieldWidth,
    height: fieldHeight,
  };
}
