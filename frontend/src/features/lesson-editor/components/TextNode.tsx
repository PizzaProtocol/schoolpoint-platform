import { memo, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon, DragIndicator as DragIndicatorIcon } from '@mui/icons-material';
import { NodeResizeControl, ResizeControlVariant, useStore } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
  blockChildrenHaveContent,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { BlockChildNode, InlineNode, TextBlock } from '../model/types';
import { ChildrenBlockEditor } from '../blocks/shared/ChildrenBlockEditor';
import { ParagraphNodesView } from './InlineNodesView';
import { focusBlockEditor } from './focusBlockEditor';
import type { CanvasNodeData, ConversionResult } from '../model/canvasAdapter';
import { DEFAULT_BLOCK_POSITION, INSERTION_PADDING, removeBlockLayout, saveBlockLayout } from '../model/blockLayout';
import { LessonEditorContext } from './LessonEditorContext';
import type { ConvertToMathPayload } from '../model/textSplit';
import { useMathInsertionPreview, useMathDraggingId } from '../model/mathInsertion';

/**
 * Canvas TEXT node — the first real working canvas block.
 *
 * Editing model (Task 4.1):
 *  - `focusedBlockId` (editor store) IS the editing state of the canvas:
 *    a TEXT block is in editing mode iff `focusedBlockId === block.id`.
 *  - idle mode renders a static, editor-independent preview (ParagraphNodesView)
 *    — no contenteditable, no React Flow handle; a plain click selects AND
 *    enters editing mode;
 *  - ONE click inside the text area (or Enter on the selected node) enters
 *    editing mode and focuses the shared editor (ChildrenBlockEditor →
 *    EditableRichBlock, with autoFocus — the caret lands in the text
 *    immediately); double click is never required;
 *  - the click that opens editing is committed on the click itself and only
 *    when the press did not travel: a press that moves stays a node drag and
 *    must never open the editor as a side effect;
 *  - Escape exits editing via `focusBlock(null)` (handled on the canvas
 *    surface, not here); every keystroke is already committed to the store
 *    through `updateBlock`, so nothing is lost and autosave stays untouched;
 *  - while editing, pointer events originating inside the editing surface
 *    (contenteditable, toolbar, interactive controls) are stopped at the
 *    capture phase so React Flow never turns a text drag into a node drag
 *    (text selection keeps working) — the node frame and the move grip stay
 *    transparent to the gesture, so a block can be moved WHILE it is being
 *    edited; React Flow key handling is not intercepted (deleteKeyCode is
 *    null, Cmd/Ctrl+A is untouched).
 *
 * Visuals (Task 4.3): the node is a Miro-like floating text object, not a
 * card — no fill, no permanent border, no pill. Sizing has two layers: a
 * fresh TEXT block is created with a CANONICAL size (320×120, stored in the
 * layout overlay like a user resize), and a block without a stored size keeps
 * its content-driven size bounded below by 240×96 — a real block with a real
 * click target, never a one-line input. Long text wraps inside the node;
 * selection/hover/editing are drawn with a hairline `outline` (never a
 * border), so the measured size never shifts between states. Only the size of
 * the node changed — schema, autosave, drag, selection, layout and backend
 * are untouched.
 *
 * Resize (Task "Text node resize"): the node is resizable through XYFlow's
 * OWN resize machinery (NodeResizeControl — no custom mousemove code). The
 * handles are minimal and SchoolPoint-styled:
 *  - a selected node shows the bottom-right corner handle plus a hairline
 *    right and bottom edge line; a merely hovered (unselected) node shows
 *    just the corner handle;
 *  - the controls only exist in SELECT tool with no Space-pan, outside
 *    editing mode and outside read-only — resize never competes with text
 *    editing, node dragging (the controls carry XYFlow's `nodrag` class) or
 *    canvas panning;
 *  - all controls carry generous sane min bounds (min 240×60 — the toolbar
 *    needs the width). There is deliberately NO maxWidth/maxHeight: the
 *    canvas is an unlimited, panning surface (React Flow infinite extent),
 *    so the resize must never stop at an arbitrary cap — the user grows a
 *    block as far as the viewport allows (erasing the old artificial
 *    1200×1200 limit).
 * A node with a user-set size (persisted in the layout overlay, projected
 * by canvasAdapter) switches from content-driven sizing to an exact box:
 * `width: 100%` fills the node, text wraps at the new width, the editor
 * surface stretches to the box (toolbar included) and the overflow is
 * clipped — the resized node IS the size, not a suggestion around a
 * fixed-width editor.
 *
 * Selection stays bidirectional: React Flow node selection ↔ editor store
 * selection (CanvasViewport wires `selected` from the store and reports
 * changes back via `onSelectionChange`).
 *
 * Delete (Task 4.3):
 *  - a compact floating action button sits at the top-right corner of the
 *    node (absolutely positioned — it never changes the block size); it is
 *    revealed on hover / keyboard focus and hidden while editing or in
 *    read-only mode;
 *  - pointer events on the button are stopped at the capture phase so a
 *    click never starts a node drag, editing or selection — it removes only
 *    this block through the canonical `deleteBlock` (revision bump drives
 *    autosave); the orphan-layout effect in CanvasViewport drops its stored
 *    position, so the node disappears from the canvas without a reload.
 */

