import type { PdfAnnotation, PdfPoint, AnnotationTool } from './annotationTypes';
import { ANNOTATION_DEFAULTS, PENCIL_MIN_DISTANCE_PDF, PENCIL_MIN_POINTS } from './annotationTypes';
import { textBoxExtentPdf, textBoxFramePdf } from './textBoxLogic';

export function distancePdf(a: PdfPoint, b: PdfPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function shouldCreateStrokeAnnotation(points: PdfPoint[]): boolean {
  if (!points || points.length < PENCIL_MIN_POINTS) return false;
  const first = points[0];
  const last = points[points.length - 1];
  if (distancePdf(first, last) < PENCIL_MIN_DISTANCE_PDF) {
    let maxDist = 0;
    for (let i = 1; i < points.length; i++) {
      maxDist = Math.max(maxDist, distancePdf(first, points[i]));
    }
    if (maxDist < PENCIL_MIN_DISTANCE_PDF) return false;
  }
  return true;
}

export function shouldCreatePencilAnnotation(points: PdfPoint[]): boolean {
  return shouldCreateStrokeAnnotation(points);
}

export function shouldCreateBrushAnnotation(points: PdfPoint[]): boolean {
  return shouldCreateStrokeAnnotation(points);
}

export function createStrokeAnnotation(
  pageIndex: number,
  points: PdfPoint[],
  sortOrder: number,
  tool: Extract<AnnotationTool, 'PENCIL' | 'BRUSH'>,
  overrides?: Partial<Pick<PdfAnnotation, 'color' | 'opacity' | 'width'>>
): PdfAnnotation | null {
  if (!shouldCreateStrokeAnnotation(points)) return null;
  const def = tool === 'BRUSH' ? ANNOTATION_DEFAULTS.BRUSH : ANNOTATION_DEFAULTS.PENCIL;
  return {
    id: crypto.randomUUID(),
    pageIndex,
    type: tool,
    color: overrides?.color ?? def.color,
    opacity: overrides?.opacity ?? def.opacity,
    width: overrides?.width ?? def.width,
    points: points.map((p) => ({ x: p.x, y: p.y })),
    sortOrder,
    createdAt: Date.now(),
  };
}

export function createPencilAnnotation(
  pageIndex: number,
  points: PdfPoint[],
  sortOrder: number,
  overrides?: Partial<Pick<PdfAnnotation, 'color' | 'opacity' | 'width'>>
): PdfAnnotation | null {
  return createStrokeAnnotation(pageIndex, points, sortOrder, 'PENCIL', overrides);
}

export function createBrushAnnotation(
  pageIndex: number,
  points: PdfPoint[],
  sortOrder: number,
  overrides?: Partial<Pick<PdfAnnotation, 'color' | 'opacity' | 'width'>>
): PdfAnnotation | null {
  return createStrokeAnnotation(pageIndex, points, sortOrder, 'BRUSH', overrides);
}

// ── Eraser ──

function distancePointToSegmentPdf(p: PdfPoint, a: PdfPoint, b: PdfPoint): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const abLen2 = abx * abx + aby * aby;
  if (abLen2 === 0) return distancePdf(p, a);
  let t = (apx * abx + apy * aby) / abLen2;
  t = Math.max(0, Math.min(1, t));
  const closest = { x: a.x + abx * t, y: a.y + aby * t };
  return distancePdf(p, closest);
}

export function distanceAnnotationToPointPdf(annotation: PdfAnnotation, pdfPoint: PdfPoint): number {
  if ((annotation.type === 'PENCIL' || annotation.type === 'BRUSH') && annotation.points && annotation.points.length >= 2) {
    let min = Infinity;
    for (let i = 0; i < annotation.points.length - 1; i++) {
      const d = distancePointToSegmentPdf(pdfPoint, annotation.points[i], annotation.points[i + 1]);
      if (d < min) min = d;
    }
    // Include single point distance for degenerate last segment
    if (annotation.points.length === 2) {
      min = Math.min(min, distancePdf(pdfPoint, annotation.points[0]), distancePdf(pdfPoint, annotation.points[1]));
    }
    // Adjust for stroke width radius
    const halfWidth = (annotation.width ?? 0) / 2;
    return Math.max(0, min - halfWidth);
  }
  if (annotation.type === 'TEXT_BOX' && annotation.points && annotation.points.length >= 1
    && typeof annotation.text === 'string' && typeof annotation.fontSize === 'number') {
    // Surface-independent estimate: eraser hits when within radius of the
    // anchor expanded by half the box diagonal (no axis-flip reasoning).
    // A resized box contributes its explicit frame; otherwise the text estimate.
    const anchor = annotation.points[0];
    const frame = textBoxFramePdf(annotation);
    const { width, height } = frame ?? textBoxExtentPdf(annotation.text, annotation.fontSize);
    const halfDiagonal = Math.sqrt(width * width + height * height) / 2;
    return Math.max(0, distancePdf(pdfPoint, anchor) - halfDiagonal);
  }
  return Infinity;
}

export function isErasableAnnotation(a: PdfAnnotation): boolean {
  return a.type === 'PENCIL' || a.type === 'BRUSH' || a.type === 'TEXT_BOX';
}

export function findErasableAnnotationAtPoint(
  pdfPoint: PdfPoint,
  annotations: PdfAnnotation[],
  radiusPdf: number
): PdfAnnotation | null {
  let best: PdfAnnotation | null = null;
  let bestDist = Infinity;
  let bestSort = -Infinity;
  for (const a of annotations) {
    if (!isErasableAnnotation(a)) continue;
    const dist = distanceAnnotationToPointPdf(a, pdfPoint);
    if (dist <= radiusPdf) {
      // Prefer nearest, then topmost (higher sortOrder)
      if (dist < bestDist - 1e-6 || (Math.abs(dist - bestDist) < 1e-6 && a.sortOrder > bestSort)) {
        best = a;
        bestDist = dist;
        bestSort = a.sortOrder;
      }
    }
  }
  return best;
}
