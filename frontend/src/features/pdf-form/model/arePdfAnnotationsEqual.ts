import type { PdfAnnotation, PdfPoint } from './annotationTypes';
import type { PdfRect } from './types';

function arePdfPointsEqual(a: readonly PdfPoint[] | undefined, b: readonly PdfPoint[] | undefined): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (a.length !== b.length) return false;
  return a.every((p, i) => p.x === b[i].x && p.y === b[i].y);
}

function arePdfRectsEqual(a: readonly PdfRect[] | undefined, b: readonly PdfRect[] | undefined): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (a.length !== b.length) return false;
  return a.every(
    (r, i) =>
      r.x === b[i].x && r.y === b[i].y && r.width === b[i].width && r.height === b[i].height,
  );
}

/**
 * Pointwise annotation equality (no JSON.stringify): scalars by value,
 * arrays by length + per-item values. An identical sync must never dispatch
 * (dispatch → history/notify churn).
 */
export function arePdfAnnotationsEqual(
  a: readonly PdfAnnotation[] | null | undefined,
  b: readonly PdfAnnotation[] | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  return a.every((ann, i) => {
    const o = b[i];
    return (
      ann.id === o.id &&
      ann.pageIndex === o.pageIndex &&
      ann.type === o.type &&
      ann.color === o.color &&
      (ann.opacity ?? null) === (o.opacity ?? null) &&
      (ann.width ?? null) === (o.width ?? null) &&
      (ann.fontSize ?? null) === (o.fontSize ?? null) &&
      (ann.text ?? null) === (o.text ?? null) &&
      ann.sortOrder === o.sortOrder &&
      (ann.createdAt ?? null) === (o.createdAt ?? null) &&
      arePdfPointsEqual(ann.points, o.points) &&
      arePdfRectsEqual(ann.rects, o.rects)
    );
  });
}
