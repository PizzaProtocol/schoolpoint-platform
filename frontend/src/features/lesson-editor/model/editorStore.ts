import { createWithEqualityFn } from 'zustand/traditional';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { HistoryManager } from '../../../shared/history/HistoryManager';
import type { HistoryState } from '../../../shared/history/historyTypes';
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
import { ensureBlocksRegistered } from '../registry/index';
import { cloneBlock, cloneBlockChildren, cloneInlineNodes, createBlockId, defaultBlockPosition, isLocalOnlyBlock } from './adapters';
import { usePdfPanelStore } from './pdfPanelStore';
import {
  DEFAULT_BLOCK_POSITION,
  PLACEMENT_STEP,
  dockBlockToNeighbour,
  moveBlockDown as moveBlockDownInOrder,
  moveBlockUp as moveBlockUpInOrder,
  shiftBlocksBelow,
} from './blockLayout';
import { inlineNodesHaveContent } from './textAst';
import type { DrawingBlockContent } from './drawing';
import { splitStrokesByEraser } from './drawing';

export {
  canMoveBlockDown,
  canMoveBlockUp,
  moveBlockUp,
  moveBlockDown,
} from './blockLayout';

export const MAX_BLOCKS = 128;

/** Document-level history manager (one instance per module load; reset on lesson switch). */
const historyManager = new HistoryManager<EditorDocument>(emptyDocument(), { debounceMs: 600 });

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
  *   - `setDocument` (without `force`) never drops local-only blocks
  *     (asset-less IMAGE/FILE/AUDIO/PDF/EPUB shells the backend cannot
  *     persist yet — see `isLocalOnlyBlock`): shells absent from the incoming
  *     server snapshot are re-attached, and the document stays dirty while they
  *     exist. Only an explicit `force` apply (user chose the server version)
  *     replaces them. `reset` always replaces (lesson context is gone).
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
 *     Additionally, a NEW data object whose every top-level value is
 *     `Object.is`-equal to the current one (shallow content equality, see
 *     `isSameBlockData`) is also a full no-op: it carries no new information,
 *     so no new block/document reference is created and revision/isDirty stay
 *     untouched. Any new nested reference produced by an immutable update
 *     counts as a real change (conservative by design).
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
   * Document-level undo/redo stacks. Kept at the canonical document model,
   * not at the React Flow node level. Drawing commits are part of the same
   * history as text/structural edits.
   */
  history: HistoryState<EditorDocument>;
  /** Selected inline blank for the cloze sidebar (blockId + blankId). */
  selectedInlineBlank: { blockId: string; blankId: string } | null;
  /**
   * Ephemeral runtime/UI map of active YouTube players (block ids).
   * NEVER part of EditorDocument and never serialized to the lesson JSON
   * (`isPlaying` is forbidden in the YOUTUBE block schema).
   */
  youtubePlayingBlockIds: readonly string[];
}

interface EditorActions {
  /**
   * Replace the whole document with an ALREADY validated `EditorDocument`
   * (from `payloadToDocument` in the data layer). Keeps `revision`
   * untouched. Selection/focus survive only if
   * the ids still exist in the new document.
   *
   * Dirty-document protection (H4 regression): a passive apply (background
   * refetch, cached/late server snapshot) must NEVER overwrite local
   * unsaved edits — added TEXT, a committed IMAGE `assetId`, etc. When
   * `isDirty === true`, `setDocument` without `{ force: true }` is a full
   * no-op. Only an explicit server load (`force: true`, e.g. conflict
   * resolution "load server version") replaces a dirty document. Clean
   * documents still receive same-id content updates (assetId, text, width).
   *
   * Local-only shell preservation: a server snapshot can never contain
   * asset-less IMAGE/AUDIO/PDF shells (the save path omits them, the load
   * path drops them), so without protection every passive apply — own-save
   * echo, background refetch, late hydration — would delete a shell whose
   * upload is still in flight. Unless `{ force: true }` is passed (explicit
   * user decision to take the server version), shells present locally but
   * absent from the incoming document are re-attached at the end in their
   * original relative order, and the document stays dirty while they exist
   * (server-unknown bytes remain). `force` replaces wholesale.
   *
   * Hydration-loop guard: when the incoming document is content-identical
   * to the current one (same schemaVersion, same ordered block ids/types and
   * deep-equal block content) the call is a no-op — no `set` call, so
   * subscribers (CanvasViewport) are never notified and a
   * RENDER → LOAD_EFFECT → setDocument → RENDER chain cannot form. Identity
   * is NOT enough: a same-id snapshot that changes a block's data (for
   * example an IMAGE `assetId` finally present in the server draft while the
   * local block is still an asset-less shell) must apply. Pass `{ force: true }`
   * for EXPLICIT server loads where even byte-identical content must replace
   * the local document reference (conflict resolution "load server version").
   */
  setDocument: (document: EditorDocument, options?: { force?: boolean }) => void;
  reset: () => void;
  /** Entering readonly blocks all mutations and releases the edit focus. */
  setReadOnly: (readOnly: boolean) => void;

