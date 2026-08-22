import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
} from '@xyflow/react';
import type {
  Node,
  NodeDimensionChange,
  NodeTypes,
  OnNodeDrag,
  OnNodesChange,
  OnSelectionChangeFunc,
  ReactFlowState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AddBlockToolbar } from './AddBlockToolbar';
import { CanvasToolbar } from './CanvasToolbar';
import { TextNode } from './TextNode';
import { MathNode } from './MathNode';
import { HeadingNode } from './HeadingNode';
import { StaticBlockNode } from './StaticBlockNode';
import { DrawingNode } from './DrawingNode';
import { PencilSurface } from './PencilSurface';
import { EraserSurface } from './EraserSurface';
import { focusBlockEditor } from './focusBlockEditor';
import { useLessonEditorContext } from './LessonEditorContext';
import { useEditorBlocks, useEditorFocusedBlockId, useEditorSelectionIds, useEditorStore } from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan, useCanvasToolStore, setCanvasTool, setCanvasTemporaryPan } from '../model/canvasTool';
import type { LessonBlock, LessonBlockType } from '../model/types';
import { documentBlocksToCanvasNodes } from '../model/canvasAdapter';
import type { CanvasNodeData } from '../model/canvasAdapter';
import type { BlockLayout } from '../model/blockLayout';
import {
  DEFAULT_BLOCK_POSITION,
  INSERTION_PADDING,
  findFreeBlockPlacement,
  loadBlockLayouts,
  removeBlockLayout,
  saveBlockLayout,
} from '../model/blockLayout';
import { consumeTextSelectionConversion } from '../model/textSelectionSnapshot';import { clearMathInsertionAll, setMathDragging, setMathInsertionPreview, useMathInsertionStore } from '../model/mathInsertion';

/**
 * Spatial canvas surface: React Flow viewport over the canonical lesson
 * document.
 *
 * The document (editorStore) is the single source of truth; React Flow nodes
 * are a live projection built by `documentBlocksToCanvasNodes`. Node
 * positions live in the client-side layout overlay (see model/blockLayout).
 * Selection is React Flow's own machinery (Task 5.2): click = single
 * selection, Shift+click = toggle, pane drag = selection box, pane click =
 * clear; the editor store mirrors it for hotkeys/Delete/rings, and
 * programmatic changes (Cmd+A, Escape, click-to-commit) flow back into
 * React Flow through the re-derived node projection. Drag ends persist the
 * layout. While the document has no blocks a hint explains how to start;
 * the ONLY add-block CTA is the «+» button in the compact Canvas Tool
 * palette (bottom-left, Task 5.3).
 */

const nodeTypes: NodeTypes = {
  text: TextNode,
  math: MathNode,
  heading: HeadingNode,
  block: StaticBlockNode,
  drawing: DrawingNode,
};

/**
 * The Add-block Menu unmounts asynchronously (close transition). While its
 * modal is still in the DOM, its focus management refuses the new editor's
 * focus (`el.focus()` silently no-ops), so the caret would never land in the
 * text. `focusBlockEditor` retries until the focus actually sticks (or gives
 * up after a short grace period) — deterministic regardless of the menu's
 * timing. The TextNode uses the same helper when editing starts mid-gesture.
 */

/**
 * Build the React Flow node projection with STABLE node identities
 * (Task 4.2.3).
 *
 * A block whose position, size and draggable state did not change keeps its
 * previous node OBJECT. React Flow then skips rebuilding that node's
 * internal entry (adoptUserNodes' userNode equality shortcut), so creating
 * a new block, resizing another one or dragging the canvas never
 * re-initializes, re-measures or re-derives the existing blocks — their drag
 * state cannot desynchronize from the grabbed node's gesture. Without this,
 * every document/layout change replaced the node objects of ALL blocks and
 * React Flow rebuilt their internal entries (measured state reset, dimensions
 * churn), which is the runtime difference between "after refresh" (nodes
 * built once) and "after creating a block" (nodes rebuilt on every change).
 *
 * Width/height are part of the stability key (Task "Text node resize"): a
 * resize gesture writes new dimensions into the layout overlay, the re-derived
 * projection therefore REBUILDS the node object and adopts the new size into
 * React Flow's internal entry (the node wrapper follows the pointer). Nodes
 * whose stored size did not change keep their previous object — no churn.
 *
 * Selection (Task 5.2) is NOT part of the stability key: the comparison
 * below only guards position, size and draggable, so a selection change alone
 * never replaces node objects. This is what keeps a drag alive — React Flow
 * owns its internal selection state and our node projection must not churn
 * it mid-gesture (a rebuilt node forces adopt to rebuild the internal entry
 * the drag holds, which detaches the gesture and re-triggers selection:
 * an infinite adopt ↔ select loop). Node objects that ARE rebuilt (position,
 * size or draggable changed) still carry the CURRENT editor selection, so new
 * internal entries are seeded with the canonical selection; nodes that keep
 * their previous object keep whatever selection React Flow applied to their
 * internal entry (clicks, selection box, Shift). Programmatic selection
 * (Cmd+A, Escape) is re-applied to React Flow by `applySelection` through
 * the node projection via the store mirror.
 */

/**
 * Referentially stable style for an inserted MATH node while its OWNER TEXT
 * is being edited: the React Flow node div sits at the MATH's stored
 * position, while the card is visually pinned into the reservation band —
 * the div's leftover strip would otherwise swallow pointer events aimed at
 * the paragraphs above the band. The same constant object is reused on every
 * derivation, so deriveStableNodes' stability cache keeps the node object
 * untouched while the focus state is unchanged.
 */
const MATH_INERT_POINTER_STYLE: CSSProperties = { pointerEvents: 'none' };
function deriveStableNodes(
  blocks: readonly LessonBlock[],
  layouts: ReadonlyMap<string, BlockLayout>,
  focusedBlockId: string | null,
  selectedIds: readonly string[],
  prev: readonly Node[],
  nonDraggable: boolean,
  onConversionComplete?: (result: import('../model/canvasAdapter').ConversionResult) => void,
  skipSelectionRebuild = false,
): Node[] {
  const prevById = new Map(prev.map((node) => [node.id, node]));
  const selected = new Set(selectedIds);
  const next: Node[] = [];
  const projected = documentBlocksToCanvasNodes(blocks, layouts, onConversionComplete);
  for (const node of projected) {
    // While a node is being edited (TEXT contenteditable or MATH LaTeX
    // editor), node drag is disabled so that text handling inside the editor
    // never drags the node. In HAND mode (or while Space is held) every node
    // is non-draggable so a drag that starts on a node pans the viewport
    // instead of moving the node.
    const nodeWithFocus =
      (node.data.kind === 'text' || node.data.kind === 'math') && focusedBlockId === node.id
        ? { ...node, draggable: false }
        : node;
    // While the OWNER TEXT is being edited, the inserted MATH is visually
    // pinned into the reservation band, but its React Flow node div still
    // covers the strip between the stored position and the pinned card.
    // Make the whole node click-transparent: pointer events then reach the
    // editable below, so clicking a paragraph above the band works even
    // where the MATH's node div overlaps it. The style is a module-level
    // constant, so the stability cache preserves the node object while the
    // focus state is unchanged (and the drag pipeline never sees a rebuild).
    const mathInOwnedText =
      node.data.kind === 'math' && node.data.insertion != null && focusedBlockId === node.data.insertion.textBlockId;
    const nodeWithPointer = mathInOwnedText ? { ...nodeWithFocus, style: MATH_INERT_POINTER_STYLE } : nodeWithFocus;
    const nodeWithDrag = nonDraggable ? { ...nodeWithPointer, draggable: false } : nodeWithPointer;
    const nodeWithSelection = selected.has(node.id) ? { ...nodeWithDrag, selected: true } : nodeWithDrag;
    const existing = prevById.get(node.id);
    const insertionsChanged =
      existing != null &&
      existing.data.kind === 'text' &&
      (existing.data.insertions ?? undefined) !== (nodeWithSelection.data as CanvasNodeData).insertions;
    // DRAWING nodes carry the full block (with strokes) in node.data.block.
    // When a new stroke is added within the existing bounds, width/height
    // stay the same, so the position/size stability check would reuse the
    // old node object — React Flow never sees the new strokes.  Detect this
    // by comparing the block reference: commitDrawingStroke always creates a
    // new block object, so a changed reference means new data.
    const drawingBlockChanged =
      existing != null &&
      existing.data.kind === 'drawing' &&
      nodeWithSelection.data.kind === 'drawing' &&
      (existing.data as CanvasNodeData).block !== (nodeWithSelection.data as CanvasNodeData).block;
    if (
      existing != null &&
      !insertionsChanged &&
      !drawingBlockChanged &&
      existing.position.x === nodeWithSelection.position.x &&
      existing.position.y === nodeWithSelection.position.y &&
      existing.width === nodeWithSelection.width &&
      existing.height === nodeWithSelection.height &&
      existing.draggable === nodeWithSelection.draggable &&
      existing.style === nodeWithSelection.style
    ) {
      if (existing.selected === nodeWithSelection.selected) {
        next.push(existing);
      } else if (skipSelectionRebuild) {
        // Live gesture: keep the old object (and its stale selection field).
        // Rebuilding now would replace React Flow's internal entry mid-drag
        // and break the gesture (error #015 family); the effect re-runs when
        // the gesture ends (dragGestureActive dep) and rebuilds then. Node
        // components read selection from the store, so the stale field is
        // never rendered.
        next.push(existing);
      } else {
        // A selection change REBUILDS the node: adoptUserNodes copies the
        // user node into a fresh internal entry and checkEquality compares by
        // reference, so an in-place `selected` mutation would never reach
        // React Flow — the internal entry keeps its stale selection and a
        // later drag moves the whole stale group. A new object reference
        // makes adopt rebuild the entry with the canonical selection.
        next.push({ ...existing, selected: nodeWithSelection.selected });
      }
    } else {
      next.push(nodeWithSelection);
    }
  }
  return next;
}

