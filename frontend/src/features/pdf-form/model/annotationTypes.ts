/**
 * Annotation domain model — independent from PdfExerciseField.
 * All persistent coordinates are PDF page coordinates (bottom-left origin, points).
 * Never store CSS/DOM pixels.
 */

export type PdfAnnotationType = 'PENCIL' | 'BRUSH' | 'HIGHLIGHT' | 'TEXT_BOX';

export type AnnotationTool = 'SELECT' | 'PENCIL' | 'BRUSH' | 'ERASER' | 'HIGHLIGHT' | 'TEXT_BOX';

/** Minimum stroke distance in PDF points — discards accidental clicks */
export const PENCIL_MIN_DISTANCE_PDF = 2;
/** Minimum points to create annotation */
export const PENCIL_MIN_POINTS = 2;

/** Eraser radius: viewport pixels (constant screen size), converted to PDF for hit test */
export const ERASER_RADIUS_PX = 12;
/** Fallback PDF radius if viewport unavailable */
export const ERASER_RADIUS_PDF_FALLBACK = 8;

export interface PdfPoint {
  x: number;
  y: number;
}

export type PdfAnnotationColor =
  | '#000000'
  | '#374151'
  | '#ef4444'
  | '#f97316'
  | '#eab308'
  | '#22c55e'
  | '#3b82f6'
  | '#a855f7'
  | '#FFFFFF'
  | string;

export interface PdfAnnotation {
  id: string;
  pageIndex: number;
  type: PdfAnnotationType;
  color: string;
  opacity: number;
  /** Stroke width in PDF points. For HIGHLIGHT width is undefined. */
  width?: number;
  /** Pencil/Brush stroke points in PDF coordinates */
  points?: PdfPoint[];
  /** Highlight rectangles in PDF coordinates */
  rects?: PdfRect[];
  /**
   * TEXT_BOX content. Position is points[0] (visual top-left, PDF coordinates).
   * Undefined for stroke/highlight types.
   */
  text?: string;
  /** TEXT_BOX font size in PDF points. Undefined for stroke/highlight types. */
  fontSize?: number;
  /** Sort order for deterministic rendering */
  sortOrder: number;
  createdAt: number;
}

import type { PdfRect } from './types';

export type { PdfRect };

/** Shared font-size bounds for PDF TEXT_BOX annotations (synced with pdfFieldConstraints). */
export const MIN_FONT_SIZE_PT = 6;
export const MAX_FONT_SIZE_PT = 72;

export const ANNOTATION_DEFAULTS = {
  PENCIL: { color: '#000000', opacity: 1, width: 1.5 } as const,
  BRUSH: { color: '#3b82f6', opacity: 0.85, width: 6 } as const,
  HIGHLIGHT: { color: '#eab308', opacity: 0.35 } as const,
  TEXT_BOX: { color: '#000000', opacity: 1, fontSize: 16 } as const,
} as const;

export const PRESET_COLOR_COUNT = 9;

