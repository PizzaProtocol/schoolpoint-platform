import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTaskEditorStore } from '../model/editorStore';
import { createTextNode } from '../model/types';
import type { ParagraphNode } from '../../lesson-editor/model/types';

function p(text: string): ParagraphNode {
  return { type: 'paragraph', children: text.length > 0 ? [{ type: 'text', text }] : [] };
}

describe('editorStore — dirty state for navigation guard', () => {
  beforeEach(() => {
    useTaskEditorStore.getState().resetDocument('Test Activity');
  });

  it('starts clean after resetDocument', () => {
    const state = useTaskEditorStore.getState();
    expect(state.isDirty).toBe(false);
    expect(state.saveState).toBe('idle');
  });

  it('starts clean after setDocument', () => {
    const doc = useTaskEditorStore.getState().document;
    useTaskEditorStore.getState().setDocument({ ...doc, title: 'Loaded' });
    const state = useTaskEditorStore.getState();
    expect(state.isDirty).toBe(false);
    expect(state.revision).toBe(0);
  });

  it('becomes dirty on mutation', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]);
    useTaskEditorStore.getState().insertNode(node);
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
    expect(useTaskEditorStore.getState().revision).toBe(1);
  });

  it('markClean resets isDirty and saveState without resetting revision', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]);
    useTaskEditorStore.getState().insertNode(node);
    expect(useTaskEditorStore.getState().isDirty).toBe(true);

    useTaskEditorStore.getState().markClean();
    const state = useTaskEditorStore.getState();
    expect(state.isDirty).toBe(false);
    expect(state.saveState).toBe('idle');
    expect(state.lastError).toBeNull();
    // revision is preserved — it only tracks mutation count
    expect(state.revision).toBe(1);
  });

  it('markClean is idempotent', () => {
    useTaskEditorStore.getState().markClean();
    const state = useTaskEditorStore.getState();
    expect(state.isDirty).toBe(false);
    expect(state.saveState).toBe('idle');
  });

  it('setTitle sets dirty', () => {
    useTaskEditorStore.getState().setTitle('New Title');
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
    expect(useTaskEditorStore.getState().revision).toBe(1);
  });

  it('setQuestionText sets dirty', () => {
    useTaskEditorStore.getState().setQuestionText('What?');
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
  });

  it('setExplanation sets dirty', () => {
    useTaskEditorStore.getState().setExplanation('Because');
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
  });

  it('selection actions do NOT set dirty', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 });
    useTaskEditorStore.getState().insertNode(node);
    // Reset to clean after insert
    useTaskEditorStore.getState().markClean();
    expect(useTaskEditorStore.getState().isDirty).toBe(false);

    useTaskEditorStore.getState().selectNode('text_1');
    expect(useTaskEditorStore.getState().isDirty).toBe(false);

    useTaskEditorStore.getState().clearSelection();
    expect(useTaskEditorStore.getState().isDirty).toBe(false);

    useTaskEditorStore.getState().focusNode('text_1');
    expect(useTaskEditorStore.getState().isDirty).toBe(false);
  });

  it('deleteNode sets dirty', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 });
    useTaskEditorStore.getState().insertNode(node);
    useTaskEditorStore.getState().markClean();
    useTaskEditorStore.getState().deleteNode('text_1');
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
  });

  it('replaceNode sets dirty', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 });
    useTaskEditorStore.getState().insertNode(node);
    useTaskEditorStore.getState().markClean();
    const replacement = createTextNode('text_2', { x: 0, y: 0 }, [p('Replaced')]);
    useTaskEditorStore.getState().replaceNode('text_1', replacement);
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
  });

  it('updateNodePositions sets dirty (positions are persistent)', () => {
    const node = createTextNode('text_1', { x: 0, y: 0 });
    useTaskEditorStore.getState().insertNode(node);
    useTaskEditorStore.getState().markClean();
    useTaskEditorStore.getState().updateNodePositions([{ id: 'text_1', position: { x: 100, y: 200 } }]);
    expect(useTaskEditorStore.getState().isDirty).toBe(true);
  });
});