function CanvasContent(): ReactNode {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const reactFlow = useReactFlow();
  const containerRef = useRef<HTMLDivElement>(null);
  const { lessonId } = useLessonEditorContext();

  const blocks = useEditorBlocks();
  const focusedBlockId = useEditorFocusedBlockId();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const nonDraggable = tool === 'hand' || tool === 'pencil' || tool === 'eraser' || temporaryPan;
  const canSelect = tool === 'select' && !temporaryPan;
  const [layouts, setLayouts] = useState<ReadonlyMap<string, BlockLayout>>(() => loadBlockLayouts(lessonId));
  const layoutsRef = useRef(layouts);
  useEffect(() => {
    layoutsRef.current = layouts;
  }, [layouts]);

  // Drawings (Pencil tool) ARE document blocks: their strokes live in
  // `document.blocks`, so the canvas gets them through the ordinary
  // `useEditorBlocks` projection below and the backend through the regular
  // autosave. No per-lesson overlay hydration/persistence happens here; the
  // legacy localStorage overlay is only read for the one-way migration
  // (LessonEditorPage → mergeLegacyDrawings).

  // ── [RUNTIME AUDIT] Node identity + drag lifecycle tracking ──
  const auditUserNodeIdsRef = useRef(new Map<string, object | null>());
  const auditInternalNodeIdsRef = useRef(new Map<string, object | undefined>());
  const auditInternalUserNodeIdsRef = useRef(new Map<string, object | null>());
  const auditDragCountersRef = useRef<{
    mathId: string | null;
    startTime: number;
    frames: number;
    nodeObjectRecreatedCount: number;
    internalNodeRecreatedCount: number;
    dragStartCount: number;
    dragStopCount: number;
    positionChangeCount: number;
    previewChangeCount: number;
  } | null>(null);
  // Per-frame console spam is suppressed: the consolidated [DRAG FRAME] log
  // fires only when the preview target state actually changes.
  const auditPreviewStateRef = useRef<{
    active: boolean;
    textBlockId: string | null;
    paragraphIndex: number;
  }>({ active: false, textBlockId: null, paragraphIndex: -1 });

  /**
   * Stable insertion boundary cache (keyed by TEXT block + paragraph index).
   *
   * The insertion boundary is read from the LIVE paragraph rects on entry
   * into a paragraph slot. Once the transient gap renders, it shifts the
   * paragraphs below it — re-reading the boundary on every frame would feed
   * the shift back into the preview (a feedback loop: the stored gap Y
   * oscillates while the rendered gap stays put). The boundary is therefore
   * captured ONCE when the (textBlockId, paragraphIndex) pair changes and
   * reused while the pair is stable. The value captured at pair entry is
   * always a correct landing spot: paragraphs above the current gap are
   * unshifted, and a paragraph below the gap will be shifted DOWN by the gap
   * — exactly where the new gap renders.
   */
  const gapScreenYCacheRef = useRef<{ textBlockId: string; paragraphIndex: number; screenY: number } | null>(null);

  /**
   * Layout hydration for blocks created OUTSIDE the palette flow (Σ
   * convert-to-math): the TextNode writes the new MATH position straight into
   * the localStorage overlay, while `layouts` state is owned here. Whenever
   * the block count GROWS, re-read the overlay so the new block renders at
   * its stored position immediately. Deletions are covered by the orphan-
   * prune effect below — it runs after this one and wins on removal.
   */
  /**
   * Conversion callback: when handleConvertToMath succeeds, it calls this
   * callback with the conversion result. CanvasViewport atomically updates
   * its layouts state — removing the source block's layout entry only when
   * the source was fully replaced (full conversion), and adding the MATH
   * block's entry. For partial (selection) conversion, the MATH position is
   * computed from the selection screen coordinates via screenToFlowPosition.
   *
   * The callback is stable (useCallback with stable deps) so it can be
   * safely injected into node data without breaking node identity.
   */
   const handleConversionComplete = useCallback(
     (result: import('../model/canvasAdapter').ConversionResult) => {
       // For partial conversion (sourceRemoved === false), compute MATH position
       // from the selection Range screen coordinates. For full conversion, use
       // the position already computed by TextNode (source TEXT block position).
       const mathPosition =
         !result.sourceRemoved && result.selectionRect != null
           ? reactFlow.screenToFlowPosition({ x: result.selectionRect.left, y: result.selectionRect.top })
           : result.position;

        setLayouts((prev) => {
          const next = new Map(prev);
          // Only remove source layout when the source TEXT block was fully
          // replaced by MATH. For partial conversion the TEXT block remains
          // in the document and must keep its layout entry.
          if (result.sourceRemoved) {
            next.delete(result.sourceId);
          }
          next.set(result.mathId, mathPosition);
          return next;
        });
      },
     [reactFlow],
   );

  /**
   * Add-block menu state (Task 5.3). The menu lives in AddBlockToolbar and
   * is anchored to the palette «+» button; `addMenuAnchor` is the single
   * open/close switch for both triggers (palette click, A hotkey). The
   * palette button is queried by its aria-label — the ONLY button with that
   * label on the canvas — and used as the anchor (no click, no recursion).
   */
  const [addMenuAnchor, setAddMenuAnchor] = useState<HTMLElement | null>(null);
  const openAddBlockToolbar = useCallback((): void => {
    const button = document.querySelector<HTMLButtonElement>('button[aria-label="Добавить блок"]');
    if (button != null) setAddMenuAnchor(button);
  }, []);

  // Task 5.2: when a fast double click lands on a node, React Flow may
  // re-seed the node between the two presses; the second press then hits the
  // pane and the browser's dblclick event never reaches the node. The second
  // press anywhere within 350 ms and 8 px of a node press is treated as that
  // node's double click — entering editing must not depend on React Flow's
  // internal adoption timing. The TextNode itself also detects its own
  // double press; this listener additionally covers the pane-landing case.
  const lastNodePressRef = useRef<{ blockId: string; x: number; y: number; time: number; onResizeControl: boolean } | null>(null);
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as HTMLElement | null;
      const blockElement = target?.closest?.('[data-block-id]');
      const now = performance.now();
      if (blockElement != null) {
        const blockId = blockElement.getAttribute('data-block-id');
        if (blockId != null) {
          // A press on the resize controls is a resize gesture, never the
          // first half of a double-click-to-edit (mirrors the per-node check
          // in TextNode/MathNode) — a fast second press on the pane right
          // next to the handle must not open the editor either.
          lastNodePressRef.current = {
            blockId,
            x: event.clientX,
            y: event.clientY,
            time: now,
            onResizeControl: target?.closest('.react-flow__resize-control') != null,
          };
        }
        return;
      }
      const prev = lastNodePressRef.current;
      if (prev == null || now - prev.time > 350 || prev.onResizeControl) return;
      if (Math.abs(event.clientX - prev.x) > 8 || Math.abs(event.clientY - prev.y) > 8) return;
      const toolState = useCanvasToolStore.getState();
      if (toolState.tool !== 'select' || toolState.temporaryPan) return;
      const store = useEditorStore.getState();
      if (store.readOnly || store.focusedBlockId != null) return;
      store.focusBlock(prev.blockId);
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, []);

  useEffect(() => {
    setLayouts(loadBlockLayouts(lessonId));
  }, [lessonId]);

  // ── [RUNTIME AUDIT] RELOAD INSERTION (transition-only, on hydration) ──
  useEffect(() => {
    const loaded = loadBlockLayouts(lessonId);
    for (const [blockId, layout] of loaded) {
      if (layout.insertion != null) {
        console.log('[RELOAD INSERTION]', JSON.stringify({
          mathId: blockId,
          textBlockId: layout.insertion.textBlockId,
          paragraphIndex: layout.insertion.paragraphIndex,
          layout: { x: layout.x, y: layout.y, width: layout.width, height: layout.height },
        }));
      }
    }
  }, [lessonId]);

  /**
   * Orphan-layout pruning (Task 4.3): whenever the document changes, drop the
   * stored layout of every block id that no longer exists in it. This is the
   * single guarantee that no deletion path (keyboard Delete/Backspace, hover
   * delete button, list view, menus) leaves an orphan layout behind.
   *
   * Hydration guard (Task 4.5): the server document arrives asynchronously
   * (editorStore starts with an empty document), so on the first render
   * `blocks` is empty while the STORED layouts of the real blocks are already
   * loaded. Pruning against an empty block list would treat every saved
   * layout as an orphan, wipe it from localStorage and force every block
   * back to DEFAULT_BLOCK_POSITION after a refresh. With the guard, the
   * stored coordinates survive until the document actually arrives — a
   * genuinely empty lesson simply keeps harmless stale entries, which the
   * next real document change cleans up. Once the document HAS been seen
   * with blocks (`sawDocument`), an empty list means the last block was
   * deleted — pruning still runs, so no deletion path leaves an orphan.
   */
  const sawDocument = useRef(false);
  const initialFitDone = useRef(false);
  useEffect(() => {
    if (blocks.length > 0) sawDocument.current = true;
  }, [blocks]);
  useEffect(() => {
    if (blocks.length === 0 && !sawDocument.current) return;
    const present = new Set(blocks.map((block) => block.id));
    const stored = loadBlockLayouts(lessonId);
    const orphans = [...stored.keys()].filter((id) => !present.has(id));
    if (orphans.length === 0) return;
    for (const id of orphans) removeBlockLayout(lessonId, id);
    setLayouts((prev) => {
      const next = new Map(prev);
      let changed = false;
      for (const id of orphans) if (next.delete(id)) changed = true;
      return changed ? next : prev;
    });
  }, [blocks, lessonId]);

  // Reset per-lesson lifecycle refs when lessonId changes (SPA navigation
  // lesson A → B without unmount) so that:
  //  - fitView runs again for the new lesson (initialFitDone)
  //  - the orphan pruning guard protects the NEW lesson's layouts (sawDocument)
  const prevLessonIdRef = useRef(lessonId);
  // Armed on lessonId change; cleared when allBlocksMeasured drops to false
  // (i.e. the previous lesson's nodes have left the store / been re-adopted
  // unmeasured). Two reasons this gate exists:
  //  1. The parent resets editorStore in an effect that runs AFTER this
  //     component's effects, so in the switch commit the OLD lesson's nodes
  //     are still measured inside React Flow — without the gate the one-shot
  //     fit would fire on the PREVIOUS lesson's geometry.
  //  2. The store may never render an empty block list (React Query can apply
  //     a cached document in the same flush as the reset), so emptiness is
  //     not a usable signal — but freshly adopted nodes ALWAYS start with
  //     measured undefined (adoptUserNodes rebuilds internals from user
  //     objects), so the measured-dip is guaranteed in every path.
  const awaitingFreshMeasurement = useRef(false);

  /**
   * Initial viewport fit: when the lesson loads (or reloads), blocks may be
   * positioned far from the default viewport origin (0,0). This effect calls
   * fitView() exactly once per lesson, after React Flow has measured all
   * nodes. After the first fit, the viewport is entirely user-controlled —
   * no automatic adjustments happen.
   *
   * Readiness signal (@xyflow/react 12, controlled mode): measurement lives
   * ONLY on React Flow's internal nodeLookup entries; the user-facing node
   * objects returned by reactFlow.getNodes() never carry `measured` (setNodes
   * stores our array verbatim), and useNodesInitialized() is only recomputed
   * on nodes-prop identity changes, so neither can gate the fit.
   * `useStore` subscribes to the internal store instead: updateNodeInternals
   * writes measured into nodeLookup and ends with set({}), which re-runs this
   * selector — an event-driven one-shot trigger, no polling.
   */

  // Canvas container readiness: flex/layout timing can leave the container
  // with zero width/height on early lifecycle frames ("parent container needs
  // a width and a height"); a fitView() computed over a zero-sized area is
  // invalid, so wait until ResizeObserver reports non-zero dimensions.
  const [containerReady, setContainerReady] = useState(() => {
    const el = containerRef.current;
    if (el == null) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  useEffect(() => {
    const el = containerRef.current;
    if (el == null) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setContainerReady(true);
        }
      }
    });
    ro.observe(el);
    // Also check immediately in case it's already sized.
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) setContainerReady(true);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (prevLessonIdRef.current === lessonId) return;
    prevLessonIdRef.current = lessonId;
    sawDocument.current = false;
    initialFitDone.current = false;
    awaitingFreshMeasurement.current = true;
    const el = containerRef.current;
    if (el != null) {
      const r = el.getBoundingClientRect();
      setContainerReady(r.width > 0 && r.height > 0);
    }
  }, [lessonId]);

  const allBlocksMeasured = useStore(
    useCallback(
      (s: ReactFlowState) =>
        s.nodes.length > 0 &&
        Array.from(s.nodeLookup.values()).every(
          (n) =>
            n.hidden ||
            ((n.measured?.width ?? 0) > 0 && (n.measured?.height ?? 0) > 0),
        ),
      [],
    ),
  );
  // Disarms the per-lesson fit gate on the measured-dip: freshly adopted
  // nodes for the new lesson always start unmeasured, so this transition
  // proves the previous lesson's measurements are out of the store and the
  // next all-measured edge belongs to the CURRENT lesson's nodes.
  useEffect(() => {
    if (awaitingFreshMeasurement.current && !allBlocksMeasured) {
      awaitingFreshMeasurement.current = false;
    }
  }, [allBlocksMeasured]);

  // One-shot initial fit per lesson: exactly one reactFlow.fitView() once the
  // container has non-zero size and every node is measured (per-lesson gate,
  // see awaitingFreshMeasurement above).
  useEffect(() => {
    if (
      !containerReady ||
      !allBlocksMeasured ||
      awaitingFreshMeasurement.current ||
      initialFitDone.current
    ) {
      return;
    }
    initialFitDone.current = true;
    void reactFlow.fitView({ padding: 0.15, maxZoom: 1.5 });
  }, [containerReady, allBlocksMeasured, reactFlow, lessonId]);

  const [nodes, setNodes] = useState<Node[]>(() =>
    deriveStableNodes(blocks, layouts, focusedBlockId, selectedBlockIds, [], nonDraggable),
  );

  // True while a React Flow drag gesture is active (handleNodeDragStart →
  // handleNodeDragStop). A selection REBUILD must not happen mid-gesture:
  // adoptUserNodes would replace the dragged node's internal entry and break
  // the drag (error #015 family). Kept in STATE (not a ref) so the projection
  // effect re-runs when the gesture ends and resolves the deferred rebuild.
  const [dragGestureActive, setDragGestureActive] = useState(false);

  useEffect(() => {
    setNodes((prev) => {
      const next = deriveStableNodes(
        blocks,
        layouts,
        focusedBlockId,
        selectedBlockIds,
        prev,
        nonDraggable,
        handleConversionComplete,
        dragGestureActive,
      );
      return next.length === prev.length && next.every((node, index) => node === prev[index]) ? prev : next;
    });
  }, [blocks, layouts, focusedBlockId, selectedBlockIds, nonDraggable, handleConversionComplete, dragGestureActive]);

  /**
   * React Flow → editor bridge.
   *
   * React Flow is fully controlled (no defaultNodes), so it does NOT apply
   * node changes to its internal entries itself — every change arrives here
   * and the application decides. `select` changes (click = single selection,
   * Shift+click = toggle, selection box, pane-click reset) are translated
   * into the editor store; the re-derived node projection (the stability
   * cache keys on position + size + draggable + selected) then re-seeds
   * React Flow's internal entries with the same ids, so RF and the store
   * always agree. Position changes (a live drag) are folded back into the
   * layout overlay so the controlled nodes keep up with the pointer.
   *
   * Resize (Task "Text node resize") arrives as `dimensions` changes:
   *  - during the gesture (`resizing: true`, produced by ring/line resize
   *    controls — XYFlow's NodeResizer is the ONLY resize engine, no custom
   *    mousemove logic) the new width/height land in the layout overlay live,
   *    and the re-derived projection (the size part of the stability key)
   *    rebuilds the node so React Flow pins the wrapper to the new size;
   *  - `setAttributes` tells which axis the grabbed control actually moves
   *    (`true` = corner → both, `'width'`/`'height'` = the matching edge
   *    line only): the untouched axis keeps its stored value, so a side-line
   *    drag can never freeze the other dimension accidentally;
   *  - every live frame is persisted to the overlay (best-effort: even an
   *    interrupted gesture keeps its final size); measurement round-trips
   *    (`resizing` unset, from the ResizeObserver after a rebuild) never
   *    touch the overlay, so a content-driven node can never get its natural
   *    size frozen by the measurer.
   */
  const resizeAxesRef = useRef(new Map<string, { width: boolean; height: boolean }>());
  const handleNodesChange = useCallback(
    (changes: Parameters<OnNodesChange>[0]): void => {
      const positionChanges: { id: string; x: number; y: number }[] = [];
      const dimensionChanges: NodeDimensionChange[] = [];
      let selectionChanged = false;
      const nextSelected = new Set(useEditorStore.getState().selectedBlockIds);
      for (const change of changes) {
        if (change.type === 'position' && change.position) {
          const preview = useMathInsertionStore.getState().preview;
          // During an insertion preview, skip position updates for the dragged
          // MATH node. Writing the pointer-based position to layouts would cause
          // deriveStableNodes to rebuild the node object, which destroys React
          // Flow's internal drag entry and breaks the gesture. React Flow
          // controls MATH's visual position during drag; the final gap position
          // is written to layouts on drop in handleNodeDragStop.
          if (preview != null && preview.mathBlockId === change.id) continue;
          positionChanges.push({ id: change.id, x: change.position.x, y: change.position.y });
        } else if (change.type === 'dimensions' && change.dimensions) {
          if (change.resizing === false) {
            // Gesture ended: forget the axis marks so the NEXT gesture starts
            // with fresh flags (a straight-edge drag must not inherit the
            // axes of the previous corner drag).
            resizeAxesRef.current.delete(change.id);
          } else if (change.resizing === true) {
            // Live resize frame. Mark the axis(es) the grabbed control moves
            // (`setAttributes`): `true` = corner (both), `'width'` / `'height'`
            // = the matching edge line only. The untouched axis keeps its
            // stored value, so a side-line drag never freezes the other
            // dimension as a side effect.
            const axes = resizeAxesRef.current.get(change.id) ?? { width: false, height: false };
            if (change.setAttributes === true || change.setAttributes === 'width') axes.width = true;
            if (change.setAttributes === true || change.setAttributes === 'height') axes.height = true;
            resizeAxesRef.current.set(change.id, axes);
            dimensionChanges.push(change);
          }
          // Measurement round-trips (`resizing` unset, from the ResizeObserver
          // after an adopt rebuild) are deliberately ignored: a content-driven
          // node must never get its natural size frozen into the overlay.
        } else if (change.type === 'select') {
          // React Flow only proposes selection while the SELECT tool is active
          // (elementsSelectable is off in HAND / during Space pan, so no
          // select change can arrive there).
          if (change.selected) nextSelected.add(change.id);
          else nextSelected.delete(change.id);
          selectionChanged = true;
        }
      }
      if (positionChanges.length > 0 || dimensionChanges.length > 0) {
        setLayouts((prev) => {
          const next = new Map(prev);
          // Position: merge into the existing entry so a stored width/height
          // survives a drag (the same layout object carries both).
          for (const positionChange of positionChanges) {
            next.set(positionChange.id, { ...next.get(positionChange.id), x: positionChange.x, y: positionChange.y });
          }
          // Size: apply only the axis(es) this gesture moved and persist each
          // live frame (best-effort overlay — even a cancelled gesture keeps
          // its last size). The layout entry keeps x/y untouched, and the
          // axis the current gesture did NOT move keeps its stored value —
          // a side-line drag can never erase or freeze the other dimension.
          for (const dimensionChange of dimensionChanges) {
            const axes = resizeAxesRef.current.get(dimensionChange.id);
            if (axes == null) continue;
            const existing = next.get(dimensionChange.id) ?? { x: 0, y: 0 };
            const { width, height } = dimensionChange.dimensions!;
            const layout: BlockLayout = { x: existing.x, y: existing.y };
            if (axes.width) layout.width = width;
            else if (existing.width !== undefined) layout.width = existing.width;
            if (axes.height) layout.height = height;
            else if (existing.height !== undefined) layout.height = existing.height;
            // A resize must never drop the persistent insertion relation, and
            // the reserved spacer height follows the new MATH height so the
            // TEXT spacer tracks the resize without a re-measure round-trip.
            // The layout height is the React Flow WRAPPER size — the MATH card
            // (the element the user sees) can render taller (own padding/
            // border), so the visual DOM height (zoom-normalized) is the
            // reserve truth; it is what the TEXT paragraphs must clear.
            if (existing.insertion != null) {
              if (axes.height && layout.height !== undefined) {
                const mathDomEl = document.querySelector(`[data-block-id="${dimensionChange.id}"]`);
                const mathDomHeight = mathDomEl?.getBoundingClientRect().height ?? 0;
                const visualHeight =
                  mathDomHeight > 0 ? mathDomHeight / reactFlow.getViewport().zoom : layout.height;
                layout.insertion = {
                  ...existing.insertion,
                  gapHeight: visualHeight + INSERTION_PADDING,
                };
              } else {
                layout.insertion = existing.insertion;
              }
            }
            next.set(dimensionChange.id, layout);
            saveBlockLayout(lessonId, dimensionChange.id, layout);
          }
          return next;
        });
      }
      if (selectionChanged) {
        useEditorStore.getState().selectManyBlocks([...nextSelected]);
      }
    },
    [lessonId, reactFlow],
  );

  /**
   * Programmatic selection (Task 5.2) — the editor store is the canonical
   * source. The store change re-derives the node projection: a node whose
   * `selected` differs is REBUILT (new object reference), so adoptUserNodes
   * rebuilds the internal entry and RF and the store never diverge (a group
   * selected via Cmd+A is really selected inside RF and drags as one).
   * During a live drag the rebuild is deferred until the gesture ends (see
   * the projection effect), so a drag never loses its grabbed node.
   * Idempotent: when the store already holds the same selection, nothing is
   * re-applied (selectManyBlocks no-ops on equal values; no re-render of RF).
   *
   * The one-shot setNodes here is a belt-and-braces SYNCHRONOUS push for the
   * mouse-surface paths (Cmd+A, Escape, pane-click clear): by the time the
   * projection effect runs, the internal selection is already correct.
   */
  const applySelection = useCallback(
    (ids: readonly string[] | null): void => {
      const store = useEditorStore.getState();
      const next = ids ?? [];
      const current = store.selectedBlockIds;
      const changed = current.length !== next.length || next.some((id) => !current.includes(id));
      if (changed) store.selectManyBlocks(next);
      const rfs = new Set(reactFlow.getNodes().filter((node) => node.selected).map((node) => node.id));
      const same = rfs.size === next.length && next.every((id) => rfs.has(id));
      if (!same) {
        const wanted = new Set(next);
        reactFlow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: wanted.has(node.id) })));
      }
    },
    [reactFlow],
  );

  /**
   * React Flow selection → editor store (Task 5.2). React Flow is the mouse
   * input: click selects a single node, Shift+click toggles membership,
   * pane drag draws the selection box, pane click clears. Every resulting
   * internal selection change is mirrored into the editor store. In HAND
   * (or while Space pans) RF clicks must not touch the editor selection —
   * the mirror is gated on the SELECT tool.
   */
  const handleSelectionChange: OnSelectionChangeFunc = useCallback(({ nodes }) => {
    const toolState = useCanvasToolStore.getState();
    if (toolState.tool !== 'select' || toolState.temporaryPan) return;
    const store = useEditorStore.getState();
    const next = nodes.map((node) => node.id);
    const current = store.selectedBlockIds;
    const same = current.length === next.length && next.every((id) => current.includes(id));
    if (same) return;
    store.selectManyBlocks(next);
  }, []);

  /**
   * Canvas keyboard model (Task 4.1, 4.3, 4.4, 5):
   *  - Enter on the selected block (outside editing) enters editing mode;
   *  - Escape exits editing (focus back to the canvas surface, selection and
   *    document untouched — text is already committed via updateBlock); with
   *    nothing in editing it clears the selection. Menus/dialogs close
   *    themselves (MUI) — Escape never interferes there;
   *  - V / H switch the canvas tool (Select / Hand), A opens the existing
   *    Add-block toolbar;
   *  - Delete/Backspace deletes ALL selected blocks through the canonical
   *    store (`deleteSelected` — one revision bump drives autosave; the
   *    orphan-layout effect cleans their positions). The keys are ignored
   *    while editing or when focus sits on the contenteditable, buttons,
   *    inputs, toolbars or any interactive control — there they act as
   *    ordinary text editing, never as node deletion;
   *  - Cmd/Ctrl+A selects every block — but never inside a contenteditable
   *    or a form control (there the browser selects the text);
   *  - keys typed inside a contenteditable are never intercepted;
   *  - React Flow never deletes nodes itself (deleteKeyCode={null});
   *  - Space panning is handled in its own listener (see below) so a
   *    released Space always ends the temporary Hand.
   */
  const handleCanvasKeyDown = useCallback((event: KeyboardEvent): void => {
    const store = useEditorStore.getState();
    const active = document.activeElement;
    // The event's own target decides whether it originated inside a
    // contenteditable (the target may be a nested element of the editing
    // host) — a keydown that bubbled out of an editor never triggers canvas
    // hotkeys, regardless of what holds DOM focus.
    const inEditable =
      event.target instanceof HTMLElement && event.target.closest('[contenteditable="true"]') != null;
    const activeEl = active instanceof HTMLElement ? active : null;
    const inMenuOrDialog =
      activeEl != null && activeEl.closest('[role="menu"], [role="menuitem"], [role="dialog"]') != null;

    if (event.key === 'Escape') {
      if (inMenuOrDialog) return; // MUI closes its own overlay
      if (store.focusedBlockId != null) {
        store.focusBlock(null);
        if (inEditable) activeEl?.blur();
        containerRef.current?.focus();
        return;
      }
      if (store.selectedBlockIds.length > 0) {
        applySelection(null);
      }
      return;
    }

    const interactiveControl =
      activeEl != null &&
      (activeEl.tagName === 'BUTTON' ||
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.getAttribute('role') === 'button' ||
        activeEl.getAttribute('role') === 'menuitem');
    const editableOrInteractive = inEditable || interactiveControl;
    if (editableOrInteractive) return; // hotkeys never fire inside editors/controls

    // Cmd/Ctrl+A — select every block (text selection inside editors is
    // already handled above: the browser keeps it).
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      if (!store.readOnly) {
        applySelection(store.document.blocks.map((block) => block.id));
      }
      event.preventDefault();
      return;
    }

    // Cmd/Ctrl+Z — undo the last drawing commit (Shift redoes). Drawings ARE
    // document blocks, but the document has no history of its own — the
    // drawing (stroke/deletion) history is the canvas undo. Inside
    // editors/controls the browser handles undo natively (guarded above by
    // `editableOrInteractive`).
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      if (!store.readOnly) {
        if (event.shiftKey) store.redoDrawing();
        else store.undoDrawing();
      }
      event.preventDefault();
      return;
    }

    const canvasOwnsFocus =
      active === document.body ||
      (active instanceof Node && containerRef.current != null && containerRef.current.contains(active));

    // Tool hotkeys (Task 5 + Pencil): V → Select, H → Hand, A → Add-block
    // toolbar, P → Pencil.
    if (event.key.toLowerCase() === 'v') {
      setCanvasTool('select');
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      setCanvasTool('hand');
      return;
    }
    if (event.key.toLowerCase() === 'p') {
      if (!store.readOnly) setCanvasTool('pencil');
      return;
    }
    if (event.key.toLowerCase() === 'e') {
      if (!store.readOnly) setCanvasTool('eraser');
      return;
    }
    if (event.key.toLowerCase() === 'a') {
      if (!store.readOnly) openAddBlockToolbar();
      return;
    }
    // Delete/Backspace — delete every selected block (only outside editing,
    // outside interactive controls and while the canvas owns the focus).
    if (
      (event.key === 'Delete' || event.key === 'Backspace') &&
      !store.readOnly &&
      store.focusedBlockId == null &&
      store.selectedBlockIds.length > 0 &&
      canvasOwnsFocus
    ) {
      store.deleteSelected();
      event.preventDefault();
      return;
    }
    if (
      event.key === 'Enter' &&
      !store.readOnly &&
      store.focusedBlockId == null &&
      store.selectedBlockId != null &&
      canvasOwnsFocus
    ) {
      store.focusBlock(store.selectedBlockId);
      event.preventDefault();
    }
  }, [applySelection, openAddBlockToolbar]);

  useEffect(() => {
    window.addEventListener('keydown', handleCanvasKeyDown);
    return () => window.removeEventListener('keydown', handleCanvasKeyDown);
  }, [handleCanvasKeyDown]);

  // Space + drag — temporary Hand (Task 5): while Space is held the canvas
  // pans like HAND without changing the visible active tool. Never inside a
  // contenteditable or a form control (there Space types a character).
  useEffect(() => {
    const handleSpaceKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat) return;
      const active = document.activeElement;
      const isEditable = active instanceof HTMLElement && active.isContentEditable;
      const isControl =
        active instanceof HTMLElement &&
        (active.tagName === 'BUTTON' ||
          active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.getAttribute('role') === 'button' ||
          active.getAttribute('role') === 'menuitem');
      if (isEditable || isControl) return;
      event.preventDefault(); // never scroll the page while panning
      setCanvasTemporaryPan(true);
    };
    const handleSpaceKeyUp = (event: KeyboardEvent): void => {
      if (event.code === 'Space') setCanvasTemporaryPan(false);
    };
    window.addEventListener('keydown', handleSpaceKeyDown);
    window.addEventListener('keyup', handleSpaceKeyUp);
    return () => {
      window.removeEventListener('keydown', handleSpaceKeyDown);
      window.removeEventListener('keyup', handleSpaceKeyUp);
    };
  }, []);

  /**
   * Drag start (Task 4.2.1 + Task 5.2): React Flow's own drag logic decides
   * the group. `getDragItems` collects every selected node plus the grabbed
   * one, so:
   *  - a grabbed block that IS part of a real multi-selection drags the whole
   *    group (React Flow moves every selected node; position changes arrive
   *    per-id in `handleNodesChange` — no custom delta math);
   *  - a grabbed block that is NOT selected becomes the sole selection first
   *    (React Flow already unselected everything else at drag start, because
   *    `selectNodesOnDrag` is false), so only that block moves.
   */
  const handleNodeDragStart: OnNodeDrag = useCallback(
    (_, node) => {
      setDragGestureActive(true);
      const store = useEditorStore.getState();
      const selected = store.selectedBlockIds;
      // MATH drag state must initialize on EVERY math drag start, before the
      // selection early-returns below (a re-drag of an already-selected node
      // would otherwise skip the tracking and leave the audit counters unset).
      if (node.type === 'math') {
        setMathDragging(true, node.id);
        // ── [DRAG LIFECYCLE] Start ──
        auditDragCountersRef.current = {
          mathId: node.id,
          startTime: performance.now(),
          frames: 0,
          nodeObjectRecreatedCount: 0,
          internalNodeRecreatedCount: 0,
          dragStartCount: 1,
          dragStopCount: 0,
          positionChangeCount: 0,
          previewChangeCount: 0,
        };
        const internalNode = reactFlow.getInternalNode(node.id);
        const posAbs = (internalNode as unknown as { internals?: { positionAbsolute?: { x: number; y: number } } })?.internals?.positionAbsolute;
        console.log('[DRAG LIFECYCLE] START', JSON.stringify({
          mathId: node.id,
          timestamp: performance.now(),
          previewActive: false,
          reactFlowPosition: node.position,
          layoutPosition: layoutsRef.current.get(node.id) ?? null,
          internalNodePosition: internalNode?.position ?? null,
          internalNodePositionAbsolute: posAbs ? { x: posAbs.x, y: posAbs.y } : null,
          internalUserNodeIdentity: 'SAME',
          userNodeSelected: (internalNode as unknown as { internals?: { userNode?: { selected?: boolean } } })?.internals?.userNode?.selected ?? false,
          dragging: true,
          selected: selected,
          rfSelected: reactFlow.getNodes().filter((n) => n.selected).map((n) => n.id),
          focusedBlockId: store.focusedBlockId,
        }));
      }
      if (selected.includes(node.id) && selected.length > 1) return;
      if (selected.length === 1 && selected[0] === node.id) return;
      store.selectManyBlocks([node.id]);
    },
    [reactFlow],
  );

  /**
   * MATH insertion detection: on every drag move, check if the cursor is
   * over a TEXT node and find the nearest paragraph insertion point.
   * Only updates the preview state — does NOT write to layouts. React Flow's
   * internal drag controls MATH's visual position. On drop, the final position
   * is calculated from the gap geometry and saved to layouts.
   */
  const handleNodeDrag: OnNodeDrag = useCallback(
    (event, node) => {
      // Only MATH nodes can be inserted into TEXT
      if (node.type !== 'math') return;

      const clientX = 'touches' in event ? event.changedTouches[0]?.clientX ?? 0 : event.clientX;
      const clientY = 'touches' in event ? event.changedTouches[0]?.clientY ?? 0 : event.clientY;

      // Find which TEXT node the cursor is over using getBoundingClientRect.
      // elementsFromPoint won't work because TEXT has pointer-events: none
      // during MATH drag. Instead, iterate all TEXT nodes and check bounds.
      const textNodes = document.querySelectorAll('[data-canvas-block="text"]');
      let textBlockId: string | null = null;
      let textWrapperEl: HTMLElement | null = null;

      // Re-drag of an ALREADY-inserted MATH: its own persistent spacer is
      // hidden at drag start (no double gap), so the TEXT collapses and the
      // cursor — over the MATH node still floating inside the TEXT's reserved
      // gap band — falls outside the shrunken TEXT rect. Without compensation
      // the re-entry depends on a sub-pixel boundary. While the MATH overlaps
      // the TEXT horizontally, the cursor ON the MATH counts as over TEXT;
      // once the MATH leaves the TEXT's horizontal span (drag-out), the cursor
      // stops counting and the drop becomes a normal drag-stop (relation
      // removed) — the exit behavior is preserved.
      const draggedMathLayout = layoutsRef.current.get(node.id);
      const draggedMathEl = document.querySelector(`[data-block-id="${node.id}"]`);

      for (const el of textNodes) {
        if (!(el instanceof HTMLElement)) continue;
        const bid = el.getAttribute('data-block-id');
        if (bid == null || bid === node.id) continue;
        const rect = el.getBoundingClientRect();
        const insideText =
          clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
        const overFloatingMath =
          !insideText &&
          draggedMathLayout?.insertion?.textBlockId === bid &&
          draggedMathEl != null &&
          (() => {
            const mRect = draggedMathEl.getBoundingClientRect();
            const horizontalOverlap = mRect.left < rect.right && mRect.right > rect.left;
            return (
              horizontalOverlap &&
              clientX >= mRect.left &&
              clientX <= mRect.right &&
              clientY >= mRect.top &&
              clientY <= mRect.bottom
            );
          })();
        if (insideText || overFloatingMath) {
          textBlockId = bid;
          textWrapperEl = el;
          break;
        }
      }

      // ── [RUNTIME AUDIT] Node identity tracking — EVERY frame, preview or not.
      // NOTE: the `node` param of onNodeDrag is spread fresh by React Flow on
      // EVERY frame (getEventHandlerParams), so comparing it directly is
      // meaningless. The truthful identity lives in the store: the user node
      // object (our controlled nodes array), its `internals.userNode`
      // reference, and the internal node entry created by adoptUserNodes.
      const internalNodeNow = reactFlow.getInternalNode(node.id);
      const userNodeNow = (internalNodeNow as unknown as { internals?: { userNode?: object } } | null)?.internals?.userNode ?? null;
      const internalUserNodeNow = (internalNodeNow as unknown as { internals?: { userNode?: object } } | null)?.internals?.userNode ?? null;
      const prevUserNodeObj = auditUserNodeIdsRef.current.get(node.id);
      const prevInternalNodeObj = auditInternalNodeIdsRef.current.get(node.id);
      const prevInternalUserNodeObj = auditInternalUserNodeIdsRef.current.get(node.id);
      const userNodeSelectedNow = (userNodeNow as { selected?: boolean } | null)?.selected ?? false;
      const userNodeSelectedBefore = (prevUserNodeObj as { selected?: boolean } | null)?.selected ?? false;
      const counters = auditDragCountersRef.current;
      const userNodeRecreated = prevUserNodeObj != null && userNodeNow != null && prevUserNodeObj !== userNodeNow;
      const internalNodeRecreated = prevInternalNodeObj != null && internalNodeNow != null && prevInternalNodeObj !== internalNodeNow;
      const internalUserNodeRecreated = prevInternalUserNodeObj != null && internalUserNodeNow != null && prevInternalUserNodeObj !== internalUserNodeNow;
      if (userNodeRecreated && counters != null) counters.nodeObjectRecreatedCount++;
      if (internalNodeRecreated && counters != null) counters.internalNodeRecreatedCount++;
      auditUserNodeIdsRef.current.set(node.id, userNodeNow);
      auditInternalNodeIdsRef.current.set(node.id, internalNodeNow);
      auditInternalUserNodeIdsRef.current.set(node.id, internalUserNodeNow);
      if (counters != null) counters.frames++;

      // Transition-based identity events: logged ONLY at the moment of change.
      if (userNodeRecreated) {
        console.log('[NODE IDENTITY CHANGED]', JSON.stringify({
          mathBlockId: node.id,
          timestamp: performance.now(),
          userNodeSelectedBefore,
          userNodeSelectedNow,
        }));
      }
      if (internalNodeRecreated) {
        console.log('[INTERNAL NODE IDENTITY CHANGED]', JSON.stringify({
          mathBlockId: node.id,
          timestamp: performance.now(),
          internalUserNodeRecreated,
          userNodeSelectedBefore,
          userNodeSelectedNow,
        }));
      }

      const logDragFrame = (payload: Record<string, unknown>): void => {
        if (counters != null) counters.previewChangeCount++;
        console.log('[DRAG FRAME]', JSON.stringify({
          mathBlockId: node.id,
          timestamp: performance.now(),
          eventType: 'handleNodeDrag',
          ...payload,
          viewport: reactFlow.getViewport(),
          reactFlowPosition: node.position,
          positionAbsolute: (internalNodeNow as unknown as { internals?: { positionAbsolute?: { x: number; y: number } } })?.internals?.positionAbsolute,
          measured: (internalNodeNow as unknown as { measured?: { width: number; height: number } })?.measured,
          layoutPosition: layoutsRef.current.get(node.id) ?? null,
          nodeObjectIdentity: userNodeNow != null && prevUserNodeObj === userNodeNow ? 'SAME' : 'RECREATED',
          internalNodeIdentity: internalNodeNow != null && prevInternalNodeObj === internalNodeNow ? 'SAME' : 'RECREATED',
          internalUserNodeIdentity: internalUserNodeNow != null && prevInternalUserNodeObj === internalUserNodeNow ? 'SAME' : 'RECREATED',
          userNodeSelectedBefore,
          userNodeSelectedNow,
          dragging: true,
          selected: useEditorStore.getState().selectedBlockIds,
          focusedBlockId: useEditorStore.getState().focusedBlockId,
        }));
      };

      if (textBlockId == null || textWrapperEl == null) {
        setMathInsertionPreview(null);
        gapScreenYCacheRef.current = null;
        const prevPreview = auditPreviewStateRef.current;
        if (prevPreview.active) {
          auditPreviewStateRef.current = { active: false, textBlockId: null, paragraphIndex: -1 };
          logDragFrame({ previewActive: false, textBlockId: null, paragraphIndex: null });
        }
        return;
      }

      // Find the content area (the inner Box with paragraphs)
      const contentArea =
        textWrapperEl.querySelector('[contenteditable]') ??
        textWrapperEl.querySelector('p')?.parentElement ??
        textWrapperEl;

      const paragraphs = Array.from(contentArea.querySelectorAll('p'));
      if (paragraphs.length === 0) {
        setMathInsertionPreview(null);
        gapScreenYCacheRef.current = null;
        const prevPreview = auditPreviewStateRef.current;
        if (prevPreview.active) {
          auditPreviewStateRef.current = { active: false, textBlockId: null, paragraphIndex: -1 };
          logDragFrame({ previewActive: false, textBlockId: null, paragraphIndex: null });
        }
        return;
      }

      // Find the nearest insertion point by comparing cursor Y to paragraph boundaries.
      // Hit-test against UN-SHIFTED geometry: once the transient gap renders at
      // index g, every paragraph below it is pushed down by the gap height, so
      // live rects would mislead the boundary test (the cursor hovering the
      // gap band measures closer to the paragraph ABOVE it → index drift).
      // Subtracting the gap offset for paragraphs below the rendered gap makes
      // the hit-test stable frame-to-frame.
      let insertionIndex = paragraphs.length; // default: after last paragraph
      let minDistance = Infinity;

      const previewNow = useMathInsertionStore.getState().preview;
      const transientGapEl = textWrapperEl.querySelector('[data-insertion-gap]');
      const gapOffset = transientGapEl != null ? transientGapEl.getBoundingClientRect().height : 0;
      const gapIndex = previewNow != null && gapOffset > 0 ? previewNow.paragraphIndex : -1;

      // The live gap band IS the insertion slot: a cursor inside it must map to
      // gapIndex, not to the nearest paragraph boundary. And a cursor BELOW the
      // gap sits inside paragraphs that were pushed down by gapOffset, so the
      // comparison must shift the cursor back into the un-shifted flow too —
      // otherwise it measures closer to the paragraph ABOVE (index drift).
      const gapBandRect = transientGapEl != null ? transientGapEl.getBoundingClientRect() : null;
      const inGapBand = gapBandRect != null && clientY >= gapBandRect.top && clientY <= gapBandRect.bottom;
      const hitTestY = gapBandRect != null && clientY > gapBandRect.bottom ? clientY - gapOffset : clientY;

      if (inGapBand && gapIndex >= 0) {
        insertionIndex = gapIndex;
        minDistance = 0;
      }

      console.log('[HIT DEBUG]', JSON.stringify({
        clientY,
        gapOffset,
        gapIndex,
        gapBandRect: gapBandRect ? { top: gapBandRect.top, bottom: gapBandRect.bottom } : null,
        inGapBand,
        hitTestY,
        paraTops: paragraphs.map((p) => Math.round(p.getBoundingClientRect().top)),
        finalIndex: insertionIndex,
      }));

      for (let i = 0; i < paragraphs.length; i++) {
        const pRect = paragraphs[i].getBoundingClientRect();
        const shift = i > gapIndex ? gapOffset : 0;
        const pTop = pRect.top - shift;
        const pBottom = pRect.bottom - shift;

        // Before this paragraph
        const distBefore = Math.abs(hitTestY - pTop);
        if (distBefore < minDistance) {
          minDistance = distBefore;
          insertionIndex = i;
        }

        // After the last paragraph
        if (i === paragraphs.length - 1) {
          const distAfter = Math.abs(hitTestY - pBottom);
          if (distAfter < minDistance) {
            minDistance = distAfter;
            insertionIndex = i + 1;
          }
        }
      }

      // Get MATH node height for gap calculation
      const mathNode = reactFlow.getInternalNode(node.id);
      const measuredHeight = (mathNode as unknown as { measured?: { height?: number } })?.measured?.height;
      const mathHeight = measuredHeight ?? node.measured?.height ?? 80;
      const gapHeight = mathHeight + INSERTION_PADDING;

      // Capture gapScreenY BEFORE setMathInsertionPreview triggers a re-render
      // that inserts the gap and shifts paragraph positions. This is the only
      // reliable source for the drop position (B3 fix). The boundary is cached
      // per (textBlockId, paragraphIndex): once the gap renders it shifts the
      // paragraphs below it, so re-reading the boundary every frame would feed
      // the shift back into the preview (an oscillation of the stored gap Y).
      let gapScreenY: number;
      const cachedBoundary = gapScreenYCacheRef.current;
      if (cachedBoundary != null && cachedBoundary.textBlockId === textBlockId && cachedBoundary.paragraphIndex === insertionIndex) {
        gapScreenY = cachedBoundary.screenY;
      } else {
        if (insertionIndex === 0) {
          gapScreenY = paragraphs[0].getBoundingClientRect().top;
        } else if (insertionIndex >= paragraphs.length) {
          const lastRect = paragraphs[paragraphs.length - 1].getBoundingClientRect();
          gapScreenY = lastRect.bottom - (paragraphs.length - 1 > gapIndex ? gapOffset : 0);
        } else {
          const pRect = paragraphs[insertionIndex].getBoundingClientRect();
          gapScreenY = pRect.top - (insertionIndex > gapIndex ? gapOffset : 0);
        }
        gapScreenYCacheRef.current = { textBlockId, paragraphIndex: insertionIndex, screenY: gapScreenY };
      }

      // Compute the gap's full screen-space rectangle BEFORE the gap is rendered.
      // This is the single source of truth for MATH's position during preview.
      // Width = content area width (where the gap will render).
      // Height = gapHeight (MATH height + padding).
      // Left = content area left edge.
      // Top = gapScreenY (the insertion boundary).
      const contentRect = contentArea.getBoundingClientRect();
      const gapRect = {
        left: contentRect.left,
        top: gapScreenY,
        width: contentRect.width,
        height: gapHeight,
      };

      // Compute flow-space position for the gap. This is stored in the preview
      // and used by MathNode for CSS-transform-based visual positioning.
      // It is also used on drop as the final layout position.
      // IMPORTANT: We do NOT call setLayouts here — that would change the
      // controlled node position every frame, causing deriveStableNodes to
      // rebuild the node object and destroying React Flow's internal drag
      // entry (error #015).
      const gapFlowPos = reactFlow.screenToFlowPosition({ x: gapRect.left, y: gapRect.top });

      // ── [RUNTIME AUDIT] Consolidated per-transition state (was per-frame spam) ──
      const prevPreview = auditPreviewStateRef.current;
      const previewChanged =
        !prevPreview.active ||
        textBlockId !== prevPreview.textBlockId ||
        insertionIndex !== prevPreview.paragraphIndex;
      if (previewChanged) {
        auditPreviewStateRef.current = { active: true, textBlockId, paragraphIndex: insertionIndex };

        const gapDomEl = textWrapperEl.querySelector('[data-insertion-gap]');
        const gapDomRect = gapDomEl?.getBoundingClientRect() ?? null;
        const mathDomEl = document.querySelector(`[data-block-id="${node.id}"]`);
        const mathDomRect = mathDomEl?.getBoundingClientRect() ?? null;
        const viewport = reactFlow.getViewport();
        const mathInsideGap =
          mathDomRect != null &&
          gapDomRect != null &&
          mathDomRect.left >= gapDomRect.left &&
          mathDomRect.right <= gapDomRect.right &&
          mathDomRect.top >= gapDomRect.top &&
          mathDomRect.bottom <= gapDomRect.bottom;

        logDragFrame({
          previewActive: true,
          textBlockId,
          paragraphIndex: insertionIndex,
          gapRect,
          gapDomRect: gapDomRect ? { left: gapDomRect.left, top: gapDomRect.top, width: gapDomRect.width, height: gapDomRect.height } : null,
          mathRect: mathDomRect ? { left: mathDomRect.left, top: mathDomRect.top, width: mathDomRect.width, height: mathDomRect.height } : null,
          mathInsideGap,
          viewport: { x: viewport.x, y: viewport.y, zoom: viewport.zoom },
        });
      }

      setMathInsertionPreview({
        textBlockId,
        paragraphIndex: insertionIndex,
        gapHeight,
        mathBlockId: node.id,
        gapScreenY,
        mathFlowX: gapFlowPos.x,
        gapRect,
        gapFlowPos,
      });
    },
    [reactFlow],
  );

  /**
   * Drag stop (Task 4.2.1): the live positions already landed in the layout
   * overlay via position changes. Persist the dragged node and every member
   * of the selection group (they moved together) to localStorage — each
   * block keeps its own independent layout entry. A stored user-resized
   * width/height survives the move (the layout entry is merged, never
   * replaced by the bare new position).
   */
  const handleNodeDragStop: OnNodeDrag = useCallback(
    (_, node) => {
      setDragGestureActive(false);
      const preview = useMathInsertionStore.getState().preview;

      if (preview != null && preview.mathBlockId === node.id) {
        // ── [RUNTIME AUDIT] DROP GEOMETRY — before clear ──
        const mathDomEl = document.querySelector(`[data-block-id="${node.id}"]`);
        const mathRectBefore = mathDomEl?.getBoundingClientRect() ?? null;
        const gapDomElBefore = document.querySelector('[data-insertion-gap]');
        const gapRectBefore = gapDomElBefore?.getBoundingClientRect() ?? null;
        const textWrapperEl = document.querySelector(`[data-block-id="${preview.textBlockId}"]`);
        const textRectBefore = textWrapperEl?.getBoundingClientRect() ?? null;

        // Insertion drop: use the position of the RENDERED gap element.
        //
        // The pre-render `preview.gapFlowPos` (from `gapScreenY`) is NOT a
        // reliable landing position: the transient gap shifts the paragraphs
        // below it, so the last frame's boundary measurement can point at a
        // shifted paragraph top — the stored position then disagrees with the
        // visually rendered gap and MATH lands below it. The rendered
        // `[data-insertion-gap]` element is the stable visual truth (MATH was
        // pinned to it during the drag via the CSS transform): its screen
        // rect converted to flow coordinates is exactly where the gap sits
        // and where the persistent spacer will render. Fall back to the
        // pre-computed position only when the gap element is absent (first
        // frame of the preview, where the pre-render value is still correct).
        const gapDomEl = document.querySelector('[data-insertion-gap]');
        let flowPos = preview.gapFlowPos;
        if (gapDomEl != null) {
          const gapRectLive = gapDomEl.getBoundingClientRect();
          if (gapRectLive.width > 0 && gapRectLive.height > 0) {
            flowPos = reactFlow.screenToFlowPosition({ x: gapRectLive.left, y: gapRectLive.top });
          }
        }

        // Reserved spacer height: the MATH node's measured height at drop time
        // (deterministic — no re-measure round-trip needed), falling back to
        // the preview's own gap height when the measurement is unavailable.
        const internalNodeAtDrop = reactFlow.getInternalNode(node.id) as unknown as
          | { measured?: { height?: number } }
          | null
          | undefined;
        const mathHeightAtDrop =
          internalNodeAtDrop?.measured?.height && internalNodeAtDrop.measured.height > 0
            ? internalNodeAtDrop.measured.height
            : node.measured?.height && node.measured.height > 0
              ? node.measured.height
              : preview.gapHeight - INSERTION_PADDING;
        const dropGapHeight = mathHeightAtDrop + INSERTION_PADDING;

        // Update the layout overlay with the gap position AND the persistent
        // insertion relation (textBlockId + paragraphIndex + reserved height).
        // The relation is spatial-only: the TEXT document content is never
        // touched — TextNode derives a permanent spacer from it. The gap
        // position was computed from the gap element's screen rect, so it is
        // the final position for MATH and survives the preview cleanup.
        const insertion = {
          textBlockId: preview.textBlockId,
          paragraphIndex: preview.paragraphIndex,
          gapHeight: dropGapHeight,
        };
        setLayouts((prev) => {
          const next = new Map(prev);
          const existing = next.get(node.id);
          next.set(node.id, {
            x: flowPos.x,
            y: flowPos.y,
            ...(existing?.width !== undefined && { width: existing.width }),
            ...(existing?.height !== undefined && { height: existing.height }),
            insertion,
          });
          return next;
        });

        // Persist to localStorage
        const existingLayout = layoutsRef.current.get(node.id);
        saveBlockLayout(lessonId, node.id, {
          x: flowPos.x,
          y: flowPos.y,
          ...(existingLayout?.width !== undefined && { width: existingLayout.width }),
          ...(existingLayout?.height !== undefined && { height: existingLayout.height }),
          insertion,
        });

        // ── [RUNTIME AUDIT] INSERTION PERSISTENCE (transition-only) ──
        console.log('[INSERTION PERSISTENCE]', JSON.stringify({
          mathId: node.id,
          textBlockId: preview.textBlockId,
          paragraphIndex: preview.paragraphIndex,
          previewActive: true,
          persistentInsertion: insertion,
          flowPosition: { x: flowPos.x, y: flowPos.y },
          mathRect: mathRectBefore ? { left: mathRectBefore.left, top: mathRectBefore.top, width: mathRectBefore.width, height: mathRectBefore.height } : null,
          textRect: textRectBefore ? { left: textRectBefore.left, top: textRectBefore.top, width: textRectBefore.width, height: textRectBefore.height } : null,
        }));

        // ── [RUNTIME AUDIT] DRAG SUMMARY ──
        const counters = auditDragCountersRef.current;
        if (counters != null) {
          console.log('[DRAG SUMMARY]', {
            mathId: node.id,
            dragDuration: performance.now() - counters.startTime,
            dragFrames: counters.frames,
            nodeObjectRecreatedCount: counters.nodeObjectRecreatedCount,
            internalNodeRecreatedCount: counters.internalNodeRecreatedCount,
            dragStartCount: counters.dragStartCount,
            dragStopCount: 1,
            positionChangeCount: counters.positionChangeCount,
            previewChangeCount: counters.previewChangeCount,
          });
        }

        // ── [RUNTIME AUDIT] DROP GEOMETRY — after clear (async) ──
        // NOTE: reads 250ms after the drop, AFTER React committed the
        // persistent spacer (a same-frame rAF would measure the TEXT node
        // before the insertions data propagated to TextNode).
        window.setTimeout(() => {
          const mathDomElAfter = document.querySelector(`[data-block-id="${node.id}"]`);
          const mathRectAfter = mathDomElAfter?.getBoundingClientRect() ?? null;
          const gapDomElAfter = document.querySelector('[data-insertion-gap]');
          const textWrapperAfter = document.querySelector(`[data-block-id="${preview.textBlockId}"]`);
          const textRectAfter = textWrapperAfter?.getBoundingClientRect() ?? null;
          const paragraphRectsAfter = textWrapperAfter
            ? Array.from(textWrapperAfter.querySelectorAll('p')).map((p, i) => ({
                index: i,
                rect: p.getBoundingClientRect(),
              }))
            : [];

          console.log('[DROP GEOMETRY]', {
            mathId: node.id,
            beforeDrop: {
              mathRect: mathRectBefore ? { left: mathRectBefore.left, top: mathRectBefore.top, width: mathRectBefore.width, height: mathRectBefore.height } : null,
              gapRect: gapRectBefore ? { left: gapRectBefore.left, top: gapRectBefore.top, width: gapRectBefore.width, height: gapRectBefore.height } : null,
              textRect: textRectBefore ? { left: textRectBefore.left, top: textRectBefore.top, width: textRectBefore.width, height: textRectBefore.height } : null,
              layoutPosition: layoutsRef.current.get(node.id) ?? null,
            },
            afterDrop: {
              mathRect: mathRectAfter ? { left: mathRectAfter.left, top: mathRectAfter.top, width: mathRectAfter.width, height: mathRectAfter.height } : null,
              gapExists: gapDomElAfter != null,
              textRect: textRectAfter ? { left: textRectAfter.left, top: textRectAfter.top, width: textRectAfter.width, height: textRectAfter.height } : null,
              layoutPosition: layoutsRef.current.get(node.id) ?? null,
            },
            delta: mathRectBefore && mathRectAfter ? {
              left: mathRectAfter.left - mathRectBefore.left,
              top: mathRectAfter.top - mathRectBefore.top,
              width: mathRectAfter.width - mathRectBefore.width,
              height: mathRectAfter.height - mathRectBefore.height,
            } : null,
          });

          // ── [RUNTIME AUDIT] TEXT MATH OVERLAP ──
          if (mathRectAfter && paragraphRectsAfter.length > 0) {
            const overlaps = paragraphRectsAfter.map(({ index, rect }) => {
              const overlapX = mathRectAfter.left < rect.right && mathRectAfter.right > rect.left;
              const overlapY = mathRectAfter.top < rect.bottom && mathRectAfter.bottom > rect.top;
              return {
                index,
                rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                overlapX,
                overlapY,
                overlaps: overlapX && overlapY,
              };
            });
            console.log('[TEXT MATH OVERLAP]', JSON.stringify({
              mathId: node.id,
              mathRect: { left: mathRectAfter.left, top: mathRectAfter.top, width: mathRectAfter.width, height: mathRectAfter.height },
              paragraphs: overlaps,
            }));
          }

          // ── [RUNTIME AUDIT] POST DROP INSERTION (transition-only) ──
          const persistentLayout = layoutsRef.current.get(node.id);
          const persistentGapEl = textWrapperAfter?.querySelector('[data-persistent-gap]');
          const gapDomRectAfter = persistentGapEl?.getBoundingClientRect() ?? null;
          const mathInGap =
            mathRectAfter != null &&
            gapDomRectAfter != null &&
            mathRectAfter.top >= gapDomRectAfter.top - 2 &&
            mathRectAfter.bottom <= gapDomRectAfter.bottom + 2;
          const overlapsAfter = paragraphRectsAfter.some(({ rect }) =>
            mathRectAfter != null &&
            mathRectAfter.left < rect.right &&
            mathRectAfter.right > rect.left &&
            mathRectAfter.top < rect.bottom &&
            mathRectAfter.bottom > rect.top,
          );
          console.log('[POST DROP INSERTION]', JSON.stringify({
            mathId: node.id,
            textBlockId: preview.textBlockId,
            paragraphIndex: preview.paragraphIndex,
            previewActive: false,
            persistentInsertion: persistentLayout?.insertion ?? null,
            persistentGapExists: persistentGapEl != null,
            mathInGap,
            overlap: overlapsAfter,
            mathRect: mathRectAfter ? { left: mathRectAfter.left, top: mathRectAfter.top, width: mathRectAfter.width, height: mathRectAfter.height } : null,
            gapRect: gapDomRectAfter ? { left: gapDomRectAfter.left, top: gapDomRectAfter.top, width: gapDomRectAfter.width, height: gapDomRectAfter.height } : null,
            textRect: textRectAfter ? { left: textRectAfter.left, top: textRectAfter.top, width: textRectAfter.width, height: textRectAfter.height } : null,
          }));
        }, 250);

        clearMathInsertionAll();
        return;
      }

      // Normal drag stop (no insertion preview): persist React Flow's position.
      // If the dragged MATH had a persistent insertion relation (it was
      // dropped between paragraphs before), the relation is REMOVED — the MATH
      // left the TEXT flow, so the TEXT spacer must disappear with it. This
      // applies to the dragged node and every member of the selection group.
      const store = useEditorStore.getState();
      for (const id of [node.id, ...store.selectedBlockIds]) {
        const entry = layoutsRef.current.get(id);
        if (entry == null) continue;
        const { insertion: _droppedInsertion, ...positionOnly } = entry;
        void _droppedInsertion;
        const saved: BlockLayout = {
          x: positionOnly.x,
          y: positionOnly.y,
          ...(positionOnly.width !== undefined && { width: positionOnly.width }),
          ...(positionOnly.height !== undefined && { height: positionOnly.height }),
        };
        saveBlockLayout(lessonId, id, saved);
      }
      setLayouts((prev) => {
        const next = new Map(prev);
        for (const id of [node.id, ...store.selectedBlockIds]) {
          const entry = next.get(id);
          if (entry == null) continue;
          const { insertion: _droppedInsertion, ...positionOnly } = entry;
          void _droppedInsertion;
          next.set(id, { ...positionOnly });
        }
        return next;
      });

      clearMathInsertionAll();
    },
    [lessonId, reactFlow],
  );

  /**
   * Clicking the empty canvas (Task 4.4 + Task 5.2): only while SELECT is the
   * active tool (and Space is not held) does the click commit/exits a running
   * editing session exactly like Escape — `focusBlock(null)` (the text is
   * already in the store via updateBlock, so nothing is lost) — and then
   * clears the selection (React Flow itself resets its selection on the pane
   * click; `applySelection(null)` keeps the store in lockstep). In HAND the
   * pane click changes nothing.
   */
  const handlePaneClick = useCallback((): void => {
    const toolState = useCanvasToolStore.getState();
    if (toolState.tool !== 'select' || toolState.temporaryPan) return;
    const store = useEditorStore.getState();
    if (store.focusedBlockId != null) store.focusBlock(null);
    applySelection(null);
    // Clear any lingering MATH insertion state
    clearMathInsertionAll();
  }, [applySelection]);

  const handleCreateBlock = useCallback(
    (type: LessonBlockType): void => {
      const store = useEditorStore.getState();
      const rect = containerRef.current?.getBoundingClientRect();
      const viewportCenter = rect
        ? reactFlow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
        : { x: DEFAULT_BLOCK_POSITION.x, y: DEFAULT_BLOCK_POSITION.y };

      // Task 7: the palette item is context-aware. With an active text
      // selection inside a TEXT block it CONVERTS the selection into a
      // heading — the source block becomes the heading in place (same id, so
      // the canvas position and the saved layout are kept) and the before/
      // after text parts become NEW TEXT blocks, cascaded from the source
      // position. A selection that cannot be converted (math, cross-block,
      // multi-paragraph, stale) is a no-op — never a silent heading creation.
      // Without any selection the regular create-new flow below runs.
      if (type === 'HEADING') {
        const conversion = consumeTextSelectionConversion();
        if (conversion === 'unsupported') return;
        if (conversion != null) {
          const result = store.convertTextSelectionToHeading(
            conversion.sourceId,
            conversion.before,
            conversion.after,
            conversion.selected,
          );
          if (result == null) return;
          setCanvasTool('select');
          // The heading inherited the source id: it already sits on the
          // source's saved position. Only the extra text parts need a free
          // cascade offset, starting from the source layout (or the viewport
          // center when the source has no saved layout).
          const sourceLayout = loadBlockLayouts(lessonId).get(conversion.sourceId);
          const base = sourceLayout ?? viewportCenter;
          setLayouts((prev) => {
            let next: Map<string, BlockLayout> = new Map(prev);
            for (const id of result.extraIds) {
              const position = findFreeBlockPlacement(next, base);
              saveBlockLayout(lessonId, id, position);
              next = new Map(next);
              next.set(id, position);
            }
            return next;
          });
          // Same contract as Add → Текст/MATH: the heading opens in editing.
          focusBlockEditor(result.headingId);
          return;
        }
      }

      const id = store.insertBlockAt(type, store.document.blocks.length);
      if (id != null) {
        // After the Add flow the canvas returns to SELECT (Task 5).
        setCanvasTool('select');
        // New blocks open straight in editing mode (Add → Text/MATH → type).
        store.focusBlock(id);
        // The new block's position is computed from the LIVE layout map
        // (inside the functional update, chained over every queued update),
        // never from a render-time closure: the viewport center when free,
        // otherwise the first free cascade offset. Two blocks can never be
        // placed on the same coordinates — even when two creations land in
        // one frame. Existing entries are never touched: only the new id is
        // added, so every existing block keeps its exact position.
        setLayouts((prev) => {
          const position = findFreeBlockPlacement(prev, viewportCenter);
          saveBlockLayout(lessonId, id, position);
          const next = new Map(prev);
          next.set(id, position);
          return next;
        });
        focusBlockEditor(id);
      }
    },
    [lessonId, reactFlow],
  );

  /**
   * Pencil commit → layout (Pencil tool): a committed stroke is a fresh
   * DrawingBlock whose node must sit exactly where the ink is. The stroke's
   * bounds origin becomes the drawing's layout entry (node position ===
   * bounds origin, see the canvas adapter), so the strokes render in place
   * and the layout overlay persists it like any other block position.
   */
  const handleStrokeCommitted = useCallback(
    (drawingId: string, origin: { x: number; y: number }): void => {
      setLayouts((prev) => {
        const next = new Map(prev);
        next.set(drawingId, origin);
        return next;
      });
      saveBlockLayout(lessonId, drawingId, origin);
    },
    [lessonId],
  );

  return (
    <Box ref={containerRef} tabIndex={-1} sx={{ flex: 1, minHeight: 0, minWidth: 0, position: 'relative', outline: 'none' }}>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        colorMode={dark ? 'dark' : 'light'}
        nodesConnectable={false}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onPaneClick={handlePaneClick}
        onSelectionChange={handleSelectionChange}
        // Task 5.2 — standard React Flow selection machinery:
        //  - SELECT tool: pane drag draws the selection box (selectionOnDrag),
        //    clicks select nodes (elementsSelectable), Shift adds/removes
        //    membership (selectionKeyCode), pane click clears;
        //  - HAND (or Space): the canvas pans (panOnDrag), nothing is
        //    selectable and no selection box can start.
        panOnDrag={tool === 'hand' || temporaryPan}
        selectionOnDrag={canSelect}
        selectionKeyCode="Shift"
        multiSelectionKeyCode="Shift"
        elementsSelectable={canSelect}
        // Task 4.2.1: dragging a node never drags previously-selected nodes
        // automatically. selectNodesOnDrag stays false — a node becomes part
        // of a multi-drag only through an explicit selection (Shift+click,
        // selection box, Cmd+A); group drags are React Flow's own
        // getDragItems over the explicit selection.
        selectNodesOnDrag={false}
        deleteKeyCode={null}
        // A double click on the empty canvas must not zoom (Task 5.2): zoom
        // is reserved for the wheel / pinch; double click only enters block
        // editing. This also keeps the viewport transform stable when a
        // double click's second press lands on the pane instead of the node.
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color={theme.palette.divider}
          bgColor={theme.palette.background.default}
        />
        <Controls showInteractive={false} />
        {/* Pencil tool: full-canvas gesture surface. Rendered INSIDE
            <ReactFlow> so it shares the canvas stacking context: above the
            node layer (renderer z4), below the zoom panels (z5) — the panels
            stay clickable while the pencil is active. As a ReactFlow child it
            must not render its own overlay chrome. */}
        <PencilSurface onStrokeCommitted={handleStrokeCommitted} />
        <EraserSurface />
      </ReactFlow>

      {blocks.length === 0 && (
        <Box
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 500, color: 'text.secondary' }}>
            Начните создавать урок
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.disabled', mt: 0.5 }}>
            Добавьте текст, изображение, формулу или другой блок
          </Typography>
        </Box>
      )}

      <AddBlockToolbar
        anchorEl={addMenuAnchor}
        onClose={() => setAddMenuAnchor(null)}
        onCreateBlock={handleCreateBlock}
      />
      <CanvasToolbar onAddClick={openAddBlockToolbar} />
    </Box>
  );
}

/**
 * ReactFlowProvider wraps the whole surface so the add-block toolbar and the
 * viewport share one React Flow instance (viewport center in flow
 * coordinates for new blocks).
 */
export function CanvasViewport(): ReactNode {
  return (
    <ReactFlowProvider>
      <CanvasContent />
    </ReactFlowProvider>
  );
}
