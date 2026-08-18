import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon, Functions as MathIcon } from '@mui/icons-material';
import { NodeResizeControl, ResizeControlVariant, useReactFlow, useStore } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { MathBlock } from '../model/types';
import { EquationPreview, MathBlockEditor } from '../blocks/math/MathBlock';
import { focusBlockEditor } from './focusBlockEditor';
import { useDoublePressToEdit } from './useDoublePressToEdit';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { useMathInsertionPreview } from '../model/mathInsertion';

/**
 * Canvas MATH node — the mathematical expression block.
 *
 * MATH is its own semantic block type with its own pipeline: LaTeX storage
 * (no HTML, no InlineTextNode, no textAstHtml), KaTeX rendering and a
 * dedicated LaTeX editor — it never reuses EditableRichBlock or the rich-text
 * formatting toolbar that TEXT uses.
 *
 * Editing model (mirrors TextNode):
 *  - `focusedBlockId === block.id` is the canvas editing state; double click
 *    (or Enter on the selected node) enters editing, and every way out of the
 *    LaTeX editor (blur, Готово/Отмена, Escape, Cmd+Enter) releases the
 *    session — the node becomes draggable again immediately. Every keystroke
 *    is already committed to the store through `updateBlock` (live-commit),
 *    so nothing is lost on blur/Escape;
 *  - the editor is the registered MATH editor (LaTeX TextField + KaTeX
 *    preview) rendered with `autoFocus`; while editing, pointer events on the
 *    editor surface are stopped at the capture phase so React Flow can never
 *    turn a typing/focus gesture into a node drag;
 *  - while editing, the node is non-draggable (same convention as TEXT).
 *
 * Visuals: a structured math "card" — deliberately NOT a plain text block:
 * entry-level label "∑ Математика", thin divider border, modest radius,
 * subtle background, roomy padding and a centered, larger-than-body formula.
 * Selection/hover/editing are drawn with a hairline `outline` (never a
 * border), so the measured size never shifts between states; the card border
 * turns primary-colored while editing to mark the active editor.
 *
 * Resize: same XYFlow machinery as TEXT (NodeResizeControl); a stored
 * user-size (layout overlay) turns the node into an exact box with clipped
 * overflow (blockLayout → canvasAdapter identical to the TEXT node path).
 */

export const MATH_NODE_MIN_WIDTH = 160;
export const MATH_NODE_MAX_WIDTH = 480;
/** Resize bounds: lower limits only — the canvas is unlimited. */
export const MATH_NODE_RESIZE_MIN_WIDTH = 240;
export const MATH_NODE_RESIZE_MIN_HEIGHT = 80;

const RESIZE_CLASS = {
  handle: 'math-node-resize-handle',
  line: 'math-node-resize-line',
} as const;

