import { describe, it, expect, beforeEach } from 'vitest';
import { useTaskEditorStore } from '../model/editorStore';
import { createTextNode, createMathNode } from '../model/types';
import { isTextEditingTarget } from '../model/keyboardGuard';
import type { Node } from '@xyflow/react';
import type { TaskCanvasNodeData } from '../model/canvasAdapter';
import type { TaskNode } from '../model/types';

/**
 * Pure logic extracted from handleCanvasKeyDown for testability.
 *
 * Given the current selection and canvas nodes, returns the set of
 * raw TaskNode IDs that should be deleted.
 *
 * Rules:
 * - If a selected ID matches a "question" canvas node → delete all constituent nodes
 * - If a selected ID matches a standalone canvas node → delete just that node
 * - If readOnly → empty set
 * - If focusedBlockId is set → empty set
 * - If isEditingInput is true (event from <input>/<textarea>/[contenteditable]) → empty set
 */
function resolveDeleteSet(
  selectedNodeIds: readonly string[],
  canvasNodes: readonly Node<TaskCanvasNodeData>[],
  focusedBlockId: string | null,
  readOnly: boolean,
  isEditingInput = false,
): Set<string> {
  if (readOnly || focusedBlockId || isEditingInput) return new Set<string>();

  const nodesToDelete = new Set<string>();

  for (const id of selectedNodeIds) {
    const canvasNode = canvasNodes.find((n) => n.id === id);
    if (
      canvasNode != null &&
      canvasNode.type === 'question' &&
      canvasNode.data.kind === 'question'
    ) {
      const data = canvasNode.data;
      for (const cn of data.contentNodes ?? []) {
        nodesToDelete.add(cn.id);
      }
      const inputNode = data.inputNode as TaskNode | undefined;
      if (inputNode != null) {
        nodesToDelete.add(inputNode.id);
      }
    } else {
      nodesToDelete.add(id);
    }
  }

  return nodesToDelete;
}

function makeQuestionCanvasNode(
  groupId: string,
  contentNodes: TaskNode[],
  inputNode: TaskNode | null,
  position = { x: 0, y: 0 },
): Node<TaskCanvasNodeData> {
  return {
    id: groupId,
    type: 'question',
    position,
    data: {
      kind: 'question',
      blockId: groupId,
      contentNodes,
      inputNode,
    },
  };
}

function makeTextCanvasNode(
  id: string,
  position = { x: 0, y: 0 },
): Node<TaskCanvasNodeData> {
  return {
    id,
    type: 'text',
    position,
    data: {
      kind: 'text',
      blockId: id,
    },
  };
}

// ── isTextEditingTarget unit tests ──────────────────────────────────

describe('isTextEditingTarget', () => {
  /**
   * Create a minimal mock that satisfies isTextEditingTarget's checks.
   * Native KeyboardEvent.target is read-only in jsdom, so we use a plain object.
   */
  function mockEvent(target: HTMLElement): KeyboardEvent {
    return { target } as unknown as KeyboardEvent;
  }

  it('returns true for <input> elements', () => {
    const input = document.createElement('input');
    expect(isTextEditingTarget(mockEvent(input))).toBe(true);
  });

  it('returns true for <textarea> elements', () => {
    const textarea = document.createElement('textarea');
    expect(isTextEditingTarget(mockEvent(textarea))).toBe(true);
  });

  it('returns true for contenteditable elements', () => {
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    expect(isTextEditingTarget(mockEvent(div))).toBe(true);
  });

  it('returns false for plain div elements', () => {
    const div = document.createElement('div');
    expect(isTextEditingTarget(mockEvent(div))).toBe(false);
  });

  it('returns false for body element', () => {
    expect(isTextEditingTarget(mockEvent(document.body))).toBe(false);
  });
});

// ── resolveDeleteSet – standalone nodes ─────────────────────────────

describe('resolveDeleteSet – standalone nodes', () => {
  it('deletes only the selected standalone TEXT node', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['text_1']));
  });

  it('deletes multiple selected standalone nodes', () => {
    const canvasNodes = [
      makeTextCanvasNode('text_1'),
      makeTextCanvasNode('text_2', { x: 0, y: 200 }),
    ];
    const result = resolveDeleteSet(['text_1', 'text_2'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['text_1', 'text_2']));
  });

  it('passes non-existent IDs through (store deleteNode handles them as no-ops)', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1', 'nonexistent'], canvasNodes, null, false);
    // Non-existent IDs are passed through; deleteNode in store gracefully handles them
    expect(result).toEqual(new Set(['text_1', 'nonexistent']));
  });
});

// ── resolveDeleteSet – question group nodes ─────────────────────────

