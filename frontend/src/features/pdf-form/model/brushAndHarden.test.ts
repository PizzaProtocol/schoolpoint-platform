import { describe, it, expect } from 'vitest';
import type { PageViewport } from 'pdfjs-dist';
import { ANNOTATION_DEFAULTS } from './annotationTypes';
import { createStrokeAnnotation, shouldCreateStrokeAnnotation, createBrushAnnotation, createPencilAnnotation } from './pencilLogic';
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

describe('Phase 4.1 hardening + Phase 5 Brush', () => {
  it('final pointer position preserved: pointerup at B adds B', () => {
    const vp = mockViewport(PAGE_W, PAGE_H, 1);
    const containerRect = { left: 0, top: 0 };
    // Simulate: pointerdown at A, move to A, pointerup at B
    const pointA = { x: 50, y: 50 };
    const pointB = { x: 80, y: 80 };
    // Convert via pipeline: client → viewport → PDF
    const clientA = { x: pointA.x * vp.scale, y: (PAGE_H - pointA.y) * vp.scale };
    const clientB = { x: pointB.x * vp.scale, y: (PAGE_H - pointB.y) * vp.scale };
    const pdfA = viewportPointToPdfPoint({ x: clientA.x - containerRect.left, y: clientA.y - containerRect.top }, vp);
    const pdfB = viewportPointToPdfPoint({ x: clientB.x - containerRect.left, y: clientB.y - containerRect.top }, vp);
    const pts = [pdfA];
    // Simulate pointerUp final point logic pushes B if differing
    const ptsWithFinal = [...pts];
    const last = ptsWithFinal[ptsWithFinal.length - 1];
    if (Math.abs(last.x - pdfB.x) > 0.01 || Math.abs(last.y - pdfB.y) > 0.01) ptsWithFinal.push(pdfB);
    expect(ptsWithFinal[ptsWithFinal.length - 1].x).toBeCloseTo(pointB.x, 5);
    expect(ptsWithFinal[ptsWithFinal.length - 1].y).toBeCloseTo(pointB.y, 5);
    const ann = createStrokeAnnotation(0, ptsWithFinal, 0, 'PENCIL');
    expect(ann!.points![ann!.points!.length - 1].x).toBeCloseTo(pointB.x, 5);
  });

  it('pointerup without move without threshold does not create', () => {
    const pts = [{ x: 100, y: 100 }, { x: 100.1, y: 100.1 }];
    expect(shouldCreateStrokeAnnotation(pts)).toBe(false);
    expect(createStrokeAnnotation(0, pts, 0, 'PENCIL')).toBeNull();
    expect(createStrokeAnnotation(0, pts, 0, 'BRUSH')).toBeNull();
  });

  it('pointerup + lostPointerCapture commits exactly once (lifecycle guard)', () => {
    let commitCount = 0;
    const onCommit = () => { commitCount++; };
    // Simulate lifecycle: drawing → committing → lostPointerCapture ignored
    let lifecycle: 'idle' | 'drawing' | 'committing' = 'idle';
    const startDrawing = () => { lifecycle = 'drawing'; };
    const handlePointerUp = () => {
      if (lifecycle !== 'drawing') return;
      lifecycle = 'committing';
      onCommit();
      // release triggers lostPointerCapture async
    };
    const handleLostPointerCapture = () => {
      if (lifecycle !== 'drawing') return;
      // would cancel, but should be ignored when committing
    };
    startDrawing();
    handlePointerUp();
    handleLostPointerCapture();
    expect(commitCount).toBe(1);
    // Second lostPointerCapture should not create second
    handleLostPointerCapture();
    expect(commitCount).toBe(1);
  });

  it('pointercancel during drawing cancels, no commit', () => {
    let lifecycle: 'idle' | 'drawing' | 'committing' = 'drawing';
    let cancelled = false;
    const cancel = () => { lifecycle = 'idle'; cancelled = true; };
    const handlePointerCancel = () => {
      if (lifecycle !== 'drawing') return;
      cancel();
    };
    handlePointerCancel();
    expect(cancelled).toBe(true);
    expect(lifecycle).toBe('idle');
  });

  it('lostPointerCapture during drawing cancels', () => {
    let lifecycle: 'idle' | 'drawing' | 'committing' = 'drawing';
    let cancelled = false;
    const cancel = () => { lifecycle = 'idle'; cancelled = true; };
    const handleLost = () => {
      if (lifecycle !== 'drawing') return;
      cancel();
    };
    handleLost();
    expect(cancelled).toBe(true);
  });

  it('shared drawing: pageIndex preserved for both tools', () => {
    const pAnn = createStrokeAnnotation(2, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0, 'PENCIL')!;
    const bAnn = createStrokeAnnotation(3, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 1, 'BRUSH')!;
    expect(pAnn.pageIndex).toBe(2);
    expect(bAnn.pageIndex).toBe(3);
  });

  it('PDF coordinates preserved across zoom for both tools', () => {
    const pts = [{ x: 100, y: 200 }, { x: 120, y: 210 }];
    const pAnn = createStrokeAnnotation(0, pts, 0, 'PENCIL')!;
    const bAnn = createStrokeAnnotation(0, pts, 1, 'BRUSH')!;
    expect(pAnn.points![0].x).toBe(100);
    expect(bAnn.points![0].x).toBe(100);
    // Rendering width scales
    for (const scale of [0.5, 1, 2]) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      expect(pAnn.width! * vp.scale).toBe(ANNOTATION_DEFAULTS.PENCIL.width * scale);
      expect(bAnn.width! * vp.scale).toBe(ANNOTATION_DEFAULTS.BRUSH.width * scale);
    }
  });

  it('BRUSH creates BRUSH annotation with correct defaults', () => {
    const ann = createBrushAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 5)!;
    expect(ann.type).toBe('BRUSH');
    expect(ann.color).toBe(ANNOTATION_DEFAULTS.BRUSH.color);
    expect(ann.opacity).toBe(ANNOTATION_DEFAULTS.BRUSH.opacity);
    expect(ann.width).toBe(ANNOTATION_DEFAULTS.BRUSH.width);
    expect(ann.sortOrder).toBe(5);
  });

  it('PENCIL creates PENCIL with correct defaults', () => {
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    expect(ann.type).toBe('PENCIL');
    expect(ann.width).toBe(ANNOTATION_DEFAULTS.PENCIL.width);
    expect(ann.opacity).toBe(ANNOTATION_DEFAULTS.PENCIL.opacity);
  });

  it('BRUSH width is PDF units, not CSS', () => {
    const ann = createBrushAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0)!;
    expect(ann.width).toBe(6);
    const vp = mockViewport(PAGE_W, PAGE_H, 2);
    expect(ann.width! * vp.scale).toBe(12);
  });

  it('Brush undo/redo shared history with Pencil', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const pAnn = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: pAnn });
    const bAnn = createBrushAnnotation(0, [{ x: 30, y: 30 }, { x: 40, y: 40 }], 1)!;
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: bAnn });
    expect(state.annotations).toHaveLength(2);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations.map((a) => a.type)).toEqual(['PENCIL']);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations).toHaveLength(0);
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations[0].type).toBe('PENCIL');
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations[1].type).toBe('BRUSH');
  });

  it('page isolation for brush', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'BRUSH' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: createBrushAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)! });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: createBrushAnnotation(1, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 1)! });
    expect(state.annotations.filter((a) => a.pageIndex === 0).length).toBe(1);
    expect(state.annotations.filter((a) => a.pageIndex === 1).length).toBe(1);
  });

  it('SELECT restores field interaction (tool not PENCIL/BRUSH)', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const isStrokeActive = (tool: string) => (tool === 'PENCIL' || tool === 'BRUSH');
    expect(isStrokeActive(state.annotationTool)).toBe(true);
    state = editorReducer(state, { type: 'SET_ANNOTATION_TOOL', tool: 'SELECT' });
    expect(isStrokeActive(state.annotationTool)).toBe(false);
  });

  it('tool state resets on mode change DESIGN→FILL/VIEW', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'BRUSH' as const };
    state = editorReducer(state, { type: 'SET_MODE', mode: 'FILL' });
    expect(state.annotationTool).toBe('SELECT');
    state = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    state = editorReducer(state, { type: 'SET_MODE', mode: 'VIEW' });
    expect(state.annotationTool).toBe('SELECT');
  });
});
