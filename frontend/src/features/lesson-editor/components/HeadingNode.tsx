import { memo, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon, ArrowUpward as MoveTopIcon } from '@mui/icons-material';
import { NodeResizeControl, ResizeControlVariant } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import { useBlockMeasurement, useCanvasBlockPresence } from './BlockMeasurementContext';
import { useCanvasVisiblePane } from './CanvasVisiblePaneContext';
import { commitMoveToTop } from '../blocks/pdf/pdfMoveToTop';
import { LessonEditorContext } from './LessonEditorContext';
import { RetellBlockToggle } from './RetellBlockToggle';
import {
  useIsHiddenForRetell,
  useRetellCanControl,
  useRetellModeActive,
  useRetellModeStore,
} from '../model/retellModeStore';
import type { HeadingBlock } from '../model/types';
import { HeadingBlockEditor, HeadingBlockRenderer } from '../blocks/heading/HeadingBlock';
import { focusBlockEditor } from './focusBlockEditor';
import { useDoublePressToEdit } from './useDoublePressToEdit';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Canvas HEADING node — the interactive canvas representation of the existing
 * HEADING document block.
 *
 * The document model is untouched: `{level: 1..6, children: InlineNode[]}`.
 * This node is a NEW WAY OF INTERACTING with that model — same interaction
 * contract as TextNode/MathNode:
 *  - single click → select; double click (or Enter on the selected node) →
 *    editing; `focusedBlockId === block.id` IS the editing state (no local
 *    isEditing flag);
 *  - the editing surface is the registered HeadingBlockEditor (plain single
 *    line, H1/H2/H3 selector, placeholder «Введите заголовок», live commit
 *    through updateBlock → revision → autosave — nothing to lose on exit);
 *  - every keystroke is already committed to the store, so Escape / pane
 *    click / another block's click (all `focusBlock(null)` on the canvas
 *    surface) can never lose text;
 *  - while editing, pointer events inside the node are stopped at the capture
 *    phase so React Flow never turns a typing/focus gesture into a node drag;
 *  - H4/H5/H6 documents render as-is (HeadingBlockRenderer is 1..6
 *    backward-compatible); the editor shows a read-only level indicator and
 *    never auto-downgrades a stored level.
 *
 * Visuals: a heading is plain text, NOT a card — no background, no border,
 * no pill. Selection/hover/editing are drawn with a hairline `outline`
 * (never a border), so the measured size never shifts between states. The
 * node sizes itself to its content (min/max width guards, long text wraps);
 * a user resize (NodeResizeControl, same machinery as TEXT/MATH) turns it
 * into an exact box.
 *
 * Delete: the same floating action button as every other canvas node
 * (hover/focus reveal) — the shared canvas delete contract.
 */

export const HEADING_NODE_MIN_WIDTH = 160;
export const HEADING_NODE_MAX_WIDTH = 480;
/** Resize bounds: lower limits only — the canvas is unlimited. */
export const HEADING_NODE_RESIZE_MIN_WIDTH = 160;
export const HEADING_NODE_RESIZE_MIN_HEIGHT = 40;

const RESIZE_CLASS = {
  handle: 'heading-node-resize-handle',
  line: 'heading-node-resize-line',
} as const;