/**
 * Canonical TEXT block dimensions.
 *
 * A TEXT block is a real block, not an input field: a fresh one must already be
 * a comfortable click target with the placeholder inside it. Two layers make
 * that true:
 *  - the CANONICAL INITIAL size below — written into the block layout overlay
 *    when the block is created (CanvasViewport → `saveBlockLayout`), so the
 *    canvas adapter projects exact `width`/`height` onto the node and the block
 *    keeps its own size while the text grows (still user-resizable);
 *  - the content-driven MIN size (`TEXT_NODE_MIN_WIDTH`/`_HEIGHT`) — the floor
 *    for every TEXT node that has no stored size yet (older documents,
 *    duplicated / converted blocks).
 */
export const TEXT_NODE_INITIAL_WIDTH = 320;
export const TEXT_NODE_INITIAL_HEIGHT = 120;
export const TEXT_NODE_MIN_WIDTH = 240;
export const TEXT_NODE_MIN_HEIGHT = 96;
export const TEXT_NODE_MAX_WIDTH = 360;
/** Resize bounds: lower limits only — the canvas is unlimited (see above). */
export const TEXT_NODE_RESIZE_MIN_WIDTH = 240;
export const TEXT_NODE_RESIZE_MIN_HEIGHT = 60;

/**
 * Default text size of a canvas TEXT block, in px.
 *
 * The Text AST carries only EXPLICIT per-run `fontSize` marks (integer 8..96,
 * see `model/types.ts` FontSizeMark), so un-marked text has no size of its own
 * and would simply inherit the app's 16px body size (MuiCssBaseline in
 * shared/design-system/themes.ts). 18px is the moderate step above it: the text
 * reads comfortably inside the 320×120 block without crowding it.
 *
 * Applied ONCE, on the wrapper that holds both renderers (idle preview and
 * editing shell), so idle and editing keep the same metrics. `line-height` is
 * deliberately not touched: it stays the inherited proportional value, and
 * `code` stays relative (`0.92em`).
 */
export const TEXT_BLOCK_DEFAULT_FONT_SIZE = 18;

/**
 * How far a press may travel and still count as a click rather than the start
 * of a node drag. Same tolerance as the double-press detection it replaces.
 */
const CLICK_DRAG_SLOP = 8;

const RESIZE_CLASS = {
  handle: 'text-node-resize-handle',
  line: 'text-node-resize-line',
} as const;

