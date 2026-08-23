import { createWithEqualityFn } from 'zustand/traditional';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { BLOCK_VERSION, DOCUMENT_SCHEMA_VERSION } from './types';
import type {
  BlockChildNode,
  DrawingBlock,
  DrawingStroke,
  EditorDocument,
  InlineNode,
  LessonBlock,
  LessonBlockType,
} from './types';
import { createBlock } from '../registry/blockRegistry';
import '../registry/index';
import { cloneBlock, cloneBlockChildren, cloneInlineNodes, createBlockId, defaultBlockPosition } from './adapters';
import { inlineNodesHaveContent } from './textAst';
import type { DrawingBlockContent } from './drawing';
import { splitStrokesByEraser } from './drawing';

export const MAX_BLOCKS = 128;

/**
 * Undo/redo history cap for drawing commits (one committed stroke = one
 * history entry; a hard cap keeps memory bounded on long sessions).
 */
export const DRAWING_HISTORY_LIMIT = 100;

/**
 * Editor state — operates exclusively on the editor document model.
 *
 * VALIDATION BOUNDARY:
 *   API payload → adapter/schema validation → `payloadToDocument()` →
 *   validated `EditorDocument` → `setDocument(()`.
 * The store does NOT re-validate against backend JSON Schema and does not
 * hold server/API state (React Query owns it). Its only invariants:
 * `MAX_BLOCKS`, stable UUID ids, immutable updates, no-op for missing ids,
 * read-only blocking.
 *
 * CONTRACTS:
 *   - `revision` increments only on real user mutations (autosave trigger);
 *     `setDocument`/`reset`/selection/focus/`markDirty` never bump it.
 *   - `markDirty()`/`markClean()` are pure UI-state flags and NEVER trigger
 *     autosave (revision is the single autosave driver).
 *   - `moveBlock(id, targetIndex)` guarantees the block ends up exactly at
 *     `targetIndex` (final array index, clamped to [0, blocks.length - 1]);
 *     same-position move is a no-op.
 *   - `updateBlock`/`updateBlockData`/`deleteBlock` are no-ops for unknown
 *     ids — the document reference, blocks array, revision and isDirty stay
 *     untouched.
 *   - `updateBlock`/`updateBlockData` receiving the SAME data reference as
 *     the current block data are full no-ops (identity-based guard — no deep
 *     equality): document, blocks and block references, revision and isDirty
 *     stay untouched. A mutation requires a NEW data object reference.
 *   - `duplicateBlock` deep-clones the data tree (no shared references) and
 *     is a no-op at/above `MAX_BLOCKS` (like every insert path).
 *
 *  - `selectBlock`/`focusBlock`/`clearSelection`/`setReadOnly`/`markDirty`/
 *    `markClean` are UI-only state actions with STRICT no-op semantics: when
 *    the resulting state fully equals the current one the updater returns the
 *    existing state reference, so Zustand skips the notification entirely.
 *
 * TYPING NOTE (updateBlock/updateBlockData): the store API accepts
 * `LessonBlock['data']` — compile-time per-type narrowing would require
 * block-type-carrying ids or per-type overloads; that refactor is deferred.
 * Executors are protected at runtime by existence checks, and editors get
 * their narrowed `data` from the registry definition (typed block prop).
 */

interface EditorState {
  /** Current editor document (immutably replaced on every mutation). */
  document: EditorDocument;
  /**
   * Selected block id (single selection) — drives controls/dialogs.
   * Invariant: `null` or a block id present in `document.blocks`
   * (unknown ids are no-ops).
   */
  selectedBlockId: string | null;
  /**
   * Multi-selection (Task 5): the full set of selected block ids. The editor
   * supports shift-click toggling, marquee and "select all"; the single
   * `selectedBlockId` stays the last-touched (active) entry — the target of
   * Enter-to-edit and double-click editing.
   */
  selectedBlockIds: readonly string[];
  /**
   * Focused block id (keyboard/typing target inside the canvas).
   * Invariant: `null` or a block id present in `document.blocks`
   * (unknown ids are no-ops).
   */
  focusedBlockId: string | null;
  /** True when the document has edits not yet acknowledged as clean. */
  isDirty: boolean;
  /** Incremented on every real user mutation (autosave trigger). */
  revision: number;
  /** Readonly mode (archived lesson / permission gap). */
  readOnly: boolean;
  /**
   * Undo/redo stacks for drawing commits (Pencil tool). Drawings ARE document
   * blocks (`DRAWING`), so a snapshot is the set of DRAWING document blocks
   * present BEFORE a commit/deletion; undo/redo swaps them back into
   * `document.blocks` (one committed stroke, or one drawing deletion, = one
   * snapshot entry). In-memory only — reloads drop the history, exactly like
   * the document's own (absent) undo.
   */
  drawingPast: DrawingBlock[][];
  drawingFuture: DrawingBlock[][];
}

