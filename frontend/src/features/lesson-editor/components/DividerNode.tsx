import { memo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { DividerBlock } from '../model/types';
import { renderBlock } from '../registry/blockRegistry';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Canvas DIVIDER node — a non-editable visual separator.
 *
 * The document model carries no content for a divider (`data: {}`). This node
 * only renders the registered divider renderer, supports selection, drag and
 * delete, but has no editing surface (the definition's `editor` is undefined).
 */

const DIVIDER_NODE_WIDTH = 280;

function DividerNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'divider' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as DividerBlock | undefined;
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const [hovered, setHovered] = useState(false);
  const selected = blockId != null && selectedBlockIds.includes(blockId);

  if (block == null || block.type !== 'DIVIDER') return null;

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="divider"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        position: 'relative',
        width: DIVIDER_NODE_WIDTH,
        py: 1.5,
        px: 1,
        borderRadius: 1,
        outline: '1px solid',
        outlineColor: selected ? theme.palette.primary.main : hovered ? idleHoverOutline : 'transparent',
        outlineOffset: 2,
        cursor: tool === 'select' && !temporaryPan ? 'grab' : 'default',
        transition: 'outline-color 120ms ease, background-color 120ms ease',
        '& .block-delete-button': { opacity: hovered ? 1 : undefined },
      }}
    >
      {renderBlock(block)}
      {!readOnly && (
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
    </Box>
  );
}

export const DividerNode = memo(DividerNodeInner);
