import { memo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import type { Node, NodeProps } from '@xyflow/react';
import { useEditorReadOnly, useEditorSelectionIds, useEditorStore } from '../model/editorStore';
import { useCanvasTool } from '../model/canvasTool';
import type { CanvasNodeData } from '../model/canvasAdapter';
import type { DrawingBlock } from '../model/types';
import { DrawingView } from '../blocks/drawing/DrawingBlock';

/**
 * Canvas drawing node (Pencil tool).
 *
 * A drawing IS a document block (`DRAWING`), projected onto the canvas as a
 * `drawing` React Flow node. The node renders the stored strokes as an SVG
 * sized exactly to the stroke bounds; stroke points live in absolute flow
 * coordinates, so the node renders them shifted by the bounds origin (node
 * position === bounds origin — see the canvas adapter).
 *
 * Behavior:
 *  - selection ring + hover delete button mirror TEXT/MATH nodes;
 *  - React Flow drag moves the drawing (SELECT tool);
 *  - double click is a no-op (nothing to edit — strokes are read-only in V1);
 *  - while the PENCIL tool is active the PencilSurface overlay swallows all
 *    pointer events, so the node can never intercept a stroke gesture.
 */

function DrawingNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const block = data.kind === 'drawing' ? ((data.block as DrawingBlock | undefined) ?? null) : null;
  const readOnly = useEditorReadOnly();
  const tool = useCanvasTool();
  // Selection is editor state, not canvas node state (see canvasAdapter).
  const selectedBlockIds = useEditorSelectionIds();
  const selected = block != null && selectedBlockIds.includes(block.id);
  const [hovered, setHovered] = useState(false);
  // Pencil/Eraser mode = canvas-wide gesture surface; the selection ring
  // would visually interfere, so suppress it while either is active.
  const showOutline = selected && tool !== 'pencil' && tool !== 'eraser';

  if (block == null) return null;

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="drawing"
      data-drawing-id={block.id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDoubleClick={(event) => event.stopPropagation()}
      sx={{
        position: 'relative',
        overflow: 'visible',
        outline: '1px solid',
        outlineColor: showOutline ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        borderRadius: 1,
        cursor: readOnly || hovered ? 'default' : 'grab',
        transition: 'outline-color 120ms ease',
        '&:hover': { outlineColor: showOutline ? undefined : idleHoverOutline },
        '&:hover .drawing-delete-button': { opacity: 1 },
      }}
    >
      <DrawingView strokes={block.data.strokes} origin={data.origin} />
      {!readOnly && (
        <Tooltip title="Удалить">
          <IconButton
            className="drawing-delete-button"
            size="small"
            aria-label="Удалить"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useEditorStore.getState().deleteDrawing(block.id);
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
    </Box>
  );
}

export const DrawingNode = memo(DrawingNodeInner);