interface EditorActions {
  /**
   * Replace the whole document with an ALREADY validated `EditorDocument`
   * (from `payloadToDocument` in the data layer). Keeps `revision`
   * untouched, marks the document clean. Selection/focus survive only if
   * the ids still exist in the new document.
   */
  setDocument: (document: EditorDocument) => void;
  reset: () => void;
  /** Entering readonly blocks all mutations and releases the edit focus. */
  setReadOnly: (readOnly: boolean) => void;

  insertBlock: (type: LessonBlockType, atIndex?: number) => string | null;
  insertBlockAt: (type: LessonBlockType, index: number) => string | null;
  updateBlock: (id: string, patch: (data: LessonBlock['data']) => LessonBlock['data']) => void;
  updateBlockData: (id: string, data: LessonBlock['data']) => void;
  /**
   * Commit spatial positions of one or more blocks (drag stop, MATH insertion
   * drop, conversion placement, stroke origin). `position` is part of the
   * canonical document, so this is a real document mutation: ONE revision
   * bump for the whole batch (one autosave). Unknown ids are dropped; a batch
   * where no position actually changed is a full no-op (no revision bump).
   * Callers commit the FINAL position of a gesture — never per animation
   * frame (live drag frames stay in the canvas layout overlay).
   */
  setBlockPositions: (entries: ReadonlyArray<{ id: string; x: number; y: number }>) => void;
  deleteBlock: (id: string) => void;
  duplicateBlock: (id: string) => void;
  /**
   * Move a block so that its final array index equals `targetIndex`.
   * `targetIndex` is the final array index AFTER the operation
   * (`document.blocks[targetIndex].id === id` on success). Out-of-range
   * values are clamped to `[0, blocks.length - 1]`. Same-position moves
   * (including after clamping) are no-ops, as are unknown ids and readonly.
   */
  moveBlock: (id: string, toIndex: number) => void;
  moveBlockBy: (id: string, delta: -1 | 1) => void;
  /** Set selection. `null` clears; unknown ids are NO-OPs (no dangling references, no state update). */
  selectBlock: (id: string | null) => void;
  /** Shift-click toggle: add the id to the selection, or remove it when already present. */
  toggleSelectBlock: (id: string) => void;
  /** Select every block in the document (Cmd/Ctrl+A). */
  selectAllBlocks: () => void;
  /** Replace the whole selection with the given ids (marquee); unknown ids are dropped. */
  selectManyBlocks: (ids: readonly string[]) => void;
  /** Delete every currently selected block in one revision bump. */
  deleteSelected: () => void;
  /** Set focus. `null` clears; unknown ids are NO-OPs (no dangling references, no state update). */
  focusBlock: (id: string | null) => void;
  /**
   * Convert a TEXT block selection OR caret paragraph into a MATH block (one
   * atomic operation). `before`/`after` are the split TEXT children around
   * the conversion, `latex` the parsed formula. With `mode: 'paragraph'` the
   * parts are COMPLETE sibling paragraphs (caret conversion, no selection)
   * and are kept verbatim; with the default 'selection' mode a part is merged
   * back around the MATH ONLY when it is an inline fragment of the split
   * source paragraph (`mergeBefore`/`mergeAfter` from the split) — parts that
   * are complete sibling paragraphs (selection covering a whole paragraph)
   * are kept verbatim too. In ONE transaction (single revision → single
   * autosave): the source TEXT keeps `before` (or `after` when the conversion
   * started at the block beginning), a MATH block is inserted next to it, and
   * a fully emptied TEXT is dropped unless it is the document's only block.
   * Returns the new MATH block id (or null: unknown source, readOnly,
   * MAX_BLOCKS).
   */
  convertTextToMath: (
    sourceId: string,
    before: BlockChildNode[],
    after: BlockChildNode[],
    latex: string,
    mode?: 'selection' | 'paragraph',
    mergeBefore?: boolean,
    mergeAfter?: boolean,
  ) => string | null;
  /**
   * Convert a TEXT block selection into a HEADING block (one atomic
   * operation, the «Заголовок» palette action with an active text
   * selection). `before`/`after` are the split TEXT children around the
   * selection, `selected` the selected inline nodes (marks preserved). In
   * ONE transaction (single revision → single autosave): the source block
   * BECOMES the heading in place (same id → canvas position and layout are
   * kept), and the before/after parts are inserted around it as NEW TEXT
   * blocks (fresh ids). Empty parts are dropped. Returns the heading id and
   * the ids of the extra TEXT blocks (for layouting), or null: unknown
   * source, readOnly, MAX_BLOCKS.
   */
  convertTextSelectionToHeading: (
    sourceId: string,
    before: BlockChildNode[],
    after: BlockChildNode[],
    selected: InlineNode[],
  ) => { headingId: string; extraIds: string[] } | null;
  /** Clear selection and focus. Full no-op when both are already null. */
  clearSelection: () => void;
  /** UI/state marker ONLY — does not bump `revision`. No-op when already dirty. */
  markDirty: () => void;
  /** UI/state marker ONLY — does not bump `revision`. No-op when already clean. */
  markClean: () => void;

