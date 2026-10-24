import { describe, it, expect, beforeEach } from 'vitest';
import { useTaskEditorStore } from '../model/editorStore';
import { createTextNode, createMathNode } from '../model/types';
import type { BlockChildNode, ParagraphNode } from '../../lesson-editor/model/types';

function p(text: string): ParagraphNode {
  return { type: 'paragraph', children: text.length > 0 ? [{ type: 'text', text }] : [] };
}

describe('editorStore', () => {
  beforeEach(() => {
    useTaskEditorStore.getState().resetDocument('Test Activity');
  });

  // ── setDocument / resetDocument ─────────────────────────────────────

  describe('setDocument', () => {
    it('replaces document and resets all state', () => {
      const node = createTextNode('text_1', { x: 100, y: 120 }, [p('Hello')]);
      useTaskEditorStore.getState().insertNode(node);
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().focusNode('text_1');

      const doc = useTaskEditorStore.getState().document;
      useTaskEditorStore.getState().setDocument({
        ...doc,
        questionId: 'q1',
        title: 'Loaded',
      });

      const state = useTaskEditorStore.getState();
      expect(state.document.questionId).toBe('q1');
      expect(state.document.title).toBe('Loaded');
      expect(state.isDirty).toBe(false);
      expect(state.revision).toBe(0);
      expect(state.saveState).toBe('idle');
      expect(state.lastError).toBeNull();
      expect(state.selectedNodeId).toBeNull();
      expect(state.selectedNodeIds).toEqual([]);
      expect(state.focusedNodeId).toBeNull();
    });
  });

  describe('resetDocument', () => {
    it('resets to empty document with clean state', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().setTitle('Changed');
      useTaskEditorStore.getState().setSaveState('error');
      useTaskEditorStore.getState().setLastError('some error');

      useTaskEditorStore.getState().resetDocument('New Activity');

      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(0);
      expect(state.document.title).toBe('New Activity');
      expect(state.isDirty).toBe(false);
      expect(state.revision).toBe(0);
      expect(state.saveState).toBe('idle');
      expect(state.lastError).toBeNull();
      expect(state.selectedNodeId).toBeNull();
      expect(state.focusedNodeId).toBeNull();
    });
  });

  // ── insertNode ─────────────────────────────────────────────────────

  describe('insertNode', () => {
    it('inserts a TEXT node and marks dirty', () => {
      const node = createTextNode('text_1', { x: 100, y: 120 }, [p('Hello')]);
      useTaskEditorStore.getState().insertNode(node);
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(1);
      expect(state.document.nodes[0].type).toBe('TEXT');
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(1);
    });

    it('inserts a MATH node', () => {
      const node = createMathNode('math_1', { x: 100, y: 120 }, 'x+1');
      useTaskEditorStore.getState().insertNode(node);
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(1);
      expect(state.document.nodes[0].type).toBe('MATH');
    });

    it('increments revision on each insert', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      expect(useTaskEditorStore.getState().revision).toBe(2);
    });
  });

  // ── deleteNode ─────────────────────────────────────────────────────

  describe('deleteNode', () => {
    it('deletes a node by id', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().deleteNode('text_1');
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(0);
    });

    it('clears selection if deleted node was selected', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().deleteNode('text_1');
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
    });

    it('clears focus if deleted node was focused', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().focusNode('text_1');
      useTaskEditorStore.getState().deleteNode('text_1');
      expect(useTaskEditorStore.getState().focusedNodeId).toBeNull();
    });

    it('removes deleted node from multi-selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2']);
      useTaskEditorStore.getState().deleteNode('text_1');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_2']);
    });

    it('is no-op for non-existent node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const stateBefore = useTaskEditorStore.getState();
      useTaskEditorStore.getState().deleteNode('nonexistent');
      const stateAfter = useTaskEditorStore.getState();
      expect(stateAfter.document.nodes).toHaveLength(1);
      expect(stateAfter.revision).toBe(stateBefore.revision);
      expect(stateAfter.isDirty).toBe(stateBefore.isDirty);
    });

    it('increments revision only when node exists', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().deleteNode('text_1');
      expect(useTaskEditorStore.getState().revision).toBe(revBefore + 1);
    });
  });

  // ── replaceNode ────────────────────────────────────────────────────

  describe('replaceNode', () => {
    it('replaces TEXT with MATH at the same index', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 120 }, [p('X+1=10')]));
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('math_1', { x: 100, y: 120 }, 'x + 1 = 10'));
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(1);
      expect(state.document.nodes[0].type).toBe('MATH');
      expect(state.document.nodes[0].id).toBe('math_1');
    });

    it('updates selection to the replacement node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 120 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('math_1', { x: 100, y: 120 }, 'x + 1 = 10'));
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeId).toBe('math_1');
      expect(state.selectedNodeIds).toEqual(['math_1']);
    });

    it('moves focus to the replacement node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 120 }));
      useTaskEditorStore.getState().focusNode('text_1');
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('math_1', { x: 100, y: 122 }, 'x + 1 = 10'));
      expect(useTaskEditorStore.getState().focusedNodeId).toBe('math_1');
    });

    it('preserves ordering when replacing middle node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));
      useTaskEditorStore.getState().replaceNode('text_2', createMathNode('math_2', { x: 0, y: 100 }, '2+2'));
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes.map((n) => n.id)).toEqual(['text_1', 'math_2', 'text_3']);
    });

    it('is no-op for non-existent sourceId', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const stateBefore = useTaskEditorStore.getState();
      useTaskEditorStore.getState().replaceNode('nonexistent', createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      const stateAfter = useTaskEditorStore.getState();
      expect(stateAfter.document.nodes).toHaveLength(1);
      expect(stateAfter.document.nodes[0].id).toBe('text_1');
      expect(stateAfter.revision).toBe(stateBefore.revision);
    });

    it('increments revision when replacing', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('math_1', { x: 0, y: 0 }, ''));
      expect(useTaskEditorStore.getState().revision).toBe(revBefore + 1);
    });

    it('replaceNode with replacement.id matching sourceId (self-replace) works', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('text_1', { x: 0, y: 0 }, 'x'));
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(1);
      expect(state.document.nodes[0].type).toBe('MATH');
      expect(state.document.nodes[0].id).toBe('text_1');
      expect(state.selectedNodeId).toBe('text_1');
    });

    it('replaceNode with duplicate replacement.id is no-op', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      const stateBefore = useTaskEditorStore.getState();
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('text_2', { x: 0, y: 0 }, 'x'));
      const stateAfter = useTaskEditorStore.getState();
      expect(stateAfter.document.nodes).toHaveLength(2);
      expect(stateAfter.document.nodes[0].id).toBe('text_1');
      expect(stateAfter.document.nodes[0].type).toBe('TEXT');
      expect(stateAfter.document.nodes[1].id).toBe('text_2');
      expect(stateAfter.document.nodes[1].type).toBe('TEXT');
      expect(stateAfter.revision).toBe(stateBefore.revision);
      expect(stateAfter.isDirty).toBe(stateBefore.isDirty);
    });

    it('replaceNode does not create duplicate IDs when replacement.id matches another node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('text_2', { x: 0, y: 0 }, 'x'));
      const ids = useTaskEditorStore.getState().document.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('replaceNode with duplicate replacement.id does not change selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().focusNode('text_1');
      useTaskEditorStore.getState().replaceNode('text_1', createMathNode('text_2', { x: 0, y: 0 }, 'x'));
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_1');
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_1']);
      expect(useTaskEditorStore.getState().focusedNodeId).toBe('text_1');
    });
  });

  // ── duplicateNode ──────────────────────────────────────────────────

  describe('duplicateNode', () => {
    it('duplicates a TEXT node with new id', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 120 }, [p('Hello')]));
      useTaskEditorStore.getState().duplicateNode('text_1');
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(2);
      expect(state.document.nodes[0].id).toBe('text_1');
      expect(state.document.nodes[1].id).toBe('text_2');
      if (state.document.nodes[1].type === 'TEXT') {
        expect(state.document.nodes[1].data.children).toEqual([p('Hello')]);
      }
    });

    it('duplicates a MATH node with new id', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 120 }, 'x+1'));
      useTaskEditorStore.getState().duplicateNode('math_1');
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(2);
      expect(state.document.nodes[1].id).not.toBe('math_1');
      if (state.document.nodes[1].type === 'MATH') {
        expect(state.document.nodes[1].data.value).toBe('x+1');
      }
    });

    it('positions are offset from original', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 200 }));
      useTaskEditorStore.getState().duplicateNode('text_1');
      const dup = useTaskEditorStore.getState().document.nodes[1];
      expect(dup.position).toEqual({ x: 140, y: 240 });
    });

    it('duplicated node is selected', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().duplicateNode('text_1');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeId).toBe('text_2');
      expect(state.selectedNodeIds).toEqual(['text_2']);
    });

    it('is no-op for non-existent node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const stateBefore = useTaskEditorStore.getState();
      useTaskEditorStore.getState().duplicateNode('nonexistent');
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
      expect(useTaskEditorStore.getState().revision).toBe(stateBefore.revision);
    });

    it('TEXT children are deeply cloned (independent copies)', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('Original')]));
      useTaskEditorStore.getState().duplicateNode('text_1');
      const orig = useTaskEditorStore.getState().document.nodes[0];
      const dup = useTaskEditorStore.getState().document.nodes[1];
      if (orig.type === 'TEXT' && dup.type === 'TEXT') {
        expect(orig.data.children).not.toBe(dup.data.children);
        expect(orig.data.children).toEqual(dup.data.children);
      }
    });

    it('IDs never collide with existing nodes', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().duplicateNode('text_1');
      useTaskEditorStore.getState().duplicateNode('text_2');
      const ids = useTaskEditorStore.getState().document.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('MATH data is independently cloned', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x+1'));
      useTaskEditorStore.getState().duplicateNode('math_1');
      const orig = useTaskEditorStore.getState().document.nodes[0];
      const dup = useTaskEditorStore.getState().document.nodes[1];
      if (orig.type === 'MATH' && dup.type === 'MATH') {
        expect(orig.data.value).toBe(dup.data.value);
        // String values are primitives, but verify independence
        expect(orig.data).not.toBe(dup.data);
      }
    });
  });

  // ── duplicateGroup ───────────────────────────────────────────────

  describe('duplicateGroup', () => {
    it('duplicates MATH + TEXT as a group', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, '10+x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(4);
      const newIds = state.document.nodes.slice(2).map((n) => n.id);
      expect(newIds).not.toContain('math_1');
      expect(newIds).not.toContain('text_1');
    });

    it('duplicates TEXT + MATH as a group', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 50 }, [p('Solve')]));
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().duplicateGroup(['text_1', 'math_1']);
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(4);
    });

    it('preserves relative coordinates within duplicated group', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      const dupMath = state.document.nodes.find((n) => n.id !== 'math_1' && n.type === 'MATH');
      const dupText = state.document.nodes.find((n) => n.id !== 'text_1' && n.type === 'TEXT');
      expect(dupMath).toBeDefined();
      expect(dupText).toBeDefined();
      // Relative Y distance preserved: 180 - 100 = 80
      expect(dupText!.position.y - dupMath!.position.y).toBe(80);
      // Same X
      expect(dupMath!.position.x).toBe(dupText!.position.x);
    });

    it('all new IDs are unique', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const ids = useTaskEditorStore.getState().document.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('duplicate group is placed below original (offset > group height)', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      const origMaxY = 180;
      const dupMinY = Math.min(
        ...state.document.nodes.filter((n) => n.id !== 'math_1' && n.id !== 'text_1').map((n) => n.position.y),
      );
      // Gap must be > 0 (below original)
      expect(dupMinY).toBeGreaterThan(origMaxY);
    });

    it('original group positions are unchanged', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes[0].position).toEqual({ x: 100, y: 100 });
      expect(state.document.nodes[1].position).toEqual({ x: 100, y: 180 });
    });

    it('duplicated nodes are selected', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toHaveLength(2);
      expect(state.selectedNodeIds).not.toContain('math_1');
      expect(state.selectedNodeIds).not.toContain('text_1');
    });

    it('sets isDirty and increments revision', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 80 }));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const state = useTaskEditorStore.getState();
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(revBefore + 1);
    });

    it('is no-op for empty ids', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().duplicateGroup([]);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
    });

    it('is no-op for non-existent ids', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().duplicateGroup(['nonexistent']);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
    });

    it('is no-op in readOnly mode', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 80 }));
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(2);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('duplicate twice produces two independent copies', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().duplicateGroup(['math_1', 'text_1']);
      const idsAfterFirst = useTaskEditorStore.getState().document.nodes.map((n) => n.id);
      useTaskEditorStore.getState().duplicateGroup(idsAfterFirst.slice(2));
      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(6);
      const allIds = state.document.nodes.map((n) => n.id);
      expect(new Set(allIds).size).toBe(allIds.length);
    });

    it('TEXT children are deeply cloned in group duplicate', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 50 }, [p('Hello')]));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 100, y: 130 }));
      useTaskEditorStore.getState().duplicateGroup(['text_1', 'text_2']);
      const orig = useTaskEditorStore.getState().document.nodes[0];
      const dup = useTaskEditorStore.getState().document.nodes.find(
        (n) => n.id !== 'text_1' && n.id !== 'text_2' && n.type === 'TEXT',
      );
      expect(dup).toBeDefined();
      if (orig.type === 'TEXT' && dup!.type === 'TEXT') {
        expect(orig.data.children).not.toBe(dup!.data.children);
        expect(orig.data.children).toEqual(dup!.data.children);
      }
    });

    it('input definitions are deeply cloned in group duplicate', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: -80 }, 'x'));
      useTaskEditorStore.getState().duplicateGroup(['math_1']);
      const orig = useTaskEditorStore.getState().document.inputs.find((i) => i.id === 'input_1');
      expect(orig).toBeDefined();
      expect(orig!.correctAnswers).toEqual(['42']);
    });
  });

  // ── updateNodePositions ────────────────────────────────────────────

  describe('updateNodePositions', () => {
    it('updates positions and sets dirty/revision (positions are persistent)', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      const revBefore = useTaskEditorStore.getState().revision;

      useTaskEditorStore.getState().updateNodePositions([
        { id: 'text_1', position: { x: 50, y: 60 } },
        { id: 'text_2', position: { x: 70, y: 80 } },
      ]);

      const state = useTaskEditorStore.getState();
      expect(state.document.nodes[0].position).toEqual({ x: 50, y: 60 });
      expect(state.document.nodes[1].position).toEqual({ x: 70, y: 80 });
      // Positions are now persistent, so dirty/revision should change
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(revBefore + 1);
    });

    it('does not affect non-matching nodes', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().updateNodePositions([{ id: 'nonexistent', position: { x: 999, y: 999 } }]);
      expect(useTaskEditorStore.getState().document.nodes[0].position).toEqual({ x: 0, y: 0 });
    });

    it('mutating entries after call does not affect store', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const entries = [{ id: 'text_1', position: { x: 100, y: 200 } }];
      useTaskEditorStore.getState().updateNodePositions(entries);
      expect(useTaskEditorStore.getState().document.nodes[0].position).toEqual({ x: 100, y: 200 });
      entries[0].position.x = 999;
      entries[0].position.y = 888;
      expect(useTaskEditorStore.getState().document.nodes[0].position).toEqual({ x: 100, y: 200 });
    });

    it('does not mutate document.nodes directly', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      const nodesBefore = useTaskEditorStore.getState().document.nodes;
      useTaskEditorStore.getState().updateNodePositions([{ id: 'text_1', position: { x: 50, y: 60 } }]);
      const nodesAfter = useTaskEditorStore.getState().document.nodes;
      expect(nodesAfter).not.toBe(nodesBefore);
    });

    it('unmodified nodes preserve object references', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      const text2Before = useTaskEditorStore.getState().document.nodes[1];
      useTaskEditorStore.getState().updateNodePositions([{ id: 'text_1', position: { x: 50, y: 60 } }]);
      expect(useTaskEditorStore.getState().document.nodes[1]).toBe(text2Before);
    });

    it('empty entries does not create new document object', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const docBefore = useTaskEditorStore.getState().document;
      useTaskEditorStore.getState().updateNodePositions([]);
      expect(useTaskEditorStore.getState().document).toBe(docBefore);
    });

    it('does NOT set isDirty when positions are unchanged (no-op)', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 200 }));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().updateNodePositions([
        { id: 'text_1', position: { x: 100, y: 200 } },
      ]);

      const state = useTaskEditorStore.getState();
      expect(state.isDirty).toBe(false);
      expect(state.revision).toBe(revBefore);
      expect(state.document.nodes[0].position).toEqual({ x: 100, y: 200 });
    });

    it('preserves node object reference when position is unchanged', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 200 }));
      useTaskEditorStore.getState().markClean();
      const nodeBefore = useTaskEditorStore.getState().document.nodes[0];

      useTaskEditorStore.getState().updateNodePositions([
        { id: 'text_1', position: { x: 100, y: 200 } },
      ]);

      expect(useTaskEditorStore.getState().document.nodes[0]).toBe(nodeBefore);
    });
  });

  // ── selection does not dirty ────────────────────────────────────────

  describe('selection/focus does not make document dirty', () => {
    it('selectNode does not set isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().selectNode('text_1');

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });

    it('toggleSelection does not set isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().toggleSelection('text_1');

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });

    it('selectAll does not set isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().selectAll();

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });

    it('clearSelection does not set isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().clearSelection();

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });

    it('focusNode does not set isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);

      useTaskEditorStore.getState().focusNode('text_1');

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
    });
  });

  // ── updateTextNodeChildren ─────────────────────────────────────────

  describe('updateTextNodeChildren', () => {
    it('updates text children and marks dirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('Old')]));
      useTaskEditorStore.getState().updateTextNodeChildren('text_1', [p('New')]);
      const state = useTaskEditorStore.getState();
      if (state.document.nodes[0].type === 'TEXT') {
        expect(state.document.nodes[0].data.children).toEqual([p('New')]);
      }
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(2);
    });

    it('is no-op for non-existent node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('Old')]));
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().updateTextNodeChildren('nonexistent', [p('New')]);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
    });

    it('is no-op for wrong type node', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }));
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().updateTextNodeChildren('math_1', [p('New')]);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
    });

    it('clones children — mutating caller array does not corrupt store', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('Original')]));
      const callerChildren: BlockChildNode[] = [p('Caller ref')];
      useTaskEditorStore.getState().updateTextNodeChildren('text_1', callerChildren);

      // Mutate the caller's array after passing it in.
      callerChildren.length = 0;
      callerChildren.push(p('Tampered'));

      const node = useTaskEditorStore.getState().document.nodes[0];
      if (node.type === 'TEXT') {
        expect(node.data.children).toEqual([p('Caller ref')]);
      }
    });
  });

  // ── updateMathNodeValue ────────────────────────────────────────────

  describe('updateMathNodeValue', () => {
    it('updates math value and marks dirty', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'old'));
      useTaskEditorStore.getState().updateMathNodeValue('math_1', 'new');
      const state = useTaskEditorStore.getState();
      if (state.document.nodes[0].type === 'MATH') {
        expect(state.document.nodes[0].data.value).toBe('new');
      }
      expect(state.isDirty).toBe(true);
    });

    it('is no-op for non-existent node', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'old'));
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().updateMathNodeValue('nonexistent', 'new');
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
    });
  });

  // ── input definitions ────────────────────────────────────────────

  describe('addInputDefinition', () => {
    it('adds an input definition and marks dirty', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      const state = useTaskEditorStore.getState();
      expect(state.document.inputs).toHaveLength(1);
      expect(state.document.inputs[0].id).toBe('input_1');
      expect(state.document.inputs[0].inputType).toBe('NUMBER');
      expect(state.document.inputs[0].correctAnswers).toEqual(['42']);
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(1);
    });

    it('is no-op for duplicate id', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'TEXT', correctAnswers: ['hello'], caseSensitive: true,
      });
      expect(useTaskEditorStore.getState().document.inputs).toHaveLength(1);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
    });
  });

  describe('updateInputDefinition', () => {
    it('updates input type', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'TEXT', correctAnswers: [], caseSensitive: false,
      });
      useTaskEditorStore.getState().updateInputDefinition('input_1', { inputType: 'NUMBER' });
      const state = useTaskEditorStore.getState();
      expect(state.document.inputs[0].inputType).toBe('NUMBER');
    });

    it('updates correct answers', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      useTaskEditorStore.getState().updateInputDefinition('input_1', { correctAnswers: ['7', 'seven'] });
      const state = useTaskEditorStore.getState();
      expect(state.document.inputs[0].correctAnswers).toEqual(['7', 'seven']);
    });

    it('is no-op for non-existent id', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().updateInputDefinition('nonexistent', { inputType: 'NUMBER' });
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().document.inputs[0].inputType).toBe('NUMBER');
    });
  });

  describe('removeInputDefinition', () => {
    it('removes an input definition and marks dirty', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      useTaskEditorStore.getState().removeInputDefinition('input_1');
      const state = useTaskEditorStore.getState();
      expect(state.document.inputs).toHaveLength(0);
      expect(state.isDirty).toBe(true);
    });

    it('is no-op for non-existent id', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: ['42'], caseSensitive: false,
      });
      const revBefore = useTaskEditorStore.getState().revision;
      useTaskEditorStore.getState().removeInputDefinition('nonexistent');
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().document.inputs).toHaveLength(1);
    });
  });

  // ── metadata mutations ─────────────────────────────────────────────

  describe('setTitle', () => {
    it('updates title and marks dirty', () => {
      useTaskEditorStore.getState().setTitle('New Title');
      expect(useTaskEditorStore.getState().document.title).toBe('New Title');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(useTaskEditorStore.getState().revision).toBe(1);
    });
  });

  describe('setQuestionText', () => {
    it('updates questionText and marks dirty', () => {
      useTaskEditorStore.getState().setQuestionText('Solve this');
      expect(useTaskEditorStore.getState().document.questionText).toBe('Solve this');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  describe('setExplanation', () => {
    it('updates explanation and marks dirty', () => {
      useTaskEditorStore.getState().setExplanation('Because math');
      expect(useTaskEditorStore.getState().document.explanation).toBe('Because math');
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
    });
  });

  // ── metadata-only updates ──────────────────────────────────────────

  describe('updateExpectedVersion', () => {
    it('updates expectedVersion immutably', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const docBefore = useTaskEditorStore.getState().document;
      const nodesRef = docBefore.nodes;

      useTaskEditorStore.getState().updateExpectedVersion(5);

      const state = useTaskEditorStore.getState();
      expect(state.document.expectedVersion).toBe(5);
      // Nodes array reference is preserved
      expect(state.document.nodes).toBe(nodesRef);
      // All node references are preserved
      expect(state.document.nodes[0]).toBe(nodesRef[0]);
      // isDirty is cleared
      expect(state.isDirty).toBe(false);
      expect(state.lastError).toBeNull();
    });
  });

  describe('updateCreatedQuestion', () => {
    it('updates questionId/versionId/expectedVersion immutably', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      const nodesRef = useTaskEditorStore.getState().document.nodes;

      useTaskEditorStore.getState().updateCreatedQuestion('q1', 'v1', 1);

      const state = useTaskEditorStore.getState();
      expect(state.document.questionId).toBe('q1');
      expect(state.document.versionId).toBe('v1');
      expect(state.document.expectedVersion).toBe(1);
      // Nodes reference preserved
      expect(state.document.nodes).toBe(nodesRef);
      expect(state.isDirty).toBe(false);
    });
  });

  // ── selection invariants ───────────────────────────────────────────

  describe('selection', () => {
    it('selectNode sets both selectedNodeId and selectedNodeIds', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_1');
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_1']);
    });

    it('selectNode(null) clears selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().selectNode(null);
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
    });

    it('selectManyNodes sets last as selectedNodeId', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('a', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('b', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('c', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectManyNodes(['a', 'b', 'c']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['a', 'b', 'c']);
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('c');
    });

    it('selectManyNodes([]) clears selection', () => {
      useTaskEditorStore.getState().selectManyNodes([]);
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
    });

    it('selectManyNodes filters out non-existent IDs', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2', 'text_999']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_1', 'text_2']);
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_2');
    });

    it('selectManyNodes removes duplicate IDs', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectManyNodes(['text_2', 'text_1', 'text_2', 'missing']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_2', 'text_1']);
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_1');
    });

    it('selectManyNodes preserves order of existing IDs', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));
      useTaskEditorStore.getState().selectManyNodes(['text_3', 'text_1', 'text_2']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_3', 'text_1', 'text_2']);
    });

    it('selectManyNodes clears selection when all IDs are non-existent', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectManyNodes(['missing_1', 'missing_2']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
    });

    it('selectManyNodes with empty input clears selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().selectManyNodes([]);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
    });

    it('selectManyNodes does not modify document.nodes', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      const nodesBefore = useTaskEditorStore.getState().document.nodes;
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2']);
      expect(useTaskEditorStore.getState().document.nodes).toBe(nodesBefore);
    });

    it('selectManyNodes consecutive calls do not create inconsistent state', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2']);
      useTaskEditorStore.getState().selectManyNodes(['text_2']);
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual(['text_2']);
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_2');
    });

    it('selectManyNodes does not change revision or isDirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      const dirtyBefore = useTaskEditorStore.getState().isDirty;
      useTaskEditorStore.getState().selectManyNodes(['text_2', 'text_1', 'text_999']);
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().isDirty).toBe(dirtyBefore);
    });

    it('clearSelection clears everything', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().clearSelection();
      expect(useTaskEditorStore.getState().selectedNodeId).toBeNull();
      expect(useTaskEditorStore.getState().selectedNodeIds).toEqual([]);
    });

    it('toggleSelection adds unselected node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().toggleSelection('text_1');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1']);
      expect(state.selectedNodeId).toBe('text_1');
    });

    it('toggleSelection adds to existing selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().toggleSelection('text_2');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1', 'text_2']);
      expect(state.selectedNodeId).toBe('text_2');
    });

    it('toggleSelection removes selected node', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2']);
      useTaskEditorStore.getState().toggleSelection('text_2');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1']);
      expect(state.selectedNodeId).toBe('text_1');
    });

    it('toggleSelection removes active node and falls back to last remaining', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));
      useTaskEditorStore.getState().selectManyNodes(['text_1', 'text_2', 'text_3']);
      expect(useTaskEditorStore.getState().selectedNodeId).toBe('text_3');
      useTaskEditorStore.getState().toggleSelection('text_3');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1', 'text_2']);
      expect(state.selectedNodeId).toBe('text_2');
    });

    it('toggleSelection removes last node clears selection', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().toggleSelection('text_1');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual([]);
      expect(state.selectedNodeId).toBeNull();
    });

    it('toggleSelection allows non-node IDs (inline answer IDs)', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().toggleSelection('answer_1');
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1', 'answer_1']);
      expect(state.selectedNodeId).toBe('answer_1');
    });

    it('toggleSelection does not change isDirty or revision', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      const dirtyBefore = useTaskEditorStore.getState().isDirty;
      useTaskEditorStore.getState().toggleSelection('text_1');
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().isDirty).toBe(dirtyBefore);
    });

    it('selectAll selects all nodes', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));
      useTaskEditorStore.getState().selectAll();
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1', 'text_2', 'text_3']);
      expect(state.selectedNodeId).toBe('text_3');
    });

    it('selectAll preserves existing active node when possible', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().selectNode('text_1');
      useTaskEditorStore.getState().selectAll();
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual(['text_1', 'text_2']);
      expect(state.selectedNodeId).toBe('text_1');
    });

    it('selectAll with empty document clears selection', () => {
      useTaskEditorStore.getState().selectAll();
      const state = useTaskEditorStore.getState();
      expect(state.selectedNodeIds).toEqual([]);
      expect(state.selectedNodeId).toBeNull();
    });

    it('selectAll does not change isDirty or revision', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().markClean();
      const revBefore = useTaskEditorStore.getState().revision;
      const dirtyBefore = useTaskEditorStore.getState().isDirty;
      useTaskEditorStore.getState().selectAll();
      expect(useTaskEditorStore.getState().revision).toBe(revBefore);
      expect(useTaskEditorStore.getState().isDirty).toBe(dirtyBefore);
    });
  });

  // ── markClean ──────────────────────────────────────────────────────

  describe('markClean', () => {
    it('resets dirty, saveState, and lastError', () => {
      useTaskEditorStore.getState().setSaveState('error');
      useTaskEditorStore.getState().setLastError('fail');
      useTaskEditorStore.getState().markClean();
      const state = useTaskEditorStore.getState();
      expect(state.isDirty).toBe(false);
      expect(state.saveState).toBe('idle');
      expect(state.lastError).toBeNull();
    });
  });

  // ── reference stability ────────────────────────────────────────────

  describe('reference stability', () => {
    it('non-edited nodes preserve object references after updateTextNodeChildren', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('A')]));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }, [p('B')]));
      const node1Before = useTaskEditorStore.getState().document.nodes[0];

      useTaskEditorStore.getState().updateTextNodeChildren('text_2', [p('B modified')]);

      const state = useTaskEditorStore.getState();
      // text_1 reference should be the same
      expect(state.document.nodes[0]).toBe(node1Before);
      // text_2 should have a new reference (it was modified)
      expect(state.document.nodes[1]).not.toBe(node1Before);
    });

    it('metadata-only updates preserve all node references', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 100 }));
      const refs = useTaskEditorStore.getState().document.nodes.map((n) => n);

      useTaskEditorStore.getState().updateExpectedVersion(5);
      useTaskEditorStore.getState().updateCreatedQuestion('q1', 'v1', 1);

      const nodes = useTaskEditorStore.getState().document.nodes;
      expect(nodes[0]).toBe(refs[0]);
      expect(nodes[1]).toBe(refs[1]);
    });
  });

  // ── readOnly guards ────────────────────────────────────────────────

  describe('readOnly', () => {
    it('does not allow insertNode', () => {
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(0);
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().revision).toBe(0);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow deleteNode', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().deleteNode('text_1');
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow duplicateNode', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().duplicateNode('text_1');
      expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow replaceNode', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().setReadOnly(true);
      const replacement = createMathNode('text_1', { x: 0, y: 0 });
      useTaskEditorStore.getState().replaceNode('text_1', replacement);
      expect(useTaskEditorStore.getState().document.nodes[0].type).toBe('TEXT');
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow updateTextNodeChildren', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('before')]));
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().updateTextNodeChildren('text_1', [p('after')]);
      const node = useTaskEditorStore.getState().document.nodes[0];
      if (node.type === 'TEXT') {
        expect(node.data.children).toEqual([p('before')]);
      }
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow updateMathNodeValue', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().updateMathNodeValue('math_1', 'y');
      const node = useTaskEditorStore.getState().document.nodes[0];
      if (node.type === 'MATH') {
        expect(node.data.value).toBe('x');
      }
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow setTitle', () => {
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().setTitle('New Title');
      expect(useTaskEditorStore.getState().document.title).toBe('Test Activity');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow setQuestionText', () => {
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().setQuestionText('New Text');
      expect(useTaskEditorStore.getState().document.questionText).toBe('');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('does not allow setExplanation', () => {
      useTaskEditorStore.getState().setReadOnly(true);
      useTaskEditorStore.getState().setExplanation('New Explanation');
      expect(useTaskEditorStore.getState().document.explanation).toBe('');
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('setDocument and resetDocument still work in readOnly', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      useTaskEditorStore.getState().setTitle('Old');
      useTaskEditorStore.getState().setReadOnly(true);

      useTaskEditorStore.getState().setDocument({
        questionId: 'q1',
        versionId: 'v1',
        expectedVersion: 1,
        title: 'Loaded',
        questionText: 'loaded text',
        explanation: 'loaded explanation',
        nodes: [createTextNode('text_2', { x: 0, y: 0 })],
        inputs: [],
      });
      const s1 = useTaskEditorStore.getState();
      expect(s1.document.title).toBe('Loaded');
      expect(s1.document.questionId).toBe('q1');
      expect(s1.document.nodes).toHaveLength(1);

      useTaskEditorStore.getState().resetDocument('Reset');
      const s2 = useTaskEditorStore.getState();
      expect(s2.document.title).toBe('Reset');
      expect(s2.document.nodes).toHaveLength(0);
      expect(s2.readOnly).toBe(true);
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('readOnly=false preserves all existing mutation behavior', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }, [p('Hello')]));
      useTaskEditorStore.getState().setTitle('Test Title');
      useTaskEditorStore.getState().setQuestionText('Test Question');
      useTaskEditorStore.getState().setExplanation('Test Explanation');

      const state = useTaskEditorStore.getState();
      expect(state.document.nodes).toHaveLength(1);
      expect(state.document.title).toBe('Test Title');
      expect(state.document.questionText).toBe('Test Question');
      expect(state.document.explanation).toBe('Test Explanation');
      expect(state.isDirty).toBe(true);
      expect(state.revision).toBe(4);
    });

    it('setReadOnly clears focus when entering readOnly', () => {
      useTaskEditorStore.getState().focusNode('text_1');
      expect(useTaskEditorStore.getState().focusedNodeId).toBe('text_1');
      useTaskEditorStore.getState().setReadOnly(true);
      expect(useTaskEditorStore.getState().focusedNodeId).toBeNull();
      useTaskEditorStore.getState().setReadOnly(false);
    });

    it('readOnly mutations do not mark document dirty', () => {
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
      expect(useTaskEditorStore.getState().isDirty).toBe(true);
      expect(useTaskEditorStore.getState().revision).toBe(1);
      useTaskEditorStore.getState().markClean();
      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      useTaskEditorStore.getState().setReadOnly(true);

      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
      useTaskEditorStore.getState().setTitle('Should Not Stick');
      useTaskEditorStore.getState().setDirty();

      expect(useTaskEditorStore.getState().isDirty).toBe(false);
      expect(useTaskEditorStore.getState().revision).toBe(1);
      useTaskEditorStore.getState().setReadOnly(false);
    });
  });

  // ── immutability regression tests ─────────────────────────────────

  describe('immutability', () => {
    it('insertNode stores node by reference — caller mutation affects store (documented behavior)', () => {
      const node = createTextNode('text_1', { x: 0, y: 0 }, [p('Original')]);
      useTaskEditorStore.getState().insertNode(node);
      // The store holds the same reference — this is by design for performance.
      // Callers must not mutate after insert.
      expect(useTaskEditorStore.getState().document.nodes[0]).toBe(node);
    });

    it('updateInputDefinition clones correctAnswers — mutating caller array does not corrupt store', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'NUMBER', correctAnswers: [], caseSensitive: false,
      });
      const callerAnswers = ['42', 'forty-two'];
      useTaskEditorStore.getState().updateInputDefinition('input_1', { correctAnswers: callerAnswers });

      // Mutate the caller's array after passing it in.
      callerAnswers.push('extra');

      const input = useTaskEditorStore.getState().document.inputs[0];
      expect(input.correctAnswers).toEqual(['42', 'forty-two']);
    });

    it('updateInputDefinition without correctAnswers does not clone unnecessarily', () => {
      useTaskEditorStore.getState().addInputDefinition({
        id: 'input_1', inputType: 'TEXT', correctAnswers: ['hello'], caseSensitive: false,
      });
      useTaskEditorStore.getState().updateInputDefinition('input_1', { inputType: 'NUMBER' });
      const input = useTaskEditorStore.getState().document.inputs[0];
      expect(input.inputType).toBe('NUMBER');
      expect(input.correctAnswers).toEqual(['hello']);
    });
  });

  // ── question-group drag regression tests ─────────────────────────

  describe('updateNodePositions — question-group drag', () => {
    it('atomic batch update moves all group children by the same delta', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));

      // Simulate drag: move group by (+50, +30)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
      ]);

      const state = useTaskEditorStore.getState();
      const mathNode = state.document.nodes.find((n) => n.id === 'math_1');
      const textNode = state.document.nodes.find((n) => n.id === 'text_1');
      expect(mathNode!.position).toEqual({ x: 150, y: 130 });
      expect(textNode!.position).toEqual({ x: 150, y: 210 });
      // Relative distance preserved: 210 - 130 = 80
      expect(textNode!.position.y - mathNode!.position.y).toBe(80);
      expect(textNode!.position.x - mathNode!.position.x).toBe(0);
    });

    it('repeated drags preserve relative positions', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));

      // Drag 1: (+50, +30)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
      ]);
      // Drag 2: (+40, -10)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 190, y: 120 } },
        { id: 'text_1', position: { x: 190, y: 200 } },
      ]);

      const state = useTaskEditorStore.getState();
      const mathNode = state.document.nodes.find((n) => n.id === 'math_1');
      const textNode = state.document.nodes.find((n) => n.id === 'text_1');
      expect(mathNode!.position).toEqual({ x: 190, y: 120 });
      expect(textNode!.position).toEqual({ x: 190, y: 200 });
      // Relative distance preserved after two drags
      expect(textNode!.position.y - mathNode!.position.y).toBe(80);
    });

    it('multi-drag of two groups preserves both groups geometry', () => {
      // Group A: math_1 + text_1
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      // Group B: math_2 + text_2
      useTaskEditorStore.getState().insertNode(createMathNode('math_2', { x: 400, y: 100 }, 'y+2'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 180 }));

      // Simulate multi-drag: move both groups by (+50, +30)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
        { id: 'math_2', position: { x: 450, y: 130 } },
        { id: 'text_2', position: { x: 450, y: 210 } },
      ]);

      const state = useTaskEditorStore.getState();
      const find = (id: string) => state.document.nodes.find((n) => n.id === id)!;
      // Group A geometry preserved
      expect(find('text_1').position.y - find('math_1').position.y).toBe(80);
      expect(find('text_1').position.x - find('math_1').position.x).toBe(0);
      // Group B geometry preserved
      expect(find('text_2').position.y - find('math_2').position.y).toBe(80);
      expect(find('text_2').position.x - find('math_2').position.x).toBe(0);
    });

    it('only matching nodes are affected by position update', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 400 }));

      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
      ]);

      const state = useTaskEditorStore.getState();
      const unaffected = state.document.nodes.find((n) => n.id === 'text_2');
      expect(unaffected!.position).toEqual({ x: 400, y: 400 });
    });

    it('repeated multi-drag accumulates correctly (total delta, not frame delta)', () => {
      // Simulates the exact scenario: multi-drag two groups across 3 frames.
      // Frame 1: +50,+30, Frame 2: +30,-10, Frame 3: +20,+40
      // Final: +100,+60 from original.
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().insertNode(createMathNode('math_2', { x: 400, y: 100 }, 'y+2'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 180 }));

      // Frame 1: drag by +50,+30
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
        { id: 'math_2', position: { x: 450, y: 130 } },
        { id: 'text_2', position: { x: 450, y: 210 } },
      ]);
      // Frame 2: drag by +30,-10 (total +80,+20)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 180, y: 120 } },
        { id: 'text_1', position: { x: 180, y: 200 } },
        { id: 'math_2', position: { x: 480, y: 120 } },
        { id: 'text_2', position: { x: 480, y: 200 } },
      ]);
      // Frame 3: drag by +20,+40 (total +100,+60)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 200, y: 160 } },
        { id: 'text_1', position: { x: 200, y: 240 } },
        { id: 'math_2', position: { x: 500, y: 160 } },
        { id: 'text_2', position: { x: 500, y: 240 } },
      ]);

      const state = useTaskEditorStore.getState();
      const find = (id: string) => state.document.nodes.find((n) => n.id === id)!;
      // Final position = original + total delta
      expect(find('math_1').position).toEqual({ x: 200, y: 160 });
      expect(find('text_1').position).toEqual({ x: 200, y: 240 });
      expect(find('math_2').position).toEqual({ x: 500, y: 160 });
      expect(find('text_2').position).toEqual({ x: 500, y: 240 });
      // Group geometry preserved
      expect(find('text_1').position.y - find('math_1').position.y).toBe(80);
      expect(find('text_2').position.y - find('math_2').position.y).toBe(80);
    });

    it('multi-drag of question group + standalone node moves both correctly', () => {
      // Group: math_1 + text_1, Standalone: text_2
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 400 }));

      // Multi-drag all three by +50,+30
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
        { id: 'text_2', position: { x: 450, y: 430 } },
      ]);

      const state = useTaskEditorStore.getState();
      const find = (id: string) => state.document.nodes.find((n) => n.id === id)!;
      expect(find('math_1').position).toEqual({ x: 150, y: 130 });
      expect(find('text_1').position).toEqual({ x: 150, y: 210 });
      expect(find('text_2').position).toEqual({ x: 450, y: 430 });
      // Group geometry preserved
      expect(find('text_1').position.y - find('math_1').position.y).toBe(80);
    });

    it('multi-drag of question group children: store is authoritative source', () => {
      // This tests that positions are read from the store, not from stale ReactFlow state.
      // If the handler reads from stale nextNodes, frame 2+ would apply frame delta to initial
      // position instead of total delta to current position.
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'x+1'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().insertNode(createMathNode('math_2', { x: 400, y: 100 }, 'y+2'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 180 }));

      // Frame 1: +50,+30
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 150, y: 130 } },
        { id: 'text_1', position: { x: 150, y: 210 } },
        { id: 'math_2', position: { x: 450, y: 130 } },
        { id: 'text_2', position: { x: 450, y: 210 } },
      ]);
      // Frame 2: +30,-10 from frame 1 (total +80,+20)
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 180, y: 120 } },
        { id: 'text_1', position: { x: 180, y: 200 } },
        { id: 'math_2', position: { x: 480, y: 120 } },
        { id: 'text_2', position: { x: 480, y: 200 } },
      ]);

      const state = useTaskEditorStore.getState();
      const find = (id: string) => state.document.nodes.find((n) => n.id === id)!;
      // Positions must be original + total delta, NOT original + frame2 delta
      expect(find('math_1').position).toEqual({ x: 180, y: 120 });
      expect(find('math_2').position).toEqual({ x: 480, y: 120 });
      // If bug were present: math_1 would be at (130, 110) instead of (180, 120)
    });

    it('three separate groups: multi-drag preserves all geometries', () => {
      useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 100, y: 100 }, 'a'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 100, y: 180 }));
      useTaskEditorStore.getState().insertNode(createMathNode('math_2', { x: 400, y: 100 }, 'b'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 400, y: 180 }));
      useTaskEditorStore.getState().insertNode(createMathNode('math_3', { x: 700, y: 100 }, 'c'));
      useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 700, y: 180 }));

      // Multi-drag all 6 nodes by +100,+50
      useTaskEditorStore.getState().updateNodePositions([
        { id: 'math_1', position: { x: 200, y: 150 } },
        { id: 'text_1', position: { x: 200, y: 230 } },
        { id: 'math_2', position: { x: 500, y: 150 } },
        { id: 'text_2', position: { x: 500, y: 230 } },
        { id: 'math_3', position: { x: 800, y: 150 } },
        { id: 'text_3', position: { x: 800, y: 230 } },
      ]);

      const state = useTaskEditorStore.getState();
      const find = (id: string) => state.document.nodes.find((n) => n.id === id)!;
      // All groups moved by same delta
      expect(find('text_1').position.y - find('math_1').position.y).toBe(80);
      expect(find('text_2').position.y - find('math_2').position.y).toBe(80);
      expect(find('text_3').position.y - find('math_3').position.y).toBe(80);
      // All X deltas are identical
      expect(find('math_1').position.x).toBe(200);
      expect(find('math_2').position.x).toBe(500);
      expect(find('math_3').position.x).toBe(800);
    });
  });
});
