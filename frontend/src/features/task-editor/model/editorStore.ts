import { createWithEqualityFn } from 'zustand/traditional';
import { useShallow } from 'zustand/react/shallow';
import { HistoryManager } from '../../../shared/history/HistoryManager';
import type { HistoryState } from '../../../shared/history/historyTypes';
import type { BlockChildNode, InlineNode } from '../../lesson-editor/model/types';
import type { TaskEditorDocument, TaskNode, TaskTextNode, TaskMathNode, TaskInputDefinition } from './types';
import { createEmptyDocument } from './types';
import { cloneBlockChildren } from '../../lesson-editor/model/adapters';

/** Document-level history manager for the task editor (reset on question switch). */
const historyManager = new HistoryManager<TaskEditorDocument>(createEmptyDocument(''), { debounceMs: 600 });

export type SaveState = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error' | 'creating';

interface TaskEditorState {
  document: TaskEditorDocument;
  selectedNodeId: string | null;
  selectedNodeIds: readonly string[];
  /** ID of the currently selected answer (InlineAnswerNode.id or legacy INPUT id). */
  selectedAnswerId: string | null;
  focusedNodeId: string | null;
  isDirty: boolean;
  revision: number;
  saveState: SaveState;
  lastError: string | null;
  readOnly: boolean;
  /** Document-level undo/redo stacks. */
  history: HistoryState<TaskEditorDocument>;

  setDocument: (doc: TaskEditorDocument) => void;
  resetDocument: (activityTitle: string) => void;
  setReadOnly: (readOnly: boolean) => void;

  insertNode: (node: TaskNode) => void;
  deleteNode: (id: string) => void;
  replaceNode: (sourceId: string, replacement: TaskNode) => void;
  duplicateNode: (id: string) => void;
  duplicateGroup: (ids: string[]) => void;
  updateNodePositions: (entries: { id: string; position: { x: number; y: number } }[]) => void;
  updateNodeDimensions: (entries: { id: string; width: number; height: number }[]) => void;
  updateTextNodeChildren: (id: string, children: BlockChildNode[]) => void;
  updateMathNodeValue: (id: string, value: string) => void;

  /** Answer definition management (document.inputs[]). */
  addInputDefinition: (input: TaskInputDefinition) => void;
  updateInputDefinition: (answerId: string, patch: Partial<TaskInputDefinition>) => void;
  removeInputDefinition: (answerId: string) => void;

  selectNode: (id: string | null) => void;
  selectManyNodes: (ids: string[]) => void;
  toggleSelection: (id: string) => void;
  selectAll: () => void;
  clearSelection: () => void;
  /** Select an answer by its ID (sets selectedAnswerId, clears node selection). */
  selectAnswer: (id: string | null) => void;
  focusNode: (id: string | null) => void;
  /** Merge all selected TEXT nodes into a single node. */
  mergeSelectedTextNodes: () => void;

  setTitle: (title: string) => void;
  setQuestionText: (text: string) => void;
  setExplanation: (text: string) => void;

  /** Undo/redo at the document level. */
  undo: () => void;
  redo: () => void;
  beginHistoryTransaction: () => void;
  commitHistoryTransaction: () => void;

  updateExpectedVersion: (expectedVersion: number) => void;
  updateCreatedQuestion: (questionId: string, versionId: string | null, expectedVersion: number) => void;
  setDirty: () => void;
  setSaveState: (state: SaveState) => void;
  setLastError: (error: string | null) => void;
  markClean: () => void;
}

function findNextNodeId(nodes: readonly TaskNode[], prefix: string): string {
  let max = 0;
  for (const n of nodes) {
    if (n.id.startsWith(prefix)) {
      const num = parseInt(n.id.slice(prefix.length), 10);
      if (Number.isInteger(num) && num > max) max = num;
    }
  }
  return `${prefix}${max + 1}`;
}

