import { describe, it, expect } from 'vitest';
import { editorReducer } from './editorReducer';
import type { EditorState, PdfExerciseField } from './types';
import { makeTestField, makeInitialEditorState } from './testUtils';

function merge(
  state: EditorState,
  fields: PdfExerciseField[],
  replaceNonAcroForm?: boolean,
): EditorState {
  return editorReducer(
    state,
    replaceNonAcroForm === undefined
      ? { type: 'MERGE_DETECTED_FIELDS', fields }
      : { type: 'MERGE_DETECTED_FIELDS', fields, replaceNonAcroForm },
  );
}

describe('E5.1 — MERGE_DETECTED_FIELDS (undoable, non-destructive)', () => {
  it('appends accepted fields while preserving manual and AcroForm fields', () => {
    const manual = makeTestField({ id: 'manual-1' });
    const acro = makeTestField({ id: 'acro-1', importedFromAcroForm: true, rect: { x: 300, y: 400, width: 100, height: 20 } });
    const detected = makeTestField({
      id: 'det-1',
      rect: { x: 10, y: 10, width: 120, height: 18 },
      detectionSource: 'VECTOR',
      detectionCandidateType: 'LONG_LINE',
    });
    let state = makeInitialEditorState({ fields: [manual, acro] });
    state = merge(state, [detected]);

    expect(state.fields.map((f) => f.id)).toEqual(['manual-1', 'acro-1', 'det-1']);
    expect(state.fields.find((f) => f.id === 'acro-1')?.importedFromAcroForm).toBe(true);
    expect(state.selectedFieldId).toBeNull();
  });

  it('does not create duplicates (same id or high IoU on same page)', () => {
    const existing = makeTestField({ id: 'existing', rect: { x: 50, y: 50, width: 100, height: 20 } });
    const dupSameRect = makeTestField({ id: 'dup-geo', rect: { x: 52, y: 50, width: 100, height: 20 } });
    const dupSameId = makeTestField({ id: 'existing', rect: { x: 200, y: 200, width: 100, height: 20 } });
    const fresh = makeTestField({ id: 'fresh', rect: { x: 300, y: 300, width: 100, height: 20 } });
    let state = makeInitialEditorState({ fields: [existing] });
    state = merge(state, [dupSameRect, dupSameId, fresh]);
    expect(state.fields.map((f) => f.id)).toEqual(['existing', 'fresh']);
  });

  it('undo/redo reverts and reapplies an accepted batch in one step', () => {
    const manual = makeTestField({ id: 'manual-1' });
    const batch = [
      makeTestField({ id: 'det-a', rect: { x: 10, y: 10, width: 100, height: 20 } }),
      makeTestField({ id: 'det-b', rect: { x: 10, y: 50, width: 100, height: 20 } }),
    ];
    let state = makeInitialEditorState({ fields: [manual] });
    state = merge(state, batch);
    expect(state.fields.map((f) => f.id)).toEqual(['manual-1', 'det-a', 'det-b']);
    expect(state.undoStack).toHaveLength(1);
    expect(state.redoStack).toHaveLength(0);

    state = editorReducer(state, { type: 'UNDO' });
    expect(state.fields.map((f) => f.id)).toEqual(['manual-1']);
    expect(state.redoStack).toHaveLength(1);

    state = editorReducer(state, { type: 'REDO' });
    expect(state.fields.map((f) => f.id)).toEqual(['manual-1', 'det-a', 'det-b']);
    expect(state.undoStack).toHaveLength(1);
  });

  it('replaceNonAcroForm keeps AcroForm fields, replaces manual ones and stays undoable', () => {
    const manual = makeTestField({ id: 'manual-1' });
    const acro = makeTestField({ id: 'acro-1', importedFromAcroForm: true, rect: { x: 400, y: 400, width: 80, height: 20 } });
    const detected = makeTestField({ id: 'det-1', rect: { x: 10, y: 10, width: 120, height: 18 } });
    let state = makeInitialEditorState({ fields: [manual, acro] });
    state = merge(state, [detected], true);

    expect(state.fields.map((f) => f.id)).toEqual(['acro-1', 'det-1']);
    expect(state.fields.find((f) => f.id === 'acro-1')?.importedFromAcroForm).toBe(true);
    expect(state.undoStack).toHaveLength(1);

    state = editorReducer(state, { type: 'UNDO' });
    expect(state.fields.map((f) => f.id)).toEqual(['manual-1', 'acro-1']);
  });

  it('works outside DESIGN mode (VIEW/FILL detection can accept suggestions)', () => {
    const state = makeInitialEditorState({ mode: 'VIEW' });
    const next = merge(state, [makeTestField({ id: 'det-view' })]);
    expect(next.fields.map((f) => f.id)).toEqual(['det-view']);
  });

  it('no-op when all incoming fields are duplicates (no extra undo entry)', () => {
    const existing = makeTestField({ id: 'existing', rect: { x: 10, y: 10, width: 100, height: 20 } });
    let state = makeInitialEditorState({ fields: [existing] });
    const beforeUndo = state.undoStack.length;
    state = merge(state, [makeTestField({ id: 'dup', rect: { x: 10, y: 10, width: 100, height: 20 } })]);
    expect(state.undoStack).toHaveLength(beforeUndo);
    expect(state.fields).toHaveLength(1);
  });
});
