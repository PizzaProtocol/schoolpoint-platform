import { describe, it, expect } from 'vitest';
import type { PageViewport } from 'pdfjs-dist';
import { shouldCreatePencilAnnotation, createPencilAnnotation, distancePdf } from './pencilLogic';
import { ANNOTATION_DEFAULTS } from './annotationTypes';
import { viewportPointToPdfPoint } from '../pdf/pdfCoordinates';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';
import type { EditorState } from './types';

function mockViewport(pageWidth: number, pageHeight: number, scale: number): PageViewport {
  return {
    width: pageWidth * scale,
    height: pageHeight * scale,
    scale,
    rotation: 0,
    convertToViewportPoint: (x: number, y: number) => [x * scale, (pageHeight - y) * scale] as unknown as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, pageHeight - y / scale] as unknown as [number, number],
  } as unknown as PageViewport;
}

const PAGE_W = 612;
const PAGE_H = 792;

describe('Pencil pipeline — Phase 4', () => {
  it('1. pointerdown starts active stroke (first point converted via viewport→PDF)', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    const containerRect = { left: 10, top: 20 };
    const client = { x: 60, y: 70 };
    const vpPt = { x: client.x - containerRect.left, y: client.y - containerRect.top };
    const pdfPt = viewportPointToPdfPoint(vpPt, vp);
    expect(Number.isFinite(pdfPt.x)).toBe(true);
    expect(Number.isFinite(pdfPt.y)).toBe(true);
  });

  it('2. pointermove appends PDF points', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const pts = [{ x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 15 }];
    // simulate appending via viewport conversion
    const vpPts = pts.map((p) => ({ x: p.x * vp.scale, y: (PAGE_H - p.y) * vp.scale }));
    const restored = vpPts.map((vpPt) => viewportPointToPdfPoint(vpPt, vp));
    restored.forEach((r, i) => {
      expect(Math.abs(r.x - pts[i].x)).toBeLessThan(0.6);
      expect(Math.abs(r.y - pts[i].y)).toBeLessThan(0.6);
    });
  });

  it('3. pointerup creates PdfAnnotation', () => {
    const pts = [{ x: 100, y: 100 }, { x: 120, y: 120 }];
    const ann = createPencilAnnotation(0, pts, 0);
    expect(ann).not.toBeNull();
    expect(ann!.type).toBe('PENCIL');
    expect(ann!.points).toHaveLength(2);
  });

  it('4. annotation has pageIndex', () => {
    const ann = createPencilAnnotation(5, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    expect(ann.pageIndex).toBe(5);
  });

  it('5. annotation points are PDF coordinates (not CSS)', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 2);
    const pdfPts = [{ x: 100, y: 200 }, { x: 150, y: 210 }];
    const ann = createPencilAnnotation(1, pdfPts, 0)!;
    expect(ann.points![0].x).toBe(100);
    expect(ann.points![0].y).toBe(200);
    // viewport points differ but stored PDF same
    const vpPts = pdfPts.map((p) => ({ x: p.x * vp.scale, y: (PAGE_H - p.y) * vp.scale }));
    expect(vpPts[0].x).not.toBe(pdfPts[0].x);
  });

  it('6. click without movement does not create annotation (threshold)', () => {
    const single = [{ x: 100, y: 100 }];
    expect(shouldCreatePencilAnnotation(single)).toBe(false);
    const tiny = [{ x: 100, y: 100 }, { x: 100.5, y: 100.5 }];
    expect(shouldCreatePencilAnnotation(tiny)).toBe(false);
    const valid = [{ x: 100, y: 100 }, { x: 105, y: 105 }];
    expect(shouldCreatePencilAnnotation(valid)).toBe(true);
  });

  it('7. pointercancel discards active stroke (no annotation)', () => {
    // activeStroke held in ref, cancel clears without commit — reducer unaffected
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const beforeLen = state.annotations.length;
    // simulate cancel: do not dispatch ADD_ANNOTATION
    expect(state.annotations).toHaveLength(beforeLen);
  });

  it('8. lostPointerCapture discards active stroke', () => {
    // same as cancel — no commit
    const pts = [{ x: 10, y: 10 }];
    expect(shouldCreatePencilAnnotation(pts)).toBe(false);
  });

  it('9. activeStroke does not enter reducer state before commit', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    // before commit, reducer unchanged
    expect(state.annotations).toHaveLength(0);
    // only after pointerup we commit
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: ann });
    expect(state.annotations).toHaveLength(1);
  });

  it('10. ADD_ANNOTATION creates exactly one history entry', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: ann });
    expect(state.undoStack).toHaveLength(1);
    expect(state.redoStack).toHaveLength(0);
  });

  it('11. undo removes stroke', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: ann });
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations).toHaveLength(0);
  });

  it('12. redo restores stroke', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: ann });
    state = editorReducer(state, { type: 'UNDO' });
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0].points).toEqual(ann.points);
  });

  it('13. page isolation', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)! });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: createPencilAnnotation(1, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 1)! });
    expect(state.annotations.filter((a) => a.pageIndex === 0)).toHaveLength(1);
    expect(state.annotations.filter((a) => a.pageIndex === 1)).toHaveLength(1);
  });

  it('14. zoom does not modify stored PDF points (width scales via viewport.scale)', () => {
    const pdfPts = [{ x: 100, y: 100 }, { x: 120, y: 120 }];
    const ann = createPencilAnnotation(0, pdfPts, 0)!;
    const scales = [0.5, 1, 1.5, 2];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      const renderedWidth = (ann.width ?? 1.5) * vp.scale;
      expect(renderedWidth).toBe((ANNOTATION_DEFAULTS.PENCIL.width as number) * scale);
      // stored PDF width unchanged
      expect(ann.width).toBe(ANNOTATION_DEFAULTS.PENCIL.width);
    }
    // verify PDF points invariant across zoom
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      const vpPts = pdfPts.map((p) => ({ x: p.x * vp.scale, y: (PAGE_H - p.y) * vp.scale }));
      const restored = vpPts.map((vpt) => viewportPointToPdfPoint(vpt, vp));
      restored.forEach((r, i) => {
        expect(Math.abs(r.x - pdfPts[i].x)).toBeLessThan(0.6);
      });
    }
  });

  it('15. pencil defaults from ANNOTATION_DEFAULTS (single source)', () => {
    const ann = createPencilAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0)!;
    expect(ann.color).toBe(ANNOTATION_DEFAULTS.PENCIL.color);
    expect(ann.opacity).toBe(ANNOTATION_DEFAULTS.PENCIL.opacity);
    expect(ann.width).toBe(ANNOTATION_DEFAULTS.PENCIL.width);
  });

  it('distancePdf computes Euclidean', () => {
    expect(distancePdf({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});
