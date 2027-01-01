import type { Node } from '@xyflow/react';
import type { DrawingBlock, LessonBlock } from './types';
import type { BlockLayout } from './blockLayout';
import { clampTextBlockWidth } from './blockLayout';
import { drawingBounds, drawingHeight, drawingWidth } from './drawing';

/**
 * Stable wrapper style for TEXT nodes: React Flow applies `node.height` as an
 * inline style, which clips content-driven text. A single module-level object
 * keeps the reference identical across projections so `deriveStableNodes`
 * (which compares `style` by reference) does not rebuild the node on every
 * render and enter an update loop.
 */
const TEXT_NODE_WRAPPER_STYLE = { height: 'auto', overflow: 'visible' } as const;

/**
 * Document → canvas adapter (explicit mapping).
 *
 * The lesson document is the canonical model; React Flow nodes are a
 * projection of it. This adapter is the ONLY place that translates document
 * blocks into canvas nodes — the canvas never mutates the document through
 * React Flow internals, and the document never carries transient canvas
 * state (selection, hover, zoom, pan, size). A block's spatial POSITION is
 * canonical document state (persisted in lesson_document.content JSONB) and
 * the adapter NEVER lets a layout entry override it at rest: the layout
 * overlay position wins ONLY while the block is inside an ACTIVE drag gesture
 * (the `livePositions` id set, fed by CanvasViewport's per-frame position
 * changes). After the gesture ends the canonical position is the single
 * source of truth — stale/legacy localStorage entries are ignored.
 *
 * Node lifecycle:
 *  - every document block maps to exactly one node (same stable UUID `id`);
 *  - TEXT blocks render through the editable `text` node type;
 *  - MATH blocks render through the editable `math` node type (own card look
 *    and LaTeX editor — MATH never shares the TEXT/rich-text pipeline);
 *  - DRAWING blocks (Pencil tool) render through the `drawing` node type;
 *  - blocks without a canvas implementation yet render as a static
 *    `block` node through their registered renderer (no editor);
 *  - a node disappears automatically when its block is removed from the
 *    document (nodes are re-derived on every document change).
 *
 * Sizing (Task "Text node resize"): a layout entry may carry a user-resized
 * `width`/`height`; the adapter projects them onto the node so React Flow
 * pins the node's DOM size exactly to the stored dimensions (the TextNode
 * then fills the full box instead of sizing itself to its content). A node
 * WITHOUT stored dimensions keeps its natural content-driven size — the
 * overlay never forces a size on a block the user never resized.
 *
 * Selection is deliberately NOT projected onto nodes: React Flow drags every
 * node it considers selected (`getDragItems` collects `node.selected` nodes),
 * which would make dragging one block drag another whenever the editor
 * selection points at a different block. Nodes stay selection-neutral so a
 * drag always moves exactly the grabbed node; the editor selection is
 * rendered by the node components themselves (see TextNode/StaticBlockNode).
 *
 * Every node gets its OWN position object (layout or document position) —
 * never a shared reference — so no two blocks can ever share a mutable
 * position.
 */

/**
 * Pinned-audio predicate: an AUDIO block with the explicit `pinned: true`
 * presentation flag. Such blocks render in the editor-level `PinnedAudioArea`
 * (outside the ReactFlow viewport transform) and never as canvas nodes —
 * while staying in the canonical document.
 */
export function isPinnedAudioBlock(block: LessonBlock): boolean {
  return block.type === 'AUDIO' && block.data.pinned === true;
}

/**
 * Ids of the blocks that have a canvas node (everything except pinned
 * audio). Canvas-originated selection gestures (Cmd/Ctrl+A, marquee echo)
 * must use this — never the raw document id list — so a block hidden from
 * the canvas can never stay selected and be removed by an invisible
 * keyboard Delete (deletion of pinned blocks stays explicit via the pinned
 * card's own delete action). Order follows the document order.
 */
export function canvasSelectableBlockIds(blocks: readonly LessonBlock[]): string[] {
  const ids: string[] = [];
  for (const block of blocks) {
    if (!isPinnedAudioBlock(block)) ids.push(block.id);
  }
  return ids;
}

