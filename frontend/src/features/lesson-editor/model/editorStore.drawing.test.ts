import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './editorStore';
import { createTextBlock } from './adapters';
import type { DrawingStroke } from './drawing';
import type { DrawingBlock } from './types';

/**
 * Drawing (Pencil tool) store contract — drawings are DRAWING document
 * blocks (one block per lesson, V1), covered by the document-level
 * undo/redo history (shared HistoryManager), NOT by an editor-local
 * overlay:
 *  - one committed stroke = one history entry (never per pointermove);
 *  - commits bump the document `revision` (ink is document content);
 *  - selection accepts drawing ids (they are regular blocks);
 *  - deleteSelected removes drawings together with blocks (one entry);
 *  - undo/redo restore whole-document snapshots; history stores the
 *    document only, so selection is pruned, never restored.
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

function drawingBlock(): DrawingBlock | undefined {
  return useEditorStore.getState().document.blocks.find(
    (block): block is DrawingBlock => block.type === 'DRAWING',
  );
}

function requireDrawingBlock(): DrawingBlock {
  const drawing = drawingBlock();
  if (drawing == null) throw new Error('expected a DRAWING block in document.blocks');
  return drawing;
}

function insertTextBlock(): string {
  const id = useEditorStore.getState().insertBlock('TEXT');
  if (id == null) throw new Error('insertBlock returned null');
  return id;
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('editorStore — drawing commit', () => {
  it('creates one DRAWING document block on the first stroke and selects it', () => {
    const id = commitStroke();
    const state = useEditorStore.getState();
    const drawing = requireDrawingBlock();
    expect(drawing.id).toBe(id);
    expect(drawing.data.strokes).toHaveLength(1);
    expect(drawing.data.strokes[0].points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ]);
    expect(state.selectedBlockId).toBe(id);
    expect(state.selectedBlockIds).toEqual([id]);
    // Ink is document content: revision drives autosave, history records it.
    expect(state.revision).toBe(1);
    expect(state.isDirty).toBe(true);
    expect(state.history.past).toHaveLength(1);
  });

  it('appends subsequent strokes to the SAME block (one block per drawing, V1)', () => {
    const a = commitStroke();
    const b = commitStroke();
    const state = useEditorStore.getState();
    expect(b).toBe(a);
    expect(state.document.blocks).toHaveLength(1);
    expect(requireDrawingBlock().data.strokes).toHaveLength(2);
    expect(state.selectedBlockId).toBe(a);
    expect(state.revision).toBe(2);
    expect(state.history.past).toHaveLength(2);
  });

  it('rejects commits in read-only mode', () => {
    useEditorStore.getState().setReadOnly(true);
    expect(useEditorStore.getState().commitDrawingStroke(stroke())).toBeNull();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.revision).toBe(0);
    expect(state.history.past).toHaveLength(0);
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
    const textId = insertTextBlock();
    const drawingId = commitStroke();
    useEditorStore.getState().selectAllBlocks();
    const selected = useEditorStore.getState().selectedBlockIds;
    expect(selected).toContain(textId);
    expect(selected).toContain(drawingId);
  });

  it('focusBlock accepts drawing ids (drawings are regular blocks)', () => {
    const id = commitStroke();
    useEditorStore.getState().focusBlock(id);
    expect(useEditorStore.getState().focusedBlockId).toBe(id);
  });

  it('drops drawing ids from the selection when they no longer exist', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing(id);
    const state = useEditorStore.getState();
    expect(state.selectedBlockIds).toEqual([]);
    expect(state.selectedBlockId).toBeNull();
  });
});

describe('editorStore — drawing deletion', () => {
  it('deleteDrawing removes the block and records one history entry', () => {
    const id = commitStroke();
    expect(id).not.toBeNull();
    useEditorStore.getState().deleteDrawing(id);
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(drawingBlock()).toBeUndefined();
    expect(state.revision).toBe(2);
    expect(state.history.past).toHaveLength(2);
    // A single document-level undo restores the drawing.
    useEditorStore.getState().undo();
    expect(requireDrawingBlock().id).toBe(id);
  });

  it('deleteDrawing is a no-op for unknown ids', () => {
    const id = commitStroke();
    const before = useEditorStore.getState();
    useEditorStore.getState().deleteDrawing('missing');
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(requireDrawingBlock().id).toBe(id);
    expect(state.revision).toBe(before.revision);
    expect(state.history.past).toHaveLength(before.history.past.length);
  });

  it('deleteSelected removes drawings together with document blocks (one revision bump)', () => {
    const textId = insertTextBlock();
    const drawingId = commitStroke();
    const revisionBeforeDelete = useEditorStore.getState().revision;
    useEditorStore.getState().selectManyBlocks([textId, drawingId]);
    useEditorStore.getState().deleteSelected();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.revision).toBe(revisionBeforeDelete + 1);
    // Undo restores the document (both blocks); selection is not stored
    // in history, so it stays pruned.
    useEditorStore.getState().undo();
    const restored = useEditorStore.getState();
    expect(restored.document.blocks).toHaveLength(2);
    expect(restored.selectedBlockIds).toEqual([]);
  });

  it('drawings-only deleteSelected bumps the revision (document mutation)', () => {
    commitStroke();
    const revisionBeforeDelete = useEditorStore.getState().revision;
    useEditorStore.getState().deleteSelected();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.revision).toBe(revisionBeforeDelete + 1);
  });
});

describe('editorStore — drawing undo/redo (document-level)', () => {
  it('undo removes the last committed stroke; redo restores it', () => {
    commitStroke();
    commitStroke();
    useEditorStore.getState().undo();
    expect(requireDrawingBlock().data.strokes).toHaveLength(1);
    useEditorStore.getState().redo();
    expect(requireDrawingBlock().data.strokes).toHaveLength(2);
  });

  it('undo of a deletion restores the drawing', () => {
    const id = commitStroke();
    useEditorStore.getState().deleteDrawing(id);
    expect(useEditorStore.getState().document.blocks).toHaveLength(0);
    useEditorStore.getState().undo();
    expect(requireDrawingBlock().id).toBe(id);
  });

  it('undo/redo are no-ops at the stack edges', () => {
    useEditorStore.getState().undo();
    useEditorStore.getState().redo();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.revision).toBe(0);
    expect(state.history.past).toHaveLength(0);
  });

  it('a new commit clears the redo stack', () => {
    commitStroke();
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().history.future).toHaveLength(1);
    commitStroke();
    const state = useEditorStore.getState();
    expect(state.history.future).toHaveLength(0);
    expect(state.document.blocks).toHaveLength(1);
    expect(requireDrawingBlock().data.strokes).toHaveLength(1);
  });

  it('undo prunes the selection when the selected block is gone', () => {
    insertTextBlock();
    const drawingId = commitStroke();
    expect(useEditorStore.getState().selectedBlockId).toBe(drawingId);
    // Undo the drawing commit: the snapshot holds the TEXT block only.
    useEditorStore.getState().undo();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(1);
    expect(drawingBlock()).toBeUndefined();
    expect(state.selectedBlockIds).toEqual([]);
    expect(state.selectedBlockId).toBeNull();
  });
});

describe('editorStore — reset', () => {
  it('clears drawings and their history', () => {
    commitStroke();
    useEditorStore.getState().undo();
    useEditorStore.getState().reset();
    const state = useEditorStore.getState();
    expect(state.document.blocks).toHaveLength(0);
    expect(state.history.past).toHaveLength(0);
    expect(state.history.future).toHaveLength(0);
    expect(state.revision).toBe(0);
  });
});

describe('editorStore — explicit force setDocument replaces drawings (server snapshot wins)', () => {
  it('drops local drawings absent from the incoming document', () => {
    commitStroke();
    useEditorStore.getState().setDocument({ schemaVersion: 1, blocks: [createTextBlock()] }, { force: true });
    const state = useEditorStore.getState();
    expect(drawingBlock()).toBeUndefined();
    expect(state.document.blocks).toHaveLength(1);
  });
});