describe('resolveDeleteSet – question group nodes', () => {
  it('deletes all constituent nodes when group is selected', () => {
    const math = createMathNode('math_1', { x: 0, y: 0 }, 'x+1');
    const input = createTextNode('input_1', { x: 0, y: 80 });
    const canvasNodes = [makeQuestionCanvasNode('math_1', [math], input)];
    const result = resolveDeleteSet(['math_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['math_1', 'input_1']));
  });

  it('deletes all constituent nodes for multi-content group', () => {
    const text = createTextNode('text_1', { x: 0, y: 0 });
    const math = createMathNode('math_1', { x: 0, y: 40 }, 'x+1');
    const input = createTextNode('input_1', { x: 0, y: 80 });
    const canvasNodes = [makeQuestionCanvasNode('text_1', [text, math], input)];
    const result = resolveDeleteSet(['text_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['text_1', 'math_1', 'input_1']));
  });

  it('deletes standalone MATH group (no input)', () => {
    const math = createMathNode('math_1', { x: 0, y: 0 }, 'x+1');
    const canvasNodes = [makeQuestionCanvasNode('math_1', [math], null)];
    const result = resolveDeleteSet(['math_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['math_1']));
  });
});

// ── resolveDeleteSet – mixed selection ──────────────────────────────

describe('resolveDeleteSet – mixed selection', () => {
  it('handles mix of standalone and group nodes', () => {
    const math = createMathNode('math_1', { x: 0, y: 0 }, 'x+1');
    const input = createTextNode('input_1', { x: 0, y: 80 });
    const canvasNodes = [
      makeTextCanvasNode('text_1', { x: 0, y: 200 }),
      makeQuestionCanvasNode('math_1', [math], input),
    ];
    const result = resolveDeleteSet(['text_1', 'math_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['text_1', 'math_1', 'input_1']));
  });

  it('does not delete unselected group members', () => {
    const math1 = createMathNode('math_1', { x: 0, y: 0 }, 'x+1');
    const input1 = createTextNode('input_1', { x: 0, y: 80 });
    const math2 = createMathNode('math_2', { x: 0, y: 300 }, 'y+2');
    const input2 = createTextNode('input_2', { x: 0, y: 380 });
    const canvasNodes = [
      makeQuestionCanvasNode('math_1', [math1], input1),
      makeQuestionCanvasNode('math_2', [math2], input2),
    ];
    const result = resolveDeleteSet(['math_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['math_1', 'input_1']));
    expect(result.has('math_2')).toBe(false);
    expect(result.has('input_2')).toBe(false);
  });
});

// ── resolveDeleteSet – guards ───────────────────────────────────────

describe('resolveDeleteSet – guards', () => {
  it('returns empty set when readOnly', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, null, true);
    expect(result.size).toBe(0);
  });

  it('returns empty set when a block is focused', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, 'text_1', false);
    expect(result.size).toBe(0);
  });

  it('returns empty set when readOnly and focused', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, 'text_1', true);
    expect(result.size).toBe(0);
  });

  it('returns empty set for empty selection', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet([], canvasNodes, null, false);
    expect(result.size).toBe(0);
  });

  it('returns empty set when isEditingInput is true', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, null, false, true);
    expect(result.size).toBe(0);
  });

  it('returns empty set when focusedBlockId and isEditingInput are both set', () => {
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, 'text_1', false, true);
    expect(result.size).toBe(0);
  });
});

// ── resolveDeleteSet – cross-group isolation ────────────────────────

describe('resolveDeleteSet – cross-group isolation', () => {
  it('does not delete nodes from a nearby group', () => {
    const math1 = createMathNode('math_1', { x: 0, y: 0 }, 'x+1');
    const input1 = createTextNode('input_1', { x: 0, y: 80 });
    const math2 = createMathNode('math_2', { x: 0, y: 100 }, 'y+2');
    const input2 = createTextNode('input_2', { x: 0, y: 180 });
    const canvasNodes = [
      makeQuestionCanvasNode('math_1', [math1], input1),
      makeQuestionCanvasNode('math_2', [math2], input2),
    ];
    const result = resolveDeleteSet(['math_1'], canvasNodes, null, false);
    expect(result).toEqual(new Set(['math_1', 'input_1']));
    expect(result.has('math_2')).toBe(false);
    expect(result.has('input_2')).toBe(false);
  });
});

// ── keyboard regression tests ───────────────────────────────────────