function HeadingNodeInner({ data, width }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'heading' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as HeadingBlock | undefined;
  const readOnly = useEditorReadOnly();
  const focusedBlockId = useEditorFocusedBlockId();
  // Selection is editor state, not canvas node state (see canvasAdapter).
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const [hovered, setHovered] = useState(false);
  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // Same manual double-click detection as TEXT/MATH: a fast second press on
  // the node must enter editing even when React Flow re-seeds the node
  // mid-gesture and the native dblclick never fires. A press that resolves
  // as a drag (movement) is left to React Flow.
  const handleNodePointerDown = useDoublePressToEdit(blockId);

  // «Переместить наверх» — the exact same shared geometry command as TEXT:
  // moves only this block to the first free slot of the currently visible pane.
  const lessonEditorContext = useContext(LessonEditorContext);
  const measureBlock = useBlockMeasurement();
  const isCanvasBlock = useCanvasBlockPresence();
  const visiblePane = useCanvasVisiblePane();
  const lessonId = lessonEditorContext?.lessonId ?? null;
  const handleMoveToTop = useCallback((): void => {
    if (blockId == null || lessonId == null) return;
    if (useEditorStore.getState().readOnly) return;
    commitMoveToTop(blockId, lessonId, measureBlock, {
      visible: visiblePane?.(),
      isCanvasBlock,
    });
  }, [blockId, lessonId, measureBlock, visiblePane, isCanvasBlock]);

  const isEditing = !readOnly && block != null && focusedBlockId === blockId;
  useEffect(() => {
    if (!isEditing || blockId == null) return;
    focusBlockEditor(blockId);
  }, [isEditing, blockId]);

  const hiddenForRetell = useIsHiddenForRetell(blockId);
  const canControlRetell = useRetellCanControl();
  const retellActive = useRetellModeActive();

  if (block == null || block.type !== 'HEADING') return null;

  // Retell/presentation mode: a hidden heading is blurred (headings have no
  // configured hideMode, so blur is the safe default) ONLY in a read-only
  // lesson view. Editing (`readOnly === false`) always shows the heading text.
  if (hiddenForRetell && readOnly) {
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="heading"
        data-retell-hidden="true"
        data-retell-hidden-mode="blur"
        sx={{
          position: 'relative',
          width: typeof width === 'number' ? '100%' : 'max-content',
          minWidth: HEADING_NODE_MIN_WIDTH,
          maxWidth: typeof width === 'number' ? 'none' : HEADING_NODE_MAX_WIDTH,
        }}
      >
        <Box sx={{ filter: 'blur(6px)', pointerEvents: 'none', userSelect: 'none' }}>
          <HeadingBlockRenderer block={block} />
        </Box>
        {canControlRetell && (
          <Box sx={{ position: 'absolute', top: 4, right: 4, zIndex: 4 }}>
            <RetellBlockToggle
              hidden
              testId={`retell-node-toggle-${block.id}`}
              onToggle={() => {
                useRetellModeStore.getState().showBlock(block.id);
              }}
            />
          </Box>
        )}
      </Box>
    );
  }

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // A node with a stored user size (layout overlay → canvasAdapter) is an
  // exact box; without one the node keeps its content-driven size.
  const fixedWidth = typeof width === 'number';
  // NodeProps `height` is the measured height — never use it as minHeight:
  // editing chrome (level/color toolbar) is transient and must not freeze a
  // tall empty box after editing ends. Only the author-stored layout height
  // (`data.storedHeight`) may floor the content-driven box.
  const storedHeight = data.kind === 'heading' ? data.storedHeight : undefined;
  const hasStoredHeight =
    typeof storedHeight === 'number' && Number.isFinite(storedHeight) && storedHeight > 0;
  // Resize is a SELECT-tool gesture: never while editing, never while the
  // canvas pans (HAND / Space) and never in read-only.
  const resizable = !readOnly && !isEditing && tool === 'select' && !temporaryPan;

  // Retell mode: show hide button on visible blocks when teacher can control
  const showRetellToggle = retellActive && canControlRetell && !hiddenForRetell;

  const resizeBounds = {
    minWidth: HEADING_NODE_RESIZE_MIN_WIDTH,
    minHeight: HEADING_NODE_RESIZE_MIN_HEIGHT,
  } as const;

  const empty = block.data.children.every((child) => {
    if (child.type === 'text') return child.text.length === 0;
    if (child.type === 'link') return child.children.length === 0;
    if (child.type === 'inline-answer') return false; // Inline answers are never empty
    return true;
  });

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="heading"
      data-editing={isEditing || undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDownCapture={
        isEditing
          ? (event) => {
              // While editing every press belongs to the editor (text
              // surface, level buttons) — none may start a node drag, EXCEPT
              // Cmd/Ctrl on the text surface itself: that is the clone-drag
              // gesture, handed to React Flow's node drag so Cmd+drag on an
              // editing heading copies it.
              const target = event.target as HTMLElement;
              if (target.closest('.react-flow__resize-control') != null) return;
              if (
                (event.metaKey || event.ctrlKey) &&
                target.closest('button, a, input, textarea') == null
              ) {
                return;
              }
              event.stopPropagation();
            }
          : (event) => {
              // The node's own controls (move-to-top / delete / resize) are
              // gestures on the control, never a double-click-to-edit.
              if (
                (event.target as HTMLElement).closest(
                  'button, a, input, textarea, .react-flow__resize-control',
                ) != null
              ) {
                return;
              }
              // Manual double-click detection (see useDoublePressToEdit).
              handleNodePointerDown(event);
            }
      }
      onMouseDownCapture={
        isEditing
          ? (event) => {
              // The second press of the double-click that opened the editor
              // lands on the card around the surface. The browser's default
              // mousedown action would blur the contenteditable and, through
              // its onBlur, commit the session — while the editor stays
              // mounted, no store exit happens on blur, so this guard simply
              // keeps the caret from jumping on the extra press. Prevent the
              // focus steal for presses that are not on an interactive
              // control — the surface keeps focus and the session survives.
              const target = event.target as HTMLElement;
              if (target.closest('.react-flow__resize-control') != null) return;
              // Cmd/Ctrl press = clone-drag gesture: keep the press native so
              // React Flow's node drag (d3-drag) starts the gesture.
              if (event.metaKey || event.ctrlKey) return;
              if (
                target.closest(
                  'input, textarea, button, a, label, [contenteditable="true"]',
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
        // a resize gesture only — it must never enter editing.
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('.react-flow__resize-control') != null) return;
        if (!readOnly && !temporaryPan) useEditorStore.getState().focusBlock(block.id);
      }}
      sx={{
        position: 'relative',
        // Content-driven sizing: always auto height. React Flow's `height`
        // prop is the MEASURED node height — never a floor (using it froze the
        // transient editing chrome into a tall empty box after blur). Only an
        // explicit stored layout height (`data.storedHeight`) may floor it.
        width: fixedWidth ? '100%' : 'max-content',
        minWidth: fixedWidth ? undefined : HEADING_NODE_MIN_WIDTH,
        maxWidth: fixedWidth ? 'none' : HEADING_NODE_MAX_WIDTH,
        height: 'auto',
        minHeight: hasStoredHeight
          ? Math.max(storedHeight, HEADING_NODE_RESIZE_MIN_HEIGHT)
          : undefined,
        overflow: 'visible',
        px: 0.5,
        py: 0,
        borderRadius: 0.5,
        outline: '1px solid',
        // While editing the frame belongs to the editor surface only; the
        // node ring is suppressed so no second green frame appears.
        outlineColor: isEditing ? 'transparent' : selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor: isEditing ? 'text' : 'text',
        transition: 'outline-color 120ms ease, background-color 120ms ease',
        // Idle: no chrome at all. Hover: a very thin, unobtrusive outline.
        '&:hover': { outlineColor: isEditing ? undefined : selected ? undefined : idleHoverOutline },
        '&:hover .block-delete-button, &:hover .block-move-top-button': { opacity: 1 },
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
        <Tooltip title="Переместить наверх">
          <IconButton
            className="block-move-top-button"
            size="small"
            aria-label="Переместить наверх"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onMouseDown={(event) => {
              // Keep focus/selection in the heading editor: otherwise the
              // color-only toolbar unmounts on blur and the user loses the
              // picker right after moving the block.
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={(event) => {
              event.stopPropagation();
              handleMoveToTop();
            }}
            sx={{
              position: 'absolute',
              top: 0,
              right: -24,
              zIndex: 3,
              p: 0.4,
              borderRadius: '50%',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              color: 'text.secondary',
              '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
            }}
          >
            <MoveTopIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {!readOnly && !isEditing && (
        <>
          {/* Move to top button — same top-left hover action as TEXT. */}
          <Tooltip title="Переместить наверх">
            <IconButton
              className="block-move-top-button"
              size="small"
              aria-label="Переместить наверх"
              onPointerDownCapture={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                handleMoveToTop();
              }}
              sx={{
                position: 'absolute',
                top: -12,
                left: -12,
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
              <MoveTopIcon fontSize="small" />
            </IconButton>
          </Tooltip>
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
        </>
      )}

      {showRetellToggle && (
        <Box sx={{ position: 'absolute', top: 4, right: 4, zIndex: 4 }}>
          <RetellBlockToggle
            hidden={false}
            testId={`retell-node-toggle-${block.id}`}
            onToggle={() => {
              useRetellModeStore.getState().hideBlock(block.id);
            }}
          />
        </Box>
      )}

      <Box
        sx={{
          // Content-driven: the editing chrome (H1/H2/H3 selector + heading
          // toolbar) grows the block downward; never clip the input surface.
          width: fixedWidth ? '100%' : undefined,
          maxWidth: fixedWidth ? 'none' : undefined,
          height: 'auto',
          overflow: 'visible',
          py: 0.5,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          overflowWrap: 'break-word',
          userSelect: 'text',
        }}
      >
        {isEditing ? (
          <HeadingBlockEditor block={block} readOnly={readOnly} autoFocus={isEditing} blockId={block.id} />
        ) : empty ? (
          <Box sx={{ color: 'text.disabled' }}>Введите заголовок</Box>
        ) : (
          <HeadingBlockRenderer block={block} />
        )}
      </Box>
    </Box>
  );
}

export const HeadingNode = memo(HeadingNodeInner);