/**
 * Move grip shown while editing. React Flow's node drag is bound to the node
 * wrapper (d3-drag `mousedown`), so the grip needs no drag code of its own:
 * it only has to stay OUTSIDE the editor surface so the node's pointer
 * capture does not stop the gesture.
 */
const MOVE_HANDLE_CLASS = 'text-node-move-handle';

/**
 * Editing and moving the block are two independent gestures, so a press is
 * swallowed ONLY when it belongs to the editing surface — the editor shell
 * (toolbar + contenteditable) and any interactive control. Everything else
 * (the node frame / padding, the move grip) must keep reaching React Flow's
 * node drag: otherwise an editing block could no longer be moved, and a
 * freshly added one would be frozen on the canvas until Escape.
 *
 * Both `pointerdown` (React capture handlers, e.g. React Flow's own selection
 * bookkeeping) and `mousedown` (what d3-drag actually listens to) have to be
 * stopped here: they are two separate native events with independent
 * propagation, so stopping one does not stop the other.
 */
function pressBelongsToEditingSurface(target: HTMLElement): boolean {
  if (target.closest(`.${MOVE_HANDLE_CLASS}`) != null) return false;
  return (
    target.closest(
      '[data-editor-shell], input, textarea, button, a, label, [contenteditable="true"], .react-flow__resize-control',
    ) != null
  );
}

/**
 * The floating formatting toolbar is its OWN interaction zone, and it is
 * rendered INSIDE the editor shell (EditableRichBlock renders the toolbar row
 * and the contenteditable as one frame). So `pressBelongsToEditingSurface`
 * matches every toolbar button, and stopping the press there also stops the
 * toolbar's own `onMouseDown` — the handler that calls `preventDefault()` and
 * hands the live selection to the editor (`captureSelection`). Without that
 * default action the button steals focus, the contenteditable blurs, the
 * toolbar unmounts (it is mounted while `focused`) and the `click` is lost:
 * every formatting button renders but does nothing.
 *
 * The toolbar needs no drag protection from us: its Box already carries
 * `.nodrag .nopan`, and React Flow's node drag filter rejects any press whose
 * target matches `noDragClassName` (`@xyflow/system` XYDrag). Letting the press
 * through is therefore safe — and it is what keeps the buttons working.
 */
const FLOATING_TOOLBAR_SELECTOR = '[data-formatting-toolbar]';

function pressBelongsToFloatingToolbar(target: HTMLElement): boolean {
  return target.closest(FLOATING_TOOLBAR_SELECTOR) != null;
}

/**
 * A press that landed OUTSIDE this node's DOM. MUI pickers (colour, font size,
 * highlight, icon, link) render in portals attached to `document.body`, but
 * React propagates their events through the React tree — so they reach the
 * node's capture handlers while matching nothing in the DOM. They belong to
 * the toolbar, not to the editing surface, and must not be swallowed.
 */
function pressIsOutsideNode(target: HTMLElement, node: HTMLElement | null): boolean {
  return node != null && !node.contains(target);
}

/**
 * The node's OWN controls (delete button, resize handles) are neither an
 * editing gesture nor a drag start, so a press on them must never open the
 * editing session. Everything else inside the node — the frame, the padding
 * and the preview text — is the text area: one click there starts editing.
 */
function pressBelongsToNodeControl(target: HTMLElement): boolean {
  return target.closest('button, a, input, textarea, .react-flow__resize-control') != null;
}

function inlineIsEmpty(node: InlineNode): boolean {
  if (node == null || typeof node !== 'object') return true;
  if (node.type === 'text') return typeof node.text === 'string' ? node.text.length === 0 : true;
  if (node.type === 'link') return Array.isArray(node.children) ? node.children.every((child) => child.text.length === 0) : true;
  if (node.type === 'inline-answer') return false; // Inline answers are never empty
  if (node.type === 'inline-highlight') return false; // Inline highlights are never empty
  if (node.type === 'inline-icon') return false; // Inline icons are never empty
  return true;
}