function MathNodeInner({ data, width, height }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'math' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as MathBlock | undefined;
  const readOnly = useEditorReadOnly();
  const focusedBlockId = useEditorFocusedBlockId();
  // Selection is editor state, not canvas node state (see canvasAdapter).
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const [hovered, setHovered] = useState(false);
  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // Same manual double-click detection as the TEXT node: a fast second press
  // on the node must enter editing even when React Flow re-seeds the node
  // mid-gesture and the native dblclick never fires. A press that resolves
  // as a drag (movement) is left to React Flow.
  const handleNodePointerDown = useDoublePressToEdit(blockId);

  const isEditing = !readOnly && block != null && focusedBlockId === blockId;
  useEffect(() => {
    if (!isEditing || blockId == null) return;
    focusBlockEditor(blockId);
  }, [isEditing, blockId]);

  /* ── [NEW MATH LIFECYCLE] Track T0-T3 for current conversion math only ── */
  const reactFlow = useReactFlow();
  const auditLoggedRef = useRef(false);
  useEffect(() => {
    if (blockId == null) return;

    const currentConversionMathId = (window as unknown as { __currentConversionMathId?: string }).__currentConversionMathId;
    const isCurrentConversionMath = blockId === currentConversionMathId;

    if (!isCurrentConversionMath) {
      console.log('[NEW MATH MOUNT] SKIPPED (not current conversion)', { blockId, currentConversionMathId });
      return;
    }

    if (auditLoggedRef.current) return;

    const auditData = window.__postReflowAuditData;

    console.log('[NEW MATH MOUNT]', {
      blockId,
      isCurrentConversionMath,
      currentConversionMathId,
      timestamp: performance.now(),
    });

    const logLifecycle = (stage: 'T0' | 'T1' | 'T2' | 'T3') => {
      const inStore = useEditorStore.getState().document.blocks.some(b => b.id === blockId && b.type === 'MATH');
      const rfNodes = reactFlow.getNodes();
      const inCanvasNodes = rfNodes.some(n => n.id === blockId);
      const internalNode = reactFlow.getInternalNode(blockId);
      const inReactFlow = internalNode != null;
      const domEl = document.querySelector(`[data-block-id="${blockId}"]`);
      const domExists = domEl != null;
      const position = internalNode?.position ?? rfNodes.find(n => n.id === blockId)?.position ?? null;

      console.log(`[NEW MATH LIFECYCLE] ${stage}`, {
        stage,
        mathId: blockId,
        inStore,
        inCanvasNodes,
        inReactFlow,
        domExists,
        position: position ? { x: position.x, y: position.y } : null,
        timestamp: performance.now(),
      });
    };

    logLifecycle('T0');

    requestAnimationFrame(() => {
      logLifecycle('T1');
      requestAnimationFrame(() => {
        logLifecycle('T2');
        requestAnimationFrame(() => {
          logLifecycle('T3');

          const selectionRect = auditData?.selectionRect;
          const domEl = document.querySelector(`[data-block-id="${blockId}"]`);
          const newMathRect = domEl ? domEl.getBoundingClientRect() : null;
          const delta = selectionRect && newMathRect ? {
            x: newMathRect.left - selectionRect.left,
            y: newMathRect.top - selectionRect.top,
          } : null;

          console.log('[NEW MATH POSITION COMPARISON]', {
            selectionRect: selectionRect ? { left: selectionRect.left, top: selectionRect.top, width: selectionRect.width, height: selectionRect.height } : null,
            newMathRect: newMathRect ? { left: newMathRect.left, top: newMathRect.top, width: newMathRect.width, height: newMathRect.height } : null,
            delta,
          });

          const textRectBefore = auditData?.textWrapperRectBefore;
          const textWrapper = auditData?.sourceBlockId ? document.querySelector(`[data-block-id="${auditData.sourceBlockId}"]`) : null;
          const textRectAfter = textWrapper ? textWrapper.getBoundingClientRect() : null;
          const textDelta = textRectBefore && textRectAfter ? {
            x: textRectAfter.left - textRectBefore.left,
            y: textRectAfter.top - textRectBefore.top,
            width: textRectAfter.width - textRectBefore.width,
            height: textRectAfter.height - textRectBefore.height,
          } : null;

          console.log('[TEXT WRAPPER COMPARISON]', {
            textRectBefore: textRectBefore ? { left: textRectBefore.left, top: textRectBefore.top, width: textRectBefore.width, height: textRectBefore.height } : null,
            textRectAfter: textRectAfter ? { left: textRectAfter.left, top: textRectAfter.top, width: textRectAfter.width, height: textRectAfter.height } : null,
            textDelta,
          });
        });
      });
    });

    auditLoggedRef.current = true;
  }, [blockId, reactFlow]);
  /* ─ end audit ─ */

  // ── Insertion preview: CSS transform to visually position MATH at gap ──
  const insertionPreview = useMathInsertionPreview();
  const isInsertionDragTarget = blockId != null && insertionPreview?.mathBlockId === blockId;
  const mathNodeRef = useRef<HTMLDivElement>(null);

  // Persistent insertion relation (layout projection): which TEXT block this
  // MATH lives in and before which paragraph. While that TEXT is being EDITED
  // its paragraphs carry the reserved space as CSS margins (no idle spacer
  // element exists in edit mode) — MATH visually pins to that reservation
  // band so it stays between its paragraphs as the content above grows or
  // shrinks. The stored layout position is never touched.
  const insertion = data.kind === 'math' ? (data.insertion ?? null) : null;
  const owningTextChildren = useEditorStore((s) => {
    if (insertion == null) return undefined;
    const owning = s.document.blocks.find((b) => b.id === insertion.textBlockId);
    return owning != null ? (owning.data as { children?: unknown }).children : undefined;
  });
  const isOwningTextEditing = insertion != null && focusedBlockId === insertion.textBlockId;
  // Re-pin when the owning TEXT node re-measures: entering editing mounts the
  // toolbar, whose intrinsic width forces the node to grow (e.g. 110 → 417),
  // shifting the reservation band down. The effect re-runs on this key so the
  // pin follows the settled geometry instead of the first-frame one.
  const owningTextMeasured = useStore((s) => {
    if (insertion == null) return null;
    const owner = s.nodeLookup.get(insertion.textBlockId);
    return owner?.measured ? `${owner.measured.width}|${owner.measured.height}` : null;
  });
  // The pin delta is a screen-space value divided by the zoom; when the
  // viewport pans or zooms the stored pin becomes stale (the reserved band
  // moves on screen while the transform stays). Re-pin whenever the viewport
  // transform changes so the MATH card tracks its band under zoom/pan.
  const viewportTransform = useStore((s) => s.transform);

  /**
   * Pin MATH to its reservation band inside the editing TEXT: the band is the
   * margin box of the reserved `<p>` (marked data-insertion-reserve by
   * EditableRichBlock), top-aligned +4px like the idle spacer (my-0.5 top
   * margin). Returns true when pinned, false when the reservation is not
   * applied yet (caller schedules a post-paint re-check).
   */
  const applyEditPin = useCallback((): boolean => {
    const el = mathNodeRef.current;
    if (!el || insertion == null) return false;

    const textEl = document.querySelector(`[data-block-id="${insertion.textBlockId}"]`);
    const editableRoot = textEl?.querySelector<HTMLElement>('[data-editor-shell] [contenteditable]');
    if (editableRoot == null || textEl == null) return false;

    const reservedEls = Array.from(editableRoot.querySelectorAll<HTMLElement>('p[data-insertion-reserve]'));
    if (reservedEls.length === 0) return false;

    // The CSS reservation margins live in the viewport's (scaled) coordinate
    // space: their SCREEN size is margin * zoom. The band is a screen-space
    // rect here (getBoundingClientRect), so the margin must be scaled back to
    // screen pixels — otherwise the band is too short under zoom and the
    // pinned card (which scales with the viewport) overflows into the
    // paragraph below the reservation.
    const zoom = reactFlow.getZoom() || 1;
    const bands = reservedEls.map((p) => {
      const rect = p.getBoundingClientRect();
      const isTop = p.getAttribute('data-insertion-reserve') === 'top';
      const computed = getComputedStyle(p);
      const margin = (parseFloat(isTop ? computed.marginTop : computed.marginBottom) || 0) * zoom;
      return isTop
        ? { top: rect.top - margin, bottom: rect.top }
        : { top: rect.bottom, bottom: rect.bottom + margin };
    });

    const mathRect = el.getBoundingClientRect();
    let target = bands.find((b) => mathRect.top >= b.top - 1 && mathRect.top <= b.bottom + 1);
    if (target == null) {
      bands.sort((a, b) => Math.abs(a.top - mathRect.top) - Math.abs(b.top - mathRect.top));
      target = bands[0];
    }
    if (target == null) return false;

    // The transform is applied inside the (scaled) viewport: a screen-space
    // delta must be divided by the zoom to produce the intended screen move.
    const targetTop = target.top + 4;
    const dy = Math.round((targetTop - mathRect.top) / zoom);
    el.style.transform = `translate(0px, ${dy}px)`;

    return true;
  }, [insertion, blockId, reactFlow]);

  // Use useLayoutEffect to apply the transform AFTER DOM commit but BEFORE
  // paint. This eliminates the one-frame lag and the margin mismatch (the
  // gapRect is computed from paragraph positions before the gap renders, but
  // the gap element has CSS margins that shift its actual DOM rect).
  // The transform is applied directly to the DOM element via ref, avoiding
  // state updates and extra re-renders.
  useLayoutEffect(() => {
    const el = mathNodeRef.current;
    if (!el) return;
    const clear = () => el.style.removeProperty('transform');

    if (isInsertionDragTarget && insertionPreview != null) {
      // Read the ACTUAL gap DOM element's rect (not the pre-computed gapRect).
      // This accounts for CSS margins, padding, and any other layout shifts.
      const gapDomEl = document.querySelector('[data-insertion-gap]');
      const gapActualRect = gapDomEl?.getBoundingClientRect();

      if (!gapActualRect) {
        clear();
        return;
      }

      // MATH's current screen position (where React Flow's drag put it)
      const mathDomRect = el.getBoundingClientRect();
      // Offset to move MATH from its current position to the gap's actual position
      const zoom = reactFlow.getZoom() || 1;
      const dx = Math.round((gapActualRect.left - mathDomRect.left) / zoom);
      const dy = Math.round((gapActualRect.top - mathDomRect.top) / zoom);
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      return clear;
    }

    if (insertion == null || !isOwningTextEditing) {
      clear();
      return;
    }

    // Edit-mode pin: the reservation margins may land one commit later than
    // this node's effect (sibling effect order) — re-check after paint.
    const pinned = applyEditPin();
    if (!pinned) {
      clear();
      const raf = requestAnimationFrame(applyEditPin);
      return () => cancelAnimationFrame(raf);
    }
    return clear;
  }, [applyEditPin, insertion, isInsertionDragTarget, insertionPreview, isOwningTextEditing, owningTextChildren, owningTextMeasured, viewportTransform]);

  if (block == null || block.type !== 'MATH') return null;

  // Hairline outlines instead of borders: `outline` never changes the node's
  // measured size, so React Flow dimensions stay identical across states.
  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // A node with a stored user size (layout overlay → canvasAdapter) is an
  // exact box; without one the node keeps its content-driven size.
  const fixedWidth = typeof width === 'number';
  const fixedHeight = typeof height === 'number';
  // Resize is a SELECT-tool gesture: never while editing, never while the
  // canvas pans (HAND / Space) and never in read-only.
  const resizable = !readOnly && !isEditing && tool === 'select' && !temporaryPan;

  const resizeBounds = {
    minWidth: MATH_NODE_RESIZE_MIN_WIDTH,
    minHeight: MATH_NODE_RESIZE_MIN_HEIGHT,
  } as const;

  const empty = block.data.latex.trim().length === 0;

  return (
    <Box
      ref={mathNodeRef}
      data-block-id={block.id}
      data-canvas-block="math"
      data-editing={isEditing || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDownCapture={
        isEditing
          ? (event) => {
              // While editing every press belongs to the editor (LaTeX input,
              // buttons) or the card itself — none may start a node drag.
              if ((event.target as HTMLElement).closest('.react-flow__resize-control') == null) {
                event.stopPropagation();
              }
            }
          : (event) => {
              // Manual double-click detection (see useDoublePressToEdit).
              handleNodePointerDown(event);
            }
      }
      onMouseDownCapture={
        isEditing
          ? (event) => {
              // The second press of the double-click that opened the editor
              // lands on the card around the input (the preview/button row are
              // not the focusable input). The browser's default mousedown
              // action would blur the LaTeX input and, through MathBlockEditor's
              // onBlur → focusBlock(null), silently end the just-opened editing
              // session. Prevent the focus steal for presses that are not on
              // an interactive control — the input keeps focus and the session
              // survives; presses outside the node still blur and close.
              const target = event.target as HTMLElement;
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
      onClick={() => {
        // Clicking another block while one is being edited first commits the
        // editing session before the normal selection logic takes over.
        const store = useEditorStore.getState();
        if (store.focusedBlockId != null && store.focusedBlockId !== block.id) store.focusBlock(null);
      }}
      onDoubleClick={(event) => {
        // The canvas must never see the node's double click (no zoom, no
        // deselect), and a double click that lands on the resize controls is
        // a resize gesture only — it must never enter editing (same exclusion
        // as the pointer-down detector above).
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('.react-flow__resize-control') != null) return;
        if (!readOnly && !temporaryPan) useEditorStore.getState().focusBlock(block.id);
      }}
      sx={{
        position: 'relative',
        // While the OWNING TEXT is being edited, the card is a passive
        // placeholder: the node wrapper (lifted above the selected TEXT by
        // INSERTED_MATH_Z_INDEX) would otherwise intercept presses aimed at
        // the text above the band — the caret could not be placed there and
        // the press would blur the editable (toolbar collapse, 44px jump).
        // Pointer events pass through to the TEXT; the card's own editing is
        // entered after the TEXT session ends.
        pointerEvents: isOwningTextEditing ? 'none' : undefined,
        width: fixedWidth ? '100%' : 'max-content',
        minWidth: fixedWidth ? undefined : MATH_NODE_MIN_WIDTH,
        maxWidth: fixedWidth ? 'none' : MATH_NODE_MAX_WIDTH,
        height: fixedHeight ? '100%' : undefined,
        p: 1.5,
        borderRadius: '12px',
        outline: '1px solid',
        // While editing the frame belongs to the editor state only: the card
        // border turns primary-colored and the selection ring is suppressed.
        outlineColor: isEditing ? 'transparent' : selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor: isEditing
          ? 'text'
          : readOnly || temporaryPan || tool === 'hand'
            ? 'default'
            : hovered
              ? 'text'
              : 'grab',
        transition: 'outline-color 120ms ease, border-color 120ms ease',
        // The math card is a structured element by design: subtle background,
        // thin border, no shadow. Idle it stays quiet; hover/selection speak
        // through the outline.
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: isEditing ? 'primary.main' : 'divider',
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
        sx={{
          // A resized node is a real box: content fills the exact size and
          // anything taller than the box is clipped.
          ...(fixedWidth || fixedHeight
            ? { width: '100%', maxWidth: 'none', height: fixedHeight ? '100%' : undefined, overflow: fixedHeight ? 'hidden' : undefined }
            : undefined),
          display: 'flex',
          flexDirection: 'column',
          gap: 0.75,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}>
          <MathIcon fontSize="inherit" sx={{ fontSize: 16 }} />
          <Typography variant="caption" sx={{ lineHeight: 1.2 }}>
            Математика
          </Typography>
        </Box>
        {isEditing ? (
          <MathBlockEditor block={block} readOnly={readOnly} autoFocus />
        ) : (
          <Box sx={{ textAlign: 'center', minHeight: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.35rem' }}>
            {empty ? (
              <Typography variant="body2" color="text.disabled" fontStyle="italic">
                Введите математическое выражение
              </Typography>
            ) : (
              <EquationPreview latex={block.data.latex} />
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}

export const MathNode = memo(MathNodeInner);