  /**
   * Commit ONE finished stroke (pointerup): appends the stroke to the lesson's
   * DRAWING document block (creating it on the first stroke — one drawing
   * block per drawing, stable block id). Selects the drawing. One commit = one
   * undo/redo history entry — a stroke is never committed per pointermove.
   * Bumps `revision` (the autosave trigger): the ink is now document content.
   * Returns the drawing block id (or null when readonly).
   */
  commitDrawingStroke: (stroke: DrawingStroke) => string | null;
  /** Delete one drawing block (hover delete button / selection delete). One history entry. */
  deleteDrawing: (id: string) => void;
  /**
   * Erase portions of strokes along the eraser path.  Each stroke is
   * independently split: surviving contiguous segments become new strokes
   * (same color/width, new UUIDs).  Fully erased strokes are removed.
   * When ALL strokes are erased the DRAWING block is removed from the
   * document.  One history entry per call.  Origin and layout position
   * are NOT recalculated — remaining strokes keep their flow coordinates.
   */
  eraseDrawingAlongPath: (
    drawingId: string,
    eraserPath: readonly { x: number; y: number }[],
    eraserRadius: number,
  ) => void;
  /** Undo the last drawing commit/deletion (Cmd/Ctrl+Z on the canvas). */
  undoDrawing: () => void;
  /** Redo the last undone drawing commit (Cmd/Ctrl+Shift+Z on the canvas). */
  redoDrawing: () => void;
  /**
   * One-way migration of the LEGACY localStorage drawing overlay into
   * document blocks (pre-block builds). Idempotent per block id: drawings
   * already present as DRAWING blocks keep their document strokes, missing
   * legacy strokes are appended (deduped by stroke id). No-ops when readonly
   * or nothing to migrate; bumps `revision` once when anything changed so the
   * migrated ink reaches the backend through the regular autosave.
   */
  mergeLegacyDrawings: (drawings: readonly DrawingBlockContent[]) => void;
}

export interface EditorStore extends EditorState, EditorActions {}

export function emptyDocument(): EditorDocument {
  return { schemaVersion: DOCUMENT_SCHEMA_VERSION, blocks: [] };
}

function makeInitialState(): EditorState {
  return {
    document: emptyDocument(),
    selectedBlockId: null,
    selectedBlockIds: [],
    focusedBlockId: null,
    isDirty: false,
    revision: 0,
    readOnly: false,
    drawingPast: [],
    drawingFuture: [],
  };
}

/**
 * Immutable data replacement for a single block. The block object is recreated,
 * the block's `type` discriminant is preserved (no unrelated data flood).
 */
function replaceBlockData(block: LessonBlock, data: LessonBlock['data']): LessonBlock {
  return data === block.data ? block : ({ ...block, data } as LessonBlock);
}

/** History push helper: appends the current snapshot, capped at the limit. */
function pushHistory(stack: readonly DrawingBlock[][], snapshot: readonly DrawingBlock[]): DrawingBlock[][] {
  const next = [...stack, [...snapshot]];
  return next.length > DRAWING_HISTORY_LIMIT ? next.slice(next.length - DRAWING_HISTORY_LIMIT) : next;
}

/** Deep-copies the DRAWING document blocks (history snapshots share no refs). */
function snapshotDrawings(blocks: readonly LessonBlock[]): DrawingBlock[] {
  return blocks
    .filter((block): block is DrawingBlock => block.type === 'DRAWING')
    .map((block) => ({
      ...block,
      data: {
        strokes: block.data.strokes.map((stroke) => ({
          ...stroke,
          points: stroke.points.map((point) => ({ ...point })),
        })),
      },
    }));
}

/**
 * Restores the given drawing snapshot into the document: non-drawing blocks
 * keep their order, the drawing blocks are replaced by the snapshot (appended
 * after the other blocks). Used by undo/redo.
 */
function restoreDrawings(blocks: readonly LessonBlock[], snapshots: readonly DrawingBlock[]): LessonBlock[] {
  return [...blocks.filter((block) => block.type !== 'DRAWING'), ...snapshots];
}

