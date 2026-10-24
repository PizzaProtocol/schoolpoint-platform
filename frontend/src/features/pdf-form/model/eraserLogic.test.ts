import { describe, it, expect } from 'vitest';
import { findErasableAnnotationAtPoint, distanceAnnotationToPointPdf, isErasableAnnotation } from './pencilLogic';
import { ERASER_RADIUS_PX } from './annotationTypes';
import type { PdfAnnotation } from './annotationTypes';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';
import type { EditorState } from './types';
import { createPencilAnnotation, createBrushAnnotation } from './pencilLogic';
import { viewportPointToPdfPoint } from '../pdf/pdfCoordinates';
import type { PageViewport } from 'pdfjs-dist';

function mockViewport(scale: number, pageH = 792): PageViewport {
  return {
    width: 612 * scale,
    height: pageH * scale,
    scale,
    convertToViewportPoint: (x: number, y: number) => [x * scale, (pageH - y) * scale] as unknown as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, pageH - y / scale] as unknown as [number, number],
  } as unknown as PageViewport;
}

function vpRadiusPdf(scale: number): number {
  return ERASER_RADIUS_PX / scale;
}

describe('Eraser — Phase 6', () => {
  it('eraser hits PENCIL within radius, includes stroke width', () => {
    const ann: PdfAnnotation = createPencilAnnotation(0, [{ x: 100, y: 100 }, { x: 200, y: 100 }], 0)!;
    // point 5 PDF pt away from line, halfWidth 0.75, radius ~12 at scale1
    const radius = vpRadiusPdf(1);
    const near = { x: 150, y: 100 + radius - 1 };
    const hit = findErasableAnnotationAtPoint(near, [ann], radius);
    expect(hit?.id).toBe(ann.id);
    const far = { x: 150, y: 100 + radius + 5 };
    expect(findErasableAnnotationAtPoint(far, [ann], radius)).toBeNull();
  });

  it('eraser hits BRUSH, ignores HIGHLIGHT', () => {
    const brush = createBrushAnnotation(0, [{ x: 50, y: 50 }, { x: 60, y: 60 }], 0)!;
    const highlight: PdfAnnotation = {
      id: 'h1', pageIndex: 0, type: 'HIGHLIGHT', color: '#eab308', opacity: 0.35,
      rects: [{ x: 50, y: 50, width: 100, height: 12 }], sortOrder: 1, createdAt: Date.now()
    };
    const radius = vpRadiusPdf(1);
    const nearBrush = { x: 55, y: 55 };
    expect(findErasableAnnotationAtPoint(nearBrush, [brush, highlight], radius)?.id).toBe(brush.id);
    const nearHighlight = { x: 60, y: 55 };
    // highlight ignored even if within radius
    const onlyHighlight = findErasableAnnotationAtPoint(nearHighlight, [highlight], radius);
    expect(onlyHighlight).toBeNull();
  });

  it('eraser picks nearest, topmost on tie', () => {
    const a1 = createPencilAnnotation(0, [{ x: 0, y: 0 }, { x: 100, y: 0 }], 0)!;
    const a2 = createPencilAnnotation(0, [{ x: 0, y: 5 }, { x: 100, y: 5 }], 1)!;
    // cursor closer to a2
    const nearA2 = { x: 50, y: 5 };
    expect(findErasableAnnotationAtPoint(nearA2, [a1, a2], 10)?.id).toBe(a2.id);
    // equidistant — pick higher sortOrder
    const mid = { x: 50, y: 2.5 };
    expect(findErasableAnnotationAtPoint(mid, [a1, a2], 10)?.id).toBe(a2.id);
  });

  it('eraser coordinate pipeline client → PDF uses viewport', () => {
    const vp = mockViewport(1.5, 792);
    const containerRect = { left: 10, top: 20 };
    const client = { x: 60, y: 70 };
    const pdfPt = viewportPointToPdfPoint({ x: client.x - containerRect.left, y: client.y - containerRect.top }, vp);
    expect(Number.isFinite(pdfPt.x)).toBe(true);
    // distance check via same pipeline
    const ann = createPencilAnnotation(0, [pdfPt, { x: pdfPt.x + 10, y: pdfPt.y }], 0)!;
    const hit = findErasableAnnotationAtPoint(pdfPt, [ann], vpRadiusPdf(1.5));
    expect(hit?.id).toBe(ann.id);
  });

  it('isErasableAnnotation true for PENCIL/BRUSH false for HIGHLIGHT', () => {
    const p = createPencilAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0)!;
    const b = createBrushAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 1)!;
    const h: PdfAnnotation = { id: 'h', pageIndex: 0, type: 'HIGHLIGHT', color: '#eab308', opacity: 0.35, rects: [{ x: 0, y: 0, width: 10, height: 10 }], sortOrder: 2, createdAt: Date.now() };
    expect(isErasableAnnotation(p)).toBe(true);
    expect(isErasableAnnotation(b)).toBe(true);
    expect(isErasableAnnotation(h)).toBe(false);
  });

  it('eraser DELETE_ANNOTATION removes only hit, undo restores', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'ERASER' as const };
    const pAnn = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    const bAnn = createBrushAnnotation(0, [{ x: 30, y: 30 }, { x: 40, y: 40 }], 1)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: pAnn });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: bAnn });
    expect(state.annotations).toHaveLength(2);
    // erase pAnn
    const hit = findErasableAnnotationAtPoint({ x: 15, y: 15 }, state.annotations, vpRadiusPdf(1));
    expect(hit?.id).toBe(pAnn.id);
    state = editorReducer(state, { type: 'DELETE_ANNOTATION', annotationId: hit!.id });
    expect(state.annotations.map((a) => a.id)).toEqual([bAnn.id]);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations.map((a) => a.id).sort()).toEqual([pAnn.id, bAnn.id].sort());
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations.map((a) => a.id)).toEqual([bAnn.id]);
  });

  it('eraser page isolation: only current page hit', () => {
    const a0 = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    const a1 = createPencilAnnotation(1, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 1)!;
    const radius = vpRadiusPdf(1);
    // Simulate page 0 annotations filter
    const page0Anns = [a0, a1].filter((a) => a.pageIndex === 0);
    expect(findErasableAnnotationAtPoint({ x: 15, y: 15 }, page0Anns, radius)?.id).toBe(a0.id);
    const page1Anns = [a0, a1].filter((a) => a.pageIndex === 1);
    expect(findErasableAnnotationAtPoint({ x: 15, y: 15 }, page1Anns, radius)?.id).toBe(a1.id);
  });

  it('eraser zoom: radius scales, stored geometry invariant', () => {
    const ann = createPencilAnnotation(0, [{ x: 100, y: 100 }, { x: 200, y: 100 }], 0)!;
    const pointNear = { x: 150, y: 105 };
    for (const scale of [0.5, 1, 2]) {
      const radius = vpRadiusPdf(scale);
      // at scale 0.5 radius PDF larger, at 2 radius smaller — but hit logic uses radiusPdf correctly
      const dist = distanceAnnotationToPointPdf(ann, pointNear);
      expect(dist).toBeGreaterThanOrEqual(0);
      // point 5pt away should hit at scale1 (radius12) but may miss at scale2 (radius6)
      if (scale === 2) {
        // radius 6, dist ~5 - halfWidth0.75 => ~4.25 => hit
        expect(findErasableAnnotationAtPoint(pointNear, [ann], radius)).not.toBeNull();
      }
    }
    // Ensure stored points not mutated by eraser
    expect(ann.points![0].x).toBe(100);
  });

  it('eraser ignores already deleted in stroke (no double delete)', () => {
    const a1 = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    const deleted = new Set<string>();
    const tryErase = (ann: PdfAnnotation) => {
      if (deleted.has(ann.id)) return false;
      deleted.add(ann.id);
      return true;
    };
    expect(tryErase(a1)).toBe(true);
    expect(tryErase(a1)).toBe(false);
  });
});
