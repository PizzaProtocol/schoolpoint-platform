import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import { INITIAL_STATE, type EditorAction, type EditorState, type PdfExerciseField } from './types';
import type { PdfAnnotation } from './annotationTypes';

function field(id: string, overrides: Partial<PdfExerciseField> = {}): PdfExerciseField {
  return {
    id,
    name: `field_${id}`,
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 10, y: 10, width: 100, height: 20 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    ...overrides,
  };
}

function annotation(id: string): PdfAnnotation {
  return {
    id,
    pageIndex: 0,
    type: 'PENCIL',
    color: '#000000',
    opacity: 1,
    width: 1.5,
    points: [{ x: 1, y: 1 }, { x: 10, y: 10 }],
    sortOrder: 0,
    createdAt: 1,
  };
}

function apply(state: EditorState, action: EditorAction): EditorState {
  return editorReducer(state, action);
}

describe('RECONCILE_IDS — fields and annotations across active state and history', () => {
  it('maps field ids in fields, selection and undo/redo snapshots without changing values', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN' };

    // Create history snapshots that still contain the local id.
    state = apply(state, { type: 'ADD_FIELD', field: field('local-1', { value: 'Иван' }) });
    state = apply(state, { type: 'SELECT_FIELD', fieldId: 'local-1' });
    state = apply(state, { type: 'RENAME_FIELD', fieldId: 'local-1', name: 'renamed' });
    state = apply(state, { type: 'SET_MODE', mode: 'FILL' });
    state = apply(state, { type: 'UPDATE_FIELD_VALUE', fieldId: 'local-1', value: 'Пётр' });
    // Undo step to have both undo and redo snapshots.
    state = apply(state, { type: 'UNDO' });
    expect(state.fields[0].value).toBe('Иван');
    expect(state.undoStack.length + state.redoStack.length).toBeGreaterThan(0);
    state = apply(state, { type: 'SELECT_FIELD', fieldId: 'local-1' });

    state = apply(state, {
      type: 'RECONCILE_IDS',
      fieldIdMap: { 'local-1': 'server-1' },
    });

    expect(state.fields[0].id).toBe('server-1');
    expect(state.fields[0].value).toBe('Иван');
    expect(state.selectedFieldId).toBe('server-1');
    expect(state.undoStack.every((s) => s.fields.every((f) => f.id === 'server-1'))).toBe(true);
    expect(state.redoStack.every((s) => s.fields.every((f) => f.id === 'server-1'))).toBe(true);

    // Redo snapshot was also remapped and restores the later value with server id.
    expect(state.redoStack[state.redoStack.length - 1].fields[0].value).toBe('Пётр');
    const redone = apply(state, { type: 'REDO' });
    expect(redone.fields[0].id).toBe('server-1');
    expect(redone.fields[0].value).toBe('Пётр');
    const undone = apply(redone, { type: 'UNDO' });
    expect(undone.fields[0].id).toBe('server-1');
  });

  it('maps annotation ids in active annotations and undo/redo snapshots', () => {
    let state: EditorState = {
      ...INITIAL_STATE,
      mode: 'DESIGN',
      annotations: [annotation('local-a1')],
    };
    state = apply(state, { type: 'ADD_ANNOTATION', annotation: annotation('local-a2') });
    state = apply(state, { type: 'UNDO' }); // annotation a1 remains, a2 in redo

    state = apply(state, {
      type: 'RECONCILE_IDS',
      annotationIdMap: { 'local-a1': 'server-a1', 'local-a2': 'server-a2' },
    });

    expect(state.annotations[0].id).toBe('server-a1');
    expect(state.undoStack.every((s) =>
      s.annotations.every((a) => a.id === 'server-a1' || a.id === 'server-a2'))).toBe(true);
    expect(state.redoStack.every((s) =>
      s.annotations.every((a) => a.id === 'server-a1' || a.id === 'server-a2'))).toBe(true);
  });

  it('does not mutate state when both maps are empty', () => {
    const state: EditorState = { ...INITIAL_STATE, fields: [field('f1')] };
    const next = apply(state, { type: 'RECONCILE_IDS' });
    expect(next).toBe(state);
  });
});
