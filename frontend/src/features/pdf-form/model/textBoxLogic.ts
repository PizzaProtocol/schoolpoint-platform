import type { PdfAnnotation, PdfPoint } from './annotationTypes';
import { ANNOTATION_DEFAULTS, TEXT_BOX_MAX_LENGTH, isValidPdfPoint } from './annotationTypes';
import type { PdfPageBounds, PdfRect } from './types';
import { clampRectToPage } from '../pdf/pdfCoordinates';

export interface TextBoxOverrides {
  text?: string;
  color?: string;
  opacity?: number;
  fontSize?: number;
}

/**
 * Default content of a toolbar-created TEXT_BOX. Command-create commits the
 * annotation immediately (no pending input phase), and the backend rejects
 * blank textContent (`PdfFieldService.validateAnnotations`), so a fresh box
 * must carry valid non-blank text. The user replaces it via double-click edit.
 */
export const TEXT_BOX_DEFAULT_TEXT = 'Текст';

/** Comfortable starting frame for a 1-click created TEXT_BOX, PDF points.
 *  Matches the `+ Поле` creation footprint (160×18 pt): one text line at the
 *  default 16pt font, wide enough for a short phrase before resizing. */
export const TEXT_BOX_DEFAULT_WIDTH = 160;
export const TEXT_BOX_DEFAULT_HEIGHT = 18;

/**
 * Starting frame + anchor for a click-created TEXT_BOX. The click point is the
 * visual top-left corner (PDF top-left anchor convention, no axis flip for
 * IMAGE coordinateOrigin); the frame is clamped inside the page/CropBox
 * bounds so the whole box stays visible near page edges.
 */
export function textBoxDefaultFrameAtPoint(
  point: PdfPoint,
  bounds: PdfPageBounds,
  coordinateOrigin: 'pdf' | 'image' = 'pdf',
): { anchor: PdfPoint; frame: PdfRect } | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const maxWidth = bounds.width > 0 ? bounds.width : TEXT_BOX_DEFAULT_WIDTH;
  const maxHeight = bounds.height > 0 ? bounds.height : TEXT_BOX_DEFAULT_HEIGHT;
  const width = Math.min(TEXT_BOX_DEFAULT_WIDTH, maxWidth);
  const height = Math.min(TEXT_BOX_DEFAULT_HEIGHT, maxHeight);
  if (width <= 0 || height <= 0) return null;
  const initialRect: PdfRect = coordinateOrigin === 'image'
    ? { x: point.x, y: point.y, width, height }
    : { x: point.x, y: point.y - height, width, height };
  const clamped = bounds.width > 0 && bounds.height > 0
    ? clampRectToPage(initialRect, bounds, 0)
    : initialRect;
  const anchor: PdfPoint = coordinateOrigin === 'image'
    ? { x: clamped.x, y: clamped.y }
    : { x: clamped.x, y: clamped.y + clamped.height };
  return {
    anchor,
    frame: { x: anchor.x, y: anchor.y, width: clamped.width, height: clamped.height },
  };
}

/**
 * TEXT_BOX factory. Position is a single anchor (visual top-left, PDF coordinates).
 * Returns null for blank/overlong content or an invalid anchor — mirrors
 * createStrokeAnnotation's null-on-invalid contract so layers can skip commits.
 */
export function createTextBoxAnnotation(
  pageIndex: number,
  anchor: PdfPoint,
  sortOrder: number,
  overrides?: TextBoxOverrides,
): PdfAnnotation | null {
  const text = overrides?.text ?? '';
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > TEXT_BOX_MAX_LENGTH) return null;
  if (!Number.isInteger(pageIndex) || pageIndex < 0) return null;
  if (!isValidPdfPoint(anchor)) return null;
  if (!Number.isInteger(sortOrder) || sortOrder < 0) return null;
  const def = ANNOTATION_DEFAULTS.TEXT_BOX;
  const fontSize = overrides?.fontSize ?? def.fontSize;
  if (!Number.isFinite(fontSize) || fontSize <= 0) return null;
  return {
    id: crypto.randomUUID(),
    pageIndex,
    type: 'TEXT_BOX',
    color: overrides?.color ?? def.color,
    opacity: overrides?.opacity ?? def.opacity,
    fontSize,
    text,
    points: [{ x: anchor.x, y: anchor.y }],
    sortOrder,
    createdAt: Date.now(),
  };
}