export interface ConversionResult {
  mathId: string;
  sourceId: string;
  position: { x: number; y: number };
  /**
   * True when the source TEXT block was fully replaced (removed from document).
   * False when the source TEXT block remains (partial/selection conversion).
   * Used by CanvasViewport to decide whether to delete the source layout entry.
   */
  sourceRemoved: boolean;
  /**
   * Browser viewport coordinates of the selection Range at capture time.
   * Present for selection-mode conversion; absent for paragraph-mode.
   * Used by CanvasViewport.screenToFlowPosition() to compute the MATH node's
   * flow position from the exact screen location of the selected text.
   */
  selectionRect?: { left: number; top: number; width: number; height: number };
}

export interface CanvasNodeData extends Record<string, unknown> {
  kind:
    | 'text'
    | 'math'
    | 'heading'
    | 'divider'
    | 'block'
    | 'drawing'
    | 'activity_reference'
    | 'question_reference'
    | 'image'
    | 'audio'
    | 'pdf'
    | 'epub'
    | 'sticky_note'
    | 'youtube';
  blockId?: string;
  block?: LessonBlock;
  onConversionComplete?: (result: ConversionResult) => void;
  /**
   * Persistent MATH insertions INTO this TEXT node (layout-only, derived from
   * the MATH blocks' layout entries). Each entry reserves a permanent spacer
   * before `paragraphIndex`. The array identity is stable for unchanged
   * content (memoized) so deriveStableNodes can keep the node object.
   */
  insertions?: readonly PersistentInsertion[];
  /**
   * MATH-side view of its own persistent insertion relation (projected from
   * this MATH block's layout entry): which TEXT block it lives in and before
   * which paragraph. Lets the MATH node visually track its reservation band
   * while that TEXT block is being edited (the idle spacer does not exist in
   * edit mode — the space is reserved by CSS margins on the paragraphs).
   */
  insertion?: { textBlockId: string; paragraphIndex: number };
  /**
   * Stable DRAWING origin (layout position at first stroke commit). Used by
   * DrawingView to normalize stroke coordinates relative to a fixed anchor
   * so that adding new strokes never visually shifts existing ink.
   */
  origin?: { x: number; y: number };
  /**
   * Author-stored layout height (manual resize), distinct from the measured
   * NodeProps `height`. Content-sized nodes (TEXT / HEADING) use this — never
   * the measured height — as their optional min-height, so a transient tall
   * measurement can never freeze an empty box under the text.
   */
  storedHeight?: number;
  /**
   * QUESTION_REFERENCE proportional resize commit: updates the layout
   * overlay state in CanvasViewport (and localStorage) with the new scaled
   * box and scale/baseWidth metadata.
   */
  onQuestionReferenceResize?: (commit: QuestionReferenceResizeCommit) => void;
}

export interface QuestionReferenceResizeCommit {
  blockId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  baseWidth: number;
}

export interface PersistentInsertion {
  mathBlockId: string;
  paragraphIndex: number;
  /**
   * Reserved spacer height persisted at drop (MATH height + padding) so the
   * TEXT spacer is correct from the first post-drop frame and after reload.
   */
  gapHeight?: number;
}

/**
 * Memoization for the derived `insertions` arrays: a fresh array per call
 * would make every re-derivation rebuild the TEXT node object (the data
 * reference is part of the node stability contract). Only an actual change
 * of the insertion set produces a new array reference.
 */
const insertionMemo = new Map<string, { key: string; value: readonly PersistentInsertion[] }>();

function collectInsertions(blockId: string, layouts: ReadonlyMap<string, BlockLayout>, blocks: readonly LessonBlock[]): readonly PersistentInsertion[] | undefined {
  // Build a set of currently existing MATH block IDs for filtering out orphan layout entries
  const mathBlockIds = new Set(blocks.filter((b) => b.type === 'MATH').map((b) => b.id));
  const found: PersistentInsertion[] = [];
  for (const [mathBlockId, layout] of layouts) {
    // Skip if the MATH block no longer exists in the document (orphan layout entry)
    if (!mathBlockIds.has(mathBlockId)) continue;
    if (layout.insertion != null && layout.insertion.textBlockId === blockId) {
      found.push({
        mathBlockId,
        paragraphIndex: layout.insertion.paragraphIndex,
        ...(layout.insertion.gapHeight !== undefined && { gapHeight: layout.insertion.gapHeight }),
      });
    }
  }
  if (found.length === 0) return undefined;
  found.sort((a, b) => a.paragraphIndex - b.paragraphIndex || a.mathBlockId.localeCompare(b.mathBlockId));
  // Memoization key includes the set of valid MATH block IDs so the cache is invalidated when MATH blocks are added/removed
  const key = JSON.stringify(found) + '|' + Array.from(mathBlockIds).sort().join(',');
  const cached = insertionMemo.get(blockId);
  if (cached != null && cached.key === key) return cached.value;
  const value = found;
  insertionMemo.set(blockId, { key, value });
  return value;
}