/** Selection filter: keeps only ids that still exist as document blocks. */
function pruneSelection(
  ids: readonly string[],
  blocks: readonly LessonBlock[],
): { selectedBlockIds: readonly string[]; selectedBlockId: string | null } {
  const present = new Set(blocks.map((block) => block.id));
  const selectedBlockIds = ids.filter((id) => present.has(id));
  return {
    selectedBlockIds,
    selectedBlockId: selectedBlockIds.length > 0 ? selectedBlockIds[selectedBlockIds.length - 1] : null,
  };
}

/** Meaningful content check over split TEXT children (paragraphs + inline). */
export function blockChildrenHaveContent(children: readonly BlockChildNode[]): boolean {
  for (const child of children) {
    if (child.type === 'paragraph') {
      if (inlineNodesHaveContent(child.children)) return true;
    } else if (inlineNodesHaveContent([child])) return true;
  }
  return false;
}

export const useEditorStore = createWithEqualityFn<EditorStore>()(
  (set, get) => ({
    ...makeInitialState(),

    setDocument: (document) =>
      set((state) => {
        const present = new Set(document.blocks.map((block) => block.id));
        return {
          document,
          selectedBlockId:
            state.selectedBlockId != null && present.has(state.selectedBlockId) ? state.selectedBlockId : null,
          selectedBlockIds: state.selectedBlockIds.filter((id) => present.has(id)),
          focusedBlockId:
            state.focusedBlockId != null && present.has(state.focusedBlockId) ? state.focusedBlockId : null,
          isDirty: false,
          revision: state.revision,
        };
      }),

    reset: () => set(makeInitialState()),

    setReadOnly: (readOnly) =>
      set((state) => {
        // Strict no-op when the requested state already fully matches:
        // readOnly flag equal AND the resulting focus is identical.
        const focusedBlockId = readOnly ? null : state.focusedBlockId;
        if (state.readOnly === readOnly && state.focusedBlockId === focusedBlockId) return state;
        return { readOnly, focusedBlockId };
      }),

    insertBlock: (type, atIndex) => {
      const inserted = get().insertBlockAt(type, atIndex ?? get().document.blocks.length);
      return inserted;
    },

    insertBlockAt: (type, index) => {
      const state = get();
      if (state.readOnly || state.document.blocks.length >= MAX_BLOCKS) return null;
      const block = createBlock(type);
      const blocks = [...state.document.blocks];
      const at = Math.max(0, Math.min(index, blocks.length));
      blocks.splice(at, 0, block);
      set({
        document: { ...state.document, blocks },
        selectedBlockId: block.id,
        selectedBlockIds: [block.id],
        isDirty: true,
        revision: state.revision + 1,
      });
      return block.id;
    },

    updateBlock: (id, patch) => {
      const state = get();
      if (state.readOnly) return;
      const target = state.document.blocks.find((block) => block.id === id);
      if (!target) return;
      const data = patch(target.data);
      if (data === target.data) return; // same data reference → full no-op
      const blocks = state.document.blocks.map((block) => (block.id === id ? replaceBlockData(block, data) : block));
      set({ document: { ...state.document, blocks }, isDirty: true, revision: state.revision + 1 });
    },

    updateBlockData: (id, data) => {
      const state = get();
      if (state.readOnly) return;
      const target = state.document.blocks.find((block) => block.id === id);
      if (!target) return; // unknown id → no-op
      if (data === target.data) return; // same data reference → full no-op
      const blocks = state.document.blocks.map((block) => (block.id === id ? replaceBlockData(block, data) : block));
      set({ document: { ...state.document, blocks }, isDirty: true, revision: state.revision + 1 });
    },

    setBlockPositions: (entries) => {
      const state = get();
      if (state.readOnly) return;
      if (entries.length === 0) return;
      const positionById = new Map(entries.map((entry) => [entry.id, { x: entry.x, y: entry.y }]));
      let changed = false;
      const blocks = state.document.blocks.map((block) => {
        const next = positionById.get(block.id);
        if (next == null) return block;
        if (block.position.x === next.x && block.position.y === next.y) return block;
        changed = true;
        return { ...block, position: { x: next.x, y: next.y } };
      });
      if (!changed) return; // every position already equals the requested one
      set({ document: { ...state.document, blocks }, isDirty: true, revision: state.revision + 1 });
    },

    deleteBlock: (id) => {
      const state = get();
      if (state.readOnly) return;
      if (!state.document.blocks.some((block) => block.id === id)) return; // unknown id → no-op
      const blocks = state.document.blocks.filter((block) => block.id !== id);
      set({
        document: { ...state.document, blocks },
        selectedBlockId: state.selectedBlockId === id ? null : state.selectedBlockId,
        selectedBlockIds: state.selectedBlockIds.filter((selectedId) => selectedId !== id),
        focusedBlockId: state.focusedBlockId === id ? null : state.focusedBlockId,
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    duplicateBlock: (id) => {
      const state = get();
      if (state.readOnly) return;
      const index = state.document.blocks.findIndex((block) => block.id === id);
      if (index < 0) return;
      if (state.document.blocks.length >= MAX_BLOCKS) return; // store invariant: never exceed MAX_BLOCKS
      const source = state.document.blocks[index];
      const blocks = [...state.document.blocks];
      // Deep clone: the copy owns an independent data tree (no shared refs).
      const copy: LessonBlock = { ...cloneBlock(source), id: createBlockId() };
      blocks.splice(index + 1, 0, copy);
      set({
        document: { ...state.document, blocks },
        selectedBlockId: copy.id,
        selectedBlockIds: [copy.id],
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    moveBlock: (id, toIndex) => {
      const state = get();
      if (state.readOnly) return;
      const blocks = [...state.document.blocks];
      const fromIndex = blocks.findIndex((block) => block.id === id);
      if (fromIndex < 0) return;
      const maxIndex = blocks.length - 1;
      const at = Math.max(0, Math.min(toIndex, maxIndex));
      if (at === fromIndex) return;
      const [moved] = blocks.splice(fromIndex, 1);
      blocks.splice(at, 0, moved);
      set({ document: { ...state.document, blocks }, isDirty: true, revision: state.revision + 1 });
    },

    moveBlockBy: (id, delta) => {
      const state = get();
      const index = state.document.blocks.findIndex((block) => block.id === id);
      if (index < 0) return;
      const target = index + delta;
      if (target < 0 || target >= state.document.blocks.length) return;
      get().moveBlock(id, target);
    },

    convertTextToMath: (sourceId, before, after, latex, mode = 'selection', mergeBefore = false, mergeAfter = false) => {
      const state = get();
      if (state.readOnly) return null;
      const index = state.document.blocks.findIndex((block) => block.id === sourceId);
      const source = state.document.blocks[index];
      const beforeEmpty = !blockChildrenHaveContent(before);
      const afterEmpty = !blockChildrenHaveContent(after);
      const wholeBlock = beforeEmpty && afterEmpty;
      const removeSource = wholeBlock;
      if (!removeSource && state.document.blocks.length >= MAX_BLOCKS) return null;
      const math = { ...createBlock('MATH'), data: { latex } };
      const blocks = [...state.document.blocks];
      if (removeSource) {
        blocks.splice(index, 1);
        blocks.splice(index, 0, math);
      } else {
        // Paragraph mode (caret conversion, no selection): before/after are
        // COMPLETE sibling paragraphs of the converted paragraph — the TEXT
        // block keeps them verbatim, the MATH replaces exactly one paragraph.
        // Selection mode behaves the same when the parts are NOT inline
        // fragments of the split source paragraph (the selection covered a
        // whole paragraph) — merging whole paragraphs into one line would
        // destroy their separation.
        let sourceChildren: BlockChildNode[];
        if (wholeBlock) {
          // The original TEXT keeps everything that surrounded the selection:
          // content before AND after it, merged back into the single paragraph
          // the selection came from. Only a fully selected block empties it.
          sourceChildren = [];
        } else if (mode === 'paragraph' || (!mergeBefore && !mergeAfter)) {
          sourceChildren = [...cloneBlockChildren(before), ...cloneBlockChildren(after)];
        } else {
          // Inline fragment merge: only the flagged fragments of the split
          // source paragraph are merged into the single paragraph around the
          // MATH; any complete sibling paragraphs after them stay verbatim.
          const beforeInline =
            mergeBefore && before.length > 0 && before[0].type === 'paragraph' ? before[0].children : [];
          const afterInline =
            mergeAfter && after.length > 0 && after[0].type === 'paragraph' ? after[0].children : [];
          // Inline-only merge: the paragraph wrapper expects InlineNode[]
          // (a contextual BlockChildNode[] spread would not type-check).
          sourceChildren = [
            {
              type: 'paragraph',
              children: [...cloneInlineNodes(beforeInline), ...cloneInlineNodes(afterInline)],
            },
            ...cloneBlockChildren(mergeBefore ? before.slice(1) : before),
            ...cloneBlockChildren(mergeAfter ? after.slice(1) : after),
          ];
        }
        blocks.splice(index, 1, { ...source, data: { children: sourceChildren } });
        // When !removeSource we always have partial content — insert MATH
        // after the TEXT if before is non-empty (preserving order), else before it.
        const keepBefore = !beforeEmpty;
        const insertAt = keepBefore || wholeBlock ? index + 1 : index;
        blocks.splice(insertAt, 0, math);
      }
      set({
        document: { ...state.document, blocks },
        selectedBlockId: math.id,
        selectedBlockIds: [math.id],
        focusedBlockId: null,
        isDirty: true,
        revision: state.revision + 1,
      });
      const sourceStillExists = blocks.some(b => b.id === sourceId);
      return math.id;
    },

    convertTextSelectionToHeading: (sourceId, before, after, selected) => {
      const state = get();
      if (state.readOnly) return null;
      const index = state.document.blocks.findIndex((block) => block.id === sourceId);
      if (index < 0) return null;
      const source = state.document.blocks[index];
      if (source.type !== 'TEXT') return null;
      if (selected.length === 0) return null;
      const beforeEmpty = !blockChildrenHaveContent(before);
      const afterEmpty = !blockChildrenHaveContent(after);
      const extraCount = (beforeEmpty ? 0 : 1) + (afterEmpty ? 0 : 1);
      if (state.document.blocks.length + extraCount > MAX_BLOCKS) return null;
      const extraIds: string[] = [];
      const blocks: LessonBlock[] = [];
      const pushExtra = (children: BlockChildNode[]): void => {
        const text = { ...createBlock('TEXT'), data: { children: cloneBlockChildren(children) } };
        extraIds.push(text.id);
        blocks.push(text);
      };
      if (!beforeEmpty) pushExtra(before);
      // The heading REPLACES the source block in place — same id keeps the
      // canvas position and the saved layout (Task 7, positioning contract).
      blocks.push({
        ...source,
        type: 'HEADING',
        data: { level: 2, children: cloneInlineNodes(selected) },
      });
      if (!afterEmpty) pushExtra(after);
      const headingId = source.id;
      set({
        document: { ...state.document, blocks },
        selectedBlockId: headingId,
        selectedBlockIds: [headingId],
        focusedBlockId: headingId,
        isDirty: true,
        revision: state.revision + 1,
      });
      return { headingId, extraIds };
    },

    selectBlock: (id) =>
      set((state) => {
        if (id !== null) {
          const known = state.document.blocks.some((block) => block.id === id);
          if (!known) return state;
        }
        return { selectedBlockId: id, selectedBlockIds: id == null ? [] : [id] };
      }),
    toggleSelectBlock: (id) =>
      set((state) => {
        const known = state.document.blocks.some((block) => block.id === id);
        if (!known) return state;
        if (state.selectedBlockIds.includes(id)) {
          const remaining = state.selectedBlockIds.filter((selectedId) => selectedId !== id);
          return {
            selectedBlockIds: remaining,
            selectedBlockId: remaining.length > 0 ? remaining[remaining.length - 1] : null,
          };
        }
        return { selectedBlockIds: [...state.selectedBlockIds, id], selectedBlockId: id };
      }),
    selectAllBlocks: () =>
      set((state) => {
        const ids = state.document.blocks.map((block) => block.id);
        if (ids.length === 0) return { selectedBlockIds: [], selectedBlockId: null };
        return { selectedBlockIds: ids, selectedBlockId: ids[ids.length - 1] };
      }),
    selectManyBlocks: (ids) =>
      set((state) => {
        const present = new Set(state.document.blocks.map((block) => block.id));
        const valid = ids.filter((id) => present.has(id));
        if (valid.length === 0) return { selectedBlockIds: [], selectedBlockId: null };
        return { selectedBlockIds: valid, selectedBlockId: valid[valid.length - 1] };
      }),
    deleteSelected: () => {
      const state = get();
      if (state.readOnly) return;
      const ids = state.selectedBlockIds;
      if (ids.length === 0) return;
      const toDelete = new Set(ids);
      const blocks = state.document.blocks.filter((block) => !toDelete.has(block.id));
      if (blocks.length === state.document.blocks.length) return; // unknown ids only → no-op
      const pruned = pruneSelection(state.selectedBlockIds, blocks);
      // A drawing block deleted alongside others is undone like a drawing
      // deletion (Cmd+Z) — the drawing history is the canvas undo.
      const drawingDeleted = state.document.blocks.some(
        (block) => block.type === 'DRAWING' && toDelete.has(block.id),
      );
      set({
        document: { ...state.document, blocks },
        drawingPast: drawingDeleted ? pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)) : state.drawingPast,
        drawingFuture: drawingDeleted ? [] : state.drawingFuture,
        ...pruned,
        focusedBlockId: state.focusedBlockId != null && toDelete.has(state.focusedBlockId) ? null : state.focusedBlockId,
        isDirty: true,
        revision: state.revision + 1,
      });
    },
    focusBlock: (id) =>
      set((state) => {
        if (id !== null && !state.document.blocks.some((block) => block.id === id)) return state;
        return { focusedBlockId: id };
      }),
    clearSelection: () =>
      set((state) => {
        if (state.selectedBlockId === null && state.selectedBlockIds.length === 0 && state.focusedBlockId === null)
          return state;
        return { selectedBlockId: null, selectedBlockIds: [], focusedBlockId: null };
      }),
    markDirty: () => set((state) => (state.isDirty ? state : { isDirty: true })),
    markClean: () => set((state) => (state.isDirty ? { isDirty: false } : state)),

    mergeLegacyDrawings: (drawings) =>
      set((state) => {
        if (state.readOnly) return state;
        if (drawings.length === 0) return state;
        const blocks = [...state.document.blocks];
        const drawingIndexById = new Map(
          blocks.flatMap((block, index): Array<[string, number]> =>
            block.type === 'DRAWING' ? [[block.id, index]] : [],
          ),
        );
        let changed = false;
        for (const legacy of drawings) {
          const existingIndex = drawingIndexById.get(legacy.id);
          if (existingIndex != null) {
            const existing = blocks[existingIndex];
            if (existing.type !== 'DRAWING') continue;
            const existingStrokeIds = new Set(existing.data.strokes.map((stroke) => stroke.id));
            const missing = legacy.strokes.filter((stroke) => !existingStrokeIds.has(stroke.id));
            if (missing.length === 0) continue;
            changed = true;
            blocks[existingIndex] = {
              ...existing,
              data: { strokes: [...existing.data.strokes, ...missing] },
            };
          } else {
            changed = true;
            const block: DrawingBlock = {
              id: legacy.id,
              type: 'DRAWING',
              version: BLOCK_VERSION,
              position: defaultBlockPosition(),
              data: { strokes: [...legacy.strokes] },
            };
            blocks.push(block);
            drawingIndexById.set(block.id, blocks.length - 1);
          }
        }
        if (!changed) return state;
        const pruned = pruneSelection(state.selectedBlockIds, blocks);
        return {
          document: { ...state.document, blocks },
          ...pruned,
          isDirty: true,
          revision: state.revision + 1,
        };
      }),

    commitDrawingStroke: (stroke) => {
      const state = get();
      if (state.readOnly) return null;
      const existing = state.document.blocks.find(
        (block): block is DrawingBlock => block.type === 'DRAWING',
      );
      if (existing == null) {
        // First stroke: create the lesson's DRAWING block (stable id — the
        // node id, layout entry and selection all key on it).
        const drawing: DrawingBlock = {
          id: createBlockId(),
          type: 'DRAWING',
          version: BLOCK_VERSION,
          position: defaultBlockPosition(),
          data: { strokes: [{ ...stroke, id: createBlockId() }] },
        };
        const blocks = [...state.document.blocks, drawing];
        set({
          document: { ...state.document, blocks },
          drawingPast: pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)),
          drawingFuture: [],
          selectedBlockId: drawing.id,
          selectedBlockIds: [drawing.id],
          isDirty: true,
          revision: state.revision + 1,
        });
        return drawing.id;
      }
      // Subsequent strokes append to the SAME drawing block (one block per
      // drawing, V1). The block id and the existing strokes stay untouched.
      const blocks = state.document.blocks.map((block) =>
        block.type === 'DRAWING'
          ? { ...block, data: { strokes: [...block.data.strokes, { ...stroke, id: createBlockId() }] } }
          : block,
      );
      set({
        document: { ...state.document, blocks },
        drawingPast: pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)),
        drawingFuture: [],
        selectedBlockId: existing.id,
        selectedBlockIds: [existing.id],
        isDirty: true,
        revision: state.revision + 1,
      });
      return existing.id;
    },

    deleteDrawing: (id) =>
      set((state) => {
        if (state.readOnly) return state;
        if (!state.document.blocks.some((block) => block.type === 'DRAWING' && block.id === id)) return state;
        const blocks = state.document.blocks.filter((block) => block.id !== id);
        const pruned = pruneSelection(state.selectedBlockIds, blocks);
        return {
          document: { ...state.document, blocks },
          drawingPast: pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)),
          drawingFuture: [],
          ...pruned,
          focusedBlockId: state.focusedBlockId === id ? null : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      }),

    eraseDrawingAlongPath: (drawingId, eraserPath, eraserRadius) =>
      set((state) => {
        if (state.readOnly) return state;
        if (eraserPath.length === 0) return state;
        let changed = false;
        const blocks = state.document.blocks.map((block) => {
          if (block.type !== 'DRAWING' || block.id !== drawingId) return block;
          const newStrokes = splitStrokesByEraser(block.data.strokes, eraserPath, eraserRadius);
          if (newStrokes.length === block.data.strokes.length) {
            // Check actual content — splitting may replace strokes with
            // different point arrays even when count stays the same.
            const same = newStrokes.every(
              (s, i) => s === block.data.strokes[i] || s.points === block.data.strokes[i].points,
            );
            if (same) return block;
          }
          changed = true;
          return { ...block, data: { ...block.data, strokes: newStrokes } };
        });
        if (!changed) return state;
        // If all strokes were erased, remove the DRAWING block entirely.
        const finalBlocks = blocks.some(
          (b) => b.type === 'DRAWING' && b.id === drawingId && b.data.strokes.length > 0,
        )
          ? blocks
          : blocks.filter((b) => !(b.type === 'DRAWING' && b.id === drawingId));
        const pruned = pruneSelection(state.selectedBlockIds, finalBlocks);
        return {
          document: { ...state.document, blocks: finalBlocks },
          drawingPast: pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)),
          drawingFuture: [],
          ...pruned,
          focusedBlockId: state.focusedBlockId === drawingId && !finalBlocks.some((b) => b.id === drawingId)
            ? null
            : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      }),

    undoDrawing: () =>
      set((state) => {
        if (state.drawingPast.length === 0) return state;
        const previous = state.drawingPast[state.drawingPast.length - 1];
        const blocks = restoreDrawings(state.document.blocks, previous);
        const pruned = pruneSelection(state.selectedBlockIds, blocks);
        return {
          document: { ...state.document, blocks },
          drawingPast: state.drawingPast.slice(0, -1),
          drawingFuture: pushHistory(state.drawingFuture, snapshotDrawings(state.document.blocks)),
          ...pruned,
          focusedBlockId:
            state.focusedBlockId != null && !blocks.some((block) => block.id === state.focusedBlockId)
              ? null
              : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      }),

    redoDrawing: () =>
      set((state) => {
        if (state.drawingFuture.length === 0) return state;
        const next = state.drawingFuture[state.drawingFuture.length - 1];
        const blocks = restoreDrawings(state.document.blocks, next);
        const pruned = pruneSelection(state.selectedBlockIds, blocks);
        return {
          document: { ...state.document, blocks },
          drawingPast: pushHistory(state.drawingPast, snapshotDrawings(state.document.blocks)),
          drawingFuture: state.drawingFuture.slice(0, -1),
          ...pruned,
          focusedBlockId:
            state.focusedBlockId != null && !blocks.some((block) => block.id === state.focusedBlockId)
              ? null
              : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      }),
  }),
  Object.is,
);