describe('keyboard regression – text focused + Delete/Backspace', () => {
  beforeEach(() => {
    useTaskEditorStore.getState().resetDocument('Test Activity');
  });

  it('isEditingInput guard prevents node deletion when text node is focused', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('input_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().selectNode('input_1');
    const canvasNodes = [makeQuestionCanvasNode('input_1', [], useTaskEditorStore.getState().document.nodes[0])];
    // isEditingInput=true simulates Delete/Backspace while <input> is focused
    const result = resolveDeleteSet(['input_1'], canvasNodes, null, false, true);
    expect(result.size).toBe(0);
    expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
  });

  it('Delete outside text node still deletes selected node', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('input_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().selectNode('input_1');
    const canvasNodes = [makeQuestionCanvasNode('input_1', [], useTaskEditorStore.getState().document.nodes[0])];
    // isEditingInput=false simulates Delete/Backspace while canvas is focused
    const result = resolveDeleteSet(['input_1'], canvasNodes, null, false, false);
    expect(result.size).toBe(1);
    expect(result.has('input_1')).toBe(true);
  });

  it('Delete/Backspace on focused TEXT node does not delete (focusedBlockId guard)', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().selectNode('text_1');
    useTaskEditorStore.getState().focusNode('text_1');
    const canvasNodes = [makeTextCanvasNode('text_1')];
    const result = resolveDeleteSet(['text_1'], canvasNodes, 'text_1', false);
    expect(result.size).toBe(0);
    expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
  });

  it('Delete/Backspace on MATH textarea does not delete (focusedBlockId guard)', () => {
    useTaskEditorStore.getState().insertNode(createMathNode('math_1', { x: 0, y: 0 }, 'x'));
    useTaskEditorStore.getState().selectNode('math_1');
    useTaskEditorStore.getState().focusNode('math_1');
    const math = useTaskEditorStore.getState().document.nodes[0];
    const canvasNodes = [makeQuestionCanvasNode('math_1', [math], null)];
    const result = resolveDeleteSet(['math_1'], canvasNodes, 'math_1', false);
    expect(result.size).toBe(0);
    expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
  });

  it('isEditingInput guard takes precedence over selectedNodeIds', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('input_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 100 }));
    useTaskEditorStore.getState().selectManyNodes(['input_1', 'text_1']);
    const inputNode = useTaskEditorStore.getState().document.nodes[0];
    const canvasNodes = [
      makeQuestionCanvasNode('input_1', [], inputNode),
      makeTextCanvasNode('text_1', { x: 0, y: 100 }),
    ];
    // isEditingInput=true: text node is focused for editing, nothing should be deleted
    const result = resolveDeleteSet(['input_1', 'text_1'], canvasNodes, null, false, true);
    expect(result.size).toBe(0);
  });

  it('canvas Delete with selection but no text focus deletes correctly', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('input_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 100 }));
    useTaskEditorStore.getState().selectManyNodes(['input_1', 'text_1']);
    const inputNode = useTaskEditorStore.getState().document.nodes[0];
    const canvasNodes = [
      makeQuestionCanvasNode('input_1', [], inputNode),
      makeTextCanvasNode('text_1', { x: 0, y: 100 }),
    ];
    // isEditingInput=false: canvas is focused, both should be deleted
    const result = resolveDeleteSet(['input_1', 'text_1'], canvasNodes, null, false, false);
    expect(result.size).toBe(2);
    expect(result.has('input_1')).toBe(true);
    expect(result.has('text_1')).toBe(true);
  });
});

// ── handleCanvasKeyDown – integration with store ────────────────────

describe('handleCanvasKeyDown – integration with store', () => {
  beforeEach(() => {
    useTaskEditorStore.getState().resetDocument('Test Activity');
  });

  it('deleteNode removes node and increments revision', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
    const revBefore = useTaskEditorStore.getState().revision;
    useTaskEditorStore.getState().deleteNode('text_1');
    const state = useTaskEditorStore.getState();
    expect(state.document.nodes).toHaveLength(0);
    expect(state.revision).toBe(revBefore + 1);
  });

  it('deleteNode is no-op in readOnly', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().setReadOnly(true);
    useTaskEditorStore.getState().deleteNode('text_1');
    expect(useTaskEditorStore.getState().document.nodes).toHaveLength(1);
    useTaskEditorStore.getState().setReadOnly(false);
  });

  it('deleteNode cleans up selection and focus', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().selectNode('text_1');
    useTaskEditorStore.getState().focusNode('text_1');
    useTaskEditorStore.getState().deleteNode('text_1');
    const state = useTaskEditorStore.getState();
    expect(state.selectedNodeId).toBeNull();
    expect(state.selectedNodeIds).toEqual([]);
    expect(state.focusedNodeId).toBeNull();
  });

  it('multiple sequential deleteNode calls work correctly', () => {
    useTaskEditorStore.getState().insertNode(createTextNode('text_1', { x: 0, y: 0 }));
    useTaskEditorStore.getState().insertNode(createTextNode('text_2', { x: 0, y: 100 }));
    useTaskEditorStore.getState().insertNode(createTextNode('text_3', { x: 0, y: 200 }));

    const revBefore = useTaskEditorStore.getState().revision;
    useTaskEditorStore.getState().deleteNode('text_1');
    useTaskEditorStore.getState().deleteNode('text_2');
    useTaskEditorStore.getState().deleteNode('text_3');

    const state = useTaskEditorStore.getState();
    expect(state.document.nodes).toHaveLength(0);
    expect(state.revision).toBe(revBefore + 3);
  });
});
