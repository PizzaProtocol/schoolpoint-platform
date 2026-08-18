import { beforeEach, describe, expect, it } from 'vitest';
import { DRAWING_HISTORY_LIMIT, useEditorStore } from './editorStore';
import { createTextBlock } from './adapters';
import type { DrawingStroke } from './drawing';

/**
 * Drawing (Pencil tool) store contract:
 *  - one committed stroke = one history entry (never per pointermove);
 *  - commits never bump the document `revision` (backend payload unchanged);
 *  - selection accepts drawing ids; focus does not (nothing to edit);
 *  - deleteSelected removes drawings together with blocks;
 *  - undo/redo are single-step snapshot restores.
 */

function stroke(points?: Array<{ x: number; y: number }>): DrawingStroke {
  return {
    id: 'unused-on-commit',
    points: points ?? [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
    color: '#5c6bc0',
    width: 3,
  };
}

function commitStroke(): string {
  const id = useEditorStore.getState().commitDrawingStroke(stroke());
  if (id == null) throw new Error('commitDrawingStroke returned null');
  return id;
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('editorStore — drawing commit', () => {
  it('appends one DrawingBlock per committed stroke and selects it', () => {
    const id = commitStroke();
    const state = useEditorStore.getState();
    expect(state.drawings).toHaveLength(1);
    expect(state.drawings[0].id).toBe(id);
    expect(state.drawings[0].strokes).toHaveLength(1);
    expect(state.drawings[0].strokes[0].points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(state.selectedBlockId).toBe(id);
    expect(state.selectedBlockIds).toEqual([id]);
  });

  it('does NOT bump the document revision (backend payload unchanged)', () => {
    expect(useEditorStore.getState().revision).toBe(0);
    commitStroke();
    expect(useEditorStore.getState().revision).toBe(0);
    expect(useEditorStore.getState().isDirty).toBe(false);
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
  });

  it('rejects commits in read-only mode', () => {
    useEditorStore.getState().setReadOnly(true);
    expect(useEditorStore.getState().commitDrawingStroke(stroke())).toBeNull();
    expect(useEditorStore.getState().drawings).toHaveLength(0);
  });

  it('each stroke becomes its own selectable drawing', () => {
    const a = commitStroke();
    const b = commitStroke();
    const state = useEditorStore.getState();
    expect(state.drawings.map((d) => d.id)).toEqual([a, b]);
    expect(state.selectedBlockId).toBe(b);
  });
});

describe('editorStore — selection integration', () => {
  it('selectManyBlocks accepts drawing ids (React Flow mirror)', () => {
    const id = commitStroke();
    useEditorStore.getState().selectManyBlocks([id]);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([id]);
  });

  it('selectBlock and toggleSelectBlock accept drawing ids', () => {
    const id = commitStroke();
    useEditorStore.getState().selectBlock(id);
    expect(useEditorStore.getState().selectedBlockId).toBe(id);
    useEditorStore.getState().toggleSelectBlock(id);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
  });

  it('selectAllBlocks includes drawings', () => {
    const textId = useEditorStore.getState().insertBlock('TEXT');
    const drawingId = commitStroke();
    useEditorStore.getState().selectAllBlocks();
    const selected = useEditorStore.getState().selectedBlockIds;
    expect(selected).toContain(textId);
    expect(selected).toContain(drawingId);
  });

  it('focusBlock refuses drawing ids (no text editor to open)', () => {
    const id = commitStroke();
    useEditorStore.getState().focusBlock(id);
    expect(useEditorStore.getState().focusedBlockId).toBeNull();
  });

  it('drops drawing ids from the selection when they no longer exist', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing(id);
    expect(useEditorStore.getState().selectedBlockIds).toEqual([]);
  });
});

describe('editorStore — drawing deletion', () => {
  it('deleteDrawing removes the drawing and records history', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing(id);
    const state = useEditorStore.getState();
    expect(state.drawings).toHaveLength(0);
    // history: commit pushed the pre-commit snapshot, delete pushed the
    // pre-delete snapshot — a single undo restores the drawing
    useEditorStore.getState().undoDrawing();
    expect(useEditorStore.getState().drawings.map((d) => d.id)).toEqual([id]);
  });

  it('deleteDrawing is a no-op for unknown ids', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing('missing');
    expect(useEditorStore.getState().drawings).toHaveLength(1);
    expect(useEditorStore.getState().drawings[0].id).toBe(id);
  });

  it('deleteSelected removes drawings together with document blocks (one history entry)', () => {
    const textId = useEditorStore.getState().insertBlock('TEXT');
    const drawingId = commitStroke();
    const revisionBeforeDelete = useEditorStore.getState().revision;
    useEditorStore.getState().selectManyBlocks([textId, drawingId]);
    useEditorStore.getState().deleteSelected();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.drawings).toHaveLength(0);
    expect(state.revision).toBe(revisionBeforeDelete + 1); // one document bump for the block
    // a single drawing-undo restores the drawing; the document block
    // deletion has no undo (no document history exists in the store)
    useEditorStore.getState().undoDrawing();
    const restored = useEditorStore.getState();
    expect(restored.document.blocks).toHaveLength(0);
    expect(restored.drawings.map((d) => d.id)).toEqual([drawingId]);
  });

  it('drawings-only deleteSelected does not bump the document revision', () => {
    const drawingId = commitStroke();
    useEditorStore.getState().selectManyBlocks([drawingId]);
    useEditorStore.getState().deleteSelected();
    const state = useEditorStore.getState();
    expect(state.drawings).toHaveLength(0);
    expect(state.document.blocks).toHaveLength(0);
    expect(state.revision).toBe(0);
  });
});