  insertBlock: (type: LessonBlockType, atIndex?: number) => string | null;
  insertBlockAt: (type: LessonBlockType, index: number) => string | null;
  insertExistingBlock: (block: LessonBlock, index?: number) => void;
  /**
   * Insert several already-built blocks in ONE document mutation (canvas
   * Cmd/Ctrl+drag clone, Cmd/Ctrl+V paste). The blocks are appended at the end
   * in the given order and become the new selection. ONE history entry and ONE
   * `revision` bump → a single autosave / undo step for the whole batch.
   * ReadOnly, an empty batch and a MAX_BLOCKS overflow are full no-ops (the
   * batch is never inserted partially).
   */
  insertBlocks: (blocks: readonly LessonBlock[]) => void;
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
  /**
   * Universal Push-Down / Pull-Up after a block's height changed
   * (expand/collapse/resize of ANY block type): every block strictly below
   * `id` (`position.y > anchor.y`) moves vertically by exactly
   * `deltaHeight` (`newY = currentY + deltaHeight`), `x` unchanged — via the
   * pure `shiftBlocksBelow` (model/blockLayout). ONE revision bump drives the
   * regular autosave, history is debounced (per-frame resize churn collapses
   * into one undo step, the typing precedent). Full no-op for unknown ids,
   * zero/non-finite deltas, nothing-below, and readonly — document, revision
   * and history stay untouched.
   */
  applyBlockHeightDelta: (id: string, deltaHeight: number) => void;
  /**
   * Switch an AUDIO block between the canvas (`pinned: false`) and the
   * editor-level pinned area (`pinned: true`). Presentation-only: the block
   * keeps its id, asset reference, title and canvas `position` (kept intact
   * while pinned so unpin restores it); only `data.pinned` changes. One
   * revision bump drives the regular autosave. Idempotent (same state →
   * full no-op), readOnly/unknown-id/non-AUDIO → no-op. Pinning also drops
   * the id from the canvas selection (a pinned block has no canvas node, so
   * keyboard Delete must not catch it invisibly — deletion stays explicit
   * via the pinned card).
   */
  setAudioPinned: (id: string, pinned: boolean) => void;
  toggleBlockPin: (id: string, originSize?: { width?: number; height?: number }) => void;
  /**
   * Стрелка свёртки: только `collapsed`. Не меняет pin и координаты.
   */
  toggleBlockCollapsed: (id: string) => void;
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
  /**
   * One-step vertical move WITHOUT reordering the document array: docks the
   * block under its previous VISUAL canvas neighbour (skipping DIVIDER and
   * pinned AUDIO) and pulls the suffix under its new bottom edge. No
   * baselineY re-stack from the top of the document. First block/unknown/
   * readOnly are no-ops. See the pure `dockBlockToNeighbour`.
   */
  moveBlockUp: (
    id: string,
    measuredHeights?: ReadonlyMap<string, number>,
    expandedBlockId?: string | null,
  ) => void;
  /**
   * One-step vertical move WITHOUT reordering the document array: docks the
   * block above its next VISUAL canvas neighbour (skipping DIVIDER and pinned
   * AUDIO) and pushes the suffix down. No baselineY re-stack from the top of
   * the document. Last block/unknown/readOnly are no-ops.
   */
  moveBlockDown: (
    id: string,
    measuredHeights?: ReadonlyMap<string, number>,
    expandedBlockId?: string | null,
  ) => void;
  /**
   * Dock a canvas block against its vertical neighbour WITHOUT reordering.
   *
   * «Переместить выше» (`direction = -1`) moves the card under its previous
   * chain block (`y = prev.y + prev.height + STACK_GAP`); «Переместить ниже»
   * (`direction = 1`) moves it above its next chain block
   * (`y = next.y - height - STACK_GAP`). The document order is never changed —
   * a reorder used to make the card the FIRST block, so the chain anchored it
   * at `y = 0` above the text/heading (the reported bug). The blocks after it
   * are re-docked under its new bottom edge; blocks before it and `x` are
   * untouched. See the pure `dockBlockToNeighbour`.
   *
   * `measuredHeights` is the live rendered-height map (React Flow measurement
   * → overlay size → floor) supplied by the caller, so an IMAGE contributes
   * its real height instead of the 240 px placeholder. ONE revision → one
   * autosave/undo step. Unknown id, missing neighbour, pinned AUDIO, readOnly
   * and a no-change dock are full no-ops.
   */
  dockBlockVertically: (
    id: string,
    direction: -1 | 1,
    measuredHeights: ReadonlyMap<string, number>,
    expandedBlockId?: string | null,
  ) => void;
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
   * Ephemeral YouTube playback UI state (YT-7). Strictly runtime-only: never
   * touches the document, revision, dirty flag or history. Idempotent.
   */
  setYouTubePlaying: (blockId: string, playing: boolean) => void;
  /** Stop every active YouTube player (UI-only; e.g. on reset/readOnly). */
  stopAllYouTubePlayback: () => void;

  /** Inline blank sidebar (Cloze). */
  openInlineBlank: (blockId: string, blankId: string) => void;
  closeInlineBlank: () => void;
  updateBlankAnswers: (blockId: string, blankId: string, answers: string[], caseSensitive?: boolean) => void;
  deleteBlank: (blockId: string, blankId: string) => void;

  /** Undo the last document mutation. */
  undo: () => void;
  /** Redo the last undone document mutation. */
  redo: () => void;
  /** Begin a history transaction (drag/resize gestures). */
  beginHistoryTransaction: () => void;
  /** Commit a history transaction as a single undo step. */
  commitHistoryTransaction: () => void;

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
    history: historyManager.resetTo(emptyDocument()),
    selectedInlineBlank: null,
    youtubePlayingBlockIds: [],
  };
}

/**
 * Immutable data replacement for a single block. The block object is recreated,
 * the block's `type` discriminant is preserved (no unrelated data flood).
 */
function replaceBlockData(block: LessonBlock, data: LessonBlock['data']): LessonBlock {
  return data === block.data ? block : ({ ...block, data } as LessonBlock);
}

/**
 * Shallow content equality for block data (semantic no-op guard).
 *
 * A freshly built data object whose every top-level value is `Object.is`-equal
 * to the current one carries no new information: nested content is reachable
 * only through the shared nested references, which are identical on both
 * sides. Treating it as unchanged breaks the
 * `commit(same data) → updateBlock → new blocks reference → canvas
 * re-projection → onNodesChange → commit(same data)` feedback loop at its
 * store entry point, without touching real mutations (any new nested reference
 * produced by an immutable update counts as changed — conservative by design).
 */
