import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  useStoreApi,
  ViewportPortal,
} from '@xyflow/react';
import type {
  Node,
  NodeTypes,
  OnMove,
  OnNodeDrag,
  OnNodesChange,
  OnSelectionChangeFunc,
  ReactFlowState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { EditorToolbar } from '../../../shared/editor/toolbar';
import type { AddBlockTool } from '../../../shared/editor/toolbar';
import { CanvasControls, CanvasZoomInput, stepZoom } from '../../../shared/editor/canvas';
import { CanvasVerticalScrollbar } from './CanvasVerticalScrollbar';
import { addBlockToolToLessonType } from './addBlockToolAdapter';
import { requestImagePick } from '../blocks/image/imagePickRequest';
import { requestPdfPick } from '../blocks/pdf/pdfPickRequest';
import { requestEpubPick } from '../blocks/epub/epubPickRequest';
import { resolveYouTubeBlock, validateDragPayload, YT_MIME, type YouTubeBlockPayload } from '../blocks/youtube/resolve';
import { computeNewBlockPosition } from '@/shared/canvas/layoutNewBlock';
import { parseYoutubeUrl as parseYouTubeUrl, youtubeDimensions } from '../blocks/youtube/youtubeUrl';
import { useOptionalNotifier } from '@/app/providers/NotifierProvider';
import { TextNode, TEXT_NODE_INITIAL_WIDTH, TEXT_NODE_INITIAL_HEIGHT } from './TextNode';
import { MathNode } from './MathNode';
import { HeadingNode } from './HeadingNode';
import { DividerNode } from './DividerNode';
import { StaticBlockNode } from './StaticBlockNode';
import { ImageNode } from './ImageNode';
import { AudioNode, AUDIO_NODE_MIN_WIDTH } from './AudioNode';
import { PdfNode } from './PdfNode';
import { EpubNode } from './EpubNode';
import { DrawingNode } from './DrawingNode';
import { QuestionReferenceNode } from './QuestionReferenceNode';
import { StickyNoteNode } from '../blocks/sticky-note/StickyNoteNode';
import { YouTubeNode } from './YouTubeNode';
import { QuestionPickerModal } from './QuestionPickerModal';
import { PencilSurface } from './PencilSurface';
import { EraserSurface } from './EraserSurface';
import { focusBlockEditor } from './focusBlockEditor';
import { useLessonEditorContext } from './LessonEditorContext';
import { BlockMeasurementProvider } from './BlockMeasurementContext';
import type { CanvasMeasurement } from './BlockMeasurementContext';
import { CanvasVisiblePaneProvider } from './CanvasVisiblePaneContext';
import type { CanvasVisiblePaneValue } from './CanvasVisiblePaneContext';
import { useEditorBlocks, useEditorFocusedBlockId, useEditorReadOnly, useEditorSelectionIds, useEditorStore } from '../model/editorStore';
import { useCanvasViewportResetToken, useCanvasTool, useCanvasTemporaryPan, useCanvasToolStore, useEraserSize, usePencilColor, setCanvasTool, setCanvasTemporaryPan } from '../model/canvasTool';
import type { LessonBlock } from '../model/types';
import { canvasSelectableBlockIds, documentBlocksToCanvasNodes, isPinnedAudioBlock } from '../model/canvasAdapter';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { cloneBlock, createBlockId, createQuestionReferenceBlock } from '../model/adapters';
import { createStickyNoteBlock } from '../model/adapters';
import { STICKY_NOTE_COLORS, STICKY_NOTE_INITIAL_WIDTH, STICKY_NOTE_INITIAL_HEIGHT } from '../model/constants';
import type { StickyNoteColor } from '../model/types';
import { getSnappedPosition } from '../utils/alignmentGuides';
import type { GuideLine } from '../utils/alignmentGuides';
import { AlignmentGuidesLayer } from './AlignmentGuidesLayer';
import type { BlockLayout } from '../model/blockLayout';
import type { BlockSize } from '../model/blockLayout';
import {
  DEFAULT_BLOCK_POSITION,
  INSERTION_PADDING,
  alignBlocksVertically,
  audioFlowWidth,
  clampTextBlockWidth,
  computeAppendedBlockPlacement,
  computeCenteredBlockPlacement,
  computeNewBlockPlacement,
  computeVerticalStackCorrections,
  createSettlePoll,
  defaultBlockSizeForType,
  documentBlocksToRects,
  findAnchorBlock,
  footprintForNewBlock,
  loadBlockLayouts,
  paintedCardFlowSize,
  placementFootprintForType,
  removeBlockLayout,
  resolveContentHeightShift,
  resolveCopyColumnX,
  restackBlocksBelowAnchor,
  saveBlockLayout,
  visiblePaneRect,
  visiblePaneRectWithFallback,
} from '../model/blockLayout';
import { consumeTextSelectionConversion } from '../model/textSelectionSnapshot';import { clearMathInsertionAll, setMathDragging, setMathInsertionPreview, useMathInsertionStore } from '../model/mathInsertion';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import {
  CONTENT_VIEW_PADDING,
  IDENTITY_VIEWPORT,
  MAX_ZOOM,
  MIN_ZOOM,
  clampViewport,
  clampViewportToContent,
  getContentBounds,
} from '../model/viewportPersistence';
import type { CanvasViewport, ContentRect } from '../model/viewportPersistence';
import { PdfOverlayProvider } from './InteractivePdfOverlayContext';
import { PdfCardStateProvider, usePdfCardStateLookup } from './PdfCardStateContext';
import { InteractivePdfOverlayLayer } from './InteractivePdfOverlayLayer';
import { InlineBlankSidebar } from './InlineBlankSidebar';
import { YouTubeBlockSettings } from '../blocks/youtube/YouTubeBlockSettings';
import { hasArmedFieldDelete } from '../../pdf-form/model/fieldDeleteClaim';
import { hasArmedTextBoxDelete } from '../../pdf-form/model/textBoxDeleteClaim';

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
  divider: DividerNode,
  block: StaticBlockNode,
  drawing: DrawingNode,
  image: ImageNode,
  audio: AudioNode,
  pdf: PdfNode,
  epub: EpubNode,
  question_reference: QuestionReferenceNode,
  sticky_note: StickyNoteNode,
  youtube: YouTubeNode,
};

const EMPTY_EDGES: never[] = [];
const PRO_OPTIONS = { hideAttribution: true } as const;

/** Flow-unit offset applied to each successive Cmd/Ctrl+V paste. */
const PASTE_OFFSET = 24;

/**
 * Clipboard entry for canvas-level Cmd/Ctrl+C / Cmd/Ctrl+V: a deep-cloned
 * block plus its manual-resize dimensions (width/height live in the layout
 * overlay, not in the block itself — a pasted copy must keep them).
 */
interface BlockClipboardEntry {
  block: LessonBlock;
  width?: number;
  height?: number;
  scale?: number;
  baseWidth?: number;
}

/**
 * Starting snapshot of a clone-on-drag gesture (Cmd/Ctrl+drag): the dragged
 * group ids with their canonical pre-drag positions. Captured at drag start,
 * consumed at drag stop where the ORIGINALS snap back to these positions and
 * the COPIES land at the drop position.
 */
interface CloneDragSnapshot {
  startPositions: ReadonlyMap<string, { x: number; y: number }>;
}

/**
 * Ghost rectangle of an ORIGINAL block left at its pre-drag position during
 * a Cmd/Ctrl+drag clone gesture (flow coordinates). Captured at drag start so
 * the shadow does not follow the dragged copy.
 */
interface CloneDragGhost {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Class applied to the dragged node wrapper while Cmd/Ctrl+drag clones it. */
const CLONE_DRAG_COPY_NODE_CLASS = 'clone-drag-copy';
/** Fallback ghost size when neither measurement nor layout is available (flow units). */
const DEFAULT_CLONE_GHOST_WIDTH = 240;
const DEFAULT_CLONE_GHOST_HEIGHT = 96;

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * TEMPORARY diagnostics for Cmd/Ctrl+drag clone + Cmd/Ctrl+C/V.
 * Off in production and in tests; enabled in the dev server automatically or
 * explicitly with `localStorage.setItem('schoolpoint:lesson-editor:debug', '1')`
 * (`'0'` forces it off, even in dev).
 */
const DRAG_CLONE_DEBUG_KEY = 'schoolpoint:lesson-editor:debug';

function isDragCloneDebugEnabled(): boolean {
  try {
    const flag = localStorage.getItem(DRAG_CLONE_DEBUG_KEY);
    if (flag === '1') return true;
    if (flag === '0') return false;
  } catch {
    /* storage unavailable — fall back to the build mode */
  }
  return import.meta.env.DEV && import.meta.env.MODE !== 'test';
}

function dragCloneLog(event: string, payload?: Record<string, unknown>): void {
  if (!isDragCloneDebugEnabled()) return;
  console.info(`[lesson-editor:drag-clone] ${event}`, payload ?? {});
}

function describeElement(el: Element | null): string {
  if (el == null) return 'null';
  const tag = el.tagName.toLowerCase();
  const editable = (el as HTMLElement).isContentEditable === true ? '[contenteditable]' : '';
  return `${tag}${editable}`;
}

/** True when the drag/pointer event holds Cmd (Meta) or Ctrl. */
function eventHoldsCloneModifier(event: MouseEvent | TouchEvent): boolean {
  const modifiers = event as { metaKey?: boolean; ctrlKey?: boolean };
  return modifiers.metaKey === true || modifiers.ctrlKey === true;
}

/**
 * Flow-space visual overlay for a Cmd/Ctrl+drag clone gesture:
 *  - a dashed, semi-transparent ghost OUTLINE at every dragged block's
 *    pre-drag position (the original stays there);
 *  - a dashed outline + «Копия» badge following the dragged block (the copy
 *    being pulled out), positioned from the live node projection.
 *
 * Rendered through ViewportPortal so both rectangles live in flow
 * coordinates and pan/zoom with the canvas. Pointer-transparent: the gesture
 * stays owned by React Flow. Removed entirely on drag stop.
 */
function CloneDragVisualLayer({
  ghosts,
  liveNodes,
}: {
  ghosts: readonly CloneDragGhost[] | null;
  liveNodes: readonly Node[];
}): ReactNode {
  const theme = useTheme();
  if (ghosts == null || ghosts.length === 0) return null;
  const liveById = new Map(liveNodes.map((node) => [node.id, node]));
  const accent = theme.palette.primary.main;
  return (
    <ViewportPortal>
      {ghosts.map((ghost) => {
        const live = liveById.get(ghost.id);
        const liveX = live?.position.x ?? ghost.x;
        const liveY = live?.position.y ?? ghost.y;
        return (
          <Fragment key={ghost.id}>
            {/* Original stays here: translucent dashed contour. */}
            <div
              data-testid={`clone-drag-ghost-${ghost.id}`}
              data-clone-ghost="true"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                transform: `translate(${ghost.x}px, ${ghost.y}px)`,
                width: ghost.width,
                height: ghost.height,
                boxSizing: 'border-box',
                border: `2px dashed ${accent}`,
                borderRadius: 6,
                backgroundColor: alpha(accent, 0.08),
                opacity: 0.55,
                pointerEvents: 'none',
                zIndex: 10040,
              }}
            />
            {/* Dragged block is the copy: dashed outline + badge. */}
            <div
              data-testid={`clone-drag-copy-${ghost.id}`}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                transform: `translate(${liveX}px, ${liveY}px)`,
                width: ghost.width,
                height: ghost.height,
                pointerEvents: 'none',
                zIndex: 10050,
              }}
            >
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxSizing: 'border-box',
                  border: `2px dashed ${accent}`,
                  borderRadius: 6,
                  boxShadow: `0 0 0 4px ${alpha(accent, 0.12)}`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: -20,
                  left: 0,
                  padding: '1px 6px',
                  borderRadius: 4,
                  backgroundColor: accent,
                  color: theme.palette.primary.contrastText,
                  fontSize: 11,
                  fontWeight: 600,
                  lineHeight: '16px',
                  whiteSpace: 'nowrap',
                }}
              >
                Копия
              </div>
            </div>
          </Fragment>
        );
      })}
    </ViewportPortal>
  );
}

/**
 * Shared snap pipeline for canvas drags (generic — no node-type branches).
 *
 * React Flow's controlled mode treats `onNodesChange` as a notification: it
 * snapshots its internals (dragItems/nodeLookup) BEFORE invoking the callback,
 * so an in-place `change.position` adjustment (the live snap below) reaches
 * ONLY our `nodes` state — never RF's dragItems/lookup. The drop commit reads
 * the lookup (unsnapped pointer positions) while the live frames rendered
 * snapped, so without re-snapping at commit the canonical rebuild visibly
 * jumps back by the snap delta (≤ SNAP_THRESHOLD per axis). Both the live
 * path (`handleNodesChange`) and the commit path (`handleNodeDragStop`) go
 * through these two pure helpers, so the committed position always equals
 * the last rendered frame.
 */
