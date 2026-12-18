import { memo, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  ArrowUpward as UpIcon,
  ArrowDownward as DownIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorBlocks,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import { canMoveBlockDown, canMoveBlockUp, commitMoveBlockDown, commitMoveBlockUp } from '../model/stackMove';
import { useBlockMeasurement } from './BlockMeasurementContext';
import { LessonEditorContext } from './LessonEditorContext';
import type { DividerBlock } from '../model/types';
import { DividerBlockRenderer } from '../blocks/divider/DividerBlock';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { DIVIDER_BLOCK_WIDTH } from '../model/constants';

/**
 * Canvas DIVIDER node — a non-editable visual separator.
 *
 * The document model carries no content for a divider (`data: {}`). This node
 * only renders the registered divider renderer, supports selection, drag and
 * delete, but has no editing surface (the definition's `editor` is undefined).
 */

const DIVIDER_NODE_WIDTH = DIVIDER_BLOCK_WIDTH;

function DividerNodeInner({ data, width }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'divider' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as DividerBlock | undefined;
  const blocks = useEditorBlocks();
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const [hovered, setHovered] = useState(false);
  const selected = blockId != null && selectedBlockIds.includes(blockId);
  const lessonEditorContext = useContext(LessonEditorContext);
  const lessonId = lessonEditorContext?.lessonId ?? null;
  const measureBlock = useBlockMeasurement();
  const canMoveUp = useEditorStore((s) =>
    blockId == null ? false : canMoveBlockUp(s.document.blocks, blockId),
  );
  const canMoveDown = useEditorStore((s) =>
    blockId == null ? false : canMoveBlockDown(s.document.blocks, blockId),
  );

  // Align the divider with the content below it: a stored node width wins,
  // otherwise match the nearest IMAGE below (its display width is the visual
  // content column), and fall back to the standard content-block width.
  const dividerWidth = useMemo(() => {
    if (typeof width === 'number' && Number.isFinite(width) && width > 0) return width;
    if (block == null) return DIVIDER_NODE_WIDTH;
    const currentIndex = blocks.findIndex((candidate) => candidate.id === block.id);
    if (currentIndex < 0) return DIVIDER_NODE_WIDTH;
    const currentY = block.position?.y ?? 0;
    let nearestImage: { y: number; width: number } | null = null;
    for (let i = currentIndex + 1; i < blocks.length; i += 1) {
      const candidate = blocks[i];
      if (candidate.type !== 'IMAGE') continue;
      const candidateWidth = candidate.data.width;
      if (typeof candidateWidth !== 'number' || !Number.isFinite(candidateWidth) || candidateWidth <= 0) continue;
      const candidateY = candidate.position?.y;
      if (typeof candidateY === 'number' && Number.isFinite(candidateY) && candidateY < currentY) continue;
      if (nearestImage == null || (typeof candidateY === 'number' && candidateY < nearestImage.y)) {
        nearestImage = {
          y: typeof candidateY === 'number' && Number.isFinite(candidateY) ? candidateY : currentY,
          width: candidateWidth,
        };
      }
    }
    return nearestImage?.width ?? DIVIDER_NODE_WIDTH;
  }, [blocks, block, width]);

  if (block == null || block.type !== 'DIVIDER') return null;

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);
  const showMoveControls = !readOnly && (selected || hovered);
  const moveUp = (): void => {
    commitMoveBlockUp(block.id, lessonId, { measure: measureBlock });
  };
  const moveDown = (): void => {
    commitMoveBlockDown(block.id, lessonId, { measure: measureBlock });
  };

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="divider"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      sx={{
        position: 'relative',
        width: dividerWidth,
        maxWidth: 'calc(100vw - 32px)',
        minWidth: 0,
        boxSizing: 'border-box',
        py: 0,
        px: 0,
        borderRadius: 1,
        outline: '1px solid',
        outlineColor: selected ? theme.palette.primary.main : hovered ? idleHoverOutline : 'transparent',
        outlineOffset: 2,
        cursor: tool === 'select' && !temporaryPan ? 'grab' : 'default',
        transition: 'outline-color 120ms ease, background-color 120ms ease',
        '& .block-delete-button': { opacity: hovered ? 1 : undefined },
      }}
    >
      <DividerBlockRenderer accentColor={theme.palette.primary.main} />
      {!readOnly && (
        <Box
          className="nodrag nopan"
          data-divider-move-control="true"
          onDoubleClick={(event) => event.stopPropagation()}
          sx={{
            position: 'absolute',
            top: -12,
            right: -34,
            zIndex: 3,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5,
            opacity: showMoveControls ? 1 : 0,
            transition: 'opacity 120ms',
            '&:focus-within': { opacity: 1 },
          }}
        >
          <Tooltip title="Переместить выше">
            <span>
              <IconButton
                size="small"
                aria-label="Переместить выше"
                disabled={!canMoveUp}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onMouseDownCapture={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  moveUp();
                }}
                sx={{
                  p: 0.4,
                  borderRadius: '50%',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: 1,
                  color: 'text.secondary',
                  '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}
              >
                <UpIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Переместить ниже">
            <span>
              <IconButton
                size="small"
                aria-label="Переместить ниже"
                disabled={!canMoveDown}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onMouseDownCapture={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  moveDown();
                }}
                sx={{
                  p: 0.4,
                  borderRadius: '50%',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: 1,
                  color: 'text.secondary',
                  '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}
              >
                <DownIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      )}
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