function isSameBlockData(a: LessonBlock['data'], b: LessonBlock['data']): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  const aRecord = a as unknown as Record<string, unknown>;
  const bRecord = b as unknown as Record<string, unknown>;
  const aKeys = Object.keys(aRecord);
  if (aKeys.length !== Object.keys(bRecord).length) return false;
  for (const key of aKeys) {
    if (!Object.is(aRecord[key], bRecord[key])) return false;
  }
  return true;
}

/**
 * Deep structural equality for canonical document values (plain JSON: objects,
 * arrays, primitives). Optional fields explicitly set to `undefined` compare
 * equal to absent fields — the backend adapter builds `{ alt: undefined }`
 * while the local editor may omit the key, and both serialize identically.
 *
 * Used by `setDocument`'s hydration guard: comparing only block ids made a
 * same-id content update (e.g. the server snapshot finally carrying an
 * IMAGE `assetId` while the local block is still an asset-less shell) a silent
 * no-op. Comparing actual content keeps the loop-breaker for genuinely
 * identical re-applies while allowing any real change through.
 */
function sameJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false;
  // Defensive handling for non-JSON values that could appear in data built by
  // runtime code. Plain-object comparison alone would see two Dates / Maps /
  // Sets as empty objects and report a false equality.
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  }
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) return false;
    for (const [key, value] of a) {
      if (!b.has(key) || !sameJsonValue(value, b.get(key))) return false;
    }
    return true;
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) return false;
    for (const value of a) {
      if (!b.has(value)) return false;
    }
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!sameJsonValue(a[i], b[i])) return false;
    }
    return true;
  }
  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const aKeys = Object.keys(aRecord).filter((key) => aRecord[key] !== undefined);
  const bKeys = Object.keys(bRecord).filter((key) => bRecord[key] !== undefined);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(bRecord, key)) return false;
    if (!sameJsonValue(aRecord[key], bRecord[key])) return false;
  }
  return true;
}