export const ANNOTATION_COLORS: { value: string; label: string }[] = [
  { value: '#000000', label: 'Black' },
  { value: '#374151', label: 'Dark gray' },
  { value: '#ef4444', label: 'Red' },
  { value: '#f97316', label: 'Orange' },
  { value: '#eab308', label: 'Yellow' },
  { value: '#22c55e', label: 'Green' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#a855f7', label: 'Purple' },
  { value: '#FFFFFF', label: 'White (#FFFFFF)' },
];

export const ANNOTATION_WIDTHS = {
  SMALL: 1.5,
  MEDIUM: 3,
  LARGE: 6,
  BRUSH_SMALL: 4,
  BRUSH_MEDIUM: 8,
  BRUSH_LARGE: 14,
} as const;

/** Phase 7 presets — single source of truth, PDF points */
export const ANNOTATION_WIDTH_PRESETS = {
  PENCIL: { SMALL: 1.5, MEDIUM: 3, LARGE: 5 } as const,
  BRUSH: { SMALL: 4, MEDIUM: 6, LARGE: 10 } as const,
} as const;

/** Eraser size presets — viewport px radius */
export const ERASER_SIZE_PRESETS = {
  SMALL: 8,
  MEDIUM: 12,
  LARGE: 20,
} as const;

/** Text-box font size presets — PDF points (S/M/L switch in toolbars) */
export const TEXT_FONT_SIZE_PRESETS = {
  SMALL: 12,
  MEDIUM: 16,
  LARGE: 24,
} as const;

/** Maximum TEXT_BOX content length (protects TEXT column + history snapshots) */
export const TEXT_BOX_MAX_LENGTH = 2000;

export type EraserSizeKey = keyof typeof ERASER_SIZE_PRESETS;

export interface AnnotationStyle {
  color: string;
  width: number;
  opacity: number;
}

export const DEFAULT_ANNOTATION_STYLES = {
  PENCIL: { color: ANNOTATION_DEFAULTS.PENCIL.color, width: ANNOTATION_WIDTH_PRESETS.PENCIL.SMALL, opacity: ANNOTATION_DEFAULTS.PENCIL.opacity } as AnnotationStyle,
  BRUSH: { color: ANNOTATION_DEFAULTS.BRUSH.color, width: ANNOTATION_WIDTH_PRESETS.BRUSH.MEDIUM, opacity: ANNOTATION_DEFAULTS.BRUSH.opacity } as AnnotationStyle,
  TEXT_BOX: { color: ANNOTATION_DEFAULTS.TEXT_BOX.color, width: TEXT_FONT_SIZE_PRESETS.MEDIUM, opacity: ANNOTATION_DEFAULTS.TEXT_BOX.opacity } as AnnotationStyle,
} as const;

export function isValidPdfPoint(p: PdfPoint): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

export function isValidPdfAnnotation(a: PdfAnnotation): boolean {
  if (!a.id || typeof a.id !== 'string') return false;
  if (!Number.isInteger(a.pageIndex) || a.pageIndex < 0) return false;
  if (a.type !== 'PENCIL' && a.type !== 'BRUSH' && a.type !== 'HIGHLIGHT' && a.type !== 'TEXT_BOX') return false;
  if (typeof a.color !== 'string' || a.color.length === 0) return false;
  if (typeof a.opacity !== 'number' || a.opacity < 0 || a.opacity > 1) return false;
  if (!Number.isInteger(a.sortOrder) || a.sortOrder < 0) return false;
  if (a.type === 'PENCIL' || a.type === 'BRUSH') {
    if (!a.points || a.points.length < 2) return false;
    if (typeof a.width !== 'number' || !Number.isFinite(a.width) || a.width <= 0) return false;
    for (const p of a.points) if (!isValidPdfPoint(p)) return false;
  }
  if (a.type === 'HIGHLIGHT') {
    if (!a.rects || a.rects.length === 0) return false;
    for (const r of a.rects) {
      if (!Number.isFinite(r.x) || !Number.isFinite(r.y) || !Number.isFinite(r.width) || !Number.isFinite(r.height)) return false;
      if (r.width <= 0 || r.height <= 0) return false;
    }
  }
  if (a.type === 'TEXT_BOX') {
    if (typeof a.text !== 'string' || a.text.trim().length === 0 || a.text.length > TEXT_BOX_MAX_LENGTH) return false;
    if (typeof a.fontSize !== 'number' || !Number.isFinite(a.fontSize) || a.fontSize < MIN_FONT_SIZE_PT || a.fontSize > MAX_FONT_SIZE_PT) return false;
    if (!a.points || a.points.length < 1) return false;
    for (const p of a.points) if (!isValidPdfPoint(p)) return false;
  }
  return true;
}

export function createAnnotationId(): string {
  return crypto.randomUUID();
}

export function normalizeAnnotation(a: PdfAnnotation): PdfAnnotation | null {
  if (!isValidPdfAnnotation(a)) return null;
  return {
    ...a,
    points: a.points ? a.points.map((p) => ({ x: p.x, y: p.y })) : undefined,
    rects: a.rects ? a.rects.map((r) => ({ ...r })) : undefined,
  };
}