describe('editorStore — drawing undo/redo', () => {
  it('undo removes the last committed stroke; redo restores it', () => {
    const a = commitStroke();
    const b = commitStroke();
    useEditorStore.getState().undoDrawing();
    let state = useEditorStore.getState();
    expect(state.drawings.map((d) => d.id)).toEqual([a]);
    useEditorStore.getState().redoDrawing();
    state = useEditorStore.getState();
    expect(state.drawings.map((d) => d.id)).toEqual([a, b]);
  });

  it('undo of a deletion restores the drawing', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing(id);
    expect(useEditorStore.getState().drawings).toHaveLength(0);
    useEditorStore.getState().undoDrawing();
    expect(useEditorStore.getState().drawings.map((d) => d.id)).toEqual([id]);
  });

  it('undo/redo are no-ops at the stack edges', () => {
    useEditorStore.getState().undoDrawing();
    useEditorStore.getState().redoDrawing();
    expect(useEditorStore.getState().drawings).toHaveLength(0);
  });

  it('a new commit clears the redo stack', () => {
    commitStroke();
    useEditorStore.getState().undoDrawing();
    expect(useEditorStore.getState().drawingFuture).toHaveLength(1);
    commitStroke();
    const state = useEditorStore.getState();
    expect(state.drawingFuture).toHaveLength(0);
    expect(state.drawings).toHaveLength(1);
  });

  it('undo prunes the selection when the selected drawing is gone', () => {
    const a = commitStroke();
    commitStroke();
    // selectedBlockId was the undone drawing → selection must not dangle
    useEditorStore.getState().undoDrawing();
    const state = useEditorStore.getState();
    expect(state.selectedBlockIds).toEqual([]);
    expect(state.selectedBlockId).toBeNull();
    expect(a).not.toBeNull();
  });

  it('history is capped at DRAWING_HISTORY_LIMIT entries', () => {
    for (let i = 0; i < DRAWING_HISTORY_LIMIT + 20; i += 1) commitStroke();
    const state = useEditorStore.getState();
    expect(state.drawings).toHaveLength(DRAWING_HISTORY_LIMIT + 20);
    expect(state.drawingPast.length).toBe(DRAWING_HISTORY_LIMIT);
  });
});

describe('editorStore — initDrawings (per-lesson hydration)', () => {
  it('replaces the list and clears the history', () => {
    const id = commitStroke();
    useEditorStore.getState().undoDrawing();
    useEditorStore.getState().initDrawings([
      { id: 'loaded-1', strokes: [{ id: 's1', points: [{ x: 1, y: 1 }], color: '#000000', width: 1 }] },
    ]);
    const state = useEditorStore.getState();
    expect(state.drawings.map((d) => d.id)).toEqual(['loaded-1']);
    expect(state.drawingPast).toHaveLength(0);
    expect(state.drawingFuture).toHaveLength(0);
    expect(state.selectedBlockId).toBeNull();
    expect(id).not.toBeNull();
  });

  it('re-hydration keeps valid selections of still-present drawings', () => {
    const drawing = { id: 'keep', strokes: [{ id: 's1', points: [{ x: 1, y: 1 }], color: '#000000', width: 1 }] };
    useEditorStore.getState().initDrawings([drawing]);
    useEditorStore.getState().selectManyBlocks([drawing.id]);
    useEditorStore.getState().initDrawings([drawing]);
    expect(useEditorStore.getState().selectedBlockId).toBe('keep');
  });
});

describe('editorStore — reset', () => {
  it('clears drawings and their history', () => {
    commitStroke();
    useEditorStore.getState().undoDrawing();
    useEditorStore.getState().reset();
    const state = useEditorStore.getState();
    expect(state.drawings).toHaveLength(0);
    expect(state.drawingPast).toHaveLength(0);
    expect(state.drawingFuture).toHaveLength(0);
  });
});

describe('editorStore — setDocument keeps drawings (editor-local)', () => {
  it('survives a server document load', () => {
    const id = commitStroke();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [createTextBlock()] });
    const state = useEditorStore.getState();
    expect(state.drawings.map((d) => d.id)).toEqual([id]);
    expect(state.selectedBlockId).toBe(id);
  });
});