/** Content edit: returns an updated copy, or null when the new text is invalid. */
export function withTextBoxContent(annotation: PdfAnnotation, text: string): PdfAnnotation | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > TEXT_BOX_MAX_LENGTH) return null;
  if (annotation.text === text) return annotation;
  return { ...annotation, text };
}

import { MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT, isValidFontSizePt } from './pdfFieldConstraints';

/** Toolbar font-size bounds, PDF points (shared 6..72). */
export const TEXT_BOX_FONT_SIZE_MIN = MIN_FONT_SIZE_PT;
export const TEXT_BOX_FONT_SIZE_MAX = MAX_FONT_SIZE_PT;

/** Fixed toolbar font-size options, PDF points (replaces S/M/L + arrows). */
export const TEXT_BOX_FONT_SIZE_OPTIONS = [
  6, 8, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72,
] as const;

/** Font-size edit: returns an updated copy, or null for an invalid size.
 *  Fractional sizes are allowed (model + backend accept any positive finite). */
export function withTextBoxFontSize(annotation: PdfAnnotation, fontSize: number): PdfAnnotation | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  if (!isValidFontSizePt(fontSize)) return null;
  if (annotation.fontSize === fontSize) return annotation;
  return { ...annotation, fontSize };
}

/** Color edit: returns an updated copy, or null for an invalid color. */
export function withTextBoxColor(annotation: PdfAnnotation, color: string): PdfAnnotation | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  if (typeof color !== 'string' || color.length === 0) return null;
  if (annotation.color === color) return annotation;
  return { ...annotation, color };
}

/** Move: returns an updated copy, or null for an invalid anchor.
 *  Keeps the explicit resize frame (rects[0]) glued to the anchor: the frame
 *  translates by the same delta so move never detaches a resized box. */
export function withTextBoxAnchor(annotation: PdfAnnotation, anchor: PdfPoint): PdfAnnotation | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  if (!isValidPdfPoint(anchor)) return null;
  const current = annotation.points?.[0];
  if (current && current.x === anchor.x && current.y === anchor.y) return annotation;
  const next: PdfAnnotation = { ...annotation, points: [{ x: anchor.x, y: anchor.y }] };
  if (current && annotation.rects && annotation.rects.length > 0) {
    const frame = annotation.rects[0];
    next.rects = [
      { ...frame, x: frame.x + (anchor.x - current.x), y: frame.y + (anchor.y - current.y) },
      ...annotation.rects.slice(1),
    ];
  }
  return next;
}

/** Cascade step for toolbar instant-create (PDF points / image pixels). */
export const TEXT_BOX_CASCADE_STEP = 24;

/**
 * Deterministic toolbar placement: page/image center plus a cascade offset so
 * repeated clicks never stack fully under the previous box. `serial` is the
 * ever-incrementing creation counter (0-based), `committedCount` the number of
 * already committed boxes on the target page — combining both keeps offsets
 * unique across rapid clicks and reloads. Always clamped inside the page.
 */
export function textBoxCascadeAnchor(
  pageWidth: number,
  pageHeight: number,
  committedCount: number,
  serial: number,
): PdfPoint {
  const index = (Math.max(0, committedCount) + Math.max(0, serial)) % 10;
  const offset = index * TEXT_BOX_CASCADE_STEP;
  return {
    x: Math.max(0, Math.min(pageWidth / 2 + offset, pageWidth - 8)),
    y: Math.max(0, Math.min(pageHeight / 2 + offset, pageHeight - 8)),
  };
}

/**
 * Fixed inner margin from the page edge for command-created TEXT_BOXes,
 * in PDF points. (Field insertion uses its own DEFAULT_FIELD_MARGIN; text
 * boxes had no margin convention, so the task-specified 16pt applies.)
 */
export const TEXT_BOX_DEFAULT_MARGIN = 16;

/**
 * Deterministic command-create anchor: visual top-left corner of the page
 * (same spot for every Тт click — no center, no cascade, no index).
 *
 * Anchor semantics (existing model): the anchor maps to the visual top-left,
 * the box extends rightward and screen-downward from it. In PDF canonical
 * coords (bottom-left origin) the page top is y = pageHeight, so a
 * margin-m top-left box needs ax = m, ay = pageHeight − m. The est size
 * comes from the existing content estimate (used only to clamp the bottom
 * edge), bounds from the existing clamp.
 *
 * Pure function of (page size, text, fontSize): no mouse, no scroll, no zoom
 * (page size is PDF units), no selection, no viewport pixels, no serial.
 */
