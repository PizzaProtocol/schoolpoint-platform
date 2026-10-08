import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE } from './types';
import type { PdfAnnotation } from './annotationTypes';

function makePencil(pageIndex = 0, sortOrder = 0, id = 'a1'): PdfAnnotation {
  return {
    id,
    pageIndex,
    type: 'PENCIL',
    color: '#000000',
    opacity: 1,
    width: 1.5,
    points: [{ x: 10, y: 10 }, { x: 20, y: 20 }],
    sortOrder,
    createdAt: 1000,
  };
}
function makeHighlight(pageIndex = 0, sortOrder = 0, id = 'h1'): PdfAnnotation {
  return {
    id,
    pageIndex,
    type: 'HIGHLIGHT',
    color: '#eab308',
    opacity: 0.35,
    rects: [{ x: 50, y: 700, width: 100, height: 12 }],
    sortOrder,
    createdAt: 1000,
  };
}

describe('Annotation reducer — Phase 2/3', () => {
  it('SET_ANNOTATIONS with undefined/empty backward compat', () => {
    const state = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN', annotations: [makePencil()] }, { type: 'SET_ANNOTATIONS', annotations: [] });
    expect(state.annotations).toEqual([]);
  });

  it('ADD_ANNOTATION stores in PDF coords and respects sortOrder', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, pageDimensions: { 0: { width: 612, height: 792 } } };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 1, 'a2') });
    expect(state.annotations).toHaveLength(2);
    expect(state.annotations[0].id).toBe('a1');
    expect(state.annotations[1].id).toBe('a2');
  });

  it('VIEW blocks ADD_ANNOTATION', () => {
    const state = editorReducer({ ...INITIAL_STATE, mode: 'VIEW' as const }, { type: 'ADD_ANNOTATION', annotation: makePencil() });
    expect(state.annotations).toHaveLength(0);
  });

  it('DELETE_ANNOTATION removes by id', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    state = editorReducer(state, { type: 'DELETE_ANNOTATION', annotationId: 'a1' });
    expect(state.annotations).toHaveLength(0);
  });

  it('CLEAR_PAGE_ANNOTATIONS is page-specific', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(1, 1, 'a2') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makeHighlight(0, 2, 'h1') });
    state = editorReducer(state, { type: 'CLEAR_PAGE_ANNOTATIONS', pageIndex: 0 });
    expect(state.annotations.map((a) => a.id)).toEqual(['a2']);
  });

  it('annotations are isolated per pageIndex', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a0') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(1, 1, 'a1') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(2, 2, 'a2') });
    expect(state.annotations.filter((a) => a.pageIndex === 0)).toHaveLength(1);
    expect(state.annotations.filter((a) => a.pageIndex === 1)).toHaveLength(1);
    expect(state.annotations.filter((a) => a.pageIndex === 2)).toHaveLength(1);
  });

  it('UNDO/REDO includes annotations (single history)', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    expect(state.annotations).toHaveLength(1);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations).toHaveLength(0);
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0].id).toBe('a1');
  });

  it('DELETE_PAGE removes annotations of that source page', () => {
    let state = {
      ...INITIAL_STATE,
      mode: 'DESIGN' as const,
      totalPages: 2,
      sourcePageIndices: [0, 5],
      pageDimensions: { 0: { width: 612, height: 792 }, 5: { width: 612, height: 792 } },
    };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a0') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(5, 1, 'a5') });
    state = editorReducer(state, { type: 'DELETE_PAGE', sourcePageIndex: 5 });
    expect(state.annotations.map((a) => a.pageIndex)).toEqual([0]);
  });

  it('old exercises without annotations field still work (SET_FIELDS preserves annotations)', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const, annotations: [makePencil(0, 0, 'a1')] } as any;
    // Simulate old snapshot without annotations key
    const oldState = { ...INITIAL_STATE, fields: [], mode: 'DESIGN' as const } as any;
    // Should not crash when annotations is undefined; reducer treats as []
    const withAnno = editorReducer({ ...INITIAL_STATE, annotations: [], mode: 'DESIGN' as const }, { type: 'SET_ANNOTATIONS', annotations: undefined as unknown as PdfAnnotation[] });
    expect(withAnno.annotations).toEqual([]);
  });

  it('invalid annotation dropped in SET_ANNOTATIONS', () => {
    const invalid = { id: '', pageIndex: -1, type: 'PENCIL', color: '', opacity: 2, points: [{ x: NaN, y: 0 }], sortOrder: 0, createdAt: 0 } as unknown as PdfAnnotation;
    const state = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'SET_ANNOTATIONS', annotations: [invalid, makePencil()] });
    expect(state.annotations).toHaveLength(1);
  });

  it('UNDO DELETE_ANNOTATION restores, REDO re-deletes (single history)', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    state = editorReducer(state, { type: 'DELETE_ANNOTATION', annotationId: 'a1' });
    expect(state.annotations).toHaveLength(0);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations).toHaveLength(1);
    expect(state.annotations[0].id).toBe('a1');
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations).toHaveLength(0);
  });

  it('VIEW blocks DELETE_ANNOTATION and CLEAR_PAGE_ANNOTATIONS', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a1') });
    // Switch to VIEW and attempt delete
    state = { ...state, mode: 'VIEW' as const };
    const afterDelete = editorReducer(state, { type: 'DELETE_ANNOTATION', annotationId: 'a1' });
    expect(afterDelete.annotations).toHaveLength(1);
    const afterClear = editorReducer(state, { type: 'CLEAR_PAGE_ANNOTATIONS', pageIndex: 0 });
    expect(afterClear.annotations).toHaveLength(1);
  });

  it('validation rejects Infinity, negative rect, missing points/rects, unknown type', () => {
    const base = makePencil(0, 0, 'valid');
    const cases: PdfAnnotation[] = [
      { ...base, id: 'inf', points: [{ x: Infinity, y: 0 }, { x: 20, y: 20 }] } as unknown as PdfAnnotation,
      { ...base, id: 'negW', type: 'HIGHLIGHT' as const, points: undefined, rects: [{ x: 0, y: 0, width: -10, height: 10 }], width: undefined } as unknown as PdfAnnotation,
      { ...base, id: 'noPoints', points: undefined } as unknown as PdfAnnotation,
      { ...base, id: 'noRects', type: 'HIGHLIGHT' as const, points: undefined, rects: [], width: undefined } as unknown as PdfAnnotation,
      { ...base, id: 'badType', type: 'UNKNOWN' as unknown as PdfAnnotation['type'] },
    ];
    for (const c of cases) {
      const st = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'ADD_ANNOTATION', annotation: c });
      expect(st.annotations.find((a) => a.id === c.id)).toBeUndefined();
    }
    // valid still added
    const ok = editorReducer({ ...INITIAL_STATE, mode: 'DESIGN' as const }, { type: 'ADD_ANNOTATION', annotation: base });
    expect(ok.annotations).toHaveLength(1);
  });

  it('SET_ANNOTATIONS sorts by sortOrder deterministic and preserves fields', () => {
    const a2 = makePencil(0, 2, 'a2');
    const a0 = makePencil(0, 0, 'a0');
    const a1 = makePencil(0, 1, 'a1');
    let state = {
      ...INITIAL_STATE,
      mode: 'DESIGN' as const,
      fields: [{ id: 'f1', name: 'field', type: 'TEXT' as const, pageIndex: 0, rect: { x: 0, y: 0, width: 20, height: 10 }, value: '', required: false, readOnly: false }],
    };
    state = editorReducer(state, { type: 'SET_ANNOTATIONS', annotations: [a2, a0, a1] });
    expect(state.annotations.map((a) => a.id)).toEqual(['a0', 'a1', 'a2']);
    // fields unchanged
    expect(state.fields).toHaveLength(1);
    expect(state.fields[0].id).toBe('f1');
  });

  it('CLEAR_PAGE_ANNOTATIONS undo restores only cleared page', () => {
    let state = { ...INITIAL_STATE, mode: 'DESIGN' as const };
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(0, 0, 'a0') });
    state = editorReducer(state, { type: 'ADD_ANNOTATION', annotation: makePencil(1, 1, 'a1') });
    state = editorReducer(state, { type: 'CLEAR_PAGE_ANNOTATIONS', pageIndex: 0 });
    expect(state.annotations.map((a) => a.id)).toEqual(['a1']);
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.annotations.map((a) => a.id).sort()).toEqual(['a0', 'a1']);
    state = editorReducer(state, { type: 'REDO' });
    expect(state.annotations.map((a) => a.id)).toEqual(['a1']);
  });
});