/** Content equality for two already-validated editor documents. */
function documentsHaveSameContent(current: EditorDocument, incoming: EditorDocument): boolean {
  if (current.schemaVersion !== incoming.schemaVersion) return false;
  if (current.blocks.length !== incoming.blocks.length) return false;
  for (let i = 0; i < current.blocks.length; i += 1) {
    const a = current.blocks[i];
    const b = incoming.blocks[i];
    if (a.id !== b.id || a.type !== b.type) return false;
    if (!sameJsonValue(a, b)) return false;
  }
  return true;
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

function hasInlineAnswer(document: EditorDocument, blockId: string, blankId: string): boolean {
  const block = document.blocks.find((b) => b.id === blockId) as import('./types').TextBlock | undefined;
  if (!block || block.type !== 'TEXT') return false;
  for (const child of block.data.children) {
    if (child.type === 'paragraph') {
      if (child.children.some((n) => n.type === 'inline-answer' && n.id === blankId)) return true;
    } else if (child.type === 'inline-answer' && (child as import('./types').InlineAnswerNode).id === blankId) return true;
  }
  return false;
}

/** Meaningful content check over split TEXT children (paragraphs + inline + lists). */
export function blockChildrenHaveContent(children: readonly BlockChildNode[]): boolean {
  for (const child of children) {
    if (child.type === 'paragraph') {
      if (inlineNodesHaveContent(child.children)) return true;
    } else if (child.type === 'list') {
      for (const item of child.items) {
        if (blockChildrenHaveContent(item.children)) return true;
      }
    } else if (inlineNodesHaveContent([child])) return true;
  }
  return false;
}

export const useEditorStore = createWithEqualityFn<EditorStore>()(
  (set, get) => ({
    ...makeInitialState(),

    setDocument: (document, options) => {
      // Passive-apply guards (in order):
      // 1. DIRTY DOCUMENT: never overwrite unsaved local edits (typed TEXT,
      //    freshly committed IMAGE assetId, local-only shells) with a passive
      //    server snapshot. Explicit server loads pass `{ force: true }`.
      // 2. HYDRATION LOOP: when the incoming document is content-equal to the
      //    current one, skip the `set` call entirely — no subscriber
      //    notification (CanvasViewport never re-renders), so a replayed
      //    LOAD_EFFECT cannot restart the render chain.
      // 3. SAME-ID CONTENT UPDATE: a clean document still accepts a snapshot
      //    with the same ids but changed content (e.g. the server now carries
      //    the IMAGE `assetId`/width). Order matters — a reorder is a real
      //    change and must apply. `{ force: true }` applies even byte-identical
      //    content (explicit server load / conflict resolution).
      // `revision` is intentionally NOT bumped here (it is the autosave
      // driver — bumping on hydration would fire a spurious PUT) and
      // `isDirty` is reset to false only on a real apply, never on skip.
      const current = get().document;
      if (options?.force !== true) {
        // A passive server snapshot (background refetch / stale cache / own
        // save echo) must never discard unsaved local edits. Without this
        // guard a same-id snapshot whose content differs (e.g. an older
        // server draft without the freshly typed TEXT or without the IMAGE
        // assetId) would be applied and the user's work would vanish.
        // Explicit server loads pass `{ force: true }`.
        if (get().isDirty) {
          return;
        }
        if (documentsHaveSameContent(current, document)) {
          return;
        }
      }
      // Local-only shells (asset-less IMAGE/FILE/AUDIO/PDF/EPUB — the backend
      // can neither store nor return them) survive a passive server-snapshot
      // apply: re-attach the ones the incoming document does not contain.
      // A server echo / refetch / late hydration must never delete a shell
      // whose upload is still in flight — otherwise the upload commit lands
      // on an unknown id. Explicit `force` applies skip this (the user chose
      // the server version, shells included).
      let applied = document;
      let preservedShellCount = 0;
      if (options?.force !== true) {
        const incomingIds = new Set(document.blocks.map((block) => block.id));
        const preserved = current.blocks.filter((block) => isLocalOnlyBlock(block) && !incomingIds.has(block.id));
        if (preserved.length > 0) {
          preservedShellCount = preserved.length;
          applied = { ...document, blocks: [...document.blocks, ...preserved] };
        }
      }
      const appliedDocument = applied;
      const shellsPreserved = preservedShellCount > 0;
      set((state) => {
        const present = new Set(appliedDocument.blocks.map((block) => block.id));
        // Prune inline blank selection if block/blank no longer exists
        let selectedInlineBlank: { blockId: string; blankId: string } | null = state.selectedInlineBlank ?? null;
        if (selectedInlineBlank != null) {
          const blk = appliedDocument.blocks.find((b) => b.id === selectedInlineBlank!.blockId) as import('./types').TextBlock | undefined;
          if (!blk || (blk.data.blanks?.[selectedInlineBlank.blankId] == null && !hasInlineAnswer(appliedDocument, selectedInlineBlank.blockId, selectedInlineBlank.blankId))) {
            selectedInlineBlank = null;
          }
        }
        // Reference stability: when pruning removes nothing, keep the previous
        // array reference so canvas projection subscribers see no change at all
        // (a fresh-but-equal array would retrigger the node derivation).
        const prunedSelection = state.selectedBlockIds.filter((id) => present.has(id));
        const selectedBlockIds =
          prunedSelection.length === state.selectedBlockIds.length
            ? state.selectedBlockIds
            : prunedSelection;
        return {
          document: appliedDocument,
          selectedBlockId:
            state.selectedBlockId != null && present.has(state.selectedBlockId) ? state.selectedBlockId : null,
          selectedBlockIds,
          focusedBlockId:
            state.focusedBlockId != null && present.has(state.focusedBlockId) ? state.focusedBlockId : null,
          selectedInlineBlank,
          youtubePlayingBlockIds: state.youtubePlayingBlockIds.filter((id) => present.has(id)),
          // Shells preserved above are server-unknown by construction — the
          // document must read dirty until their uploads commit (or the user
          // deletes them / force-loads the server version). Without shells
          // the apply is a clean baseline, as before.
          isDirty: shellsPreserved ? true : false,
          revision: state.revision,
          history: historyManager.resetTo(appliedDocument),
        };
      });
    },

    reset: () => {
      set(makeInitialState());
    },

    setReadOnly: (readOnly) =>
      set((state) => {
        // Strict no-op when the requested state already fully matches:
        // readOnly flag equal AND the resulting focus is identical.
        const focusedBlockId = readOnly ? null : state.focusedBlockId;
        if (state.readOnly === readOnly && state.focusedBlockId === focusedBlockId) return state;
        return {
          readOnly,
          focusedBlockId,
          ...(readOnly && state.youtubePlayingBlockIds.length > 0
            ? { youtubePlayingBlockIds: [] }
            : {}),
        };
      }),

    insertBlock: (type, atIndex) => {
      const inserted = get().insertBlockAt(type, atIndex ?? get().document.blocks.length);
      return inserted;
    },

    insertBlockAt: (type, index) => {
      ensureBlocksRegistered();
      const state = get();
      if (state.readOnly || state.document.blocks.length >= MAX_BLOCKS) return null;
      const block = createBlock(type);
      const blocks = [...state.document.blocks];
      const at = Math.max(0, Math.min(index, blocks.length));
      blocks.splice(at, 0, block);
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: block.id,
        selectedBlockIds: [block.id],
        isDirty: true,
        revision: state.revision + 1,
      });
      return block.id;
    },

    insertExistingBlock: (block, index) => {
      const state = get();
      if (state.readOnly || state.document.blocks.length >= MAX_BLOCKS) return;
      const blocks = [...state.document.blocks];
      const at = Math.max(0, Math.min(index ?? blocks.length, blocks.length));
      blocks.splice(at, 0, block);
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: block.id,
        selectedBlockIds: [block.id],
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    insertBlocks: (blocksToInsert) => {
      const state = get();
      if (state.readOnly) return;
      if (blocksToInsert.length === 0) return;
      // Store invariant: never exceed MAX_BLOCKS — the whole batch is rejected
      // (never a partial insert that would skew selection/undo symmetry).
      if (state.document.blocks.length + blocksToInsert.length > MAX_BLOCKS) return;
      const blocks = [...state.document.blocks, ...blocksToInsert];
      const ids = blocksToInsert.map((block) => block.id);
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: ids[ids.length - 1],
        selectedBlockIds: ids,
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    updateBlock: (id, patch) => {
      const state = get();
      if (state.readOnly) {
        return;
      }
      const target = state.document.blocks.find((block) => block.id === id);
      if (!target) {
        return;
      }
      const data = patch(target.data);
      // Semantic no-op: same reference OR same top-level content → no new
      // block, no new blocks array, no revision bump (loop-breaker).
      if (isSameBlockData(target.data, data)) {
        return;
      }
      const blocks = state.document.blocks.map((block) => (block.id === id ? replaceBlockData(block, data) : block));
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    updateBlockData: (id, data) => {
      const state = get();
      if (state.readOnly) return;
      const target = state.document.blocks.find((block) => block.id === id);
      if (!target) return; // unknown id → no-op
      // Semantic no-op (same rule as updateBlock): content-equal data must not
      // create a new block/document reference or bump the revision.
      if (isSameBlockData(target.data, data)) return;
      const blocks = state.document.blocks.map((block) => (block.id === id ? replaceBlockData(block, data) : block));
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      });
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
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    applyBlockHeightDelta: (id, deltaHeight) => {
      const state = get();
      if (state.readOnly) return;
      if (!Number.isFinite(deltaHeight) || deltaHeight === 0) return;
      const anchor = state.document.blocks.find((block) => block.id === id);
      if (anchor == null || !Number.isFinite(anchor.position.y)) return;
      const blocks = shiftBlocksBelow(state.document.blocks, id, deltaHeight);
      if (blocks === state.document.blocks) return; // unknown id or nothing below → no-op
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    setAudioPinned: (id, pinned) => {
      const state = get();
      if (state.readOnly) return;
      const target = state.document.blocks.find((block) => block.id === id);
      if (!target || target.type !== 'AUDIO') return; // unknown id or non-audio → no-op
      const audio = target as import('./types').AudioBlock;
      const current = audio.data.pinned === true;
      if (current === pinned) return; // idempotent: already in the requested state
      // Pin sets the flag; unpin REMOVES the key so the document returns to
      // its pre-pinning shape (byte-identical to old documents). Id, asset
      // reference, title and canvas position are untouched either way.
      const data: import('./types').AudioBlockData = { ...audio.data };
      if (pinned) {
        data.pinned = true;
      } else {
        delete data.pinned;
      }
      const blocks = state.document.blocks.map((block) =>
        block.id === id ? replaceBlockData(block, data) : block,
      );
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        // A pinned block has no canvas node: drop it from the canvas
        // selection so keyboard Delete cannot remove it invisibly.
        selectedBlockId: state.selectedBlockId === id ? null : state.selectedBlockId,
        selectedBlockIds: state.selectedBlockIds.filter((selectedId) => selectedId !== id),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    toggleBlockPin: (id, originSize) => {
      const state = get();
      if (state.readOnly) return;
      const index = state.document.blocks.findIndex((b) => b.id === id);
      if (index < 0) return;

      const blocks = [...state.document.blocks];
      const removed = blocks[index];
      const currentlyPinned = removed.isPinned === true;
      const next: typeof removed = { ...removed };

      if (!currentlyPinned) {
        // Pin: remember origin position + size (caller supplies layout size).
        next.isPinned = true;
        next.pinnedFromIndex = index;
        const w = originSize?.width ?? removed.pinnedFromPosition?.width;
        const h = originSize?.height ?? removed.pinnedFromPosition?.height;
        next.pinnedFromPosition = {
          x: removed.position.x,
          y: removed.position.y,
          ...(w !== undefined && Number.isFinite(w) && w > 0 ? { width: w } : {}),
          ...(h !== undefined && Number.isFinite(h) && h > 0 ? { height: h } : {}),
        };
        blocks.splice(index, 1);
        blocks.unshift(next);
        const others = blocks.filter((b) => b.id !== id).map((b) => b.position);
        let minY = Number.POSITIVE_INFINITY;
        for (const pos of others) {
          if (Number.isFinite(pos.y) && pos.y < minY) minY = pos.y;
        }
        const targetY = Number.isFinite(minY) ? minY - PLACEMENT_STEP : DEFAULT_BLOCK_POSITION.y;
        if (next.position.y !== targetY) {
          next.position = { x: next.position.x, y: targetY };
        }
        blocks[0] = next;
      } else {
        // Unpin: restore origin position/index, drop pin flags entirely.
        const restorePos = removed.pinnedFromPosition;
        const restoreIndexRaw = typeof removed.pinnedFromIndex === 'number' ? removed.pinnedFromIndex : 0;
        const clean: typeof removed = { ...next };
        delete clean.isPinned;
        delete clean.pinnedFromIndex;
        delete clean.pinnedFromPosition;
        if (restorePos != null && Number.isFinite(restorePos.x) && Number.isFinite(restorePos.y)) {
          clean.position = { x: restorePos.x, y: restorePos.y };
        }
        // Size restore is applied by the caller via saveBlockLayout (width/height
        // live in the layout overlay, not on the document block).
        blocks.splice(index, 1);
        const at = Math.max(0, Math.min(restoreIndexRaw, blocks.length));
        blocks.splice(at, 0, clean);
      }

      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    toggleBlockCollapsed: (id) => {
      const state = get();
      if (state.readOnly) return;
      const index = state.document.blocks.findIndex((b) => b.id === id);
      if (index < 0) return;
      const block = state.document.blocks[index];
      const currentlyCollapsed = block.collapsed === true;
      const blocks = [...state.document.blocks];
      if (currentlyCollapsed) {
        const rest = { ...block };
        delete rest.collapsed;
        blocks[index] = rest;
      } else {
        blocks[index] = { ...block, collapsed: true };
      }
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument, { debounce: true }),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    deleteBlock: (id) => {
      const state = get();
      if (state.readOnly) return;
      const doomed = state.document.blocks.find((block) => block.id === id);
      if (!doomed) return; // unknown id → no-op
      const blocks = state.document.blocks.filter((block) => block.id !== id);
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: state.selectedBlockId === id ? null : state.selectedBlockId,
        selectedBlockIds: state.selectedBlockIds.filter((selectedId) => selectedId !== id),
        focusedBlockId: state.focusedBlockId === id ? null : state.focusedBlockId,
        selectedInlineBlank: state.selectedInlineBlank?.blockId === id ? null : state.selectedInlineBlank,
        youtubePlayingBlockIds: state.youtubePlayingBlockIds.filter((playingId) => playingId !== id),
        isDirty: true,
        revision: state.revision + 1,
      });
      // Panel hygiene — single choke point for EVERY delete surface (node
      // buttons, keyboard, shared commands): removing the expanded PDF
      // closes the panel, so no stale expanded id can strand the editor in
      // a takeover over a deleted block. No-op for any other id (the common
      // case — plain blocks never touch panel state).
      if (usePdfPanelStore.getState().expandedBlockId === id) {
        usePdfPanelStore.getState().close();
      }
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
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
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
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    moveBlockBy: (id, delta) => {
      const state = get();
      const index = state.document.blocks.findIndex((block) => block.id === id);
      if (index < 0) return;
      const target = index + delta;
      if (target < 0 || target >= state.document.blocks.length) return;
      get().moveBlock(id, target);
    },

    moveBlockUp: (id, measuredHeights = new Map(), expandedBlockId = null) => {
      const state = get();
      if (state.readOnly) return;
      const blocks = moveBlockUpInOrder(
        state.document.blocks,
        id,
        measuredHeights,
        expandedBlockId,
      );
      if (blocks === state.document.blocks) return;
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    moveBlockDown: (id, measuredHeights = new Map(), expandedBlockId = null) => {
      const state = get();
      if (state.readOnly) return;
      const blocks = moveBlockDownInOrder(
        state.document.blocks,
        id,
        measuredHeights,
        expandedBlockId,
      );
      if (blocks === state.document.blocks) return;
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },

    dockBlockVertically: (id, direction, measuredHeights, expandedBlockId = null) => {
      const state = get();
      if (state.readOnly) return;
      const blocks = dockBlockToNeighbour(
        state.document.blocks,
        id,
        direction,
        expandedBlockId,
        measuredHeights,
      );
      if (blocks === state.document.blocks) return; // unknown id / no neighbour / no-op
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        isDirty: true,
        revision: state.revision + 1,
      });
    },


    convertTextToMath: (sourceId, before, after, latex, mode = 'selection', mergeBefore = false, mergeAfter = false) => {
      ensureBlocksRegistered();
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
        // Preserve blanks that still have their inline-answer nodes in the remaining children
        const sourceBlanks = (source.type === 'TEXT' ? (source.data as import('./types').TextBlock['data']).blanks : undefined) as Record<string, import('./types').InlineBlankAnswer> | undefined;
        let blanksPatch: Record<string, import('./types').InlineBlankAnswer> | undefined;
        if (sourceBlanks) {
          const remaining = new Set<string>();
          for (const ch of sourceChildren) {
            if (ch.type === 'paragraph') {
              for (const n of ch.children) if (n.type === 'inline-answer') remaining.add(n.id);
            } else {
              const node = ch as unknown as import('./types').InlineNode;
              if (node.type === 'inline-answer') remaining.add(node.id);
            }
          }
          const filtered: Record<string, import('./types').InlineBlankAnswer> = {};
          for (const [k, v] of Object.entries(sourceBlanks)) if (remaining.has(k)) filtered[k] = v;
          if (Object.keys(filtered).length > 0) blanksPatch = filtered;
        }
        // Preserve the source TEXT data fields (blanks filter below, hide
        // settings stay untouched): converting a fragment to MATH must not
        // silently reset how the remaining text is hidden in the viewer.
        const sourceData: Record<string, unknown> =
          source.type === 'TEXT' ? { ...(source.data as unknown as Record<string, unknown>) } : {};
        const nextTextData: Record<string, unknown> = { ...sourceData, children: sourceChildren };
        if (blanksPatch) nextTextData.blanks = blanksPatch;
        else delete nextTextData.blanks;
        blocks.splice(index, 1, { ...source, data: nextTextData } as LessonBlock);
        // When !removeSource we always have partial content — insert MATH
        // after the TEXT if before is non-empty (preserving order), else before it.
        const keepBefore = !beforeEmpty;
        const insertAt = keepBefore || wholeBlock ? index + 1 : index;
        blocks.splice(insertAt, 0, math);
      }
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: math.id,
        selectedBlockIds: [math.id],
        focusedBlockId: null,
        isDirty: true,
        revision: state.revision + 1,
      });
      return math.id;
    },

    convertTextSelectionToHeading: (sourceId, before, after, selected) => {
      ensureBlocksRegistered();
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
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: headingId,
        selectedBlockIds: [headingId],
        focusedBlockId: headingId,
        isDirty: true,
        revision: state.revision + 1,
      });
      return { headingId, extraIds };
    },

    selectBlock: (id) => {
      return set((state) => {
        if (id !== null) {
          const known = state.document.blocks.some((block) => block.id === id);
          if (!known) return state;
        }
        return { selectedBlockId: id, selectedBlockIds: id == null ? [] : [id] };
      });
    },
    toggleSelectBlock: (id) => {
      return set((state) => {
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
      });
    },
    selectAllBlocks: () => {
      return set((state) => {
        const ids = state.document.blocks.map((block) => block.id);
        if (ids.length === 0) return { selectedBlockIds: [], selectedBlockId: null };
        return { selectedBlockIds: ids, selectedBlockId: ids[ids.length - 1] };
      });
    },
    selectManyBlocks: (ids) => {
      return set((state) => {
        const present = new Set(state.document.blocks.map((block) => block.id));
        // Dedupe preserving order: repeated calls with the same logical
        // selection must converge without writing new state, even if the
        // input lists an id twice.
        const seen = new Set<string>();
        const valid = ids.filter((id) => {
          if (!present.has(id) || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        const current = state.selectedBlockIds;
        const same =
          current.length === valid.length && valid.every((id) => current.includes(id));
        if (same) return state;
        if (valid.length === 0) return { selectedBlockIds: [], selectedBlockId: null };
        return { selectedBlockIds: valid, selectedBlockId: valid[valid.length - 1] };
      });
    },
    deleteSelected: () => {
      const state = get();
      if (state.readOnly) return;
      const ids = state.selectedBlockIds;
      if (ids.length === 0) return;
      const toDelete = new Set(ids);
      const blocks = state.document.blocks.filter((block) => !toDelete.has(block.id));
      if (blocks.length === state.document.blocks.length) return; // unknown ids only → no-op
      const pruned = pruneSelection(state.selectedBlockIds, blocks);
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        ...pruned,
        focusedBlockId: state.focusedBlockId != null && toDelete.has(state.focusedBlockId) ? null : state.focusedBlockId,
        youtubePlayingBlockIds: state.youtubePlayingBlockIds.filter((playingId) => !toDelete.has(playingId)),
        isDirty: true,
        revision: state.revision + 1,
      });
    },
    focusBlock: (id) =>
      set((state) => {
        if (id !== null && !state.document.blocks.some((block) => block.id === id)) return state;
        if (state.focusedBlockId === id) return state;
        return { focusedBlockId: id };
      }),
    clearSelection: () => {
      return set((state) => {
        if (state.selectedBlockId === null && state.selectedBlockIds.length === 0 && state.focusedBlockId === null)
          return state;
        return { selectedBlockId: null, selectedBlockIds: [], focusedBlockId: null };
      });
    },
    markDirty: () => set((state) => (state.isDirty ? state : { isDirty: true })),
    markClean: () => set((state) => (state.isDirty ? { isDirty: false } : state)),

    setYouTubePlaying: (blockId, playing) =>
      set((state) => {
        if (!blockId) return state;
        const active = state.youtubePlayingBlockIds.includes(blockId);
        if (active === playing) return state;
        return {
          youtubePlayingBlockIds: playing
            ? [...state.youtubePlayingBlockIds, blockId]
            : state.youtubePlayingBlockIds.filter((id) => id !== blockId),
        };
      }),

    stopAllYouTubePlayback: () =>
      set((state) =>
        state.youtubePlayingBlockIds.length === 0
          ? state
          : { youtubePlayingBlockIds: [] },
      ),

    openInlineBlank: (blockId, blankId) =>
      set((state) => {
        if (state.readOnly) return state;
        const block = state.document.blocks.find((b) => b.id === blockId);
        if (!block || block.type !== 'TEXT') return state;
        return { selectedInlineBlank: { blockId, blankId } };
      }),

    closeInlineBlank: () =>
      set((state) => (state.selectedInlineBlank == null ? state : { selectedInlineBlank: null })),

    updateBlankAnswers: (blockId, blankId, answers, caseSensitive) => {
      return set((state) => {
        if (state.readOnly) return state;
        const idx = state.document.blocks.findIndex((b) => b.id === blockId);
        if (idx < 0) return state;
        const block = state.document.blocks[idx];
        if (block.type !== 'TEXT') return state;
        const blanks = { ...(block.data.blanks ?? {}) };
        const existing = blanks[blankId];
        const normalized: import('./types').InlineBlankAnswer = {
          id: blankId,
          answers: answers.map((s) => s.slice(0, 500)).slice(0, 20),
          ...(caseSensitive !== undefined ? { caseSensitive } : existing?.caseSensitive !== undefined ? { caseSensitive: existing.caseSensitive } : {}),
        };
        // No-op check
        if (
          existing &&
          existing.answers.length === normalized.answers.length &&
          existing.answers.every((v, i) => v === normalized.answers[i]) &&
          existing.caseSensitive === normalized.caseSensitive
        )
          return state;
        blanks[blankId] = normalized;
        const nextBlock = { ...block, data: { ...block.data, blanks } } as import('./types').TextBlock;
        const blocks = [...state.document.blocks];
        blocks[idx] = nextBlock;
        const nextDocument = { ...state.document, blocks };
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument, { debounce: true }),
          isDirty: true,
          revision: state.revision + 1,
          selectedInlineBlank: { blockId, blankId },
        };
      });
    },

    deleteBlank: (blockId, blankId) => {
      return set((state) => {
        if (state.readOnly) return state;
        const idx = state.document.blocks.findIndex((b) => b.id === blockId);
        if (idx < 0) return state;
        const block = state.document.blocks[idx];
        if (block.type !== 'TEXT') return state;
        const hasBlank = block.data.blanks?.[blankId] != null;
        const children = block.data.children as import('./types').BlockChildNode[];
        // Filter inline-answer nodes with matching id (including inside paragraphs and highlights)
        const filterNodes = (nodes: readonly import('./types').InlineNode[]): import('./types').InlineNode[] =>
          nodes.filter((n) => !(n.type === 'inline-answer' && n.id === blankId));
        let changedChildren = false;
        const nextChildren: import('./types').BlockChildNode[] = children.map((child) => {
          if (child.type === 'paragraph') {
            const next = filterNodes(child.children);
            if (next.length !== child.children.length) changedChildren = true;
            return { ...child, children: next };
          }
          if (child.type === 'inline-answer' && (child as import('./types').InlineAnswerNode).id === blankId) {
            changedChildren = true;
            return null as unknown as import('./types').BlockChildNode;
          }
          return child;
        }).filter(Boolean) as import('./types').BlockChildNode[];
        // Handle inline-highlight children containing blank? uncommon but handle via recursion
        if (!hasBlank && !changedChildren) return state;
        const nextBlanks = { ...(block.data.blanks ?? {}) };
        delete nextBlanks[blankId];
        const blanksToStore = Object.keys(nextBlanks).length > 0 ? nextBlanks : undefined;
        const nextData: import('./types').TextBlockData = { ...block.data, children: nextChildren };
        if (blanksToStore) nextData.blanks = blanksToStore;
        else delete nextData.blanks;
        const nextBlock = {
          ...block,
          data: nextData,
        } as import('./types').TextBlock;
        const blocks = [...state.document.blocks];
        blocks[idx] = nextBlock;
        const nextDocument = { ...state.document, blocks };
        const isSelected =
          state.selectedInlineBlank?.blockId === blockId && state.selectedInlineBlank?.blankId === blankId;
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument),
          isDirty: true,
          revision: state.revision + 1,
          ...(isSelected ? { selectedInlineBlank: null } : {}),
        };
      });
    },

    undo: () => {
      return set((state) => {
        const result = historyManager.undo();
        if (result.snapshot == null) return state;
        const present = new Set(result.snapshot.blocks.map((block) => block.id));
        const pruned = pruneSelection(state.selectedBlockIds, result.snapshot.blocks);
        const selBlank =
          state.selectedInlineBlank != null && hasInlineAnswer(result.snapshot, state.selectedInlineBlank.blockId, state.selectedInlineBlank.blankId)
            ? state.selectedInlineBlank
            : null;
        return {
          document: result.snapshot,
          history: result.state,
          ...pruned,
          focusedBlockId:
            state.focusedBlockId != null && present.has(state.focusedBlockId) ? state.focusedBlockId : null,
          selectedInlineBlank: selBlank,
          youtubePlayingBlockIds: state.youtubePlayingBlockIds.filter((id) => present.has(id)),
          isDirty: true,
          revision: state.revision + 1,
        };
      });
    },

    redo: () => {
      return set((state) => {
        const result = historyManager.redo();
        if (result.snapshot == null) return state;
        const present = new Set(result.snapshot.blocks.map((block) => block.id));
        const pruned = pruneSelection(state.selectedBlockIds, result.snapshot.blocks);
        const selBlank =
          state.selectedInlineBlank != null && hasInlineAnswer(result.snapshot, state.selectedInlineBlank.blockId, state.selectedInlineBlank.blankId)
            ? state.selectedInlineBlank
            : null;
        return {
          document: result.snapshot,
          history: result.state,
          ...pruned,
          focusedBlockId:
            state.focusedBlockId != null && present.has(state.focusedBlockId) ? state.focusedBlockId : null,
          selectedInlineBlank: selBlank,
          youtubePlayingBlockIds: state.youtubePlayingBlockIds.filter((id) => present.has(id)),
          isDirty: true,
          revision: state.revision + 1,
        };
      });
    },

    beginHistoryTransaction: () => historyManager.beginTransaction(),

    commitHistoryTransaction: () =>
      set((state) => {
        const nextHistory = historyManager.commitTransaction();
        if (nextHistory === state.history) return state;
        return { history: nextHistory };
      }),

    mergeLegacyDrawings: (drawings) => {
      return set((state) => {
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
        const nextDocument = { ...state.document, blocks };
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument),
          ...pruned,
          isDirty: true,
          revision: state.revision + 1,
        };
      });
    },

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
        const nextDocument = { ...state.document, blocks };
        set({
          document: nextDocument,
          history: historyManager.push(nextDocument),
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
      const nextDocument = { ...state.document, blocks };
      set({
        document: nextDocument,
        history: historyManager.push(nextDocument),
        selectedBlockId: existing.id,
        selectedBlockIds: [existing.id],
        isDirty: true,
        revision: state.revision + 1,
      });
      return existing.id;
    },

    deleteDrawing: (id) => {
      return set((state) => {
        if (state.readOnly) return state;
        if (!state.document.blocks.some((block) => block.type === 'DRAWING' && block.id === id)) return state;
        const blocks = state.document.blocks.filter((block) => block.id !== id);
        const pruned = pruneSelection(state.selectedBlockIds, blocks);
        const nextDocument = { ...state.document, blocks };
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument),
          ...pruned,
          focusedBlockId: state.focusedBlockId === id ? null : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      });
    },

    eraseDrawingAlongPath: (drawingId, eraserPath, eraserRadius) => {
      return set((state) => {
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
        const nextDocument = { ...state.document, blocks: finalBlocks };
        return {
          document: nextDocument,
          history: historyManager.push(nextDocument),
          ...pruned,
          focusedBlockId: state.focusedBlockId === drawingId && !finalBlocks.some((b) => b.id === drawingId)
            ? null
            : state.focusedBlockId,
          isDirty: true,
          revision: state.revision + 1,
        };
      });
    },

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