/**
 * Deterministic command-create anchor for IMAGE surfaces: fixed visual
 * top-left corner (same spot for every Тт click — no center, no cascade,
 * no index).
 *
 * IMAGE canonical coords are top-left origin image pixels (positive Y goes
 * down — NO PDF bottom-left flip, NO `pageHeight - y`), so the anchor is
 * literally (margin, margin), clamped inside the image. Pure function of
 * (image size): no mouse, no scroll, no zoom, no selection, no viewport
 * pixels, no serial. The PDF helper below is untouched.
 */
export function textBoxTopLeftAnchorImage(
  imageWidth: number,
  imageHeight: number,
): PdfPoint {
  const x = Math.max(0, Math.min(TEXT_BOX_DEFAULT_MARGIN, Math.max(imageWidth - 8, 0)));
  const y = Math.max(0, Math.min(TEXT_BOX_DEFAULT_MARGIN, Math.max(imageHeight - 8, 0)));
  return { x, y };
}

export function textBoxTopLeftAnchor(
  pageWidth: number,
  pageHeight: number,
  text: string,
  fontSize: number,
): PdfPoint {
  const est = textBoxExtentPdf(text, fontSize);
  const ax = TEXT_BOX_DEFAULT_MARGIN;
  const ay = pageHeight - TEXT_BOX_DEFAULT_MARGIN;
  const clamped = clampRectToPage(
    { x: ax, y: ay - est.height, width: est.width, height: est.height },
    pageWidth,
    pageHeight,
    0,
  );
  return { x: clamped.x, y: clamped.y + clamped.height };
}

/**
 * Explicit resize frame of a TEXT_BOX (rects[0]).
 *
 * Adapter-agnostic convention: (x, y) IS the visual top-left anchor
 * (identical to points[0]), width/height are the box size in the same units
 * as the anchor (PDF points on PDF surfaces, image pixels on IMAGE
 * surfaces). No axis-flip reasoning lives here — rendering maps the anchor
 * through the existing viewport adapter and scales the size by
 * viewport.scale, exactly like font sizes already do.
 *
 * Null = auto-size from content (legacy boxes and fresh drafts render
 * content-sized). The frame round-trips through the existing rects TEXT
 * column — no backend, DTO, or coordinate-system change.
 */
export function textBoxFramePdf(annotation: PdfAnnotation): PdfRect | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  const frame = annotation.rects?.[0];
  if (!frame) return null;
  if (!Number.isFinite(frame.x) || !Number.isFinite(frame.y)) return null;
  if (!Number.isFinite(frame.width) || !Number.isFinite(frame.height)) return null;
  if (frame.width <= 0 || frame.height <= 0) return null;
  return { ...frame };
}

/**
 * Resize: returns an updated copy with the explicit frame replaced, or null
 * for an invalid rect. Keeps points[0] glued to the frame origin so
 * move/resize never diverge.
 */
export function withTextBoxRect(annotation: PdfAnnotation, rect: PdfRect): PdfAnnotation | null {
  if (annotation.type !== 'TEXT_BOX') return null;
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y)) return null;
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return null;
  if (rect.width <= 0 || rect.height <= 0) return null;
  const current = textBoxFramePdf(annotation);
  const anchor = annotation.points?.[0];
  if (current && anchor
    && current.x === rect.x && current.y === rect.y
    && current.width === rect.width && current.height === rect.height
    && anchor.x === rect.x && anchor.y === rect.y) {
    return annotation;
  }
  return {
    ...annotation,
    points: [{ x: rect.x, y: rect.y }],
    rects: [{ ...rect }, ...(annotation.rects ?? []).slice(1)],
  };
}

/**
 * Estimated text extent in PDF points (single line approximation).
 * Used for eraser hit-testing without viewport access: the estimate is
 * surface-independent (no axis-flip reasoning), the caller expands the
 * erase radius by half the diagonal.
 */
export function textBoxExtentPdf(text: string, fontSize: number): { width: number; height: number } {
  const firstLine = text.split('\n')[0] ?? '';
  const lines = Math.max(1, text.split('\n').length);
  const width = Math.max(firstLine.length * fontSize * 0.55, fontSize * 0.6);
  const height = lines * fontSize * 1.25;
  return { width, height };
}