/* ── Selectors ──────────────────────────────────────────────────────────── */

export function selectEditorDocument(state: EditorStore): EditorDocument {
  return state.document;
}

/** Block list (identity-based): unchanged until a structural op replaces it. */
export function selectEditorBlocks(state: EditorStore): LessonBlock[] {
  return state.document.blocks;
}

/**
 * Per-block selector: re-renders the subscribed component ONLY when that
 * block's object identity changes — other mutations (typing in a sibling,
 * selection moves) keep the old reference and skip the render.
 */
export function useEditorBlock(id: string | null): LessonBlock | undefined {
  return useStore(
    useEditorStore,
    (state) => (id == null ? undefined : state.document.blocks.find((block) => block.id === id)),
  );
}

export function useEditorBlocks(): LessonBlock[] {
  return useStore(useEditorStore, (state) => state.document.blocks);
}

/**
 * Stable block-id list for the canvas map. `useShallow` keeps the previous
 * snapshot when only block DATA changed (ids unchanged), so the canvas shell
 * does not re-render on keystrokes — only the edited block re-renders itself
 * via `useEditorBlock`.
 */
export function useEditorBlockIds(): string[] {
  return useStore(useEditorStore, useShallow((state) => state.document.blocks.map((block) => block.id)));
}

export function useEditorDocument(): EditorDocument {
  return useStore(useEditorStore, (state) => state.document);
}

export function useEditorSelection(): string | null {
  return useStore(useEditorStore, (state) => state.selectedBlockId);
}

/** Full multi-selection set (Task 5). */
export function useEditorSelectionIds(): readonly string[] {
  return useStore(useEditorStore, (state) => state.selectedBlockIds);
}

export function useEditorFocusedBlockId(): string | null {
  return useStore(useEditorStore, (state) => state.focusedBlockId);
}

export function useEditorDirty(): boolean {
  return useStore(useEditorStore, (state) => state.isDirty);
}

export function useEditorReadOnly(): boolean {
  return useStore(useEditorStore, (state) => state.readOnly);
}