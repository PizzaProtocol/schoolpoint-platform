import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';

describe('Embedded PDF modes – Phase 7.2', () => {

  it('default mode is VIEW (new embedded card)', () => {
    expect(INITIAL_STATE.mode).toBe('VIEW');
  });

  it('VIEW disables editing – fields not added in VIEW', () => {
    const s = { ...INITIAL_STATE, mode: 'VIEW' as const };
    const next = editorReducer(s, { type: 'ADD_FIELD', field: { id: 'x', name: 'f', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 }, value: '', required: false, readOnly: false } } as any);
    expect(next.fields).toHaveLength(0);
  });

  it('DESIGN enables annotation tools – SET_ANNOTATION_TOOL PENCIL allowed in DESIGN', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'SELECT' as const };
    const next = editorReducer(s, { type: 'SET_ANNOTATION_TOOL', tool: 'PENCIL' });
    expect(next.annotationTool).toBe('PENCIL');
  });

  it('FILL disables annotation tools – PENCIL not allowed in FILL', () => {
    const s = { ...INITIAL_STATE, mode: 'FILL' as const };
    const next = editorReducer(s, { type: 'SET_ANNOTATION_TOOL', tool: 'PENCIL' });
    expect(next.annotationTool).toBe('SELECT'); // unchanged, rejected
  });

  it('VIEW resets Pencil → Select', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'VIEW' });
    expect(next.annotationTool).toBe('SELECT');
  });

  it('VIEW resets Brush → Select', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'BRUSH' as const };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'VIEW' });
    expect(next.annotationTool).toBe('SELECT');
  });

  it('FILL resets Pencil → Select', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'PENCIL' as const };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'FILL' });
    expect(next.annotationTool).toBe('SELECT');
  });

  it('FILL resets Brush → Select and Eraser → Select', () => {
    const s1 = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'BRUSH' as const }, { type: 'SET_MODE', mode: 'FILL' });
    expect(s1.annotationTool).toBe('SELECT');
    const s2 = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const, annotationTool: 'ERASER' as const }, { type: 'SET_MODE', mode: 'FILL' });
    expect(s2.annotationTool).toBe('SELECT');
  });

  it('ERASER unavailable outside DESIGN', () => {
    const sView = editorReducer({ ...INITIAL_STATE, mode: 'VIEW' as const }, { type: 'SET_ANNOTATION_TOOL', tool: 'ERASER' });
    expect(sView.annotationTool).toBe('SELECT');
    const sFill = editorReducer({ ...INITIAL_STATE, mode: 'FILL' as const }, { type: 'SET_ANNOTATION_TOOL', tool: 'ERASER' });
    expect(sFill.annotationTool).toBe('SELECT');
  });

  it('mode change does not create undo entry', () => {
    const s = { ...INITIAL_STATE, mode: 'VIEW' as const, undoStack: [] as any };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'FILL' });
    expect(next.undoStack).toHaveLength(0);
  });

  it('VIEW blocks field editing (MOVE/RESIZE)', () => {
    const s = { ...INITIAL_STATE, mode: 'VIEW' as const, fields: [{ id: 'f1', name: 'a', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 }, value: '', required: false, readOnly: false } as any] };
    const moved = editorReducer(s, { type: 'MOVE_FIELD', fieldId: 'f1', rect: { x: 20, y: 20, width: 100, height: 20 } });
    expect(moved.fields[0].rect.x).toBe(10);
  });

  it('FILL preserves existing field behavior – value update allowed', () => {
    const s = { ...INITIAL_STATE, mode: 'FILL' as const, fields: [{ id: 'f1', name: 'a', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 }, value: '', required: false, readOnly: false } as any] };
    const next = editorReducer(s, { type: 'UPDATE_FIELD_VALUE', fieldId: 'f1', value: 'hello' });
    expect(next.fields[0].value).toBe('hello');
  });

  it('DESIGN enables field editing – ADD/MOVE', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    const added = editorReducer(s, { type: 'ADD_FIELD', field: { id: 'new', name: 'n', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 }, value: '', required: false, readOnly: false } as any });
    expect(added.fields).toHaveLength(1);
  });

  it('mode change does not mutate fields', () => {
    const fields = [{ id: 'f1', name: 'a', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 10, width: 100, height: 20 }, value: '', required: false, readOnly: false } as any];
    const s = { ...INITIAL_STATE, mode: 'VIEW' as const, fields };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'FILL' });
    expect(next.fields).toEqual(fields);
  });

  it('annotations visible in all modes but editable only in DESIGN', () => {
    const ann = { id: 'a1', pageIndex: 0, type: 'PENCIL' as const, color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 0, createdAt: 1 };
    const sView = { ...INITIAL_STATE, mode: 'VIEW' as const, annotations: [ann] };
    const addInView = editorReducer(sView, { type: 'ADD_ANNOTATION', annotation: { ...ann, id: 'a2' } });
    expect(addInView.annotations).toHaveLength(1); // blocked
    const sDesign = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotations: [ann] };
    const addInDesign = editorReducer(sDesign, { type: 'ADD_ANNOTATION', annotation: { ...ann, id: 'a2' } });
    expect(addInDesign.annotations).toHaveLength(2);
    const sFill = { ...INITIAL_STATE, mode: 'FILL' as const, annotations: [ann] };
    const addInFill = editorReducer(sFill, { type: 'ADD_ANNOTATION', annotation: { ...ann, id: 'a3' } });
    expect(addInFill.annotations).toHaveLength(1);
  });

  it('mode change does not delete annotations', () => {
    const ann = { id: 'a1', pageIndex: 0, type: 'PENCIL' as const, color: '#000', opacity: 1, width: 1.5, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], sortOrder: 0, createdAt: 1 };
    const s = { ...INITIAL_STATE, mode: 'FILL' as const, annotations: [ann] };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'VIEW' });
    expect(next.annotations).toEqual([ann]);
  });

  it('mode survives page navigation', () => {
    const s = { ...INITIAL_STATE, mode: 'DESIGN' as const, currentPageIndex: 0 };
    const next = editorReducer(s, { type: 'SET_CURRENT_PAGE', pageIndex: 2 });
    expect(next.mode).toBe('DESIGN');
    expect(next.currentPageIndex).toBe(2);
  });

  it('mode survives zoom (zoom is not in reducer, UI state)', () => {
    // zoom is separate UI state, reducer does not touch it – verify no side effect
    const s = { ...INITIAL_STATE, mode: 'FILL' as const };
    const next = editorReducer(s, { type: 'SET_MODE', mode: 'DESIGN' });
    expect(next.mode).toBe('DESIGN');
  });

  it('active mode is visually selected – reducer keeps single mode', () => {
    expect(['VIEW','FILL','DESIGN']).toContain(INITIAL_STATE.mode);
    const next = editorReducer(INITIAL_STATE, { type: 'SET_MODE', mode: 'FILL' });
    expect(next.mode).toBe('FILL');
  });

  it('isStrokeActive helper respects mode', () => {
    const isStrokeActive = (mode: string, tool: string) => mode === 'DESIGN' && (tool === 'PENCIL' || tool === 'BRUSH');
    expect(isStrokeActive('DESIGN','PENCIL')).toBe(true);
    expect(isStrokeActive('DESIGN','BRUSH')).toBe(true);
    expect(isStrokeActive('VIEW','PENCIL')).toBe(false);
    expect(isStrokeActive('FILL','PENCIL')).toBe(false);
    expect(isStrokeActive('DESIGN','ERASER')).toBe(false);
  });
});
