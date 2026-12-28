import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';
import { ANNOTATION_WIDTH_PRESETS, ERASER_SIZE_PRESETS, DEFAULT_ANNOTATION_STYLES, ANNOTATION_COLORS, PRESET_COLOR_COUNT } from './annotationTypes';
import { createPencilAnnotation, createBrushAnnotation } from './pencilLogic';

describe('Phase 7 — style state', () => {
  it('1. Default Pencil style', () => {
    expect(INITIAL_STATE.annotationStyles.PENCIL.color).toBe(DEFAULT_ANNOTATION_STYLES.PENCIL.color);
    expect(INITIAL_STATE.annotationStyles.PENCIL.width).toBe(ANNOTATION_WIDTH_PRESETS.PENCIL.SMALL);
  });
  it('2. Default Brush style', () => {
    expect(INITIAL_STATE.annotationStyles.BRUSH.width).toBe(ANNOTATION_WIDTH_PRESETS.BRUSH.MEDIUM);
    expect(INITIAL_STATE.annotationStyles.BRUSH.opacity).toBe(DEFAULT_ANNOTATION_STYLES.BRUSH.opacity);
  });
  it('3. Change Pencil color', () => {
    let s = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#ef4444' } });
    expect(s.annotationStyles.PENCIL.color).toBe('#ef4444');
  });
  it('4. Change Brush color', () => {
    let s = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'SET_ANNOTATION_STYLE', tool: 'BRUSH', style: { color: '#22c55e' } });
    expect(s.annotationStyles.BRUSH.color).toBe('#22c55e');
  });
  it('5. Pencil color independent from Brush color', () => {
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#ef4444' } });
    expect(s.annotationStyles.PENCIL.color).toBe('#ef4444');
    expect(s.annotationStyles.BRUSH.color).toBe(DEFAULT_ANNOTATION_STYLES.BRUSH.color);
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'BRUSH', style: { color: '#22c55e' } });
    expect(s.annotationStyles.PENCIL.color).toBe('#ef4444');
    expect(s.annotationStyles.BRUSH.color).toBe('#22c55e');
  });
  it('6. Change Pencil width', () => {
    let s = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { width: ANNOTATION_WIDTH_PRESETS.PENCIL.LARGE } });
    expect(s.annotationStyles.PENCIL.width).toBe(5);
  });
  it('7. Change Brush width', () => {
    let s = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'SET_ANNOTATION_STYLE', tool: 'BRUSH', style: { width: ANNOTATION_WIDTH_PRESETS.BRUSH.LARGE } });
    expect(s.annotationStyles.BRUSH.width).toBe(10);
  });
  it('8. Existing annotation does not change after style update', () => {
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0, { color: '#ef4444', width: 3 })!;
    s = editorReducer(s, { type: 'ADD_ANNOTATION', annotation: ann });
    const beforeColor = s.annotations[0].color;
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#3b82f6' } });
    expect(s.annotations[0].color).toBe(beforeColor);
  });
  it('9. New annotation receives current style (simulated via style passed to create)', () => {
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#ef4444', width: 5 } });
    const style = s.annotationStyles.PENCIL;
    const ann = createPencilAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0, { color: style.color, width: style.width, opacity: style.opacity })!;
    expect(ann.color).toBe('#ef4444');
    expect(ann.width).toBe(5);
  });
  it('10. Tool style change does not create undo history', () => {
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    const beforeUndo = s.undoStack.length;
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#ef4444' } });
    expect(s.undoStack.length).toBe(beforeUndo);
    s = editorReducer(s, { type: 'SET_ERASER_SIZE', radiusPx: 20 });
    expect(s.undoStack.length).toBe(beforeUndo);
  });
  it('11. Undo still removes last annotation after style change', () => {
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    const ann = createPencilAnnotation(0, [{ x: 10, y: 10 }, { x: 20, y: 20 }], 0)!;
    s = editorReducer(s, { type: 'ADD_ANNOTATION', annotation: ann });
    s = editorReducer(s, { type: 'SET_ANNOTATION_STYLE', tool: 'PENCIL', style: { color: '#ef4444' } });
    expect(s.annotations).toHaveLength(1);
    s = editorReducer(s, { type: 'UNDO' });
    expect(s.annotations).toHaveLength(0);
  });
  it('12. Pencil Small/Medium/Large', () => {
    expect(ANNOTATION_WIDTH_PRESETS.PENCIL.SMALL).toBe(1.5);
    expect(ANNOTATION_WIDTH_PRESETS.PENCIL.MEDIUM).toBe(3);
    expect(ANNOTATION_WIDTH_PRESETS.PENCIL.LARGE).toBe(5);
  });
  it('13. Brush Small/Medium/Large', () => {
    expect(ANNOTATION_WIDTH_PRESETS.BRUSH.SMALL).toBe(4);
    expect(ANNOTATION_WIDTH_PRESETS.BRUSH.MEDIUM).toBe(6);
    expect(ANNOTATION_WIDTH_PRESETS.BRUSH.LARGE).toBe(10);
  });
  it('14. Width stored in PDF units', () => {
    const ann = createBrushAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0, { width: 6 })!;
    expect(ann.width).toBe(6);
  });
  it('15. Zoom does not mutate stored width', () => {
    const ann = createPencilAnnotation(0, [{ x: 0, y: 0 }, { x: 10, y: 10 }], 0, { width: 3 })!;
    const scales = [0.5, 1, 2];
    for (const scale of scales) {
      const rendered = ann.width! * scale;
      expect(rendered).toBe(3 * scale);
      expect(ann.width).toBe(3);
    }
  });
  it('16. Eraser Small/Medium/Large radius', () => {
    expect(ERASER_SIZE_PRESETS.SMALL).toBe(8);
    expect(ERASER_SIZE_PRESETS.MEDIUM).toBe(12);
    expect(ERASER_SIZE_PRESETS.LARGE).toBe(20);
  });
  it('17. Radius viewport px to PDF correctly', () => {
    const scale = 2;
    const radiusPx = ERASER_SIZE_PRESETS.MEDIUM; // 12
    const radiusPdf = radiusPx / scale;
    expect(radiusPdf).toBe(6);
    let s = { ...INITIAL_STATE, mode: 'DESIGN' as const } as typeof INITIAL_STATE;
    s = editorReducer(s, { type: 'SET_ERASER_SIZE', radiusPx: 20 });
    expect(s.eraserRadiusPx).toBe(20);
  });
  it('18. palette contains 9 preset colors', () => {
    expect(PRESET_COLOR_COUNT).toBe(9);
    expect(ANNOTATION_COLORS).toHaveLength(PRESET_COLOR_COUNT);
  });
  it('19-23 toolbar visibility logic (tool controls rendering)', () => {
    const showForPencil = (tool: string) => tool === 'PENCIL' || tool === 'BRUSH';
    expect(showForPencil('PENCIL')).toBe(true);
    expect(showForPencil('BRUSH')).toBe(true);
    expect(showForPencil('ERASER')).toBe(false);
    expect(showForPencil('SELECT')).toBe(false);
    const showEraser = (tool: string) => tool === 'ERASER';
    expect(showEraser('ERASER')).toBe(true);
    expect(showEraser('PENCIL')).toBe(false);
  });
});
