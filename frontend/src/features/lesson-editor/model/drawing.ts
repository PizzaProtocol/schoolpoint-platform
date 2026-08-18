/**
 * Drawing model (Pencil tool).
 *
 * A drawing is a document block of type `DRAWING` (backend block-drawing.json,
 * frontend `model/types.ts`): its `data.strokes` hold the freehand strokes.
 * Strokes live in CANVAS/FLOW coordinates (the same space React Flow nodes
 * occupy) — never in screen coordinates — so zoom, pan, reload and future
 * moves keep the ink glued to the canvas.
 *
 * Relationship to the document model: ink IS a document block now (backend
 * BlockType includes DRAWING), so a committed stroke lands in
 * `document.blocks` and is persisted by the regular autosave
 * (`PUT /lessons/{id}/document`), not by an editor-only overlay. The legacy
 * localStorage overlay (model/drawingPersistence.ts) exists ONLY for
 * migrating pre-block drawings written by older builds.
 *
 * Model hierarchy (one block per drawing for V1, strokes accumulate):
 *
 *   DrawingBlock (document)                DrawingBlockContent (legacy overlay)
 *     └── data.strokes: DrawingStroke[]      └── strokes: DrawingStroke[]
 *           └── points: DrawingPoint[]
 *
 * `DrawingBlock.id` is a stable UUID (the React Flow node id — canvas
 * adapter + layout overlay + selection all key on it). One committed stroke
 * = one history entry; multiple strokes APPEND to the same drawing block.
 */

import type { DrawingPoint, DrawingStroke } from './types';

export type { DrawingPoint, DrawingStroke };

/**
 * Legacy localStorage overlay shape (pre-block builds): a drawing without the
 * `{id, type, version, data}` document envelope. Consumed ONLY by the one-way
 * migration in `mergeLegacyDrawings`.
 */
export interface DrawingBlockContent {
  id: string;
  strokes: DrawingStroke[];
}

/** Default ink appearance (V1 — color/width are fixed, no palette yet). */
export const DEFAULT_STROKE_COLOR = '#5c6bc0';
export const DEFAULT_STROKE_WIDTH = 3;

/**
 * Minimum distance between consecutive sampled points (flow units). Skips
 * dense pointermove spam without complex decimation — the sampling is
 * capped while the architecture keeps room for real decimation/smoothing
 * later.
 */
export const MIN_POINT_DISTANCE = 1.5;

/** Defensive caps for untrusted stored payloads (mirrors blockLayout). */
export const MAX_STROKES_PER_DRAWING = 512;
export const MAX_POINTS_PER_STROKE = 10_000;

/** Bounding box of a drawing/stroke — DERIVED data, never the source of truth. */
export interface DrawingBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Bounding box of one stroke. A degenerate stroke (no points) yields a zero
 * rect at the origin.
 */