/**
 * Stacking level of an INSERTED MATH node. React Flow elevates selected
 * nodes to z-index 1000; an inserted MATH lives INSIDE its owning TEXT rect,
 * and a TEXT block that stays selected after an editing session (z 1000)
 * would otherwise cover the MATH card and swallow its pointer events — the
 * card could never be grabbed for a new drag. One level above the selection
 * elevation keeps the inserted MATH card on top of its owning TEXT while the
 * paragraphs never overlap it (the spacer reserves the band), so the card
 * stays selectable and draggable.
 */
const INSERTED_MATH_Z_INDEX = 1001;

export function documentBlocksToCanvasNodes(
  blocks: readonly LessonBlock[],
  layouts: ReadonlyMap<string, BlockLayout>,
  onConversionComplete?: (result: ConversionResult) => void,
  livePositions: ReadonlySet<string> = new Set(),
  /** Full-pane width in flow units for pinned PDF (audioFlowWidth contract). */
  pinnedPdfWidth: number | null = null,
  /**
   * Visible pane width in FLOW units (pane CSS px ÷ zoom) used to clamp TEXT
   * block widths at render time: an oversized overlay width (legacy or after
   * zooming in) is displayed at `min(layout.width, paneWidth - margin)` while
   * the stored layout stays untouched. `null` (pane not measured yet) keeps
   * the stored width unchanged.
   */
  textPaneWidth: number | null = null,
  onQuestionReferenceResize?: (commit: QuestionReferenceResizeCommit) => void,
): Node<CanvasNodeData>[] {
  // Pinned AUDIO blocks live in the editor-level `PinnedAudioArea` (outside
  // the ReactFlow viewport transform) and are EXCLUDED from the canvas node
  // projection — while staying in the canonical document (single source of
  // truth: no copy, no divergent list). This is the ONLY projection choke
  // point, so drag, resize, selection, autosave and hydration automatically
  // treat pinned audio as non-canvas. Order of the remaining nodes is
  // untouched; pinned order itself is the document order (rendered by the
  // pinned area from the same `blocks` array).
  const visible = blocks.filter((block) => !isPinnedAudioBlock(block));
  const nodes = visible.map((block) => {
    const layout = layouts.get(block.id);
    // A layout entry may override the canonical position ONLY while a live
    // gesture owns the block (CanvasViewport feeds per-frame drag positions
    // into the overlay and lists the block id here). At rest — including
    // after a drag-stop commit, a reload and a lesson switch — the CANONICAL
    // block.position (persisted in lesson_document.content JSONB) is the
    // source of truth; stale/legacy localStorage entries are never applied.
    const live = layout != null && livePositions.has(block.id);
    const canvasKind =
      block.type === 'TEXT'
        ? 'text'
        : block.type === 'MATH'
          ? 'math'
          : block.type === 'HEADING'
            ? 'heading'
            : block.type === 'DIVIDER'
              ? 'divider'
              : block.type === 'DRAWING'
                ? 'drawing'
                : block.type === 'ACTIVITY_REFERENCE'
                  ? 'activity_reference'
                  : block.type === 'QUESTION_REFERENCE'
                    ? 'question_reference'
                    : block.type === 'IMAGE'
                      ? 'image'
                      : block.type === 'AUDIO'
                        ? 'audio'
                        : block.type === 'PDF'
                          ? 'pdf'
                          : block.type === 'EPUB'
                            ? 'epub'
                            : block.type === 'STICKY_NOTE'
                              ? 'sticky_note'
                              : block.type === 'YOUTUBE'
                                ? 'youtube'
                                : 'block';
    const node: Node<CanvasNodeData> = {
      id: block.id,
      type: canvasKind,
      // Position: canonical `block.position` at rest; the layout overlay
      // position only while the block is inside an active drag gesture (live
      // frames land there before the drag-stop commit). This is what makes
      // coordinates survive a reload on any device — and what keeps stale
      // localStorage entries from overriding the document.
      position: live ? { x: layout.x, y: layout.y } : { x: block.position.x, y: block.position.y },
      data:
        canvasKind === 'block' || canvasKind === 'drawing' || canvasKind === 'sticky_note' || canvasKind === 'youtube'
          ? { kind: canvasKind, block }
          : canvasKind === 'text'
            ? {
                kind: canvasKind,
                blockId: block.id,
                onConversionComplete,
                ...(layout?.height !== undefined ? { storedHeight: layout.height } : {}),
                ...(collectInsertions(block.id, layouts, blocks) !== undefined && {
                  insertions: collectInsertions(block.id, layouts, blocks),
                }),
              }
            : canvasKind === 'math'
              ? {
                  kind: canvasKind,
                  blockId: block.id,
                  ...(layout?.insertion != null && {
                    insertion: {
                      textBlockId: layout.insertion.textBlockId,
                      paragraphIndex: layout.insertion.paragraphIndex,
                    },
                  }),
                }
              : {
                  kind: canvasKind,
                  blockId: block.id,
                  ...(canvasKind === 'heading' && layout?.height !== undefined
                    ? { storedHeight: layout.height }
                    : {}),
                  ...(canvasKind === 'question_reference' && onQuestionReferenceResize != null
                    ? { onQuestionReferenceResize }
                    : {}),
                },
      draggable: true,
      // Stability key includes className (deriveStableNodes): a pin toggle
      // that does not change x/y must still replace the node object so the
      // editor surface re-renders the pinned style from the new block.
      ...(block.isPinned === true ? { className: 'block-is-pinned' } : {}),
    };
    // An inserted MATH must stay grabbable even when its owning TEXT block is
    // selected (selection elevates the TEXT to z 1000 — see above).
    if (canvasKind === 'math' && layout?.insertion != null) node.zIndex = INSERTED_MATH_Z_INDEX;
    // DRAWING nodes always size themselves to their content (the stroke
    // bounds); the layout overlay never forces a size on ink.
    if (block.type === 'STICKY_NOTE') {
      node.width = block.data.width;
      node.height = block.data.height;
    } else if (canvasKind !== 'drawing') {
      if (layout?.width !== undefined) {
        // TEXT widths are clamped to the visible working area at render time:
        // old overlays / zoomed-in views with a width wider than the pane
        // adapt without rewriting the stored manual-resize width.
        node.width =
          canvasKind === 'text'
            ? (clampTextBlockWidth(layout.width, textPaneWidth) ?? layout.width)
            : layout.width;
      }
      if (layout?.height !== undefined) node.height = layout.height;
    }
    // TEXT nodes: React Flow applies node.height as inline style on the wrapper,
    // which clips content. Override to height:auto; overflow:visible so the
    // TextNode component controls its own content-driven sizing (an explicit
    // stored height is passed as data.storedHeight and acts as minHeight only).
    if (canvasKind === 'text') {
      node.style = TEXT_NODE_WRAPPER_STYLE;
    }
    // Pinned PDF is FULL-PANE width from live ReactFlow metrics. This must
    // win over layout.width: saveBlockLayout only writes localStorage and
    // never updates CanvasViewport `layouts` state, so the overlay entry is
    // stale until the next drag — the pin would stay content-sized forever.
    if (
      canvasKind === 'pdf' &&
      block.isPinned === true &&
      pinnedPdfWidth != null &&
      Number.isFinite(pinnedPdfWidth) &&
      pinnedPdfWidth > 0
    ) {
      node.width = pinnedPdfWidth;
    }
    if (canvasKind === 'drawing') {
      const drawing = block as DrawingBlock;
      const bounds = drawingBounds(drawing.data.strokes);
      node.width = drawingWidth(bounds);
      node.height = drawingHeight(bounds);
      // Stable origin: the canonical document position at rest — which the
      // stroke commit writes — is the fixed anchor for stroke normalization
      // (the layout overlay position only while the block is inside an active
      // drag gesture). Subsequent strokes may expand bounds but must not
      // shift existing ink.
      node.data = {
        ...node.data,
        origin: live ? { x: layout.x, y: layout.y } : { x: block.position.x, y: block.position.y },
      };
    }
    return node;
  });
  return nodes;
}