export const useTaskEditorStore = createWithEqualityFn<TaskEditorState>((set) => ({
  document: createEmptyDocument(''),
  selectedNodeId: null,
  selectedNodeIds: [],
  selectedAnswerId: null,
  focusedNodeId: null,
  isDirty: false,
  revision: 0,
  saveState: 'idle',
  lastError: null,
  readOnly: false,
  history: historyManager.resetTo(createEmptyDocument('')),

  setDocument: (doc) =>
    set({
      document: doc,
      isDirty: false,
      revision: 0,
      saveState: 'idle',
      lastError: null,
      selectedNodeId: null,
      selectedNodeIds: [],
      selectedAnswerId: null,
      focusedNodeId: null,
      history: historyManager.resetTo(doc),
    }),

  resetDocument: (activityTitle) => {
    const empty = createEmptyDocument(activityTitle);
    set({
      document: empty,
      isDirty: false,
      revision: 0,
      saveState: 'idle',
      lastError: null,
      selectedNodeId: null,
      selectedNodeIds: [],
      selectedAnswerId: null,
      focusedNodeId: null,
      history: historyManager.resetTo(empty),
    });
  },

  setReadOnly: (readOnly) =>
    set((state) => {
      const focusedNodeId = readOnly ? null : state.focusedNodeId;
      if (state.readOnly === readOnly && state.focusedNodeId === focusedNodeId) return state;
      return { readOnly, focusedNodeId };
    }),

  insertNode: (node) =>
    set((state) => {
      if (state.readOnly) return {};
      const nextDocument = {
        ...state.document,
        nodes: [...state.document.nodes, node],
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  deleteNode: (id) =>
    set((state) => {
      if (state.readOnly) return {};
      const exists = state.document.nodes.some((n) => n.id === id);
      if (!exists) return {} as Partial<TaskEditorState>;

      // Collect IDs to remove: the node itself, plus any TEXT nodes whose
      // parentQuestionId references a MATH node being deleted.
      const idsToRemove = new Set<string>([id]);
      const targetNode = state.document.nodes.find((n) => n.id === id);
      if (targetNode?.type === 'MATH') {
        for (const n of state.document.nodes) {
          if (n.type === 'TEXT' && n.data.parentQuestionId === id) {
            idsToRemove.add(n.id);
          }
        }
      }

      const remainingNodes = state.document.nodes.filter((n) => !idsToRemove.has(n.id));

      // Also clean up input definitions whose answer IDs are no longer referenced
      const activeAnswerIds = new Set<string>();
      for (const n of remainingNodes) {
        if (n.type === 'TEXT') {
          for (const child of n.data.children) {
            if (child.type === 'paragraph') {
              for (const inline of child.children) {
                if (inline.type === 'inline-answer') activeAnswerIds.add(inline.id);
              }
            }
          }
        }
      }
      const remainingInputs = state.document.inputs.filter((i) => activeAnswerIds.has(i.id));

      const nextDocument = {
        ...state.document,
        nodes: remainingNodes,
        inputs: remainingInputs,
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedNodeId: idsToRemove.has(state.selectedNodeId ?? '') ? null : state.selectedNodeId,
        selectedNodeIds: state.selectedNodeIds.filter((nid) => !idsToRemove.has(nid)),
        focusedNodeId: idsToRemove.has(state.focusedNodeId ?? '') ? null : state.focusedNodeId,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  replaceNode: (sourceId, replacement) =>
    set((state) => {
      if (state.readOnly) return {};
      const sourceExists = state.document.nodes.some((n) => n.id === sourceId);
      if (!sourceExists) return {} as Partial<TaskEditorState>;

      const duplicateExists = state.document.nodes.some(
        (n) => n.id === replacement.id && n.id !== sourceId,
      );
      if (duplicateExists) return {} as Partial<TaskEditorState>;

      const nodes = state.document.nodes.map((n) =>
        n.id === sourceId ? replacement : n,
      );
      const nextDocument = { ...state.document, nodes };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedNodeId: state.selectedNodeId === sourceId ? replacement.id : state.selectedNodeId,
        selectedNodeIds: state.selectedNodeIds.map((nid) => (nid === sourceId ? replacement.id : nid)),
        focusedNodeId: state.focusedNodeId === sourceId ? replacement.id : state.focusedNodeId,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  duplicateNode: (id) =>
    set((state) => {
      if (state.readOnly) return {};
      const original = state.document.nodes.find((n) => n.id === id);
      if (!original) return {} as Partial<TaskEditorState>;

      const nodes = state.document.nodes;
      const position = { x: original.position.x + 40, y: original.position.y + 40 };

      if (original.type === 'MATH') {
        const newId = findNextNodeId(nodes, 'math_');
        const newNode: TaskMathNode = {
          id: newId,
          type: 'MATH',
          position,
          data: { value: original.data.value },
        };
        const nextDocument = { ...state.document, nodes: [...nodes, newNode] };
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument),
          selectedNodeId: newId,
          selectedNodeIds: [newId],
          isDirty: true,
          revision: state.revision + 1,
        };
      }

      const newId = findNextNodeId(nodes, 'text_');
      const newNode: TaskTextNode = {
        id: newId,
        type: 'TEXT',
        position,
        data: { children: cloneBlockChildren(original.data.children) },
      };
      const nextDocument = { ...state.document, nodes: [...nodes, newNode] };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedNodeId: newId,
        selectedNodeIds: [newId],
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  duplicateGroup: (ids) =>
    set((state) => {
      if (state.readOnly || ids.length === 0) return {};

      const originals = ids
        .map((id) => state.document.nodes.find((n) => n.id === id))
        .filter((n): n is TaskNode => n != null);
      if (originals.length === 0) return {} as Partial<TaskEditorState>;

      const minY = Math.min(...originals.map((n) => n.position.y));
      const maxY = Math.max(...originals.map((n) => n.position.y));
      const groupHeight = maxY - minY;
      const GROUP_GAP = 60;
      const offsetY = groupHeight + GROUP_GAP;

      const newNodes: TaskNode[] = [];
      const allNodes = state.document.nodes;

      for (const original of originals) {
        const position = { x: original.position.x, y: original.position.y + offsetY };

        if (original.type === 'MATH') {
          const newId = findNextNodeId(allNodes.concat(newNodes), 'math_');
          newNodes.push({
            id: newId,
            type: 'MATH',
            position,
            data: { value: original.data.value },
          });
        } else {
          const newId = findNextNodeId(allNodes.concat(newNodes), 'text_');
          newNodes.push({
            id: newId,
            type: 'TEXT',
            position,
            data: { children: cloneBlockChildren(original.data.children) },
          });
        }
      }

      const lastNew = newNodes[newNodes.length - 1];
      const nextDocument = { ...state.document, nodes: [...state.document.nodes, ...newNodes] };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedNodeId: lastNew.id,
        selectedNodeIds: newNodes.map((n) => n.id),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateNodePositions: (entries) =>
    set((state) => {
      if (state.readOnly) return {};
      const posMap = new Map(entries.map((e) => [e.id, e.position]));
      let changed = false;
      const nodes = state.document.nodes.map((n) => {
        const pos = posMap.get(n.id);
        if (!pos) return n;
        if (pos.x === n.position.x && pos.y === n.position.y) return n;
        changed = true;
        return { ...n, position: { x: pos.x, y: pos.y } };
      });
      if (!changed) return {} as Partial<TaskEditorState>;
      const nextDocument = { ...state.document, nodes };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateNodeDimensions: (entries) =>
    set((state) => {
      if (state.readOnly) return {};
      const dimMap = new Map(entries.map((e) => [e.id, { width: e.width, height: e.height }]));
      let changed = false;
      const nodes = state.document.nodes.map((n) => {
        const dim = dimMap.get(n.id);
        if (!dim) return n;
        if (n.width === dim.width && n.height === dim.height) return n;
        changed = true;
        return { ...n, width: dim.width, height: dim.height };
      });
      if (!changed) return {} as Partial<TaskEditorState>;
      const nextDocument = { ...state.document, nodes };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateTextNodeChildren: (id, children) =>
    set((state) => {
      if (state.readOnly) return {};
      const idx = state.document.nodes.findIndex((n) => n.id === id && n.type === 'TEXT');
      if (idx === -1) return {} as Partial<TaskEditorState>;
      const nextDocument = {
        ...state.document,
        nodes: state.document.nodes.map((n, i) =>
          i === idx ? { ...n, data: { ...n.data, children: cloneBlockChildren(children) } } as TaskTextNode : n,
        ),
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateMathNodeValue: (id, value) =>
    set((state) => {
      if (state.readOnly) return {};
      const idx = state.document.nodes.findIndex((n) => n.id === id && n.type === 'MATH');
      if (idx === -1) return {} as Partial<TaskEditorState>;
      const nextDocument = {
        ...state.document,
        nodes: state.document.nodes.map((n, i) =>
          i === idx ? { ...n, data: { value } } as TaskMathNode : n,
        ),
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  addInputDefinition: (input) =>
    set((state) => {
      if (state.readOnly) return {};
      const exists = state.document.inputs.some((i) => i.id === input.id);
      if (exists) return {} as Partial<TaskEditorState>;
      const nextDocument = {
        ...state.document,
        inputs: [...state.document.inputs, input],
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  updateInputDefinition: (answerId, patch) =>
    set((state) => {
      if (state.readOnly) return {};
      const idx = state.document.inputs.findIndex((i) => i.id === answerId);
      if (idx === -1) return {} as Partial<TaskEditorState>;
      const clonedPatch = {
        ...patch,
        ...(patch.correctAnswers != null ? { correctAnswers: [...patch.correctAnswers] } : {}),
      };
      const nextDocument = {
        ...state.document,
        inputs: state.document.inputs.map((inp, i) =>
          i === idx ? { ...inp, ...clonedPatch } : inp,
        ),
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  removeInputDefinition: (answerId) =>
    set((state) => {
      if (state.readOnly) return {};
      const exists = state.document.inputs.some((i) => i.id === answerId);
      if (!exists) return {} as Partial<TaskEditorState>;
      const nextDocument = {
        ...state.document,
        inputs: state.document.inputs.filter((i) => i.id !== answerId),
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedAnswerId: state.selectedAnswerId === answerId ? null : state.selectedAnswerId,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  selectNode: (id) =>
    set((state) => ({
      selectedNodeId: id,
      selectedNodeIds: id ? [id] : [],
      selectedAnswerId: state.selectedAnswerId,
    })),

  selectManyNodes: (ids) =>
    set((state) => {
      const existingIds = new Set(state.document.nodes.map((n) => n.id));
      const validIds = Array.from(new Set(ids.filter((id) => existingIds.has(id))));
      return {
        selectedNodeIds: validIds,
        selectedNodeId: validIds.length > 0 ? validIds[validIds.length - 1] : null,
        selectedAnswerId: null,
      };
    }),

  toggleSelection: (id) =>
    set((state) => {
      const idx = state.selectedNodeIds.indexOf(id);
      let nextIds: string[];

      if (idx === -1) {
        nextIds = [...state.selectedNodeIds, id];
      } else {
        nextIds = state.selectedNodeIds.filter((nid) => nid !== id);
      }

      let nextActiveId = state.selectedNodeId;
      if (idx !== -1 && state.selectedNodeId === id) {
        nextActiveId = nextIds.length > 0 ? nextIds[nextIds.length - 1] : null;
      } else if (idx === -1) {
        nextActiveId = id;
      }

      return {
        selectedNodeIds: nextIds,
        selectedNodeId: nextActiveId,
        selectedAnswerId: null,
      };
    }),

  selectAll: () =>
    set((state) => {
      const allIds = state.document.nodes.map((n) => n.id);
      if (allIds.length === 0) return { selectedNodeIds: [], selectedNodeId: null };
      const keepActive = state.selectedNodeId != null && allIds.includes(state.selectedNodeId);
      return {
        selectedNodeIds: allIds,
        selectedNodeId: keepActive ? state.selectedNodeId : allIds[allIds.length - 1],
        selectedAnswerId: null,
      };
    }),

  clearSelection: () =>
    set({ selectedNodeId: null, selectedNodeIds: [], selectedAnswerId: null }),

  selectAnswer: (answerId) =>
    set({
      selectedAnswerId: answerId,
      selectedNodeId: null,
      selectedNodeIds: [],
    }),

  focusNode: (id) =>
    set((state) => ({
      focusedNodeId: id,
      selectedAnswerId: state.selectedAnswerId,
    })),

  mergeSelectedTextNodes: () =>
    set((state) => {
      if (state.readOnly) return {};
      const selectedIds = state.selectedNodeIds;
      if (selectedIds.length < 2) return {};

      const textNodesToMerge = state.document.nodes.filter(
        (n): n is TaskTextNode => selectedIds.includes(n.id) && n.type === 'TEXT',
      );
      if (textNodesToMerge.length < 2) return {};

      // Sort by visual left position on screen (DOM rect), fallback to position.x
      textNodesToMerge.sort((a, b) => {
        const elA = document.querySelector(`[data-block-id="${a.id}"]`);
        const elB = document.querySelector(`[data-block-id="${b.id}"]`);
        const leftA = elA ? elA.getBoundingClientRect().left : (a.position?.x ?? 0);
        const leftB = elB ? elB.getBoundingClientRect().left : (b.position?.x ?? 0);
        return leftA - leftB;
      });

      const mergedInlineChildren: InlineNode[] = [];
      textNodesToMerge.forEach((node, index) => {
        for (const child of node.data.children) {
          if (child.type === 'paragraph') {
            mergedInlineChildren.push(...child.children);
          } else if (child.type === 'text' || child.type === 'link' || child.type === 'inline-answer' || child.type === 'inline-highlight' || child.type === 'inline-icon') {
            // Only inline nodes are valid here; skip lists and other block-level nodes
            mergedInlineChildren.push(child);
          }
          // Note: ListNode and other block-level nodes are not supported in task editor inline context
        }
        if (index < textNodesToMerge.length - 1) {
          mergedInlineChildren.push({ type: 'text', text: ' ' });
        }
      });

      const firstNode = textNodesToMerge[0];
      const mergedNode: TaskTextNode = {
        ...firstNode,
        data: {
          ...firstNode.data,
          children: [{ type: 'paragraph', children: mergedInlineChildren }],
        },
      };

      const removedIds = new Set(textNodesToMerge.map((n) => n.id));
      const remainingNodes = state.document.nodes.filter(
        (n) => !removedIds.has(n.id),
      );

      const nextDocument = {
        ...state.document,
        nodes: [...remainingNodes, mergedNode],
      };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedNodeId: firstNode.id,
        selectedNodeIds: [firstNode.id],
        selectedAnswerId: null,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setTitle: (title) =>
    set((state) => {
      if (state.readOnly) return {};
      const nextDocument = { ...state.document, title };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setQuestionText: (text) =>
    set((state) => {
      if (state.readOnly) return {};
      const nextDocument = { ...state.document, questionText: text };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  setExplanation: (text) =>
    set((state) => {
      if (state.readOnly) return {};
      const nextDocument = { ...state.document, explanation: text };
      return {
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  undo: () =>
    set((state) => {
      const result = historyManager.undo();
      if (result.snapshot == null) return state;
      const present = new Set(result.snapshot.nodes.map((n) => n.id));
      return {
        document: result.snapshot,
        history: result.state,
        selectedNodeId: state.selectedNodeId != null && present.has(state.selectedNodeId) ? state.selectedNodeId : null,
        selectedNodeIds: state.selectedNodeIds.filter((id) => present.has(id)),
        focusedNodeId: state.focusedNodeId != null && present.has(state.focusedNodeId) ? state.focusedNodeId : null,
        selectedAnswerId: null,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  redo: () =>
    set((state) => {
      const result = historyManager.redo();
      if (result.snapshot == null) return state;
      const present = new Set(result.snapshot.nodes.map((n) => n.id));
      return {
        document: result.snapshot,
        history: result.state,
        selectedNodeId: state.selectedNodeId != null && present.has(state.selectedNodeId) ? state.selectedNodeId : null,
        selectedNodeIds: state.selectedNodeIds.filter((id) => present.has(id)),
        focusedNodeId: state.focusedNodeId != null && present.has(state.focusedNodeId) ? state.focusedNodeId : null,
        selectedAnswerId: null,
        isDirty: true,
        revision: state.revision + 1,
      };
    }),

  beginHistoryTransaction: () => historyManager.beginTransaction(),

  commitHistoryTransaction: () =>
    set((state) => {
      const nextHistory = historyManager.commitTransaction();
      if (nextHistory === state.history) return state;
      return { history: nextHistory };
    }),

  updateExpectedVersion: (expectedVersion) =>
    set((state) => ({
      document: { ...state.document, expectedVersion },
      isDirty: false,
      lastError: null,
    })),

  updateCreatedQuestion: (questionId, versionId, expectedVersion) =>
    set((state) => ({
      document: { ...state.document, questionId, versionId, expectedVersion },
      isDirty: false,
      lastError: null,
    })),

  setDirty: () =>
    set((state) => {
      if (state.readOnly) return {};
      return { isDirty: true };
    }),

  setSaveState: (saveState) => set({ saveState }),
  setLastError: (error) => set({ lastError: error }),
  markClean: () => set({ isDirty: false, saveState: 'idle', lastError: null }),
}));

export function useTaskEditorBlocks() {
  return useTaskEditorStore(useShallow((s) => s.document.nodes));
}

export function useTaskEditorSelectedIds() {
  return useTaskEditorStore(useShallow((s) => s.selectedNodeIds));
}

export function useTaskEditorFocusedBlockId() {
  return useTaskEditorStore((s) => s.focusedNodeId);
}

export function useTaskEditorDocument() {
  return useTaskEditorStore((s) => s.document);
}

export function useTaskEditorRevision() {
  return useTaskEditorStore((s) => s.revision);
}

export function useTaskEditorSaveState() {
  return useTaskEditorStore((s) => s.saveState);
}

export function useTaskEditorReadOnly() {
  return useTaskEditorStore((s) => s.readOnly);
}

export function useTaskEditorSelectedAnswerId() {
  return useTaskEditorStore((s) => s.selectedAnswerId);
}

export function useTaskEditorHistory() {
  return useTaskEditorStore((s) => s.history);
}

export function useTaskEditorCanUndo() {
  return useTaskEditorStore((s) => s.history.past.length > 0);
}

export function useTaskEditorCanRedo() {
  return useTaskEditorStore((s) => s.history.future.length > 0);
}
