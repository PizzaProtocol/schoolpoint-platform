import { memo, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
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

function HeadingNodeInner({ data, width, height }: NodeProps<Node<CanvasNodeData>>): ReactNode {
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

  const isEditing = !readOnly && block != null && focusedBlockId === blockId;
  useEffect(() => {
    if (!isEditing || blockId == null) return;
    focusBlockEditor(blockId);
  }, [isEditing, blockId]);

  if (block == null || block.type !== 'HEADING') return null;

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // A node with a stored user size (layout overlay → canvasAdapter) is an
  // exact box; without one the node keeps its content-driven size.
  const fixedWidth = typeof width === 'number';
  const fixedHeight = typeof height === 'number';
  // Resize is a SELECT-tool gesture: never while editing, never while the
  // canvas pans (HAND / Space) and never in read-only.
  const resizable = !readOnly && !isEditing && tool === 'select' && !temporaryPan;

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
              // surface, level buttons) — none may start a node drag.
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
              // lands on the card around the surface. The browser's default
              // mousedown action would blur the contenteditable and, through
              // its onBlur, commit the session — while the editor stays
              // mounted, no store exit happens on blur, so this guard simply
              // keeps the caret from jumping on the extra press. Prevent the
              // focus steal for presses that are not on an interactive
              // control — the surface keeps focus and the session survives.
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
        // a resize gesture only — it must never enter editing.
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('.react-flow__resize-control') != null) return;
        if (!readOnly && !temporaryPan) useEditorStore.getState().focusBlock(block.id);
      }}
      sx={{
        position: 'relative',
        // Content-driven sizing: compact for short text, natural wrap at the
        // cap for long text; nothing can overflow the node. After a user
        // resize the node is an exact box: the editor fills it.
        width: fixedWidth ? '100%' : 'max-content',
        minWidth: fixedWidth ? undefined : HEADING_NODE_MIN_WIDTH,
        maxWidth: fixedWidth ? 'none' : HEADING_NODE_MAX_WIDTH,
        height: fixedHeight ? '100%' : undefined,
        px: 0.5,
        py: 0.25,
        borderRadius: 0.5,
        outline: '1px solid',
        // While editing the frame belongs to the editor surface only; the
        // node ring is suppressed so no second green frame appears.
        outlineColor: isEditing ? 'transparent' : selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor: isEditing ? 'text' : 'text',
        transition: 'outline-color 120ms ease, background-color 120ms ease',
        // Idle: no chrome at all. Hover: a very thin, unobtrusive outline.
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
            ? {
                width: '100%',
                maxWidth: 'none',
                height: fixedHeight ? '100%' : undefined,
                overflow: fixedHeight ? 'hidden' : undefined,
              }
            : undefined),
          py: 0.5,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          userSelect: 'text',
        }}
      >
        {isEditing ? (
          <HeadingBlockEditor block={block} readOnly={readOnly} autoFocus />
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