export function strokeBounds(stroke: DrawingStroke): DrawingBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of stroke.points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  if (stroke.points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

/** Bounding box of the whole drawing (union of its strokes). */
export function drawingBounds(strokes: readonly DrawingStroke[]): DrawingBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const stroke of strokes) {
    const bounds = strokeBounds(stroke);
    if (bounds.minX < minX) minX = bounds.minX;
    if (bounds.minY < minY) minY = bounds.minY;
    if (bounds.maxX > maxX) maxX = bounds.maxX;
    if (bounds.maxY > maxY) maxY = bounds.maxY;
  }
  if (strokes.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

/** Width of the bounds rect (node size / SVG viewport). */
export function drawingWidth(bounds: DrawingBounds): number {
  return bounds.maxX - bounds.minX;
}

/** Height of the bounds rect (node size / SVG viewport). */
export function drawingHeight(bounds: DrawingBounds): number {
  return bounds.maxY - bounds.minY;
}

/**
 * Appends a sampled point to a stroke when it is far enough from the last
 * one (flow units). Returns the (possibly new) points array; the caller owns
 * the mutation decision.
 */
export function sampleStrokePoint(points: readonly DrawingPoint[], point: DrawingPoint): DrawingPoint[] {
  const last = points[points.length - 1];
  if (last != null) {
    const dx = point.x - last.x;
    const dy = point.y - last.y;
    if (dx * dx + dy * dy < MIN_POINT_DISTANCE * MIN_POINT_DISTANCE) return points as DrawingPoint[];
  }
  return [...points, point];
}

/** SVG path `d` for a polyline through the points (flow coordinates). */
export function strokePathD(points: readonly DrawingPoint[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  return d;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Defensive sanitizer for a raw `strokes` array (untrusted localStorage /
 * backend payload): malformed strokes are dropped, valid strokes survive.
 * Caps mirror the drawing caps (strokes, points per stroke).
 */
export function sanitizeDrawingStrokes(value: unknown): DrawingStroke[] {
  if (!Array.isArray(value)) return [];
  const strokes: DrawingStroke[] = [];
  for (const rawStroke of value.slice(0, MAX_STROKES_PER_DRAWING)) {
    if (typeof rawStroke !== 'object' || rawStroke == null) continue;
    const stroke = rawStroke as { id?: unknown; points?: unknown; color?: unknown; width?: unknown };
    if (typeof stroke.id !== 'string' || stroke.id.length === 0) continue;
    if (!Array.isArray(stroke.points)) continue;
    const points: DrawingPoint[] = [];
    for (const rawPoint of stroke.points.slice(0, MAX_POINTS_PER_STROKE)) {
      if (typeof rawPoint !== 'object' || rawPoint == null) continue;
      const point = rawPoint as { x?: unknown; y?: unknown };
      if (isFiniteNumber(point.x) && isFiniteNumber(point.y)) {
        points.push({ x: point.x, y: point.y });
      }
    }
    if (points.length === 0) continue;
    const color = typeof stroke.color === 'string' && stroke.color.length > 0 ? stroke.color : DEFAULT_STROKE_COLOR;
    const width = isFiniteNumber(stroke.width) && stroke.width > 0 ? stroke.width : DEFAULT_STROKE_WIDTH;
    strokes.push({ id: stroke.id, points, color, width });
  }
  return strokes;
}

/**
 * A drawing is MEANINGFUL when at least one stroke has two or more points
 * (mirror of the backend publish rule: a stroke needs a start and an end).
 */
export function drawingHasMeaningfulContent(strokes: readonly DrawingStroke[]): boolean {
  return strokes.some((stroke) => stroke.points.length >= 2);
}

/* ── Eraser geometry ─────────────────────────────────────────────────────── */

/** Default eraser radius in flow coordinates. */
export const DEFAULT_ERASER_RADIUS = 12;

/**
 * Squared distance from a point to a line segment (p1→p2).
 * Returns the squared Euclidean distance so callers can avoid sqrt when only
 * comparing against a threshold.
 */
export function distanceToSegmentSq(
  point: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = point.x - p1.x;
    const ey = point.y - p1.y;
    return ex * ex + ey * ey;
  }
  let t = ((point.x - p1.x) * dx + (point.y - p1.y) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = p1.x + t * dx;
  const projY = p1.y + t * dy;
  const ex = point.x - projX;
  const ey = point.y - projY;
  return ex * ex + ey * ey;
}

/** Squared distance between two points. */
function distSq(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/**
 * Split a single stroke by the eraser path (array of eraser positions).
 *
 * Returns an array of sub-strokes: each contiguous group of points that
 * survives the eraser becomes a new DrawingStroke.  The original stroke
 * is never mutated.
 *
 * Algorithm:
 *  1. For each stroke point, compute the minimum distance to the eraser
 *     path (treating the path as a series of circular hit zones).  A point
 *     is "erased" if it falls within `eraserRadius + strokeWidth/2` of ANY
 *     eraser position or the swept capsule between consecutive positions.
 *  2. Walk the point array: contiguous runs of non-erased points form
 *     sub-strokes.  Each sub-stroke with ≥ 2 points becomes a new
 *     DrawingStroke (inheriting color and width from the original).
 *
 * This handles:
 *  - single-point eraser taps (erase individual points)
 *  - long eraser sweeps (erase continuous runs)
 *  - fast gestures (swept capsule between consecutive positions)
 *  - multiple eraser positions in one gesture
 *  - strokes that are completely erased (returns [])
 *  - strokes that are partially erased (returns 1+ sub-strokes)
 */
export function splitStrokeByEraser(
  stroke: DrawingStroke,
  eraserPath: readonly { x: number; y: number }[],
  eraserRadius: number,
): DrawingStroke[] {
  const points = stroke.points;
  if (points.length === 0 || eraserPath.length === 0) return [stroke];

  const hitRadius = eraserRadius + stroke.width / 2;
  const hitRadiusSq = hitRadius * hitRadius;

  // Phase 1: mark each point as erased or kept.
  const erased: boolean[] = new Array(points.length).fill(false);
  for (let pi = 0; pi < points.length; pi++) {
    const pt = points[pi];
    for (let ei = 0; ei < eraserPath.length; ei++) {
      const ep = eraserPath[ei];
      // Check point against eraser circle at this position.
      if (distSq(pt, ep) <= hitRadiusSq) {
        erased[pi] = true;
        break;
      }
      // Check point against swept capsule (prev→current eraser position).
      if (ei > 0) {
        const prev = eraserPath[ei - 1];
        if (distanceToSegmentSq(pt, prev, ep) <= hitRadiusSq) {
          erased[pi] = true;
          break;
        }
      }
    }
  }

  // Phase 2: collect contiguous runs of non-erased points.
  const MIN_POINTS = 2;
  const result: DrawingStroke[] = [];
  let runStart = -1;
  for (let i = 0; i <= points.length; i++) {
    const kept = i < points.length && !erased[i];
    if (kept && runStart < 0) {
      runStart = i;
    } else if (!kept && runStart >= 0) {
      const runLen = i - runStart;
      if (runLen >= MIN_POINTS) {
        result.push({
          id: crypto.randomUUID(),
          points: points.slice(runStart, i),
          color: stroke.color,
          width: stroke.width,
        });
      }
      runStart = -1;
    }
  }

  // If the entire stroke survived, return the original (preserves id).
  if (result.length === 1 && result[0].points.length === points.length) {
    return [stroke];
  }
  return result;
}

/**
 * Split all strokes of a drawing by the eraser path.
 *
 * Returns a flat array of surviving strokes.  Each original stroke is
 * independently split; fully erased strokes produce no output.
 *
 * Phase 1 (broad-phase): skip strokes whose bounding box doesn't overlap
 * the eraser path's bounding box (expanded by hit radius).
 */
export function splitStrokesByEraser(
  strokes: readonly DrawingStroke[],
  eraserPath: readonly { x: number; y: number }[],
  eraserRadius: number,
): DrawingStroke[] {
  if (eraserPath.length === 0 || strokes.length === 0) return [...strokes];

  // Bounding box of the eraser path (for broad-phase culling).
  let eMinX = Number.POSITIVE_INFINITY;
  let eMinY = Number.POSITIVE_INFINITY;
  let eMaxX = Number.NEGATIVE_INFINITY;
  let eMaxY = Number.NEGATIVE_INFINITY;
  for (const p of eraserPath) {
    if (p.x < eMinX) eMinX = p.x;
    if (p.y < eMinY) eMinY = p.y;
    if (p.x > eMaxX) eMaxX = p.x;
    if (p.y > eMaxY) eMaxY = p.y;
  }
  const pad = eraserRadius + 50; // generous margin for stroke widths
  eMinX -= pad;
  eMinY -= pad;
  eMaxX += pad;
  eMaxY += pad;

  const result: DrawingStroke[] = [];
  for (const stroke of strokes) {
    // Broad-phase: skip strokes entirely outside the eraser area.
    const sb = strokeBounds(stroke);
    if (sb.maxX < eMinX || sb.minX > eMaxX || sb.maxY < eMinY || sb.minY > eMaxY) {
      result.push(stroke);
      continue;
    }
    // Narrow-phase: split the stroke.
    const parts = splitStrokeByEraser(stroke, eraserPath, eraserRadius);
    result.push(...parts);
  }
  return result;
}

/**
 * Defensive sanitizer for a drawing object read from localStorage (mirrors
 * loadBlockLayouts): unknown shapes are dropped, valid parts survive.
 */
export function sanitizeDrawingBlock(value: unknown): DrawingBlockContent | null {
  if (typeof value !== 'object' || value == null || Array.isArray(value)) return null;
  const raw = value as { id?: unknown; strokes?: unknown };
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  const strokes = sanitizeDrawingStrokes(raw.strokes);
  if (strokes.length === 0) return null;
  return { id: raw.id, strokes };
}