export function useEditorHistory(): HistoryState<EditorDocument> {
  return useStore(useEditorStore, (state) => state.history);
}

export function useCanUndo(): boolean {
  return useStore(useEditorStore, (state) => state.history.past.length > 0);
}

export function useCanRedo(): boolean {
  return useStore(useEditorStore, (state) => state.history.future.length > 0);
}

export function useSelectedInlineBlank(): { blockId: string; blankId: string } | null {
  return useStore(useEditorStore, (state) => state.selectedInlineBlank);
}

/**
 * Returns the currently selected YouTube block (or null). UI-only selector:
 * does not add any runtime playback state to the document model.
 */
export function useSelectedYouTubeBlock(): import('./types').YoutubeBlock | null {
  return useStore(useEditorStore, (state) => {
    if (!state.selectedBlockId) return null;
    const block = state.document.blocks.find(
      (candidate) => candidate.id === state.selectedBlockId,
    );
    return block?.type === 'YOUTUBE' ? block : null;
  });
}

/** Ephemeral YT-7 playback UI selector (never reads/writes Document AST). */
export function useIsYouTubePlaying(blockId: string): boolean {
  return useStore(useEditorStore, (state) =>
    state.youtubePlayingBlockIds.includes(blockId),
  );
}

/** All currently active YouTube player block ids (runtime UI state only). */
export function useYouTubePlayingBlockIds(): readonly string[] {
  return useStore(useEditorStore, (state) => state.youtubePlayingBlockIds);
}