interface SnapRawPosition {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface StaticNodeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Static (non-dragged) node bounds from RF internals; zero-size/unmeasured entries excluded. */
function collectStaticBounds(
  lookup: ReadonlyMap<string, { position: { x: number; y: number }; measured?: { width?: number; height?: number } | null }>,
  excludeIds: ReadonlySet<string>,
): Map<string, StaticNodeBounds> {
  const staticBounds = new Map<string, StaticNodeBounds>();
  for (const [id, internal] of lookup) {
    if (excludeIds.has(id)) continue;
    const w = internal.measured?.width ?? 0;
    const h = internal.measured?.height ?? 0;
    if (w <= 0 || h <= 0) continue;
    if (!Number.isFinite(internal.position.x) || !Number.isFinite(internal.position.y)) continue;
    staticBounds.set(id, { x: internal.position.x, y: internal.position.y, width: w, height: h });
  }
  return staticBounds;
}

/** Guide-snap deltas for raw pointer positions (clamped, zero when out of range). */
function snapDeltasForRawPositions(
  rawPositions: ReadonlyArray<SnapRawPosition>,
  staticBounds: ReadonlyMap<string, StaticNodeBounds>,
): { dx: number; dy: number; result: import('../utils/alignmentGuides').SnapResult } {
  const result = getSnappedPosition(rawPositions, staticBounds);
  const dx =
    typeof result?.snappedDeltaX === 'number' && Number.isFinite(result.snappedDeltaX) && Math.abs(result.snappedDeltaX) <= 10
      ? result.snappedDeltaX
      : 0;
  const dy =
    typeof result?.snappedDeltaY === 'number' && Number.isFinite(result.snappedDeltaY) && Math.abs(result.snappedDeltaY) <= 10
      ? result.snappedDeltaY
      : 0;
  return { dx, dy, result };
}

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
/**
 * Pure document → node projection with stable identities (exported for
 * unit tests of the projection contract: canonical positions, AUDIO
 * compact content-driven size vs manual-resize overlay precedence,
 * node-object stability).
 */
export function deriveStableNodes(
  blocks: readonly LessonBlock[],
  layouts: ReadonlyMap<string, BlockLayout>,
  focusedBlockId: string | null,
  selectedIds: readonly string[],
  prev: readonly Node[],
  nonDraggable: boolean,
  onConversionComplete?: (result: import('../model/canvasAdapter').ConversionResult) => void,
  skipSelectionRebuild = false,
  audioFlowWidthValue: number | null = null,
  expandedBlockId: string | null = null,
  textPaneWidth: number | null = null,
  onQuestionReferenceResize?: (commit: import('../model/canvasAdapter').QuestionReferenceResizeCommit) => void,
): Node[] {
  const prevById = new Map(prev.map((node) => [node.id, node]));
  const selected = new Set(selectedIds);
  const next: Node[] = [];
  const projected = documentBlocksToCanvasNodes(
    blocks,
    layouts,
    onConversionComplete,
    undefined,
    audioFlowWidthValue,
    textPaneWidth,
    onQuestionReferenceResize,
  );
  for (const node of projected) {
    // While a MATH node is being edited (LaTeX editor), node drag is disabled
    // so that text handling inside the editor never drags the node. A focused
    // TEXT/HEADING node stays draggable: editing and moving are independent
    // gestures — presses inside the editing surface are stopped at the capture
    // phase by TextNode/HeadingNode (pointerdown + mousedown), while the node
    // frame and the move grip keep reaching React Flow's node drag. Locking
    // TEXT/HEADING here would freeze every block right after the one-click-to-edit
    // focus, making text/heading blocks unmovable without an explicit Escape first.
    // In HAND mode (or while Space is held) every node is non-draggable so a
    // drag that starts on a node pans the viewport instead of moving the node.
    const nodeWithFocus =
      node.data.kind === 'math' && focusedBlockId === node.id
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
    // Expanded/active block lock (Push-Down contract): a block in the
    // expanded view (pdfPanelStore `expandedBlockId`, any block type) is
    // pinned against accidental drags — `draggable: false` for React Flow's
    // gesture engine plus the `nodrag` class on the node wrapper (XYFlow's
    // drag start ignores presses inside `.nodrag`). Part of the stability
    // key below, so expand/collapse rebuilds exactly that node once.
    const nodeWithExpand =
      expandedBlockId != null && nodeWithPointer.id === expandedBlockId
        ? { ...nodeWithPointer, draggable: false, className: 'nodrag' }
        : nodeWithPointer;
    const nodeWithDrag = nonDraggable ? { ...nodeWithExpand, draggable: false } : nodeWithExpand;
    // AUDIO compact node (detached Winamp-style card): a block WITHOUT an
    // explicitly user-resized overlay width keeps its natural content-driven
    // size (the ~400px waveform card caps itself via DETACHED_CARD_MAX_WIDTH,
    // the AudioNode frame caps the grab zone via AUDIO_NODE_COMPACT_WIDTH) —
    // the full-pane derivation (`audioFlowWidth`) is NOT applied to the node
    // anymore: it forced every detached player to span the whole working
    // area and left a pane-wide transparent frame (with its selection
    // outline) behind the small card. An entry WITH a width keeps it: that
    // width came from an intentional manual resize and must not be
    // destroyed (projected by documentBlocksToCanvasNodes above).
    // Other block types are untouched. `audioFlowWidthValue` is used by
    // documentBlocksToCanvasNodes for PINNED PDF full-pane width only.
    const nodeWithAudioWidth = nodeWithDrag;
    const nodeWithSelection = selected.has(node.id) ? { ...nodeWithAudioWidth, selected: true } : nodeWithAudioWidth;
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
      existing.className === nodeWithSelection.className &&
      existing.style === nodeWithSelection.style
    ) {
      // Если прямо сейчас идет драг — ЖЕСТКО ЗАПРЕЩЕНО пересоздавать объект ноды!
      // skipSelectionRebuild ДОЛЖЕН приходить из синхронного рефа
      // dragGestureActiveRef.current, а не из асинхронного стейта
      // dragGestureActive (иначе selectManyBlocks в handleNodeDragStart
      // триггерит пересоздание до того как стейт успел стать true → ReactFlow
      // сбрасывает measured → visibility:hidden + Error #015).
      const isDragging = skipSelectionRebuild;
      // React Flow echoes deselection as an explicit `selected: false`
      // boolean (its `select` change always carries a boolean), while the
      // canonical projection leaves the flag `undefined` for unselected
      // nodes. Compare the SELECTED STATE — `false` for both forms — not
      // the raw flag: otherwise every deselect echo rebuilds the node
      // object, resetting React Flow measurement (adoptUserNodes rebuilds
      // the internal entry and drops `measured`) while the re-measure
      // round-trips back through onNodesChange — the re-entry burst behind
      // "Maximum update depth exceeded" in <StoreUpdater>. Reusing the
      // previous object keeps RF's `false` in place (equivalent state) with
      // zero new references; real transitions (false↔true) still rebuild.
      const selectionMatches =
        (existing.selected ?? false) === (nodeWithSelection.selected ?? false);
      if (selectionMatches || isDragging) {
        // Во время любого драга ВСЕГДА возвращаем существующий объект!
        // Live gesture: keep the old object (and its stale selection field).
        // Rebuilding now would replace React Flow's internal entry mid-drag
        // and break the gesture (error #015 family); the effect re-runs when
        // the gesture ends and rebuilds then. Node components read selection
        // from the store, so the stale field is never rendered.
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
  const storeApi = useStoreApi();
  const { fitView, getViewport, zoomTo } = reactFlow;
  // Latest React Flow instance for effects that must NOT re-run when the
  // instance identity changes (unrelated re-renders / mock closures).
  const reactFlowRef = useRef(reactFlow);
  useEffect(() => {
    reactFlowRef.current = reactFlow;
  }, [reactFlow]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);
  const overlayRef = useCallback((el: HTMLDivElement | null) => setOverlayEl(el), []);
  const [pinnedAreaEl, setPinnedAreaEl] = useState<HTMLDivElement | null>(null);
  const pinnedAreaRef = useCallback((el: HTMLDivElement | null) => setPinnedAreaEl(el), []);
  // Keep legacy names for PdfOverlayProvider (single stable root, no portal remount)
  const pinnedOverlayEl = pinnedAreaEl;
  const inlineOverlayEl = overlayEl;

  // ── Canvas nav controls collapse state (persisted) ──────
  const [isNavCollapsed, setIsNavCollapsed] = useState(() => {
    try {
      return localStorage.getItem('schoolpoint:editor:canvas_controls_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleNavCollapse = useCallback(() => {
    setIsNavCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('schoolpoint:editor:canvas_controls_collapsed', String(next));
      } catch { /* noop */ }
      return next;
    });
  }, []);
  const { lessonId, readOnly: contextReadOnly } = useLessonEditorContext();
  const storeReadOnly = useEditorReadOnly();
  const readOnly = contextReadOnly || storeReadOnly;
  // Pin state per block id — a pinned card paints in the editor-level pinned
  // band, not in the canvas flow space (see `isCanvasBlock`).
  const getCardState = usePdfCardStateLookup();

  const blocks = useEditorBlocks();
  const focusedBlockId = useEditorFocusedBlockId();
  const selectedBlockIds = useEditorSelectionIds();
  // Expanded/active block (any type): its node is drag-locked in the
  // projection (deriveStableNodes `expandedBlockId`) so an expanded block
  // cannot be dragged accidentally while the blocks below flow around it.
  // Collapsed-inline is exempt (the dock is gone, the node is an ordinary
  // visible compact block): the lock receives null and the node stays
  // draggable. Part of the stability key, so toggles rebuild it once.
  const expandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const panelCollapsed = usePdfPanelStore((state) => state.isCollapsed);
  const lockBlockId = panelCollapsed ? null : expandedBlockId;
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const viewportResetToken = useCanvasViewportResetToken();
  const pencilColor = usePencilColor();
  const eraserSize = useEraserSize();
  const nonDraggable =
    readOnly || tool === 'hand' || tool === 'pencil' || tool === 'eraser' || temporaryPan;
  const canSelect = !readOnly && tool === 'select' && !temporaryPan;
  // Pan is allowed ONLY for the explicit Hand tool, Space+left (temporaryPan)
  // and the middle mouse button. In SELECT, left-button drags draw a
  // selection box; empty-pane left clicks clear the selection but never move
  // the viewport. Read-only mode disables panning completely.
  const panOnDrag: boolean | number[] = readOnly
    ? false
    : tool === 'hand' || temporaryPan
      ? [0, 1]
      : [1];
  const [layouts, setLayouts] = useState<ReadonlyMap<string, BlockLayout>>(() => loadBlockLayouts(lessonId));
  const layoutsRef = useRef(layouts);
  useEffect(() => {
    layoutsRef.current = layouts;
  }, [layouts]);
  const lessonIdRef = useRef(lessonId);
  useEffect(() => {
    lessonIdRef.current = lessonId;
  }, [lessonId]);

  /**
   * QUESTION_REFERENCE proportional resize commit (from the node's custom
   * corner handle). Updates both the live layout state (so projection,
   * copy/paste and persistence see the scaled box) and localStorage.
   */
  const handleQuestionReferenceResizeCommit = useCallback(
    (commit: import('../model/canvasAdapter').QuestionReferenceResizeCommit) => {
      const current = layoutsRef.current.get(commit.blockId);
      const next: BlockLayout = {
        ...(current ?? { x: commit.x, y: commit.y }),
        x: commit.x,
        y: commit.y,
        width: commit.width,
        height: commit.height,
        scale: commit.scale,
        baseWidth: commit.baseWidth,
      };
      saveBlockLayout(lessonIdRef.current, commit.blockId, next);
      setLayouts((prev) => {
        const map = new Map(prev);
        map.set(commit.blockId, next);
        return map;
      });
    },
    [],
  );
  /**
   * Last known rendered footprint per block (flow units) — the geometry cache
   * that survives React Flow's measurement drop (see `measureBlock`).
   */
  const measuredSizesRef = useRef(new Map<string, BlockSize>());

  /**
   * Keep the geometry cache in sync with React Flow's measurements.
   *
   * React Flow keeps the measured size in its INTERNAL node store and DROPS
   * it whenever the projection rebuilds a node object (`adoptUserNodes`
   * copies `measured` from the USER node, and our nodes never carry one); the
   * ResizeObserver restores it only after the next paint. A geometry command
   * that runs inside that window — the ADD flow (a picker click) and
   * «Переместить наверх» (a button click) — would read "no size" and fall
   * back to the small per-type floor, which is smaller than the painted card:
   * a new question card would then be placed ON TOP of the block above it.
   *
   * The cache therefore mirrors every measurement React Flow publishes, so
   * the geometry always describes the card the user sees. The nodeLookup
   * identity changes only when the nodes change (not on pan/zoom), so the
   * subscription is cheap.
   */
  const nodeLookup = useStore(useCallback((s: ReactFlowState) => s.nodeLookup, []));
  useEffect(() => {
    for (const [id, node] of nodeLookup) {
      const width = node.measured?.width;
      const height = node.measured?.height;
      if (
        typeof width === 'number' &&
        Number.isFinite(width) &&
        width > 0 &&
        typeof height === 'number' &&
        Number.isFinite(height) &&
        height > 0
      ) {
        measuredSizesRef.current.set(id, { width, height });
      }
    }
  }, [nodeLookup]);

  // Drawings (Pencil tool) ARE document blocks: their strokes live in
  // `document.blocks`, so the canvas gets them through the ordinary
  // `useEditorBlocks` projection below and the backend through the regular
  // autosave. No per-lesson overlay hydration/persistence happens here; the
  // legacy localStorage overlay is only read for the one-way migration
  // (LessonEditorPage → mergeLegacyDrawings).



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
   * Imperatively open the unified add-block menu. The 'A' hotkey sets this
   * flag to true; the toolbar consumes it and resets via `onAddMenuOpened`.
   */
  const [openAddMenu, setOpenAddMenu] = useState(false);
  const [openStickyPalette, setOpenStickyPalette] = useState(false);
  const [pendingStickyColor, setPendingStickyColor] = useState<StickyNoteColor | null>(null);
  const [mouseScreenPos, setMouseScreenPos] = useState<{ x: number; y: number } | null>(null);
  const openAddBlockToolbar = useCallback((): void => {
    setOpenAddMenu(true);
  }, []);

  // Activity picker modal state
  const [questionPickerOpen, setQuestionPickerOpen] = useState(false);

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
  const prevLessonIdRef = useRef(lessonId);

  /**
   * Viewport control (TRANSIENT, never persisted):
   *  - every page open / lesson switch starts at identity (0, 0, zoom 1);
   *  - «Сбросить вид» in the header resets to the same identity viewport;
   *  - pan offsets are clamped to the content bounding box (see
   *    `enforceViewportBounds` below) even during an explicit hand / Space /
   *    middle-button pan.
   */
  const resetView = useCallback(() => {
    if (typeof reactFlow.setViewport !== 'function') return;
    void reactFlow.setViewport({ ...IDENTITY_VIEWPORT }, { duration: 0 });
  }, [reactFlow]);

  useEffect(() => {
    resetView();
  }, [lessonId, resetView]);

  useEffect(() => {
    if (viewportResetToken === 0) return;
    resetView();
  }, [viewportResetToken, resetView]);

  // Read-only mode never allows a leftover temporary Space-pan.
  useEffect(() => {
    if (readOnly) setCanvasTemporaryPan(false);
  }, [readOnly]);

  useEffect(() => {
    if (blocks.length > 0) sawDocument.current = true;
  }, [blocks]);

  // Reset per-lesson lifecycle refs when lessonId changes: orphan pruning
  // guard protects the new lesson's layouts (sawDocument).
  useEffect(() => {
    if (prevLessonIdRef.current !== lessonId) {
      prevLessonIdRef.current = lessonId;
      sawDocument.current = false;
    }
  }, [lessonId]);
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

  // AUDIO placement geometry: the live pane width (already excludes the
  // sidebar, lesson header, pinned PDF dock and toolbar — never the browser
  // window) and the zoom. Number-only subscriptions, so pan (x/y) never
  // re-renders or re-derives: only zoom and pane resizes change the width.
  // Used ONLY for collision rects (`documentBlocksToRects` liveAudioWidth) —
  // the canvas AUDIO node itself is compact content-driven (no derived node
  // width; a manual-resize overlay width still wins via the adapter).
  // Narrow panes hit the node-minimum floor.
  const paneWidthPx = useStore(useCallback((s: ReactFlowState) => s.width ?? 0, []));
  const paneZoom = useStore(useCallback((s: ReactFlowState) => s.transform?.[2] ?? 0, []));
  const derivedAudioWidth = audioFlowWidth(paneWidthPx, paneZoom, AUDIO_NODE_MIN_WIDTH);
  // Pane height, same single-purpose subscription as the width: a resize only
  // re-derives the visible rectangle used when placing a NEW block.
  const paneHeightPx = useStore(useCallback((s: ReactFlowState) => s.height ?? 0, []));

  /**
   * The visible React Flow pane in flow coordinates — the working area a new
   * block must fit into. Read on demand (never a render-time closure): the
   * viewport transform is only meaningful at the moment of the Add gesture,
   * and the pane px are the live store values. `null` (no geometry yet)
   * leaves the caller on its previous base.
   */
  const visiblePane = useCallback(
    () => visiblePaneRect(reactFlow.getViewport(), paneWidthPx, paneHeightPx),
    [reactFlow, paneWidthPx, paneHeightPx],
  );

  /**
   * Placement lookup with a client-size fallback for the pre-measurement
   * frame (`width`/`height` still 0 in the React Flow store). The direct
   * `visiblePane()` contract stays unchanged for existing consumers; new
   * block placement uses this resolver so a click before React Flow reports
   * its pane size still centres inside the visible area instead of falling
   * back to the document chain.
   */
  const placementVisiblePane = useCallback(() => {
    const direct = visiblePane();
    if (direct != null) return direct;
    const rect = containerRef.current?.getBoundingClientRect();
    const fallbackWidth =
      rect != null && Number.isFinite(rect.width) && rect.width > 0
        ? rect.width
        : typeof window !== 'undefined' && Number.isFinite(window.innerWidth)
          ? window.innerWidth
          : 0;
    const fallbackHeight =
      rect != null && Number.isFinite(rect.height) && rect.height > 0
        ? rect.height
        : typeof window !== 'undefined' && Number.isFinite(window.innerHeight)
          ? window.innerHeight
          : 0;
    return visiblePaneRectWithFallback(
      reactFlow.getViewport(),
      paneWidthPx,
      paneHeightPx,
      fallbackWidth,
      fallbackHeight,
    );
  }, [visiblePane, reactFlow, paneWidthPx, paneHeightPx]);

  /**
   * The working-area width in FLOW units (pane CSS px ÷ live zoom).
   *
   * REACTIVE (it changes with the zoom and with a window resize) so a card
   * that fills the working area can use it as a CSS width: its on-screen size
   * stays the pane's pixel width at every zoom, and it never leaves the
   * canvas. `null` while the pane size is not known yet.
   */
  const paneWidth =
    paneWidthPx > 0 && paneZoom > 0 ? paneWidthPx / paneZoom : null;
  const paneHeight =
    paneHeightPx > 0 && paneZoom > 0 ? paneHeightPx / paneZoom : null;

  const canvasViewportCenter = useCallback((): BlockLayout | null => {
    const visible = placementVisiblePane();
    if (visible == null) return null;
    return { x: visible.x + visible.width / 2, y: visible.y + visible.height / 2 };
  }, [placementVisiblePane]);

  const notifier = useOptionalNotifier();

  /** Stable context value — a new object would re-render every card. */
  const canvasVisiblePane = useMemo<CanvasVisiblePaneValue>(
    () => ({
      lookup: visiblePane,
      paneWidth,
      paneHeight,
      zoom: paneZoom,
      viewportCenter: canvasViewportCenter,
    }),
    [visiblePane, paneWidth, paneHeight, paneZoom, canvasViewportCenter],
  );

  /**
   * Live-measured footprint of one canvas block (render truth) in FLOW
   * coordinates — shared by placement (`measuredSizesFor`) and the move-to-top
   * resolver. Returns `undefined` when no usable measurement exists, so callers
   * fall back to the overlay size / per-type floor.
   *
   * Two measurement planes by rendering contract:
   * - Regular canvas blocks: the footprint lives ONLY on React Flow's internal
   *   nodeLookup entries (see the fit gate below):
   *   `getInternalNode(id)?.measured` is the DOM `offsetWidth`/`offsetHeight`
   *   — layout pixels in the untransformed flow space, already flow units. An
   *   ancestor `scale(zoom)` never changes layout, so no division by zoom is
   *   applied here (dividing shrinks every footprint at zoom != 1 and the
   *   cascade stops inside the true rects — e.g. a PDF born on top of the
   *   AUDIO bar). Vendored proof (`@xyflow/system`): `getDimensions =
   *   offsetWidth/offsetHeight` used raw, while only `getBoundingClientRect`
   *   deltas are divided by zoom (`getHandleBounds`); `getNodeDimensions`
   *   interchanges `measured`/`node.width` freely.
   * - Overlay-rendered interactive cards (INTERACTIVE_PDF / INTERACTIVE_IMAGE
   *   QUESTION_REFERENCE): the React Flow node is a transparent anchor; the
   *   painted card lives in the overlay plane OUTSIDE the transformed
   *   viewport (screen px), measured there ÷ live zoom (see below).
   *
   * Blocks without a usable measured entry (hidden expanded PDF, unmounted
   * nodes, anchor without a painted card) return `undefined` and fall back to
   * the overlay/type floors inside `documentBlocksToRects` / conservative
   * geometry contracts. Pinned AUDIO is skipped there before any size
   * matters — it has no canvas node and reserves no rect.
   *
   * LAST KNOWN SIZE: React Flow keeps the measured size in its INTERNAL node
   * store and DROPS it whenever the projection rebuilds a node object
   * (`adoptUserNodes` copies `measured` from the USER node, and our nodes
   * never carry one); the ResizeObserver restores it only after the next
   * paint. A geometry command that runs inside that window (a click handler)
   * would read "no size" and the scan would fall back to the per-type floor —
   * 640 × 400 for a question card, while the painted card (the full question
   * text plus the inline answer fields) is much taller. The moved card would
   * then be planned INTO its neighbour: the reported overlap. The cache keeps
   * the last REAL size, so the geometry always describes the card the user
   * sees; the live measurement still wins whenever it is available.
   */
  const measureBlock = useCallback(
    (blockId: string): BlockSize | undefined => {
      // Legacy overlay-rendered interactive image card (INTERACTIVE_IMAGE
      // QUESTION_REFERENCE): the React Flow node is a transparent anchor; the
      // painted card lives in the canvas overlay plane OUTSIDE the transformed
      // viewport, so its flow-space footprint is the painted DOM size / live
      // zoom. INTERACTIVE_PDF now renders inline in its node and takes the
      // normal DOM measurement path below.
      const anchorEl = document.querySelector(
        `[data-interactive-image-anchor="${blockId}"]`,
      );
      if (anchorEl != null) {
        const paintedEl = (overlayEl ?? document).querySelector(
          `[data-interactive-card-id="${blockId}"]`,
        );
        if (!(paintedEl instanceof HTMLElement)) return undefined;
        const paintedRect = paintedEl.getBoundingClientRect();
        const painted = paintedCardFlowSize(
          paintedRect.width,
          paintedRect.height,
          reactFlow.getViewport().zoom,
        );
        if (painted != null) measuredSizesRef.current.set(blockId, painted);
        return painted;
      }

      // Live DOM truth first: the React Flow node wrapper is the painted box
      // (offsetWidth/offsetHeight are already in flow units — ancestor zoom
      // never changes layout sizes). Reading it directly keeps geometry fresh
      // after typing, wrapping, font loads and window resizes even before the
      // internal `measured` entry round-trips through onNodesChange.
      const renderedNodes = containerRef.current?.querySelectorAll<HTMLElement>(
        '.react-flow__node[data-id]',
      );
      if (renderedNodes != null) {
        for (const nodeEl of renderedNodes) {
          if (nodeEl.getAttribute('data-id') !== blockId) continue;
          const domWidth = nodeEl.offsetWidth;
          const domHeight = nodeEl.offsetHeight;
          if (
            typeof domWidth === 'number' &&
            Number.isFinite(domWidth) &&
            domWidth > 0 &&
            typeof domHeight === 'number' &&
            Number.isFinite(domHeight) &&
            domHeight > 0
          ) {
            const domSize: BlockSize = { width: domWidth, height: domHeight };
            measuredSizesRef.current.set(blockId, domSize);
            return domSize;
          }
        }
      }

      const measured = reactFlow.getInternalNode(blockId)?.measured;
      const width = measured?.width;
      const height = measured?.height;
      if (
        typeof width !== 'number' ||
        !Number.isFinite(width) ||
        width <= 0 ||
        typeof height !== 'number' ||
        !Number.isFinite(height) ||
        height <= 0
      ) {
        // React Flow dropped the measurement (the node object was rebuilt and
        // the ResizeObserver has not re-measured it yet): serve the last known
        // REAL size instead of the per-type floor, which is smaller than the
        // painted card and would plan the moved card into its neighbour.
        return measuredSizesRef.current.get(blockId);
      }
      const size: BlockSize = { width, height };
      measuredSizesRef.current.set(blockId, size);
      return size;
    },
    [reactFlow, overlayEl],
  );

  /**
   * Force React Flow to re-measure every mounted node from the live DOM.
   * ResizeObserver already covers content growth; this covers layout shifts
   * that do not change the observer target itself — webfont swap
   * (`document.fonts.ready`) and window/container resizes.
   */
  const remeasureAllNodes = useCallback((): void => {
    const root = containerRef.current;
    const rfState = storeApi.getState() as unknown as {
      updateNodeInternals?: (
        updates: Map<string, { id: string; nodeElement: Element; force: boolean }>,
      ) => void;
    };
    if (root == null || typeof rfState.updateNodeInternals !== 'function') return;
    const updates = new Map<string, { id: string; nodeElement: Element; force: boolean }>();
    root.querySelectorAll<HTMLElement>('.react-flow__node[data-id]').forEach((nodeEl) => {
      const id = nodeEl.getAttribute('data-id');
      if (id != null && id.length > 0) {
        updates.set(id, { id, nodeElement: nodeEl, force: true });
      }
    });
    if (updates.size > 0) rfState.updateNodeInternals(updates);
  }, [storeApi]);

  /**
   * Re-measure actual text/content heights after webfont loading and window
   * resize, and once when the document's blocks start rendering. ResizeObserver
   * inside React Flow handles continuous content edits itself.
   */
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    const schedule = (): void => {
      if (cancelled) return;
      if (typeof requestAnimationFrame === 'function') {
        if (rafId !== 0) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (!cancelled) remeasureAllNodes();
        });
      } else {
        remeasureAllNodes();
      }
    };
    window.addEventListener('resize', schedule);
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    let removeFontsDone: (() => void) | null = null;
    if (fonts != null) {
      const onFontsChanged = (): void => schedule();
      if (fonts.status === 'loaded') schedule();
      else Promise.resolve(fonts.ready).then(onFontsChanged).catch(() => {});
      fonts.addEventListener?.('loadingdone', onFontsChanged);
      removeFontsDone = () => fonts.removeEventListener?.('loadingdone', onFontsChanged);
    }
    schedule();
    return () => {
      cancelled = true;
      if (rafId !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedule);
      removeFontsDone?.();
    };
  }, [lessonId, blocks.length, remeasureAllNodes]);

  /**
   * FALSE when a block paints NO card in the canvas flow space.
   *
   * - The panel's expanded PDF/EPUB: its canvas node is `display: none` and
   *   the running viewer lives in the panel — the block occupies nothing in
   *   the working area.
   * - A card pinned in the editor-level pinned band (legacy interactive image
   *   overlay card or SENTENCE_BUILDER): the band is a flex SIBLING of the
   *   canvas, so the document position the block keeps describes nothing in
   *   the flow space. Such a block must not push the moved card down.
   *   INTERACTIVE_PDF now renders inline in its node and always occupies flow
   *   space (even if an old persisted pin flag exists).
   *
   * Shared by the Add flow and «Переместить наверх»: both reserve the same
   * obstacles.
   */
  const isCanvasBlock = useCallback(
    (blockId: string): boolean => {
      if (lockBlockId != null && blockId === lockBlockId) return false;
      // Only cards that actually render in an overlay plane can be pinned out
      // of canvas flow. INTERACTIVE_PDF now renders inline in its node, so a
      // legacy `pinned: true` state for it must not hide it from placement.
      const overlayAnchor = document.querySelector(
        `[data-interactive-image-anchor="${blockId}"], [data-sentence-builder-anchor="${blockId}"]`,
      );
      if (overlayAnchor != null && getCardState?.(blockId).pinned === true) return false;
      return true;
    },
    [lockBlockId, getCardState],
  );

  /** Stable context value — a new object would re-render every card. */
  const canvasMeasurement = useMemo<CanvasMeasurement>(
    () => ({ measure: measureBlock, isCanvasBlock }),
    [measureBlock, isCanvasBlock],
  );

  /** Placement snapshot for many blocks, built from `measureBlock`. */
  const measuredSizesFor = (blocks: readonly { id: string }[]): Map<string, BlockSize> => {
    const map = new Map<string, BlockSize>();
    for (const block of blocks) {
      const size = measureBlock(block.id);
      if (size != null) map.set(block.id, size);
    }
    return map;
  };

  /**
   * Layoutable projection for shared `computeNewBlockPosition`: resolves the
   * REAL footprint of every existing block (layout overlay → live DOM /
   * React Flow measurement → per-type floor). This is essential for
   * content-driven blocks without data.height (QUESTION_REFERENCE interactive
   * PDF/IMAGE, plain PDF, text, etc.) — otherwise a small floor fallback puts
   * the new YouTube block on top of them.
   */
  const toLayoutableBlocks = useCallback(
    (blocks: readonly LessonBlock[]) => {
      const latestLayouts = layoutsRef.current;
      return blocks.map((block) => {
        const layout = latestLayouts.get(block.id);
        const live = measureBlock(block.id);
        const fallback = defaultBlockSizeForType(block.type);
        const valid = (value: unknown): number | undefined =>
          typeof value === 'number' && Number.isFinite(value) && value > 0
            ? value
            : undefined;
        return {
          position: block.position,
          data: block.data,
          size: {
            width: valid(layout?.width) ?? valid(live?.width) ?? fallback.width,
            height: valid(layout?.height) ?? valid(live?.height) ?? fallback.height,
          },
        };
      });
    },
    [measureBlock],
  );

  /**
   * Document-space bounding box of all canvas blocks (positions + real
   * width/height). Recomputed when blocks, positions, sizes or measurements
   * change; used to clamp pan dynamically against the lesson content.
   */
  const contentBounds = useMemo<ContentRect | null>(() => {
    if (blocks.length === 0) return null;
    const measuredSizes = new Map<string, BlockSize>();
    for (const block of blocks) {
      const size = measureBlock(block.id);
      if (size != null) measuredSizes.set(block.id, size);
    }
    const rects = documentBlocksToRects(blocks, layouts, {
      liveAudioWidth: derivedAudioWidth,
      measuredSizes,
    });
    return getContentBounds(rects);
  }, [blocks, layouts, derivedAudioWidth, measureBlock, nodeLookup]);

  const enforceViewportBounds = useCallback(
    (viewport: CanvasViewport): void => {
      if (readOnly) return;
      const hasPane = paneWidthPx > 0 && paneHeightPx > 0;
      const clamped =
        hasPane && contentBounds != null
          ? clampViewportToContent(
              viewport,
              { width: paneWidthPx, height: paneHeightPx },
              contentBounds,
              CONTENT_VIEW_PADDING,
            )
          : contentBounds == null
            ? clampViewport(viewport)
            : viewport;
      if (
        clamped.x === viewport.x &&
        clamped.y === viewport.y &&
        clamped.zoom === viewport.zoom
      ) {
        return;
      }
      if (typeof reactFlow.setViewport === 'function') {
        void reactFlow.setViewport(clamped, { duration: 0 });
      }
    },
    [readOnly, paneWidthPx, paneHeightPx, contentBounds, reactFlow],
  );

  const handleViewportMove = useCallback<OnMove>(
    (_event, viewport) => {
      enforceViewportBounds(viewport);
    },
    [enforceViewportBounds],
  );

  const handleViewportMoveEnd = useCallback<OnMove>(
    (_event, viewport) => {
      enforceViewportBounds(viewport);
    },
    [enforceViewportBounds],
  );

  // Re-clamp whenever content bounds, pane size or zoom change: blocks
  // added/deleted/moved/resized, window resized, zoom changed — a pan that
  // became outside the new bounds is pulled back automatically.
  useEffect(() => {
    if (readOnly) return;
    enforceViewportBounds(reactFlow.getViewport());
  }, [contentBounds, paneWidthPx, paneHeightPx, paneZoom, readOnly, enforceViewportBounds, reactFlow]);

  /**
   * AUDIO width is deliberately NEVER frozen into the layout overlay here.
   * A block without a manual-resize width keeps its compact content-driven
   * size (detached waveform card): baking any frame-specific width into the
   * overlay would pin a stale size and destroy the compact default (and
   * would pollute pinned blocks, which have no canvas node at all).
   * Manual resizes keep winning via the overlay (see the canvas adapter:
   * `layout.width` projects onto `node.width`).
   */

  // True while a React Flow drag gesture is active (handleNodeDragStart →
  // handleNodeDragStop). A selection REBUILD must not happen mid-gesture:
  // adoptUserNodes would replace the dragged node's internal entry and break
  // the drag (error #015 family). Kept in STATE (not a ref) so the projection
  // effect re-runs when the gesture ends and resolves the deferred rebuild.
  const [dragGestureActive, setDragGestureActive] = useState(false);
  const dragGestureActiveRef = useRef(false);
  /**
   * Ids that produced `position` changes during the CURRENT drag gesture.
   * The drop commit re-applies the snap to exactly this set (the same set
   * the live path snapped frame-by-frame). Cleared at gesture end.
   */
  const draggedIdsRef = useRef<ReadonlySet<string>>(new Set());

  // --- Cmd/Ctrl+drag clone + Cmd/Ctrl+C/V clipboard ------------------------
  /**
   * Cmd (Meta) / Ctrl held right now. Tracked on WINDOW in the CAPTURE phase
   * (keydown/keyup) so the state is fresh even when focus sits inside a
   * contenteditable or a portal where bubbled key events never reach the
   * canvas. Reset on window blur (a modifier released while the window is
   * unfocused never sends a keyup). The drag start ALSO checks the event's
   * own metaKey/ctrlKey — the ref is a second, independent source of truth.
   */
  const cmdHeldRef = useRef(false);
  /** Snapshot of the clone-on-drag gesture in flight (null for a normal drag). */
  const cloneDragRef = useRef<CloneDragSnapshot | null>(null);
  /**
   * Visual state of the clone-on-drag gesture: ghosts of the originals at
   * their pre-drag positions. Non-null ONLY while a Cmd/Ctrl+drag clone is in
   * flight — drives the ghost/copy overlay, cursor and node marking; cleared
   * on drag stop (and cancelled drags). Doubles as `isCloneDrag`.
   */
  const [cloneDragGhosts, setCloneDragGhosts] = useState<CloneDragGhost[] | null>(null);
  const isCloneDrag = cloneDragGhosts != null;
  /** Canvas-level clipboard for Cmd/Ctrl+C → Cmd/Ctrl+V. */
  const blockClipboardRef = useRef<BlockClipboardEntry[] | null>(null);
  /** Successive pastes cascade by PASTE_OFFSET each. Reset on copy. */
  const pasteCountRef = useRef(0);

  // Alignment guide lines active during a drag gesture. Cleared on drag stop.
  const [activeGuides, setActiveGuides] = useState<{
    vertical: GuideLine | null;
    horizontal: GuideLine | null;
  }>({ vertical: null, horizontal: null });

  /**
   * Single-source projection: canonical nodes are derived from editorStore
   * blocks + layouts via deriveStableNodes. Transient drag positions are
   * overlaid on top so the controlled ReactFlow prop reflects pointer
   * positions immediately — without touching the store, autosave, or the
   * heavy document projection pipeline.
   *
   * A prevNodesRef tracks the last emitted array for the stability cache
   * inside deriveStableNodes (it compares position/size/draggable/selected
   * to decide whether to reuse the previous node object).
   */
  const prevNodesRef = useRef<Node[]>([]);
  const [nodes, setNodes] = useState<Node[]>([]);
  // Option A: editorStore is source of truth. This ref marks a store->RF
  // programmatic sync so the next onSelectionChange echo is not fed back
  // as a new logical selection. Cleared after the echo is ignored.
  const storeSyncPendingRef = useRef<string[] | null>(null);
  // Mirror of the `nodes` state for the projection effect below. React Flow
  // `select` events land here synchronously through handleNodesChange
  // (applyNodeChanges) — ahead of the store, which only learns about them
  // from the passive SelectionListener report. The effect merges these
  // RF-fresh flags (see rfSelectDirtyRef) instead of clobbering them with
  // the store-derived form. Synced in its own effect declared right before
  // the projection effect so the mirror is current whenever it runs.
  const nodesRef = useRef<Node[]>([]);
  // Causality record for selection freshness: set on every React Flow
  // `select` change (genuine user input), consumed by the next projection
  // effect run, cleared by programmatic store writes that supersede pending
  // RF echoes (drag-start grab selection). Lets the effect tell "RF is
  // ahead of the store" (merge RF flags) from "store is ahead of RF"
  // (push store flags) — the two look identical by ids alone.
  const rfSelectDirtyRef = useRef(false);

  // Keeps nodesRef (above) in lockstep with the `nodes` state.
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    // ВО ВРЕМЯ ДРАГА НЕ ПЕРЕСОЗДАВАТЬ КАНОНИЧЕСКИЕ НОДЫ!
    // Это предотвращает сброс измерений ReactFlow и ошибку #015.
    // Во время драга позиции контролирует handleNodesChange через
    // applyNodeChanges — пересоздание canonical здесь запрещено.
    if (dragGestureActiveRef.current) {
      return;
    }

    const prev = prevNodesRef.current;
    // AUDIO nodes are content-driven compact (no pane-derived width): pass
    // null so pane/zoom resizes never rebuild the node objects here.
    // Placement geometry (`documentBlocksToRects` liveAudioWidth) keeps its
    // own derivedAudioWidth subscription below — untouched.
    const canonical = deriveStableNodes(
      blocks,
      layouts,
      focusedBlockId,
      selectedBlockIds,
      prev,
      nonDraggable,
      handleConversionComplete,
      dragGestureActiveRef.current,
      derivedAudioWidth,
      lockBlockId,
      paneWidth,
      handleQuestionReferenceResizeCommit,
    );

    // RF-fresh selection merge (Maximum-update-depth fix, part 2): when
    // React Flow select events arrived since the last run, the `nodes`
    // state already carries the user's newest selection (sync echo) while
    // the store — updated only by the later passive SelectionListener
    // report — may still hold the previous one. Projecting the store form
    // now would revert genuine user input (and the eager adopt below would
    // cement the revert into RF internals before the report lands, so the
    // click seemingly "does nothing"). Explicit booleans from the echo
    // win over the canonical form; untouched ids keep the canonical
    // object (no new references, no re-measure). Without pending RF input
    // the store form wins (programmatic sync pushes store truth to RF and
    // closes the stale-report window — see the eager adopt below).
    // The `?? false` normalization in deriveStableNodes keeps this
    // convergent: echo `false` and canonical `undefined` compare equal, so
    // a consumed merge never rebuilds again.
    const rfSelectPending = rfSelectDirtyRef.current;
    rfSelectDirtyRef.current = false;
    let projected = canonical;
    if (rfSelectPending) {
      const echoById = new Map(nodesRef.current.map((node) => [node.id, node.selected]));
      projected = canonical.map((node) => {
        const echo = echoById.get(node.id);
        if (echo === undefined || echo === node.selected) return node;
        return { ...node, selected: echo };
      });
    }

    // Стабильная проверка
    const stable =
      projected.length === prev.length &&
      projected.every((node, index) => node === prev[index]);
    if (stable) return;

    prevNodesRef.current = projected;
    // EAGER React Flow adopt (Maximum-update-depth fix, part 1): commit the
    // projected nodes into the RF store synchronously through the raw store
    // action — never through `reactFlow.setNodes` (that one goes through
    // the batch queue and re-fires onNodesChange with `replace` changes).
    // Without this, RF adopts the new prop a full passive-effect cycle
    // later (StoreUpdater). In that window any RF store update
    // (ResizeObserver measuring is constant while editing) lets the
    // SelectionListener report the PRE-ADOPT internal selection as if it
    // were new; handleSelectionChange writes it back into the editor store,
    // the effect re-projects, and the cascade re-arms — a self-sustaining
    // store → prop → adopt → stale report → store loop that ends in
    // "Maximum update depth exceeded" in <StoreUpdater> (two overlapping
    // TEXT blocks + click is enough: mousedown selects one node while the
    // click focuses the other). Adopting eagerly closes the window: by the
    // time any interleaving RF update runs, internals already match the
    // store, so every further report is an echo and is suppressed.
    // The StoreUpdater pass over the same array afterwards is a no-op
    // (adopt checkEquality hits on identical references — no re-measure).
    // The projected flags already merge RF-fresh echo input (above), so
    // the eager adopt never reverts genuine user selection.
    storeApi.getState().setNodes(projected);
    // Mark programmatic selection sync: the next onSelectionChange echo
    // with the same ids must not be fed back into the store.
    const prevSelected = new Set(prev.filter((n) => n.selected).map((n) => n.id));
    const nextSelected = new Set(projected.filter((n) => n.selected).map((n) => n.id));
    const selectionChanged =
      prevSelected.size !== nextSelected.size || [...nextSelected].some((id) => !prevSelected.has(id));
    if (selectionChanged) {
      storeSyncPendingRef.current = [...selectedBlockIds];
    }
    setNodes(projected);
  }, [
    blocks,
    layouts,
    focusedBlockId,
    selectedBlockIds,
    nonDraggable,
    handleConversionComplete,
    dragGestureActive,
    lockBlockId,
    storeApi,
    derivedAudioWidth,
    paneWidth,
    handleQuestionReferenceResizeCommit,
  ]);

  /**
   * Vertical Stack Flow restack (Snap-to-previous): runs ONLY on a genuine
   * expand/collapse transition inside the current lesson — never on mount,
   * never on lesson switch (both would teleport a freshly loaded free
   * layout into the origin column), and never on ordinary document edits.
   * Recomputes the whole visible chain with `alignBlocksVertically` and
   * commits the diff through ONE `setBlockPositions` call (one revision →
   * regular autosave, one undo step; already-stacked positions are a
   * store-level no-op, so StrictMode double-invoke is harmless). Manual
   * drags stay free between toggles — the next toggle restacks again.
   *
   * Settle poll: the synchronous pass above often reads STALE heights
   * (nodes flipping hidden ↔ visible have no fresh measurement yet, so
   * floors are used and live-taller nodes overlap once painted — a single
   * deferred frame still races React Flow's async measuring). A bounded
   * `createSettlePoll` keeps re-checking with settled measurements until
   * the diff is empty AND every chain block is measured (overlay-trusted
   * manual sizes count as settled) or the frame cap hits — never infinite.
   * Empty diffs commit nothing. Cleanup cancels the poll (lesson switch /
   * unmount / StrictMode replay can never apply a stale lesson's
   * corrections).
   */
  const stackTransitionRef = useRef<{ lessonId: number | string; expanded: string | null; collapsed: boolean } | null>(
    null,
  );
  /**
   * Last applied content-measured height per block (ResizeObserver
   * round-trips, NOT resize gestures — those keep their own
   * `resizeHeightRef` baseline and write the layout overlay). First
   * sighting only establishes the baseline (see
   * `resolveContentHeightShift`); every later sighting shifts the blocks
   * below by the exact delta. Entries belong to one lesson's ids and are
   * cleared on lesson switch below.
   */
  const contentHeightRef = useRef(new Map<string, number>());
  /**
   * Last measured width per block. A height change caused by a WIDTH change
   * that was not a manual resize gesture (pane/sidebar resize, zoom re-clamp)
   * is a responsive reflow, not new content — it must update the baseline
   * without shifting saved block positions or triggering autosave.
   */
  const contentWidthRef = useRef(new Map<string, number>());
  useEffect(() => {
    const prev = stackTransitionRef.current;
    stackTransitionRef.current = { lessonId, expanded: expandedBlockId, collapsed: panelCollapsed };
    if (prev == null || prev.lessonId !== lessonId) {
      contentHeightRef.current.clear();
      contentWidthRef.current.clear();
      // The geometry cache holds the last measured size per block id — the
      // ids belong to the previous lesson, so they must not leak into it.
      measuredSizesRef.current.clear();
      return; // mount / lesson switch: never restack
    }
    if (prev.expanded === expandedBlockId && prev.collapsed === panelCollapsed) return;
    const state = useEditorStore.getState();
    if (state.readOnly || state.document.blocks.length === 0) return;
    const effectiveExpanded = panelCollapsed ? null : expandedBlockId;
    const readMeasured = (): Map<string, number> => {
      const measured = new Map<string, number>();
      for (const block of useEditorStore.getState().document.blocks) {
        if (isPinnedAudioBlock(block)) continue;
        const height =
          reactFlowRef.current.getInternalNode(block.id)?.measured?.height ??
          layoutsRef.current.get(block.id)?.height;
        if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
          measured.set(block.id, height);
        }
      }
      return measured;
    };
    // Revision this settle pass expects. Our own `setBlockPositions` advances
    // it; ANY other document mutation between frames (manual dock move up/down,
    // drag, resize, text edit) bumps the revision without updating this value —
    // the pass must abort instead of overwriting the user's explicit geometry
    // with `alignBlocksVertically` (the reported "IMAGE flies to y=0" bug).
    let expectedRevision = useEditorStore.getState().revision;
    const settleOnce = (): boolean => {
      const live = useEditorStore.getState();
      if (live.readOnly || live.document.blocks.length === 0) return false;
      if (live.revision !== expectedRevision) return false;
      const measured = readMeasured();
      const entries = computeVerticalStackCorrections(live.document.blocks, effectiveExpanded, measured);
      if (entries.length > 0) {
        live.setBlockPositions(entries);
        expectedRevision = useEditorStore.getState().revision;
        return true;
      }
      // Settled only when every chain block is actually measured (manual
      // overlay sizes count as settled); otherwise keep polling — an empty
      // diff from floors is not the truth yet.
      return live.document.blocks.some(
        (block) =>
          !isPinnedAudioBlock(block) &&
          !measured.has(block.id) &&
          layoutsRef.current.get(block.id)?.height == null,
      );
    };
    const unsettled = settleOnce();
    if (!unsettled) return; // already stacked & measured: no frame scheduled
    const cancelSettle = createSettlePoll(settleOnce);
    return () => {
      cancelSettle();
    };
  }, [lessonId, expandedBlockId, panelCollapsed]);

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
  /**
   * Last applied overlay height per block inside the CURRENT resize gesture.
   * `layoutsRef` syncs through an effect (stale across rapid live frames),
   * so consecutive frames would diff against the same old height and
   * over-shift the blocks below. This map is the exact per-frame baseline:
   * initialized from the overlay at gesture start, advanced every frame,
   * cleared at gesture end.
   */
  const resizeHeightRef = useRef(new Map<string, number>());
  const handleNodesChange = useCallback(
    (changes: Parameters<OnNodesChange>[0]): void => {
      // RF-fresh selection input (Maximum-update-depth fix, part 2): a
      // `select` change is genuine user input that the store has not seen
      // yet (it learns about it from the later passive SelectionListener
      // report). Mark it so the projection effect merges these echo flags
      // instead of projecting the still-previous store form over them.
      if (changes.some((change) => change.type === 'select')) {
        rfSelectDirtyRef.current = true;
      }
      // НЕ создаём искусственный snappedChanges! Сохраняем все поля ReactFlow (dragging:true, positionAbsolute и т.д.),
      // иначе ReactFlow сбрасывает measured в undefined -> visibility:hidden + Error #015.
      if (dragGestureActiveRef.current) {
        const lookup = storeApi.getState().nodeLookup;
        const dragPositionChanges = changes.filter(
          (c): c is import('@xyflow/react').NodePositionChange => c.type === 'position' && Boolean(c.position)
        );

        if (dragPositionChanges.length > 0) {
          const dragIds = new Set(dragPositionChanges.map((c) => c.id));
          draggedIdsRef.current = dragIds;
          // Подготовка данных для snap:
          const rawPositions: SnapRawPosition[] = dragPositionChanges.map((c) => {
            const internal = lookup.get(c.id);
            return {
              id: c.id,
              x: c.position!.x,
              y: c.position!.y,
              width: internal?.measured?.width ?? 200,
              height: internal?.measured?.height ?? 40,
            };
          });

          // Собираем статические границы для направляющих (исключаем_drag)
          const staticBounds = collectStaticBounds(lookup, dragIds);

          // Расчет snap (shared helper — тот же расчет повторяется в handleNodeDragStop):
          const { dx: snapDeltaX, dy: snapDeltaY, result } = snapDeltasForRawPositions(rawPositions, staticBounds);

          // Модифицируем координаты ПРЯМО В ИСХОДНЫХ changes, сохраняя dragging:true и все остальные поля!
          for (const c of dragPositionChanges) {
            const nx = c.position!.x + snapDeltaX;
            const ny = c.position!.y + snapDeltaY;
            const safeX = Number.isFinite(nx) && nx >= -10000 && nx <= 50000 ? nx : (layoutsRef.current.get(c.id)?.x ?? c.position!.x);
            const safeY = Number.isFinite(ny) && ny >= -10000 && ny <= 50000 ? ny : (layoutsRef.current.get(c.id)?.y ?? c.position!.y);
            c.position = {
              x: safeX,
              y: safeY,
            };
            // positionAbsolute тоже снапаем, если оно есть (сохраняем поле!)
            if ((c as unknown as { positionAbsolute?: { x: number; y: number } }).positionAbsolute) {
              const pa = (c as unknown as { positionAbsolute: { x: number; y: number } }).positionAbsolute;
              (c as unknown as { positionAbsolute: { x: number; y: number } }).positionAbsolute = {
                x: pa.x + snapDeltaX,
                y: pa.y + snapDeltaY,
              };
            }
          }

          setActiveGuides({ vertical: result.verticalGuide, horizontal: result.horizontalGuide });
        }
      }

      // 2. Передаем оригинальный массив changes в applyNodeChanges (сохраняя dragging:true, positionAbsolute):
      setNodes((nds) => applyNodeChanges(changes, nds));

      // 3. Обработка dimensions (ресайз) как раньше — сохраняем в layout overlay:
      const applyContentDrivenHeight = (
        id: string,
        nextHeight: number | undefined,
        options?: { width?: number; allowWidthChangeReflow?: boolean },
      ): void => {
        if (
          nextHeight == null ||
          typeof nextHeight !== 'number' ||
          !Number.isFinite(nextHeight) ||
          nextHeight <= 0
        ) {
          return;
        }
        const store = useEditorStore.getState();
        if (store.readOnly) return;
        const block = store.document.blocks.find((candidate) => candidate.id === id);
        if (
          block == null ||
          (block.type !== 'AUDIO' &&
            block.type !== 'HEADING' &&
            block.type !== 'TEXT' &&
            block.type !== 'QUESTION_REFERENCE')
        ) {
          return;
        }
        const nextWidth = options?.width;
        if (typeof nextWidth === 'number' && Number.isFinite(nextWidth) && nextWidth > 0) {
          const prevWidth = contentWidthRef.current.get(id);
          contentWidthRef.current.set(id, nextWidth);
          if (
            prevWidth != null &&
            Math.abs(nextWidth - prevWidth) > 0.5 &&
            !options?.allowWidthChangeReflow
          ) {
            // Responsive reflow (pane/panel/zoom changed the rendered width):
            // adopt the new height as the baseline without shifting the
            // canonical document positions of the blocks below.
            contentHeightRef.current.set(id, nextHeight);
            return;
          }
        }
        const { delta, baseline } = resolveContentHeightShift(
          contentHeightRef.current.get(id),
          nextHeight,
        );
        if (baseline !== undefined) contentHeightRef.current.set(id, baseline);
        if (delta !== 0) store.applyBlockHeightDelta(id, delta);
      };

      for (const change of changes) {
        if (change.type === 'dimensions' && change.dimensions) {
          if (change.resizing === false) {
            applyContentDrivenHeight(change.id, change.dimensions.height, {
              width: change.dimensions.width,
            });
            resizeAxesRef.current.delete(change.id);
            resizeHeightRef.current.delete(change.id);
            continue;
          }
          if (change.resizing === true) {
            const axes = resizeAxesRef.current.get(change.id) ?? { width: false, height: false };
            if (change.setAttributes === true || change.setAttributes === 'width') axes.width = true;
            if (change.setAttributes === true || change.setAttributes === 'height') axes.height = true;
            resizeAxesRef.current.set(change.id, axes);
            // Сохраняем размеры в layout overlay (как и было)
            const existing = layoutsRef.current.get(change.id) ?? { x: 0, y: 0 };
            const { width, height } = change.dimensions!;
            const layout: BlockLayout = { x: existing.x, y: existing.y };
            if (axes.width) layout.width = width;
            else if (existing.width !== undefined) layout.width = existing.width;
            if (axes.height) layout.height = height;
            else if (existing.height !== undefined) layout.height = existing.height;
            if (existing.insertion != null) {
              if (axes.height && layout.height !== undefined) {
                const mathDomEl = document.querySelector(`[data-block-id="${change.id}"]`);
                const mathDomHeight = mathDomEl?.getBoundingClientRect().height ?? 0;
                const visualHeight = mathDomHeight > 0 ? mathDomHeight / reactFlow.getViewport().zoom : layout.height;
                layout.insertion = { ...existing.insertion, gapHeight: visualHeight + INSERTION_PADDING };
              } else {
                layout.insertion = existing.insertion;
              }
            }
            // Обновляем state + localStorage синхронно (live ресайз)
            setLayouts((prev) => {
              const next = new Map(prev);
              next.set(change.id, layout);
              return next;
            });
            saveBlockLayout(lessonId, change.id, layout);
            // Push-Down / Pull-Up (universal, any block type): the height
            // axis actually moved — shift every block strictly below by the
            // exact per-frame delta (canonical document, one debounced
            // revision → regular autosave).
            // The first frame of a gesture on a block without a stored
            // height only establishes the baseline (no trustworthy delta).
            if (axes.height && layout.height !== undefined) {
              if (typeof change.dimensions.width === 'number' && Number.isFinite(change.dimensions.width) && change.dimensions.width > 0) {
                contentWidthRef.current.set(change.id, change.dimensions.width);
              }
              const baseline = resizeHeightRef.current.get(change.id) ?? existing.height;
              resizeHeightRef.current.set(change.id, layout.height);
              if (baseline !== undefined) {
                const deltaHeight = layout.height - baseline;
                if (Number.isFinite(deltaHeight) && deltaHeight !== 0) {
                  useEditorStore.getState().applyBlockHeightDelta(change.id, deltaHeight);
                }
              }
              // Keep the content-height baseline in sync with the gesture so
              // the subsequent measured round-trip does not shift twice.
              contentHeightRef.current.set(change.id, layout.height);
            } else if (change.dimensions.height != null) {
              // Width-only resize: the text wraps and its height changes
              // without the height axis being dragged — still reflow the
              // blocks below by the real measured delta.
              applyContentDrivenHeight(change.id, change.dimensions.height, {
                width: change.dimensions.width,
                allowWidthChangeReflow: true,
              });
            }
          } else {
            // Content-driven height (TEXT / AUDIO / HEADING / inline
            // QUESTION_REFERENCE incl. INTERACTIVE_PDF): React Flow
            // re-measures through its ResizeObserver and reports `dimensions`
            // with `resizing` UNSET. No overlay write here — a content node
            // keeps its natural size. Every real height change shifts the
            // blocks below by the exact delta (Push-Down / Pull-Up), so the
            // next block stays tightly docked below the visible text.
            // A height delta caused solely by a responsive width change is
            // NOT content growth: it only updates the baseline (see
            // applyContentDrivenHeight).
            applyContentDrivenHeight(change.id, change.dimensions.height, {
              width: change.dimensions.width,
            });
          }
        }
      }
    },
    [lessonId, reactFlow, storeApi],
  );

  /**
   * Programmatic selection (Task 5.2) — the editor store is the canonical
   * source (Option A). The store change re-derives the node projection via
   * the effect above: a node whose `selected` differs is REBUILT (new object
   * reference), so adoptUserNodes rebuilds the internal entry and RF and the
   * store never diverge (a group selected via Cmd+A is really selected inside
   * RF and drags as one). During a live drag the rebuild is deferred until the
   * gesture ends (see the projection effect), so a drag never loses its grabbed
   * node. Idempotent: when the store already holds the same selection, nothing
   * is re-applied (selectManyBlocks no-ops on equal values; no re-render of RF).
   * No imperative reactFlow.setNodes here — the derived `nodes` prop is the
   * single writer of `node.selected`. This eliminates the setNodes →
   * SelectionListener feedback loop.
   */
  const applySelection = useCallback(
    (ids: readonly string[] | null): void => {
      const store = useEditorStore.getState();
      const next = ids ?? [];
      const current = store.selectedBlockIds;
      const changed = current.length !== next.length || next.some((id) => !current.includes(id));
      if (changed) store.selectManyBlocks(next);
    },
    [],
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
    // Если идет перетаскивание — не трогаем стор, чтобы не создавать цикл с StoreUpdater
    if (dragGestureActiveRef.current) return;

    const toolState = useCanvasToolStore.getState();
    if (toolState.tool !== 'select' || toolState.temporaryPan) return;
    const store = useEditorStore.getState();
    const next = nodes.map((node) => node.id);
    const current = store.selectedBlockIds;

    // Normalize the RF report into the store's domain BEFORE comparing:
    // selectManyBlocks persists only ids present in the document, so a raw
    // report must be filtered first. Otherwise a transitional report (e.g. an
    // echo fired while the document swaps on lesson open) compares as
    // "different" and forwards a write that the store immediately normalizes
    // away — a useless store update + node projection + RF adoption + echo
    // per event, i.e. the re-entry burst behind "Maximum update depth
    // exceeded". Comparing normalized values makes the forward decision agree
    // with the stored value by construction: an echo of our own projection is
    // then always a fixed point, never a new write.
    const present = new Set(store.document.blocks.map((block) => block.id));
    const valid = next.filter((id) => present.has(id));

    // Suppress programmatic echo: nodes were just derived from store
    // via the projection effect (storeSyncPendingRef). The echo has the
    // same ids as the pending store sync — do not feed back.
    const pending = storeSyncPendingRef.current;
    if (pending != null) {
      const sameAsPending =
        pending.length === valid.length && pending.every((id) => valid.includes(id)) && valid.every((id) => pending.includes(id));
      if (sameAsPending) {
        storeSyncPendingRef.current = null;
        return;
      }
      // Pending exists but incoming differs: check if incoming already
      // equals current store (another echo) — also suppress.
      const sameAsCurrent =
        current.length === valid.length && valid.every((id) => current.includes(id)) && current.every((id) => valid.includes(id));
      if (sameAsCurrent) {
        storeSyncPendingRef.current = null;
        return;
      }
      // Genuine user change arrived before echo was consumed — clear
      // pending and fall through to store update.
      storeSyncPendingRef.current = null;
    }

    const same =
      current.length === valid.length && valid.every((id) => current.includes(id)) && current.every((id) => valid.includes(id));
    if (same) return;
    store.selectManyBlocks(valid);
  }, []);

  // Cmd (Meta) / Ctrl held tracking for clone-on-drag. Window CAPTURE phase so
  // the flag is updated even when the key event originates inside a
  // contenteditable (where React handlers / bubbling may stop it). Matches by
  // BOTH `event.key` and physical `event.code` (layout-independent).
  useEffect(() => {
    const isModifierKey = (event: KeyboardEvent): boolean =>
      event.key === 'Meta' ||
      event.key === 'Control' ||
      event.code === 'MetaLeft' ||
      event.code === 'MetaRight' ||
      event.code === 'ControlLeft' ||
      event.code === 'ControlRight';
    const targetIsEditable = (event: KeyboardEvent): boolean =>
      event.target instanceof HTMLElement && event.target.closest('[contenteditable="true"]') != null;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isModifierKey(event)) {
        cmdHeldRef.current = true;
      }
      if (isModifierKey(event) || event.metaKey || event.ctrlKey) {
        dragCloneLog('keydown', {
          key: event.key,
          code: event.code,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          cmdHeld: cmdHeldRef.current,
          target: describeElement(event.target instanceof Element ? event.target : null),
          targetEditable: targetIsEditable(event),
        });
      }
    };
    const handleKeyUp = (event: KeyboardEvent): void => {
      if (isModifierKey(event)) {
        cmdHeldRef.current = false;
      }
      if (isModifierKey(event) || event.metaKey || event.ctrlKey) {
        dragCloneLog('keyup', {
          key: event.key,
          code: event.code,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          cmdHeld: cmdHeldRef.current,
          target: describeElement(event.target instanceof Element ? event.target : null),
          targetEditable: targetIsEditable(event),
        });
      }
    };
    const handleWindowBlur = (): void => {
      cmdHeldRef.current = false;
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  /**
   * Mark the dragged node wrappers as copies while a Cmd/Ctrl+drag clone is
   * active. Done through the DOM on the React Flow wrappers instead of
   * rebuilding node objects mid-gesture: projection rebuilds are forbidden
   * during a drag (they reset React Flow's internal entry / measurements).
   * The visual properties come from theme-aware CSS in the canvas Box `sx`;
   * cursor `copy` is set inline so it beats React Flow's grab cursor. The
   * effect cleanup removes the mark on drag stop or unmount.
   */
  useEffect(() => {
    if (cloneDragGhosts == null) return;
    const root = containerRef.current;
    if (root == null) return;
    const ids = new Set(cloneDragGhosts.map((ghost) => ghost.id));
    const marked: HTMLElement[] = [];
    root.querySelectorAll<HTMLElement>('.react-flow__node[data-id]').forEach((element) => {
      const id = element.getAttribute('data-id');
      if (id == null || !ids.has(id)) return;
      marked.push(element);
      element.classList.add(CLONE_DRAG_COPY_NODE_CLASS);
      element.style.cursor = 'copy';
    });
    return () => {
      for (const element of marked) {
        element.classList.remove(CLONE_DRAG_COPY_NODE_CLASS);
        element.style.cursor = '';
      }
    };
  }, [cloneDragGhosts]);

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
    // Interactive PDF card (embedded question-reference editor) owns its own
    // keyboard surface: Delete/Backspace, undo/redo, arrows and tool hotkeys
    // must never leak to the lesson canvas while working inside the card.
    const inInteractivePdf =
      (event.target instanceof Element && event.target.closest('[data-interactive-pdf-card]') != null)
      || (activeEl != null && activeEl.closest('[data-interactive-pdf-card]') != null);
    if (inInteractivePdf) return;
    if (
      (event.key === 'Delete' || event.key === 'Backspace')
      && (hasArmedFieldDelete() || hasArmedTextBoxDelete())
    ) {
      return;
    }
    const inMenuOrDialog =
      activeEl != null && activeEl.closest('[role="menu"], [role="menuitem"], [role="dialog"]') != null;

    if (event.key === 'Escape') {
      // If we are in sticky note placement mode, cancel it
      if (pendingStickyColor !== null) {
        setPendingStickyColor(null);
        setMouseScreenPos(null);
        event.stopPropagation();
        return;
      }
      if (inMenuOrDialog) return; // MUI closes its own overlay
      if (store.selectedInlineBlank != null) {
        store.closeInlineBlank();
        return;
      }
      if (store.focusedBlockId != null) {
        store.focusBlock(null);
        if (inEditable) activeEl?.blur();
        containerRef.current?.focus({ preventScroll: true });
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

    const isCmdOrCtrl = event.metaKey || event.ctrlKey;
    const canvasOwnsFocus =
      active === document.body ||
      (active instanceof Node && containerRef.current != null && containerRef.current.contains(active));

    // Cmd/Ctrl+C / Cmd/Ctrl+V — canvas block clipboard. Inside a
    // contenteditable / form control the guard above already returned, so the
    // browser's native text copy/paste is untouched there.
    if (isCmdOrCtrl && event.code === 'KeyC') {
      dragCloneLog('copy', {
        clipboardRef: blockClipboardRef.current?.map((entry) => ({
          id: entry.block.id,
          type: entry.block.type,
        })) ?? null,
        activeElement: describeElement(document.activeElement),
        selectedBlockIds: [...store.selectedBlockIds],
      });
      if (!store.readOnly && store.selectedBlockIds.length > 0) {
        const byId = new Map(store.document.blocks.map((block) => [block.id, block]));
        const entries: BlockClipboardEntry[] = [];
        for (const id of store.selectedBlockIds) {
          const block = byId.get(id);
          if (block == null) continue;
          const layout = layoutsRef.current.get(id);
          entries.push({
            block: cloneBlock(block),
            ...(layout?.width !== undefined && { width: layout.width }),
            ...(layout?.height !== undefined && { height: layout.height }),
            ...(layout?.scale !== undefined && { scale: layout.scale }),
            ...(layout?.baseWidth !== undefined && { baseWidth: layout.baseWidth }),
          });
        }
        if (entries.length > 0) {
          blockClipboardRef.current = entries;
          pasteCountRef.current = 0;
          event.preventDefault();
        }
      }
      return;
    }
    if (isCmdOrCtrl && event.code === 'KeyV') {
      dragCloneLog('paste', {
        clipboardRef: blockClipboardRef.current?.map((entry) => ({
          id: entry.block.id,
          type: entry.block.type,
        })) ?? null,
        activeElement: describeElement(document.activeElement),
        canvasOwnsFocus,
      });
      const entries = blockClipboardRef.current;
      if (entries != null && entries.length > 0 && !store.readOnly && canvasOwnsFocus) {
        pasteCountRef.current += 1;
        const offset = PASTE_OFFSET * pasteCountRef.current;
        const copies: LessonBlock[] = [];
        const copyLayouts: Array<[string, BlockLayout]> = [];
        for (const entry of entries) {
          const targetY = entry.block.position.y + offset;
          // Pasted TEXT/HEADING snaps to the chain column (previous visual
          // block's x); y keeps the cascade offset. Other block types keep
          // the diagonal cascade position.
          const targetX =
            entry.block.type === 'TEXT' || entry.block.type === 'HEADING'
              ? resolveCopyColumnX([...store.document.blocks, ...copies], targetY)
              : entry.block.position.x + offset;
          const copy = {
            ...cloneBlock(entry.block),
            id: createBlockId(),
            position: { x: targetX, y: targetY },
          } as LessonBlock;
          // A pasted TEXT block must fit the visible pane: its inherited
          // width is clamped to `min(block.width, paneWidth - 48)` (other
          // block types keep their copied dimensions untouched).
          const copiedWidth =
            entry.block.type === 'TEXT'
              ? clampTextBlockWidth(entry.width, paneWidth)
              : entry.width;
          copies.push(copy);
          copyLayouts.push([
            copy.id,
            {
              x: copy.position.x,
              y: copy.position.y,
              ...(copiedWidth !== undefined && { width: copiedWidth }),
              ...(entry.height !== undefined && { height: entry.height }),
              ...(entry.scale !== undefined && { scale: entry.scale }),
              ...(entry.baseWidth !== undefined && { baseWidth: entry.baseWidth }),
            },
          ]);
        }
        store.insertBlocks(copies);
        for (const [id, layout] of copyLayouts) saveBlockLayout(lessonId, id, layout);
        setLayouts((prev) => {
          const next = new Map(prev);
          for (const [id, layout] of copyLayouts) next.set(id, layout);
          return next;
        });
        event.preventDefault();
      }
      return;
    }

    // Cmd/Ctrl+A — select every CANVAS block (text selection inside editors is
    // already handled above: the browser keeps it). Pinned audio has no canvas
    // node, so it is never included: a hidden block must not stay selected
    // and be removed by an invisible keyboard Delete (see
    // `canvasSelectableBlockIds`).
    if (isCmdOrCtrl && event.key.toLowerCase() === 'a') {
      if (!store.readOnly) {
        applySelection(canvasSelectableBlockIds(store.document.blocks));
      }
      event.preventDefault();
      return;
    }

    // Cmd/Ctrl+Z — undo the last document mutation. Cmd/Ctrl+Shift+Z or
    // Cmd/Ctrl+Y redo. Inside editors/controls the browser handles undo
    // natively (guarded above by `editableOrInteractive`).
    // Use e.code (physical key) so shortcuts work on ANY keyboard layout.
    const isShift = event.shiftKey;
    const isKeyZ = event.code === 'KeyZ';
    const isKeyY = event.code === 'KeyY';

    if (isCmdOrCtrl && isKeyZ) {
      if (!store.readOnly) {
        if (isShift) store.redo();
        else store.undo();
      }
      event.preventDefault();
      return;
    }
    if (isCmdOrCtrl && isKeyY) {
      if (!store.readOnly) store.redo();
      event.preventDefault();
      return;
    }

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
  }, [applySelection, openAddBlockToolbar, pendingStickyColor, lessonId, paneWidth]);

  useEffect(() => {
    window.addEventListener('keydown', handleCanvasKeyDown);
    return () => window.removeEventListener('keydown', handleCanvasKeyDown);
  }, [handleCanvasKeyDown]);

  // Space + drag — temporary Hand (Task 5): while Space is held the canvas
  // pans like HAND without changing the visible active tool. Never inside a
  // contenteditable or a form control (there Space types a character), and
  // never in read-only mode (native scroll only).
  useEffect(() => {
    if (readOnly) {
      setCanvasTemporaryPan(false);
      return;
    }
    const handleSpaceKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target != null &&
        target.closest(
          '[data-interactive-pdf-card], [contenteditable="true"], input, textarea, select, button, [role="button"], [role="menuitem"]',
        ) != null
      ) {
        return;
      }
      const active = document.activeElement;
      if (active instanceof Element && active.closest('[data-interactive-pdf-card]') != null) return;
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
    const handleWindowBlur = (): void => setCanvasTemporaryPan(false);
    window.addEventListener('keydown', handleSpaceKeyDown);
    window.addEventListener('keyup', handleSpaceKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleSpaceKeyDown);
      window.removeEventListener('keyup', handleSpaceKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [readOnly]);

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
    (event, node) => {
      dragGestureActiveRef.current = true;
      setDragGestureActive(true);
      useEditorStore.getState().beginHistoryTransaction();
      const store = useEditorStore.getState();
      const selected = store.selectedBlockIds;
      // Drag group: React Flow's getDragItems moves every selected node plus
      // the grabbed one (or only the grabbed one when it was not selected —
      // selectNodesOnDrag=false unselects the rest). Mirrors that here so the
      // clone snapshot covers exactly the nodes the gesture moves.
      const groupIds = selected.includes(node.id) && selected.length > 1 ? selected : [node.id];
      // Clone-on-drag (Cmd/Ctrl+drag): snapshot the pre-drag positions of the
      // group BEFORE any position changes land. Decided here (gesture start)
      // from BOTH the live modifier ref and the drag event's own flags.
      // MATH is excluded: its drag carries paragraph-insertion semantics.
      const modifierHeld =
        cmdHeldRef.current || eventHoldsCloneModifier(event);
      cloneDragRef.current = null;
      setCloneDragGhosts(null);
      if (!store.readOnly && node.type !== 'math' && modifierHeld) {
        const startPositions = new Map<string, { x: number; y: number }>();
        const ghosts: CloneDragGhost[] = [];
        const lookup = storeApi.getState().nodeLookup;
        for (const id of groupIds) {
          const block = store.document.blocks.find((candidate) => candidate.id === id);
          if (block == null || !Number.isFinite(block.position.x) || !Number.isFinite(block.position.y)) {
            continue;
          }
          startPositions.set(id, { x: block.position.x, y: block.position.y });
          // Ghost keeps the original's CURRENT visual size: measured frame
          // first, then layout-overlay manual dimensions, then a safe fallback.
          const internal = lookup.get(id) as
            | { measured?: { width?: number; height?: number }; width?: number; height?: number }
            | undefined;
          const layout = layoutsRef.current.get(id);
          const width = isPositiveFinite(internal?.measured?.width)
            ? internal.measured.width
            : isPositiveFinite(internal?.width)
              ? internal.width
              : isPositiveFinite(layout?.width)
                ? layout.width
                : DEFAULT_CLONE_GHOST_WIDTH;
          const height = isPositiveFinite(internal?.measured?.height)
            ? internal.measured.height
            : isPositiveFinite(internal?.height)
              ? internal.height
              : isPositiveFinite(layout?.height)
                ? layout.height
                : DEFAULT_CLONE_GHOST_HEIGHT;
          ghosts.push({ id, x: block.position.x, y: block.position.y, width, height });
        }
        if (startPositions.size > 0) {
          cloneDragRef.current = { startPositions };
          setCloneDragGhosts(ghosts);
        }
      }
      dragCloneLog('dragStart', {
        type: node.type,
        id: node.id,
        metaKey: 'metaKey' in event ? event.metaKey : undefined,
        ctrlKey: 'ctrlKey' in event ? event.ctrlKey : undefined,
        cmdHeld: cmdHeldRef.current,
        modifierHeld,
        cloneArmed: cloneDragRef.current != null,
        groupIds,
        readOnly: store.readOnly,
      });
      // MATH drag state must initialize on EVERY math drag start, before the
      // selection early-returns below (a re-drag of an already-selected node
      // would otherwise skip the tracking).
      if (node.type === 'math') {
        setMathDragging(true, node.id);
      }
      if (selected.includes(node.id) && selected.length > 1) {
        // Multi-drag: React Flow handles group movement internally.
        return;
      }
      if (selected.length === 1 && selected[0] === node.id) {
        // Single re-drag: nothing to capture — snap is computed in
        // handleNodesChange from the raw pointer positions.
        return;
      }
      // New selection: select the grabbed node.
      store.selectManyBlocks([node.id]);
      // Programmatic store write supersedes any pending RF grab echoes
      // (Maximum-update-depth fix, part 2): RF unselects the rest of the
      // canvas on grab (selectNodesOnDrag=false), but the store truth is
      // now exactly [node.id] — pending echo flags must not override it in
      // the next projection merge.
      rfSelectDirtyRef.current = false;
    },
    [storeApi],
  );

  /**
   * MATH insertion detection only. Alignment snap is computed in
   * handleNodesChange (single reactive pipeline).
   */
  const handleNodeDrag: OnNodeDrag = useCallback(
    (event, node) => {
      // --- MATH insertion detection (MATH-only) ---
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

      if (textBlockId == null || textWrapperEl == null) {
        setMathInsertionPreview(null);
        gapScreenYCacheRef.current = null;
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
      dragGestureActiveRef.current = false;
      setActiveGuides({ vertical: null, horizontal: null });
      // Consume the clone snapshot exactly once (never re-used by a later
      // dragStop and never left behind if this stop takes another branch).
      const cloneSnapshot = cloneDragRef.current;
      cloneDragRef.current = null;
      // Ghost / copy visuals disappear with the gesture, before any branch.
      setCloneDragGhosts(null);
      dragCloneLog('dragStop', {
        cloneDrag: cloneSnapshot,
        id: node.id,
        type: node.type,
        position: { x: node.position.x, y: node.position.y },
        cmdHeld: cmdHeldRef.current,
      });
      const preview = useMathInsertionStore.getState().preview;

      if (preview != null && preview.mathBlockId === node.id) {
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
            const candidate = reactFlow.screenToFlowPosition({ x: gapRectLive.left, y: gapRectLive.top });
            if (Number.isFinite(candidate.x) && Number.isFinite(candidate.y)) {
              flowPos = candidate;
            }
          }
        }
        // Validate flowPos — fallback to last known layout or default
        if (!Number.isFinite(flowPos.x) || !Number.isFinite(flowPos.y)) {
          const fallback = layoutsRef.current.get(node.id);
          flowPos = fallback ?? DEFAULT_BLOCK_POSITION;
        }
        if (flowPos.x < -10000 || flowPos.y < -10000) {
          const fallback = layoutsRef.current.get(node.id);
          flowPos = fallback ?? DEFAULT_BLOCK_POSITION;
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
            ...(existing?.scale !== undefined && { scale: existing.scale }),
            ...(existing?.baseWidth !== undefined && { baseWidth: existing.baseWidth }),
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
          ...(existingLayout?.scale !== undefined && { scale: existingLayout.scale }),
          ...(existingLayout?.baseWidth !== undefined && { baseWidth: existingLayout.baseWidth }),
          insertion,
        });

        // Commit the final position to the canonical store so the canvas
        // adapter (which reads block.position at rest) keeps the node where
        // the user dropped it instead of snapping back to the old position.
        useEditorStore.getState().setBlockPositions([{ id: node.id, x: flowPos.x, y: flowPos.y }]);

        clearMathInsertionAll();
        useEditorStore.getState().commitHistoryTransaction();
        return;
      }

      // Normal drag stop (no insertion preview): persist the final positions.
      // Позиции берём из ReactFlow через applyNodeChanges — они уже содержат
      // снапнутые координаты, без пересоздания canonical (фикс #015).
      const store = useEditorStore.getState();
      const ids = new Set<string>([node.id, ...store.selectedBlockIds]);
      const lookup = storeApi.getState().nodeLookup;

      const finalPositions: { id: string; x: number; y: number }[] = [];
      for (const id of ids) {
        // Drop position first: React Flow hands the dragged node with its
        // final position. The lookup/getNode mirrors only observe live move
        // frames and lag (or stay stale) when the drop lands without
        // preceding move events.
        const dropPos =
          id === node.id &&
          Number.isFinite(node.position.x) &&
          Number.isFinite(node.position.y)
            ? node.position
            : null;
        // Приоритет: drop position → internal lookup (актуальная позиция после applyNodeChanges) → reactFlow.getNode → fallback layout
        const internal = lookup.get(id);
        const rfNode = reactFlow.getNode(id);
        const rawPos = dropPos ?? internal?.position ?? rfNode?.position ?? null;
        if (rawPos == null) continue;
        let fx = rawPos.x;
        let fy = rawPos.y;
        // Guard against NaN/Infinity — restore from last known layout
        if (!Number.isFinite(fx) || !Number.isFinite(fy)) {
          const fallback = layoutsRef.current.get(id);
          fx = fallback?.x ?? DEFAULT_BLOCK_POSITION.x;
          fy = fallback?.y ?? DEFAULT_BLOCK_POSITION.y;
        }
        // Clamp extreme drift (runaway feedback) back to viewport
        if (fx < -10000 || fy < -10000 || !Number.isFinite(fx) || !Number.isFinite(fy)) {
          const fallback = layoutsRef.current.get(id);
          fx = fallback?.x ?? DEFAULT_BLOCK_POSITION.x;
          fy = fallback?.y ?? DEFAULT_BLOCK_POSITION.y;
        }
        // Collect the validated drop coordinates. Snap-at-commit (if any)
        // runs once over all collected entries after the loop — never
        // per-iteration over a partially built array.
        finalPositions.push({ id, x: fx, y: fy });
      }

      // Snap-at-commit (spring-back fix): RF internals never observe the live
      // snap — our onNodesChange mutates RF's change objects AFTER RF
      // snapshotted them into dragItems/lookup (controlled mode), so the
      // lookup positions collected above are the UNSNAPPED pointer positions
      // while the live frames rendered SNAPPED. Re-apply the IDENTICAL snap
      // (same helper, same inputs shape) to the collected final positions so
      // the commit matches the last rendered frame; otherwise the canonical
      // rebuild visibly jumps back by the snap delta. Only ids that actually
      // moved in this gesture (draggedIdsRef) take part — exactly the set the
      // live path snapped frame-by-frame.
      // Если нода не двигалась (нет change), её позиция уже в lookup, но она равна старой —
      // всё равно валидна, но persisting чужой ноды не нужен? Сохраняем только если
      // позиция отличается от stored или это dragged id? Для группы — сохраняем все.
      {
        const commitIds = draggedIdsRef.current.size > 0 ? draggedIdsRef.current : ids;
        const commitRaw: SnapRawPosition[] = [];
        for (const fp of finalPositions) {
          if (!commitIds.has(fp.id)) continue;
          const internal = lookup.get(fp.id);
          commitRaw.push({
            id: fp.id,
            x: fp.x,
            y: fp.y,
            width: internal?.measured?.width ?? 200,
            height: internal?.measured?.height ?? 40,
          });
        }
        if (commitRaw.length > 0) {
          const { dx, dy } = snapDeltasForRawPositions(commitRaw, collectStaticBounds(lookup, commitIds));
          if (dx !== 0 || dy !== 0) {
            for (const fp of finalPositions) {
              if (!commitIds.has(fp.id)) continue;
              const nx = fp.x + dx;
              const ny = fp.y + dy;
              if (Number.isFinite(nx) && nx >= -10000 && nx <= 50000) fp.x = nx;
              if (Number.isFinite(ny) && ny >= -10000 && ny <= 50000) fp.y = ny;
            }
          }
        }
      }

      // Validate before persisting — filter any remaining non-finite
      const validPositions = finalPositions.filter(
        (fp) => Number.isFinite(fp.x) && Number.isFinite(fp.y),
      );

      // Cmd/Ctrl+drag clone: the ORIGINALS stay at their pre-drag positions
      // (the canonical store was never mutated mid-gesture — RF drag positions
      // live only in the canvas projection, so skipping the position commit
      // snaps the originals back on the post-gesture re-projection), while
      // fresh COPIES with deep-cloned data land at the drop positions.
      // ONE insertBlocks call → ONE revision / ONE history entry inside the
      // drag transaction → a single autosave and a single undo step.
      if (cloneSnapshot != null) {
        const store = useEditorStore.getState();
        const dropById = new Map(validPositions.map((fp) => [fp.id, fp]));
        const copies: LessonBlock[] = [];
        const copyLayouts: Array<[string, BlockLayout]> = [];
        for (const [id, start] of cloneSnapshot.startPositions) {
          const source = store.document.blocks.find((block) => block.id === id);
          if (source == null) continue;
          const drop = dropById.get(id) ?? start;
          // TEXT/HEADING copies snap to the chain column (previous visual
          // block's x) while keeping the drop y — no horizontal drift after
          // Cmd/Ctrl+drag. Other block types keep their free drop position.
          const copyX =
            source.type === 'TEXT' || source.type === 'HEADING'
              ? resolveCopyColumnX([...store.document.blocks, ...copies], drop.y)
              : drop.x;
          const copy = {
            ...cloneBlock(source),
            id: createBlockId(),
            position: { x: copyX, y: drop.y },
          } as LessonBlock;
          copies.push(copy);
          // Manual-resize dimensions live in the layout overlay (not in the
          // block data) — the copy inherits them at its own drop position.
          // A cloned TEXT block is clamped to the visible pane width so the
          // duplicate never lands wider than the working area.
          const sourceLayout = layoutsRef.current.get(id);
          const copiedWidth =
            source.type === 'TEXT'
              ? clampTextBlockWidth(sourceLayout?.width, paneWidth)
              : sourceLayout?.width;
          copyLayouts.push([
            copy.id,
            {
              x: copyX,
              y: drop.y,
              ...(copiedWidth !== undefined && { width: copiedWidth }),
              ...(sourceLayout?.height !== undefined && { height: sourceLayout.height }),
              ...(sourceLayout?.scale !== undefined && { scale: sourceLayout.scale }),
              ...(sourceLayout?.baseWidth !== undefined && { baseWidth: sourceLayout.baseWidth }),
            },
          ]);
        }
        if (copies.length > 0) {
          store.insertBlocks(copies);
          for (const [id, layout] of copyLayouts) saveBlockLayout(lessonId, id, layout);
          setLayouts((prev) => {
            const next = new Map(prev);
            for (const [id, layout] of copyLayouts) next.set(id, layout);
            return next;
          });
        }
        dragCloneLog('dragStop:clone', {
          originals: [...cloneSnapshot.startPositions.keys()],
          copies: copies.map((copy) => ({ id: copy.id, position: copy.position })),
        });
        draggedIdsRef.current = new Set();
        setActiveGuides({ vertical: null, horizontal: null });
        clearMathInsertionAll();
        useEditorStore.getState().commitHistoryTransaction();
        return;
      }

      // Persist to localStorage (only valid, finite coords).
      for (const fp of validPositions) {
        const existing = layoutsRef.current.get(fp.id);
        saveBlockLayout(lessonId, fp.id, {
          x: fp.x,
          y: fp.y,
          ...(existing?.width !== undefined && { width: existing.width }),
          ...(existing?.height !== undefined && { height: existing.height }),
          ...(existing?.scale !== undefined && { scale: existing.scale }),
          ...(existing?.baseWidth !== undefined && { baseWidth: existing.baseWidth }),
        });
      }

      // Commit the final positions to the canonical store (guarded).
      if (validPositions.length > 0) {
        useEditorStore.getState().setBlockPositions(validPositions);
      }

      // Update layouts state to match (only valid).
      setLayouts((prev) => {
        const next = new Map(prev);
        for (const fp of validPositions) {
          const existing = next.get(fp.id);
          next.set(fp.id, {
            x: fp.x,
            y: fp.y,
            ...(existing?.width !== undefined && { width: existing.width }),
            ...(existing?.height !== undefined && { height: existing.height }),
            ...(existing?.scale !== undefined && { scale: existing.scale }),
            ...(existing?.baseWidth !== undefined && { baseWidth: existing.baseWidth }),
          });
        }
        return next;
      });

      // Clear ALL drag-related state.
      draggedIdsRef.current = new Set();
      setActiveGuides({ vertical: null, horizontal: null });
      clearMathInsertionAll();
      useEditorStore.getState().commitHistoryTransaction();
    },
    [lessonId, reactFlow, storeApi, paneWidth],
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
  // Global pointer-move listener while a sticky color is pending — React Flow
  // has no onPanePointerMove prop, so we listen on window and track SCREEN px.
  useEffect(() => {
    if (!pendingStickyColor) return;

    const handlePointerMove = (e: PointerEvent): void => {
      setMouseScreenPos({ x: e.clientX, y: e.clientY });
    };

    window.addEventListener('pointermove', handlePointerMove);
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [pendingStickyColor]);

  // Unified sticky note placement at screen coordinates (works for both pane click and click capture)
  const placeStickyNoteAtScreenPos = useCallback(
    (clientX: number, clientY: number): void => {
      if (!pendingStickyColor) return;

      const store = useEditorStore.getState();
      if (store.readOnly) return;

      const flowPos = reactFlow.screenToFlowPosition({ x: clientX, y: clientY });
      const halfWidth = STICKY_NOTE_INITIAL_WIDTH / 2;
      const halfHeight = STICKY_NOTE_INITIAL_HEIGHT / 2;
      const position = {
        x: Math.round(flowPos.x - halfWidth),
        y: Math.round(flowPos.y - halfHeight),
      };

      const newBlock = createStickyNoteBlock(
        {
          color: pendingStickyColor,
          width: STICKY_NOTE_INITIAL_WIDTH,
          height: STICKY_NOTE_INITIAL_HEIGHT,
        },
        position,
      );

      // 1. Write block to store
      store.insertExistingBlock(newBlock);

      // 2. Save layout (like handleQuestionSelected), so React Flow immediately knows coordinates and sizes
      const layoutEntry: BlockLayout = {
        x: position.x,
        y: position.y,
        width: STICKY_NOTE_INITIAL_WIDTH,
        height: STICKY_NOTE_INITIAL_HEIGHT,
      };
      saveBlockLayout(lessonId, newBlock.id, layoutEntry);
      layoutsRef.current = new Map(layoutsRef.current).set(newBlock.id, layoutEntry);
      setLayouts((prev) => {
        const next = new Map(prev);
        next.set(newBlock.id, layoutEntry);
        return next;
      });

      // 3. Select and focus the created full sticky note
      store.selectManyBlocks([newBlock.id]);
      store.focusBlock(newBlock.id);

      // 4. Exit icon-drag mode
      setPendingStickyColor(null);
      setMouseScreenPos(null);
    },
    [pendingStickyColor, reactFlow, lessonId],
  );

  const handlePaneClick = useCallback((event: React.MouseEvent): void => {
    if (pendingStickyColor) {
      event.stopPropagation();
      event.preventDefault();
      placeStickyNoteAtScreenPos(event.clientX, event.clientY);
      return;
    }

    const toolState = useCanvasToolStore.getState();
    if (toolState.tool !== 'select' || toolState.temporaryPan) return;

    const store = useEditorStore.getState();
    if (store.readOnly) return;
    if (store.selectedInlineBlank != null) store.closeInlineBlank();
    if (store.focusedBlockId != null) store.focusBlock(null);
    applySelection(null);
    clearMathInsertionAll();
  }, [applySelection, pendingStickyColor, placeStickyNoteAtScreenPos]);


  /** Handle drag-over for YouTube blocks (and text/uri-list fallback). */
  const handleDragOver = useCallback((event: React.DragEvent): void => {
    if (readOnly) return;

    // Check for our custom YouTube MIME type
    const hasYtMime = event.dataTransfer.types.includes(YT_MIME);
    // Check for plain text/URL fallback
    const hasTextUri = event.dataTransfer.types.includes('text/uri-list');
    const hasText = event.dataTransfer.types.includes('text/plain');

    if (!hasYtMime && !hasTextUri && !hasText) return;

    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, [readOnly]);

  /** Handle drop for YouTube blocks onto the canvas. */
  const handleDrop = useCallback(async (event: React.DragEvent): Promise<void> => {
    if (readOnly) return;

    event.preventDefault();

    // Try custom YouTube MIME type first
    let payload: YouTubeBlockPayload | null = null;
    let rawUrl: string | null = null;

    if (event.dataTransfer.types.includes(YT_MIME)) {
      try {
        const json = event.dataTransfer.getData(YT_MIME);
        payload = validateDragPayload(JSON.parse(json));
      } catch {
        payload = null;
      }
    }

    // Fallback: text/uri-list or plain text (external drag)
    if (!payload && event.dataTransfer.types.includes('text/uri-list')) {
      rawUrl = event.dataTransfer.getData('text/uri-list').trim().split('\n')[0];
    } else if (!payload && event.dataTransfer.types.includes('text/plain')) {
      rawUrl = event.dataTransfer.getData('text/plain').trim();
    }

    // If we have a raw URL (external drop or fallback), parse + verify
    if (!payload && rawUrl) {
      const parsed = parseYouTubeUrl(rawUrl);
      if (parsed) {
        payload = {
          videoId: parsed.videoId,
          isShorts: parsed.isShorts,
        };
      }
    }

    if (!payload) return; // Not a YouTube URL we can handle

    // Re-verify via backend (don't trust raw payload from dataTransfer)
    let resolveResult;
    try {
      if (rawUrl) {
        resolveResult = await resolveYouTubeBlock(rawUrl);
      } else if (payload.videoId) {
        // We have a payload from sidebar drag but no raw URL — construct canonical watch URL for verify
        const canonicalUrl = `https://www.youtube.com/watch?v=${payload.videoId}`;
        resolveResult = await resolveYouTubeBlock(canonicalUrl);
      } else {
        return;
      }
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'ResolveError' && err.message
          ? err.message
          : 'Не удалось добавить видео. Попробуйте снова.';
      notifier?.notifyError(message);
      return;
    }

    // YT-8 review / layout fix: position is derived from the LATEST document
    // blocks, not from cursor/screen coordinates (clientX/Y, pan/zoom). The
    // new block is placed below every existing block, so it can never overlap
    // PDF or any other block and is independent of viewport transform.
    const latestStore = useEditorStore.getState();
    const latestBlocks = latestStore.document.blocks;
    const dimensions = youtubeDimensions(resolveResult.parsed.aspectRatio);
    const position = computeNewBlockPosition(
      toLayoutableBlocks(latestBlocks),
      dimensions,
    );

    // Insert block at end of the latest document (same as palette Add)
    const at = latestBlocks.length;
    const blockId = latestStore.insertBlockAt('YOUTUBE', at);
    if (!blockId) return;

    // Update with verified data
    latestStore.updateBlockData(blockId, {
      url: resolveResult.verifyResponse.title
        ? `https://www.youtube.com/watch?v=${resolveResult.parsed.videoId}`
        : rawUrl ?? `https://www.youtube.com/watch?v=${resolveResult.parsed.videoId}`,
      videoId: resolveResult.parsed.videoId,
      title: resolveResult.verifyResponse.title?.trim() || resolveResult.parsed.videoId,
      ...(resolveResult.parsed.startTime > 0 ? { startTime: resolveResult.parsed.startTime } : {}),
      aspectRatio: resolveResult.parsed.aspectRatio,
      width: dimensions.width,
      height: dimensions.height,
      controls: true,
      allowFullscreen: true,
      ...(typeof resolveResult.verifyResponse.embeddable === 'boolean'
        ? { embeddable: resolveResult.verifyResponse.embeddable }
        : {}),
    });

    // Position the block below all existing blocks (Document AST canonical).
    latestStore.setBlockPositions([{ id: blockId, x: position.x, y: position.y }]);
    saveBlockLayout(lessonId, blockId, {
      x: position.x,
      y: position.y,
    });

    // Select the new block through the store action
    latestStore.selectBlock(blockId);
  }, [lessonId, notifier, readOnly, toLayoutableBlocks]);

  const handleCreateBlock = useCallback(
    (tool: AddBlockTool): string | null => {
      // QUESTION_REFERENCE requires a 2-step picker modal (Activity → Question)
      if (tool === 'QUESTION_REFERENCE') {
        setQuestionPickerOpen(true);
        return null;
      }
      const type = addBlockToolToLessonType(tool);
      if (type == null) return null;

      // IMPORTANT: Intercept STICKY_NOTE BEFORE calling store.insertBlockAt!
      if (type === 'STICKY_NOTE') {
        setPendingStickyColor(null);
        setMouseScreenPos(null);
        setOpenStickyPalette(true);
        setCanvasTool('select');
        return null;
      }

      const store = useEditorStore.getState();
      const rect = containerRef.current?.getBoundingClientRect();
      const viewport = reactFlow.getViewport();
      const viewportCenter = rect && viewport.zoom > 0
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
        if (conversion === 'unsupported') return null;
        if (conversion != null) {
          const result = store.convertTextSelectionToHeading(
            conversion.sourceId,
            conversion.before,
            conversion.after,
            conversion.selected,
          );
          if (result == null) return null;
          setCanvasTool('select');
          // The heading inherited the source id: it already sits on the
          // source's saved position. Only the extra text parts need a free
          // cascade offset, starting from the source layout (or the viewport
          // center when the source has no saved layout).
          const sourceLayout = loadBlockLayouts(lessonId).get(conversion.sourceId);
          const base = sourceLayout ?? viewportCenter;
          // Placement first (pure computation chained over the live geometry:
          // canonical document rects plus each extra placed before it, so two
          // extras never share a spot), persistence second, React state last:
          // the setLayouts updater below must stay a pure prev → next
          // transformation with no external side effects (no saveBlockLayout /
          // store mutation inside — render-phase mutation triggers the
          // LessonEditorHeader-while-rendering-CanvasContent warning).
          // Geometry source is the document (canonical positions; pinned
          // AUDIO is skipped — no canvas node, so no flow rect) — never only
          // the rendered nodes or the transient overlay.
          const cursor = new Map(layoutsRef.current);
          const extraRects = documentBlocksToRects(useEditorStore.getState().document.blocks, layoutsRef.current, {
            liveAudioWidth: derivedAudioWidth,
            measuredSizes: measuredSizesFor(useEditorStore.getState().document.blocks),
          });
          const extraSize = defaultBlockSizeForType('TEXT');
          for (const extraId of result.extraIds) {
            const extraPosition = computeNewBlockPlacement('TEXT', base, extraRects, extraSize);
            extraRects.push({ ...extraPosition, width: extraSize.width, height: extraSize.height });
            cursor.set(extraId, extraPosition);
            saveBlockLayout(lessonId, extraId, extraPosition);
          }
          // Advance the live map synchronously so a second creation landing
          // in the same frame chains over these placements instead of
          // reusing their coordinates. The sync effect reconciles the ref
          // with state on the next commit (convergent: the updater below
          // merges exactly these entries).
          layoutsRef.current = cursor;
          setLayouts((prev) => {
            const next = new Map(prev);
            for (const extraId of result.extraIds) {
              const extraPosition = cursor.get(extraId);
              if (extraPosition != null) next.set(extraId, extraPosition);
            }
            return next;
          });
          // Same contract as Add → Текст/MATH: the heading opens in editing.
          focusBlockEditor(result.headingId);
          return result.headingId;
        }
      }

      // Snapshot BEFORE the insert: the geometry source for placement is the
      // canonical document (positions of the blocks that already exist —
      // pinned AUDIO excluded, no canvas node) plus the transient
      // overlay sizes. The new block itself is excluded by construction.
      const prevBlocks = store.document.blocks;
      const id = store.insertBlockAt(type, store.document.blocks.length);
      // One-click media flows (IMAGE/PDF): open the native picker
      // synchronously in this click handler — the `input.click()` MUST stay
      // here (user activation); moving it into an effect/async continuation
      // makes Chrome reject the dialog. Same contract as BlockPalette.
      if (type === 'IMAGE' && id != null) {
        requestImagePick(id);
      }
      // AUDIO does NOT auto-open the file picker here. The source-selection
      // menu (rendered by BlockPalette) is the single entry point for choosing
      // between upload and existing-asset. Creating the block without calling
      // requestAudioPick keeps the file picker closed until the user explicitly
      // picks a source from the menu or interacts with the block dropzone.
      if (type === 'AUDIO' && id != null) {
        // Intentionally no requestAudioPick call here.
      }
      if (type === 'PDF' && id != null) {
        requestPdfPick(id);
      }
      if (type === 'EPUB' && id != null) {
        requestEpubPick(id);
      }
      if (id != null) {
        // After the Add flow the canvas returns to SELECT (Task 5).
        setCanvasTool('select');
        if (type === 'TEXT') {
          // Add → Текст: create the block and immediately enter editing mode.
          const existingRects = documentBlocksToRects(prevBlocks, layoutsRef.current, {
            liveAudioWidth: derivedAudioWidth,
            measuredSizes: measuredSizesFor(prevBlocks),
          });

          // Width is capped to the visible working area:
          // min(TEXT_NODE_INITIAL_WIDTH, paneWidth - 48), so the new block
          // never overflows to the right at any zoom.
          const visible = visiblePane();
          const clampedWidth =
            visible != null && visible.width > 0
              ? (clampTextBlockWidth(TEXT_NODE_INITIAL_WIDTH, visible.width) ?? TEXT_NODE_INITIAL_WIDTH)
              : TEXT_NODE_INITIAL_WIDTH;

          const textSize = { width: clampedWidth, height: TEXT_NODE_INITIAL_HEIGHT };
          let spot: BlockLayout;

          if (visible != null) {
            // Shared contract: new blocks use computeNewBlockPlacement
            // (horizontally centred, vertically anchored at the pane's top inset).
            spot = computeNewBlockPlacement(
              'TEXT',
              viewportCenter,
              existingRects,
              textSize,
              visible,
            );
          } else {
            // No visible pane geometry - center on viewportCenter
            spot = {
              x: viewportCenter.x - clampedWidth / 2,
              y: viewportCenter.y - TEXT_NODE_INITIAL_HEIGHT / 2,
            };
          }
          
          const textEntry = {
            x: spot.x,
            y: spot.y,
            width: clampedWidth,
            // height: NOT stored — content-driven with minHeight floor
          };
          useEditorStore.getState().setBlockPositions([{ id, x: textEntry.x, y: textEntry.y }]);
          saveBlockLayout(lessonId, id, textEntry);
          layoutsRef.current = new Map(layoutsRef.current).set(id, textEntry);
          setLayouts((prev) => {
            const next = new Map(prev);
            next.set(id, textEntry);
            return next;
          });
          
          // Immediately enter editing mode with focus
          store.focusBlock(id);
          focusBlockEditor(id);
          
          
          return id;
        }
        if (type === 'HEADING') {
          // Add → Заголовок: create the block and immediately enter editing mode.
          const existingRects = documentBlocksToRects(prevBlocks, layoutsRef.current, {
            liveAudioWidth: derivedAudioWidth,
            measuredSizes: measuredSizesFor(prevBlocks),
          });

          // Calculate width clamped to visible pane so the block never overflows
          // the screen (e.g., at high zoom levels). Minimum is HEADING_NODE_MIN_WIDTH.
          const visible = visiblePane();
          const clampedWidth = visible != null && visible.width > 0
            ? Math.max(160, Math.min(480, visible.width - 48))
            : 480;

          const headingSize = { width: clampedWidth, height: 64 };
          let spot: BlockLayout;

          if (visible != null) {
            // Shared contract: new blocks use computeNewBlockPlacement
            // (horizontally centred, vertically anchored at the pane's top inset).
            spot = computeNewBlockPlacement(
              'HEADING',
              viewportCenter,
              existingRects,
              headingSize,
              visible,
            );
          } else {
            // No visible pane geometry - center on viewportCenter
            spot = {
              x: viewportCenter.x - clampedWidth / 2,
              y: viewportCenter.y - 32,
            };
          }
          
          const headingEntry = {
            x: spot.x,
            y: spot.y,
            width: clampedWidth,
            // height: NOT stored — content-driven with minHeight floor
          };
          useEditorStore.getState().setBlockPositions([{ id, x: headingEntry.x, y: headingEntry.y }]);
          saveBlockLayout(lessonId, id, headingEntry);
          layoutsRef.current = new Map(layoutsRef.current).set(id, headingEntry);
          setLayouts((prev) => {
            const next = new Map(prev);
            next.set(id, headingEntry);
            return next;
          });
          
          // Immediately enter editing mode with focus
          store.focusBlock(id);
          focusBlockEditor(id);
          
          return id;
        }
        if (type === 'YOUTUBE') {
          // Toolbar/external Add must land below ALL existing blocks with
          // their REAL measured heights (interactive PDF/QUESTION_REFERENCE,
          // content-driven cards, etc.) — never under the last array item
          // alone and never using the small per-type floor.
          const dimensions = youtubeDimensions('16:9');
          const position = computeNewBlockPosition(
            toLayoutableBlocks(prevBlocks),
            dimensions,
          );
          const entry = {
            x: position.x,
            y: position.y,
          };
          useEditorStore.getState().setBlockPositions([
            { id, x: entry.x, y: entry.y },
          ]);
          saveBlockLayout(lessonId, id, entry);
          layoutsRef.current = new Map(layoutsRef.current).set(id, entry);
          setLayouts((prev) => {
            const next = new Map(prev);
            next.set(id, entry);
            return next;
          });
          store.focusBlock(id);
          return id;
        }
        // New non-TEXT/HEADING blocks open straight in editing mode.
        store.focusBlock(id);
        // The new block's layout entry is computed from the LIVE document
        // geometry (canonical positions of the existing blocks — pinned
        // AUDIO excluded, no canvas node — plus the transient overlay
        // sizes), never from a render-time closure and never from the rendered
        // nodes alone: strictly below the selected block when one exists
        // (same contract as the palette), otherwise the viewport center (the
        // visible top-left corner for AUDIO), then the first cascade offset
        // whose rectangle overlaps no existing block. AUDIO cascades straight
        // down (x fixed) so every recording stays left-flush. The entry carries
        // POSITION ONLY: a block without a manual-resize width keeps its
        // compact content-driven size (detached waveform card), so baking a
        // frame-specific width into the overlay would pin a stale size and
        // destroy the compact default. Existing entries are
        // never touched: only the new id is added, so every existing block
        // keeps its exact position.
        // With a live viewport, place the new block in the CENTRE of the
        // visible pane (clamped into it, avoiding existing rects) so IMAGE
        // and every other non-TEXT/HEADING block cannot land at the edge /
        // off-screen when the canvas is panned, zoomed or the chain is long.
        // Without pane geometry (headless tests), keep the legacy chain-end
        // slot STRICTLY through `alignBlocksVertically`: appended under the
        // previous block (`STACK_GAP`) with x = 0. Heights prefer the live
        // measurement, then the overlay size; the rest resolves inside
        // `align` (collapsed PDF → 48, expanded PDF → measured/700,
        // audio → measured/64, floors). Only the new block is committed:
        // blocks above keep their exact positions.
        const visible = placementVisiblePane();
        let entry = { x: 0, y: 0 };
        const anchorBlock = findAnchorBlock(prevBlocks, null);
        if (anchorBlock != null) {
          const size = placementFootprintForType(type, visible);
          const panelState = usePdfPanelStore.getState();
          const effectiveExpanded = panelState.isCollapsed ? null : panelState.expandedBlockId;
          const beforeStack = useEditorStore.getState().document.blocks;
          const measuredSizes = measuredSizesFor(prevBlocks);
          const measuredHeights = new Map<string, number>();
          for (const block of prevBlocks) {
            const live = measuredSizes.get(block.id)?.height;
            const stored = layoutsRef.current.get(block.id)?.height;
            const height =
              typeof live === 'number' && Number.isFinite(live) && live > 0
                ? live
                : typeof stored === 'number' && Number.isFinite(stored) && stored > 0
                  ? stored
                  : defaultBlockSizeForType(block.type).height;
            measuredHeights.set(block.id, height);
          }
          measuredHeights.set(id, size.height);
          const restacked = restackBlocksBelowAnchor(
            beforeStack,
            anchorBlock.id,
            effectiveExpanded,
            measuredHeights,
            { newBlockId: id },
          );
          const previousPositions = new Map(
            beforeStack.map((block) => [block.id, block.position] as const),
          );
          const entries = restacked
            .map((block) => {
              const prev = previousPositions.get(block.id);
              if (
                prev != null &&
                prev.x === block.position.x &&
                prev.y === block.position.y
              ) {
                return null;
              }
              return { id: block.id, x: block.position.x, y: block.position.y };
            })
            .filter((value): value is { id: string; x: number; y: number } => value != null);
          useEditorStore.getState().setBlockPositions(entries);
          const placed = restacked.find((block) => block.id === id);
          if (placed != null) entry = { x: placed.position.x, y: placed.position.y };
        } else if (visible != null) {
          const existingRects = documentBlocksToRects(prevBlocks, layoutsRef.current, {
            liveAudioWidth: derivedAudioWidth,
            measuredSizes: measuredSizesFor(prevBlocks),
          });
          const center = {
            x: visible.x + visible.width / 2,
            y: visible.y + visible.height / 2,
          };
          entry = computeCenteredBlockPlacement(
            type,
            center,
            existingRects,
            placementFootprintForType(type, visible),
            visible,
          );
        } else if (rect != null && rect.width > 0 && rect.height > 0 && viewport.zoom > 0) {
          // Last-resort viewport-centre fallback when even the client-size
          // pane fallback is unavailable (e.g. detached/zero-size surface):
          // still centre the new block on the live viewport centre instead of
          // dropping it at the document chain edge.
          const existingRects = documentBlocksToRects(prevBlocks, layoutsRef.current, {
            liveAudioWidth: derivedAudioWidth,
            measuredSizes: measuredSizesFor(prevBlocks),
          });
          const size = placementFootprintForType(type, null);
          const base = {
            x: viewportCenter.x - size.width / 2,
            y: viewportCenter.y - size.height / 2,
          };
          entry = computeNewBlockPlacement(type, base, existingRects, size, null);
        } else {
          const measuredForPlacement = measuredSizesFor(prevBlocks);
          const panelState = usePdfPanelStore.getState();
          const effectiveExpanded = panelState.isCollapsed ? null : panelState.expandedBlockId;
          const measured = new Map<string, number>();
          for (const block of prevBlocks) {
            const height =
              measuredForPlacement.get(block.id)?.height ?? layoutsRef.current.get(block.id)?.height;
            if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
              measured.set(block.id, height);
            }
          }
          const created = useEditorStore.getState().document.blocks.find((block) => block.id === id);
          if (created != null) {
            const aligned = alignBlocksVertically([...prevBlocks, created], effectiveExpanded, measured);
            const slot = aligned[aligned.length - 1];
            if (slot != null) entry = { x: slot.position.x, y: slot.position.y };
          }
        }
        // The canvas adapter renders resting nodes from the CANONICAL
        // block.position only (the layout overlay is applied exclusively
        // during a live gesture), so the placement chosen here must be
        // committed to the document — otherwise the new node is born at
        // defaultBlockPosition() far outside the current viewport.
        // Idempotent: an unchanged batch is a store-level no-op, so a
        // repeated call cannot double-bump the revision. These external
        // mutations run here in the event handler — never inside the
        // setLayouts updater below (a store set inside a state updater
        // executes during render and triggers the
        // LessonEditorHeader-while-rendering-CanvasContent warning).
        useEditorStore.getState().setBlockPositions([{ id, x: entry.x, y: entry.y }]);
        saveBlockLayout(lessonId, id, entry);
        layoutsRef.current = new Map(layoutsRef.current).set(id, entry);
        setLayouts((prev) => {
          const next = new Map(prev);
          next.set(id, entry);
          return next;
        });
        focusBlockEditor(id);
      }
      return id ?? null;
    },
    [lessonId, reactFlow, derivedAudioWidth, placementVisiblePane, toLayoutableBlocks],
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

  // Handle question selection from the QuestionPickerModal
  const handleQuestionSelected = useCallback(
    (activityId: number, questionId: string) => {
      const store = useEditorStore.getState();

      // QUESTION_REFERENCE is created directly — createDefault intentionally
      // throws because the block cannot exist without valid IDs. The picker
      // modal guarantees both activityId and questionId are present.
      //
      // Placement contract: APPEND BELOW the existing canvas content in the
      // chain column (`computeAppendedBlockPlacement`), inside the VISIBLE
      // pane. The old viewport-centre/fitted-slot rule centred the card
      // horizontally, which put it in the right part of the canvas instead of
      // under the content. Geometry still comes from canonical document
      // positions (pinned AUDIO excluded) + overlay/live sizes, so no existing
      // block is moved.
      //
      // The footprint starts at the type's widest card
      // (`defaultBlockSizeForType` → the `min(640px, 92vw)` question card)
      // because the picker hands over IDs only and the question variant is
      // unknown here. It grows per axis to the largest already-measured card
      // of the same type: a content-driven SENTENCE_BUILDER can paint taller
      // than the 400 floor, and planning from the floor would dock the new
      // card on top of it or let it leave the pane.
      const block = createQuestionReferenceBlock(activityId, questionId);
      const measuredSizes = measuredSizesFor(store.document.blocks);
      // Only the blocks that really paint in the CANVAS plane are obstacles:
      // a card pinned in the editor-level pinned band and the panel's expanded
      // PDF keep a document position that describes nothing in the working
      // area — counting them would push the new card down for no reason.
      const canvasBlocks = store.document.blocks.filter((existing) => isCanvasBlock(existing.id));
      const existingRects = documentBlocksToRects(canvasBlocks, layoutsRef.current, {
        liveAudioWidth: derivedAudioWidth,
        measuredSizes,
      });
      const sameTypeMeasured = canvasBlocks
        .filter((existing) => existing.type === block.type)
        .map((existing) => measuredSizes.get(existing.id))
        .filter((size): size is BlockSize => size != null);
      const footprint = footprintForNewBlock(block.type, sameTypeMeasured);
      const position = computeAppendedBlockPlacement(
        existingRects,
        footprint,
        visiblePane(),
        'down',
      );
      block.position = { x: position.x, y: position.y };

      store.insertExistingBlock(block);

      saveBlockLayout(lessonId, block.id, position);
      setLayouts((prev) => {
        const next = new Map(prev);
        next.set(block.id, position);
        return next;
      });
      setQuestionPickerOpen(false);
      setCanvasTool('select');
    },
    [lessonId, derivedAudioWidth, visiblePane],
  );

  return (
    <CanvasVisiblePaneProvider value={canvasVisiblePane}>
      <BlockMeasurementProvider value={canvasMeasurement}>
        <Box ref={containerRef} tabIndex={-1} sx={{ flex: 1, minHeight: 0, minWidth: 0, position: 'relative', outline: 'none', display: 'flex', flexDirection: 'column' }}>
        <PdfOverlayProvider inlineOverlayEl={inlineOverlayEl} pinnedOverlayEl={pinnedOverlayEl}>
            {/* Dedicated pinned PDF area — layout flow outside ReactFlow, participates in flex column */}
            <Box
              ref={pinnedAreaRef}
              data-testid="interactive-pdf-pinned-area"
              sx={{
                position: 'relative',
                width: '100%',
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 0,
                minHeight: 0,
              }}
            />
            {/* Canvas area — flex 1, ReactFlow fills remaining space after pinned area */}
            <Box
              onPointerDownCapture={(e) => {
                if (pendingStickyColor != null && e.button === 0) {
                  e.stopPropagation();
                  e.preventDefault();
                  placeStickyNoteAtScreenPos(e.clientX, e.clientY);
                }
              }}
              onClickCapture={(e) => {
                if (pendingStickyColor != null) {
                  e.stopPropagation();
                  e.preventDefault();
                  placeStickyNoteAtScreenPos(e.clientX, e.clientY);
                }
              }}
              sx={{
                flex: 1,
                minHeight: 0,
                minWidth: 0,
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                cursor: pendingStickyColor != null || isCloneDrag ? 'copy' : 'default',
                // Dragged block during Cmd/Ctrl+drag: visually a copy being
                // pulled out of the ghost left behind (see CloneDragVisualLayer).
                [`& .react-flow__node.${CLONE_DRAG_COPY_NODE_CLASS}`]: {
                  opacity: 0.65,
                  outline: `2px dashed ${theme.palette.primary.main}`,
                  outlineOffset: '4px',
                  cursor: 'copy',
                },
              }}
              data-clone-drag={isCloneDrag ? 'true' : undefined}
            >
              <ReactFlow
                nodes={nodes}
                edges={EMPTY_EDGES}
                nodeTypes={nodeTypes}
                colorMode={dark ? 'dark' : 'light'}
                nodesConnectable={false}
                onNodesChange={handleNodesChange}
                onNodeDragStart={handleNodeDragStart}
                onNodeDrag={handleNodeDrag}
                onNodeDragStop={handleNodeDragStop}
                onPaneClick={handlePaneClick}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onSelectionChange={handleSelectionChange}
                onMove={handleViewportMove}
                onMoveEnd={handleViewportMoveEnd}
                panOnDrag={panOnDrag}
                // Space+drag is handled by the canvas' own temporaryPan flag so
                // it is ignored while typing in a contenteditable/input.
                panActivationKeyCode={null}
                panOnScroll={false}
                // Wheel / trackpad scroll stays native (vertical page/container
                // scroll). Ctrl+wheel (and touch pinch) zoom when editing.
                zoomOnScroll={false}
                zoomOnPinch={!readOnly}
                zoomActivationKeyCode={null}
                zoomOnDoubleClick={false}
                nodesDraggable={!readOnly}
                // Edge auto-pan during node drag: the viewport follows the cursor
                // when a dragged block approaches the canvas edge, so a block
                // taken above the visible area stays under the pointer and can be
                // dragged back down within the same gesture. Pinned explicitly
                // (matches the React Flow default) so the retrieval contract does
                // not depend on an inherited implicit default. No coordinate,
                // persistence or viewport-model changes: negative Y stays allowed.
                autoPanOnNodeDrag={!readOnly}
                selectionOnDrag={canSelect}
                selectionKeyCode="Shift"
                multiSelectionKeyCode="Shift"
                elementsSelectable={canSelect}
                selectNodesOnDrag={false}
                deleteKeyCode={null}
                minZoom={MIN_ZOOM}
                maxZoom={MAX_ZOOM}
                proOptions={PRO_OPTIONS}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={24}
                  size={1.5}
                  color={theme.palette.divider}
                  bgColor={theme.palette.background.default}
                />
                <PencilSurface onStrokeCommitted={handleStrokeCommitted} />
                <EraserSurface />
                <AlignmentGuidesLayer
                  verticalGuide={activeGuides.vertical}
                  horizontalGuide={activeGuides.horizontal}
                />
                <CloneDragVisualLayer ghosts={cloneDragGhosts} liveNodes={nodes} />
              </ReactFlow>

              {/* STICKY_NOTE placement mini-icon — follows the cursor while a color is pending */}
              {pendingStickyColor != null && mouseScreenPos != null && (
                <div
                  data-testid="sticky-placement-preview"
                  style={{
                    position: 'fixed',
                    left: `${mouseScreenPos.x - 28}px`,
                    top: `${mouseScreenPos.y - 28}px`,
                    width: '56px',
                    height: '56px',
                    backgroundColor: STICKY_NOTE_COLORS[pendingStickyColor]?.hex || '#FFE58A',
                    borderRadius: '4px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
                    border: '1px solid rgba(0, 0, 0, 0.15)',
                    pointerEvents: 'none',
                    zIndex: 99999,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    transform: 'rotate(-4deg)',
                  }}
                >
                  {/* Top bar of mini sticky */}
                  <div
                    style={{
                      height: '12px',
                      backgroundColor: 'rgba(0, 0, 0, 0.08)',
                      borderBottom: '1px solid rgba(0, 0, 0, 0.06)',
                    }}
                  />
                  {/* Fake text lines inside icon */}
                  <div style={{ padding: '7px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ width: '80%', height: '3px', backgroundColor: 'rgba(0,0,0,0.32)', borderRadius: '1px' }} />
                    <div style={{ width: '58%', height: '3px', backgroundColor: 'rgba(0,0,0,0.32)', borderRadius: '1px' }} />
                  </div>
                </div>
              )}

              {/* Floating overlay for UNPINNED cards only — absolute inside canvas area, does not cover pinned area */}
              <Box
                ref={overlayRef}
                data-testid="interactive-pdf-overlay"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 7,
                  pointerEvents: 'none',
                  overflow: 'hidden',
                }}
              >
                <InteractivePdfOverlayLayer pinnedAreaEl={pinnedAreaEl} overlayEl={overlayEl} />
              </Box>

              {/* Vertical scrollbar for canvas viewport — positioned on the right edge,
                  between the header area and the bottom CanvasControls dock. */}
              <CanvasVerticalScrollbar
                contentBounds={contentBounds}
                viewportSize={{ width: paneWidthPx, height: paneHeightPx }}
                onViewportChange={(v) => void reactFlow.setViewport(v, { duration: 0 })}
                topOffset={0}
                bottomOffset={72} // Space for CanvasControls (bottom: 24 + height ~48)
                disabled={readOnly}
              />

              {/* Bottom-RIGHT of the canvas working area: absolute inside the
                  `position: relative` canvas box and outside the ReactFlow
                  transform, so pan/zoom and window resize never move or scale
                  it. The shared default is bottom-left; the lesson canvas
                  overrides only the anchor. */}
              {!readOnly && (
                <CanvasControls
                  onZoomIn={() => void zoomTo(stepZoom(getViewport().zoom, 1, MIN_ZOOM, MAX_ZOOM))}
                  onZoomOut={() => void zoomTo(stepZoom(getViewport().zoom, -1, MIN_ZOOM, MAX_ZOOM))}
                  onFitView={() => void fitView({ padding: 0.2, duration: 300 })}
                  isCollapsed={isNavCollapsed}
                  onToggleCollapse={handleToggleNavCollapse}
                  zoomIndicator={<CanvasZoomInput minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} />}
                  sx={{ left: 'auto', right: 24, bottom: 24 }}
                />
              )}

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
            </Box>

            <EditorToolbar
              editorContext="LESSON"
              activeTool={tool}
              onToolChange={(nextTool) => {
                if (nextTool === 'sticky') {
                  setCanvasTool('select');
                  return;
                }
                setCanvasTool(nextTool as 'select' | 'hand' | 'pencil' | 'eraser');
                setPendingStickyColor(null);
                setMouseScreenPos(null);
              }}
              onAddBlock={handleCreateBlock}
              pencilColor={pencilColor}
              onPencilColorChange={(color) => {
                const store = useCanvasToolStore.getState();
                store.setPencilColor(color as Parameters<typeof store.setPencilColor>[0]);
              }}
              eraserSize={eraserSize}
              onEraserSizeChange={(size) => {
                const store = useCanvasToolStore.getState();
                store.setEraserSize(size as Parameters<typeof store.setEraserSize>[0]);
              }}
              openAddMenu={openAddMenu}
              onAddMenuOpened={() => setOpenAddMenu(false)}
              openStickyPalette={openStickyPalette}
              onStickyPaletteOpened={() => setOpenStickyPalette(false)}
              onStickyNoteColorSelect={(color, event) => {
                setPendingStickyColor(color as StickyNoteColor);
                const hasCoords = event != null && (event.clientX > 0 || event.clientY > 0);
                setMouseScreenPos(
                  hasCoords
                    ? { x: event.clientX, y: event.clientY }
                    : {
                        x: Math.round(window.innerWidth / 2),
                        y: Math.round(window.innerHeight / 2),
                      },
                );
                setCanvasTool('select');
              }}
              stickyNotePlacementActive={pendingStickyColor != null}
              pendingStickyColor={pendingStickyColor}
            />

            <QuestionPickerModal
              open={questionPickerOpen}
              lessonId={lessonId}
              onClose={() => setQuestionPickerOpen(false)}
              onSelect={handleQuestionSelected}
            />
            <InlineBlankSidebar />
            <YouTubeBlockSettings />
          </PdfOverlayProvider>
        </Box>
      </BlockMeasurementProvider>
      </CanvasVisiblePaneProvider>
  );
}

/**
 * ReactFlowProvider wraps the whole surface so the add-block toolbar and the
 * viewport share one React Flow instance (viewport center in flow
 * coordinates for new blocks).
 *
 * The `PdfCardStateProvider` sits ABOVE the canvas content on purpose: the
 * geometry layer must know whether a card is PINNED (a pinned card lives in
 * the editor-level pinned band, not in the canvas flow space) to keep it from
 * becoming a phantom obstacle for the Add flow and «Переместить наверх».
 */
export function CanvasViewport(): ReactNode {
  const { lessonId } = useLessonEditorContext();
  return (
    <ReactFlowProvider>
      <PdfCardStateProvider lessonId={lessonId}>
        <CanvasContent />
      </PdfCardStateProvider>
    </ReactFlowProvider>
  );
}