function childrenAreEmpty(children: readonly BlockChildNode[]): boolean {
  if (!Array.isArray(children) || children.length === 0) return true;
  return children.every((child) => {
    if (child == null || typeof child !== 'object') return true;
    return child.type === 'paragraph'
      ? Array.isArray(child.children) ? child.children.every(inlineIsEmpty) : true
      : inlineIsEmpty(child);
  });
}

function TextNodeInner({ data, width, height }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'text' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as TextBlock | undefined;
  const readOnly = useEditorReadOnly();
  const focusedBlockId = useEditorFocusedBlockId();
  // Selection is editor state, not canvas node state (see canvasAdapter):
  // the ring is rendered from the store so node objects stay drag-stable.
  // Task 5: the ring honors the full multi-selection set.
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  // Tolerant context read: in production the provider always wraps the canvas
  // (CanvasViewport itself depends on it); a bare mount (unit tests, previews)
  // simply skips the layout persistence of converted MATH blocks.
  const lessonEditorContext = useContext(LessonEditorContext);
  const [hovered, setHovered] = useState(false);
  const selected = blockId != null && selectedBlockIds.includes(blockId);
  const insertionPreview = useMathInsertionPreview();
  const isMathDragging = useMathDraggingId();
  const isInsertionTarget = blockId != null && insertionPreview?.textBlockId === blockId;
  // Точная копия сниппета из ТЗ для диагностики
  const id = blockId;
  useEffect(() => {
    console.log(`🟢 [TextNode MOUNT] id=${id}`);
    return () => {
      console.log(`🔴 [TextNode UNMOUNT] id=${id}`);
    };
  }, [id]);

  // Persistent MATH insertions (layout-only, derived from MATH layout entries
  // into this TEXT node). While that MATH is being dragged its own spacer is
  // HIDDEN — the transient preview takes its place, so the old spot never
  // shows a double gap (the live drag reuses the freed paragraph layout).
  const allInsertions = data.kind === 'text' ? (data.insertions ?? []) : [];
  const visibleInsertions = allInsertions.filter((insertion) => insertion.mathBlockId !== isMathDragging);
  // Reactive heights: follow each inserted MATH node's measured height through
  // the React Flow store so a MATH resize re-spaces the TEXT paragraphs
  // without a feedback loop (the spacer never drives the MATH node position).
  const mathHeightsKey = useStore((s) =>
    visibleInsertions
      .map((insertion) => s.nodeLookup.get(insertion.mathBlockId)?.measured?.height ?? null)
      .join('|'),
  );
  const mathHeights = mathHeightsKey.split('|').map((v) => (v === '' ? null : Number(v)));
  const persistentGaps = visibleInsertions.map((insertion, index) => {
    const mathHeight = mathHeights[index];
    const measuredHeight =
      mathHeight == null || Number.isNaN(mathHeight) ? 0 : mathHeight + INSERTION_PADDING;
    return {
      index: insertion.paragraphIndex,
      mathBlockId: insertion.mathBlockId,
      // The persisted drop-time gapHeight is the deterministic floor (correct
      // on the first post-drop frame and after reload, before React Flow
      // re-measures the rebuilt MATH node); the live measured height keeps the
      // spacer in sync with MATH growth (content edits, resizes). The larger
      // of the two wins so the spacer never under-reserves the space.
      height: Math.max(insertion.gapHeight ?? 0, measuredHeight),
    };
  });
  // Task 5.2: ONE click inside the text area starts editing — no second press,
  // no dblclick. React Flow re-seeds the node mid-gesture, so a second press
  // could land on the pane and the browser's dblclick was never guaranteed to
  // reach us; a single click is the reliable gesture. It is still committed on
  // the click (not on pointerdown) and only when the press did not travel: a
  // press that moves stays a drag and must never open the editor as a side
  // effect. React Flow's own drag (d3-drag) additionally swallows the click
  // that follows a real drag — this guard makes the "click = edit, drag = move"
  // contract explicit instead of relying on that suppression.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const pressDraggedRef = useRef(false);
  // The node's own DOM root: a press that landed outside it came from a portal
  // (a toolbar picker) and must not be treated as part of the editing surface.
  const nodeRef = useRef<HTMLDivElement | null>(null);

  // Entering editing happens mid-gesture (click) or behind a closing
  // menu modal (Add flow): the autoFocus effect can be rejected or dropped
  // (StrictMode remounts), so the focus is retried until it sticks. React
  // Flow may also render a node whose block is gone for one frame (adoption
  // churn) — the editor state must tolerate `block == null`.
  const isEditing = !readOnly && block != null && focusedBlockId === blockId;
  useEffect(() => {
    if (!isEditing || blockId == null) return;
    focusBlockEditor(blockId);
  }, [isEditing, blockId]);

  // Диагностика драг-бага #015 — рендер/размонтирование во время перетаскивания
  console.log(`🔵 [TextNode RENDER] id=${blockId} selected=${selected} isEditing=${isEditing} blockExists=${block != null} width=${String(width)} height=${String(height)}`);

  /**
   * Σ (convert-to-math): the editor split the selection and parsed the LaTeX —
   * this handler performs the atomic store transaction (TEXT split + MATH
   * insert, one revision) and gives the new MATH block its initial position:
   * the source TEXT block's spot when free, otherwise the first free cascade
   * offset. The store action already selected + focused the MATH block, so
   * the MathNode mounts its LaTeX editor on its own.
   */
  const handleConvertToMath = useCallback(
    (payload: ConvertToMathPayload): ConversionResult | null => {
      if (blockId == null) return null;
      // Capture the source's CANONICAL position BEFORE the store mutation:
      // for a full conversion the source TEXT block is replaced and `block`
      // becomes undefined afterwards. The localStorage overlay must not be
      // consulted here — its entries may be stale and would otherwise seed
      // the converted MATH with coordinates that disagree with the document.
      const sourcePosition = block?.position ?? null;
      const mathId = useEditorStore
        .getState()
        .convertTextToMath(blockId, payload.before, payload.after, payload.latex, payload.mode, payload.mergeBefore, payload.mergeAfter);
      if (mathId == null) return null;
      if (lessonEditorContext == null) return null;
      const { lessonId } = lessonEditorContext;

      const isFullConversion =
        !blockChildrenHaveContent(payload.before) && !blockChildrenHaveContent(payload.after);
      const sourceRemoved = isFullConversion;

      // Position strategy:
      //  - Full conversion (source TEXT fully replaced): use source TEXT block
      //    canonical position.
      //  - Partial conversion (selection fragment): the real flow position is
      //    computed from the selection screen coordinates (selectionRect) in
      //    CanvasViewport.handleConversionComplete; this is a placeholder.
      const position: { x: number; y: number } =
        sourcePosition != null
          ? { x: sourcePosition.x, y: sourcePosition.y }
          : { x: DEFAULT_BLOCK_POSITION.x, y: DEFAULT_BLOCK_POSITION.y };

      // Commit the correct position to canonical block state so the adapter
      // renders the MATH block at the right coordinates (mirrors the Add flow
      // in CanvasViewport).
      useEditorStore.getState().setBlockPositions([{ id: mathId, x: position.x, y: position.y }]);

      if (isFullConversion) {
        saveBlockLayout(lessonId, mathId, position);
        removeBlockLayout(lessonId, blockId);
      } else {
        saveBlockLayout(lessonId, mathId, position);
      }

      const result: ConversionResult = {
        mathId,
        sourceId: blockId,
        position,
        sourceRemoved,
        selectionRect: payload.selectionRect,
      };

      // Track current conversion mathId for diagnostics
      (window as unknown as { __currentConversionMathId?: string }).__currentConversionMathId = mathId;

      data.onConversionComplete?.(result);
      return result;
    },
    [blockId, lessonEditorContext, data],
  );

  if (block == null || block.type !== 'TEXT') return null;

  const blockChildren: readonly BlockChildNode[] = Array.isArray(block.data.children) ? block.data.children : [];

  // Hairline outlines instead of borders: `outline` never changes the node's
  // measured size, so React Flow dimensions stay identical across states.
  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // A node with a stored user size (layout overlay → canvasAdapter) is an
  // exact box: the editor stretches to the whole node and the text wraps at
  // the new width. Without one the node keeps its content-driven size.
  const fixedWidth = typeof width === 'number';
  const fixedHeight = typeof height === 'number';
  // Resize is a SELECT-tool gesture: never while editing text, never while
  // the canvas pans (HAND / Space) and never in read-only.
  const resizable = !readOnly && !isEditing && tool === 'select' && !temporaryPan;

  const resizeBounds = {
    minWidth: TEXT_NODE_RESIZE_MIN_WIDTH,
    minHeight: TEXT_NODE_RESIZE_MIN_HEIGHT,
  } as const;

  return (
    <Box
      ref={nodeRef}
      data-block-id={block.id}
      data-canvas-block="text"
      data-editing={isEditing || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDownCapture={
        isEditing
          ? (event) => {
              pressOriginRef.current = null;
              // The toolbar (and its picker portals) owns its own gestures:
              // its mousedown must survive so the editor keeps the selection.
              if (pressBelongsToFloatingToolbar(event.target as HTMLElement)) return;
              if (pressIsOutsideNode(event.target as HTMLElement, nodeRef.current)) return;
              // See pressBelongsToEditingSurface: only the editing surface
              // swallows the gesture; the frame and the move grip hand it to
              // React Flow's own node drag.
              if (pressBelongsToEditingSurface(event.target as HTMLElement)) {
                event.stopPropagation();
              }
            }
          : (event) => {
              // Idle: remember where the press started so the click that ends
              // it can be told apart from a drag (see CLICK_DRAG_SLOP).
              pressOriginRef.current = pressBelongsToNodeControl(event.target as HTMLElement)
                ? null
                : { x: event.clientX, y: event.clientY };
              pressDraggedRef.current = false;
            }
      }
      onPointerMove={(event) => {
        // Movement beyond the slop turns the pending edit into a drag.
        const origin = pressOriginRef.current;
        if (origin == null) return;
        if (
          Math.abs(event.clientX - origin.x) > CLICK_DRAG_SLOP ||
          Math.abs(event.clientY - origin.y) > CLICK_DRAG_SLOP
        ) {
          pressDraggedRef.current = true;
        }
      }}
      onMouseDownCapture={
        isEditing
          ? (event) => {
              const target = event.target as HTMLElement;
              // The formatting toolbar is a separate interaction zone: its own
              // `onMouseDown` calls `preventDefault()` and snapshots the live
              // selection for the command that follows. Swallowing the press
              // here would steal focus to the button, blur (and unmount) the
              // editor, and lose the click — see pressBelongsToFloatingToolbar.
              if (pressBelongsToFloatingToolbar(target)) return;
              if (pressIsOutsideNode(target, nodeRef.current)) return;
              // `mousedown` is the event React Flow's node drag listens to
              // (d3-drag on the node wrapper) — the editing surface must not
              // reach it, or a text press would drag the node.
              if (pressBelongsToEditingSurface(target)) {
                event.stopPropagation();
              }
              // The second press of the double-click that opened the editor
              // lands on the card around the surface. The browser's default
              // mousedown action would blur the contenteditable and, through
              // its onBlur, commit the session — while the editor stays
              // mounted, no store exit happens on blur, so this guard simply
              // keeps the caret from jumping on the extra press. Prevent the
              // focus steal for presses that are not on an interactive
              // control — the surface keeps focus and the session survives.
              if (
                target.closest(
                  'input, textarea, button, a, label, [contenteditable="true"], .react-flow__resize-control',
                ) == null
              ) {
                event.preventDefault();
              }
            }
          : undefined
      }
      onClick={(event) => {
        // Task 4.4: clicking another block while one is being edited first
        // commits the editing session (focusBlock(null) — the same exit path
        // as Escape) before the normal selection logic takes over. Clicking
        // the block that is already being edited keeps it in editing mode.
        // Selection itself is React Flow's job (Task 5.2): click = select,
        // Shift+click = toggle — the node wrapper handles it on its own
        // click event, which must keep bubbling (no stopPropagation here).
        const store = useEditorStore.getState();
        if (store.focusedBlockId != null && store.focusedBlockId !== block.id) store.focusBlock(null);
        // ONE click inside the text area opens the editor with the caret.
        // Skipped when: the block is already being edited (idempotent anyway),
        // the canvas is not in select mode / is temporarily panning, the click
        // is part of a drag (pressDraggedRef) or a Shift-selection gesture, or
        // it landed on the block's own controls.
        if (isEditing || readOnly || temporaryPan || tool !== 'select') return;
        if (event.shiftKey || pressDraggedRef.current) return;
        if (pressBelongsToNodeControl(event.target as HTMLElement)) return;
        pressOriginRef.current = null;
        pressDraggedRef.current = false;
        store.focusBlock(block.id);
      }}
      sx={{
        position: 'relative',
        // During a MATH drag, disable pointer events on TEXT so the MATH node
        // (rendered on top) can receive drag events. The gap is visual-only.
        pointerEvents: isMathDragging ? 'none' : undefined,
        // After a user resize the node is an exact box: the editor fills it.
        // Without one the node fills the React Flow measured width (same as
        // Task Editor — no `width` / no `max-content`).
        width: fixedWidth ? '100%' : undefined,
        minWidth: fixedWidth ? undefined : TEXT_NODE_MIN_WIDTH,
        maxWidth: fixedWidth ? 'none' : TEXT_NODE_MAX_WIDTH,
        height: fixedHeight ? '100%' : undefined,
        // Floor for a content-driven TEXT node (no stored size): even a single
        // short line keeps a full block-sized click target.
        minHeight: fixedHeight ? undefined : TEXT_NODE_MIN_HEIGHT,
        px: 0.5,
        py: 0.25,
        borderRadius: 0.5,
        outline: '1px solid',
        // While editing, the frame belongs ONLY to the editor surface:
        // EditableRichBlock's editorShell draws the single focus border
        // around toolbar + text. The node ring is suppressed so no second
        // green frame ever appears around the editor; the idle selection
        // ring stays unchanged.
        outlineColor: isEditing ? 'transparent' : selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor: 'text',
        transition: 'outline-color 120ms ease, background-color 120ms ease',
        // Idle: no chrome at all. Hover: a very thin, unobtrusive outline —
        // never a card (hover is overridden while selected or editing).
        '&:hover': { outlineColor: isEditing || selected ? undefined : idleHoverOutline },
        '&:hover .block-delete-button': { opacity: 1 },
      }}
    >
      {resizable && (
        <>
          {(selected || hovered) && (
            <NodeResizeControl
              position="bottom-right"
              variant={ResizeControlVariant.Handle}
              className={RESIZE_CLASS.handle}
              {...resizeBounds}
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                backgroundColor: theme.palette.background.paper,
                border: '1px solid',
                borderColor: theme.palette.primary.main,
                boxShadow: theme.shadows[1],
              }}
            />
          )}
          {selected && (
            <>
              <NodeResizeControl
                position="right"
                variant={ResizeControlVariant.Line}
                className={RESIZE_CLASS.line}
                {...resizeBounds}
                style={{ borderColor: alpha(theme.palette.primary.main, 0.5) }}
              />
              <NodeResizeControl
                position="bottom"
                variant={ResizeControlVariant.Line}
                className={RESIZE_CLASS.line}
                {...resizeBounds}
                style={{ borderColor: alpha(theme.palette.primary.main, 0.5) }}
              />
            </>
          )}
        </>
      )}
      {!readOnly && isEditing && (
        <Tooltip title="Переместить блок">
          <Box
            className={MOVE_HANDLE_CLASS}
            data-testid="text-node-move-handle"
            role="button"
            tabIndex={-1}
            aria-label="Переместить блок"
            sx={{
              position: 'absolute',
              top: -12,
              left: -12,
              zIndex: 2,
              width: 18,
              height: 18,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              color: 'text.secondary',
              cursor: 'grab',
              '&:active': { cursor: 'grabbing' },
            }}
          >
            <DragIndicatorIcon fontSize="small" />
          </Box>
        </Tooltip>
      )}
      {!readOnly && !isEditing && (
        <Tooltip title="Удалить">
          <IconButton
            className="block-delete-button"
            size="small"
            aria-label="Удалить"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useEditorStore.getState().deleteBlock(block.id);
            }}
            sx={{
              position: 'absolute',
              top: -12,
              right: -12,
              zIndex: 2,
              p: 0.4,
              // small floating action button in the block corner, revealed
              // only on node hover / button focus (task spec: hover action)
              borderRadius: '50%',
              opacity: 0,
              transition: 'opacity 120ms',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              '&:focus-visible': { opacity: 1 },
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      <Box
        data-text-content=""
        sx={{
          // A resized node is a real box: content fills the exact size and
          // anything taller than the box is clipped (the toolbar and the text
          // surface stay inside — a fixed height means a fixed height).
          ...(fixedWidth || fixedHeight
            ? { width: '100%', maxWidth: 'none', height: fixedHeight ? '100%' : undefined, overflow: fixedHeight ? 'hidden' : undefined }
            : undefined),
          py: 0.5,
          // One canonical default for the block text, set on the single
          // wrapper that holds BOTH renderers (idle preview and editing
          // shell), so idle and editing keep identical metrics. Runs without
          // an explicit `fontSize` mark inherit it; `line-height` stays the
          // inherited proportional value. MUI controls (toolbar buttons, icons,
          // tooltip/typography) carry their own font size and are unaffected.
          fontSize: `${TEXT_BLOCK_DEFAULT_FONT_SIZE}px`,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          userSelect: 'text',
          '& p': { m: 0 },
          '& p + p': { mt: 0.5 },
          '& a': { color: 'primary.main' },
          '& code': {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '0.92em',
            bgcolor: 'action.hover',
            borderRadius: 0.5,
            px: 0.4,
            py: 0.1,
          },
        }}
      >
        {isEditing ? (
          <ChildrenBlockEditor
            block={block}
            placeholder="Введите текст…"
            readOnly={readOnly}
            autoFocus
            onConvertToMath={handleConvertToMath}
            insertionReservations={persistentGaps
              .filter((gap) => gap.height > 0)
              .map((gap) => ({ paragraphIndex: gap.index, height: gap.height }))}
          />
        ) : childrenAreEmpty(blockChildren) ? (
          <Box sx={{ color: 'text.disabled' }}>Введите текст…</Box>
        ) : (
          <ParagraphNodesView
            blockId={block.id}
            children={blockChildren}
            gapIndex={isInsertionTarget ? insertionPreview.paragraphIndex : null}
            gapHeight={isInsertionTarget ? insertionPreview.gapHeight : 0}
            persistentGaps={persistentGaps.filter((gap) => gap.height > 0)}
          />
        )}
      </Box>
    </Box>
  );
}

export const TextNode = memo(TextNodeInner);
