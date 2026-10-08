import { memo } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import { NodeResizeControl, ResizeControlVariant } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useEditorBlock, useEditorReadOnly, useEditorSelectionIds, useEditorStore } from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { AudioBlock } from '../model/types';
import { AudioBlockEditor } from '../blocks/audio/AudioBlock';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Canvas AUDIO node — the interactive canvas representation of the AUDIO
 * document block.
 *
 * The node hosts the registry editor (`AudioBlockEditor`) permanently: for
 * audio the editor IS the presentation. There is no separate "plain" state —
 * the block either has no asset yet (upload dropzone) or it has one (player +
 * title + replace/delete). Mounting it unconditionally also makes the Add
 * flow's pending file picker work, which lives in the editor.
 *
 * Playback never opens an "editing session": `focusedBlockId` is deliberately
 * untouched, so the Delete/Backspace guard stays satisfied and the node keeps
 * its normal click-to-select behaviour.
 *
 * Player controls carry `nodrag nopan` (inside the editor), so pressing play
 * or seeking on the waveform never starts a node drag or a canvas pan; empty
 * areas of the node still drag it.
 *
 * Resize uses the generic machinery (NodeResizeControl + the CanvasViewport
 * `dimensions` handler → client-side layout overlay), exactly like
 * TextNode/HeadingNode: the size is NOT persisted in the document, because the
 * AUDIO document contract stores only `assetId` + `title`.
 */

export const AUDIO_NODE_MIN_WIDTH = 260;
export const AUDIO_NODE_MIN_HEIGHT = 72;

const RESIZE_CLASS = {
  handle: 'audio-node-resize-handle',
  line: 'audio-node-resize-line',
} as const;

function AudioNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'audio' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as AudioBlock | undefined;
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();

  if (block == null || block.type !== 'AUDIO') return null;

  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // Resize is a SELECT-tool gesture on a selected block: never in read-only,
  // never while the canvas pans (HAND / Space).
  const resizable = !readOnly && selected && tool === 'select' && !temporaryPan;
  const cursor = tool === 'select' && !temporaryPan ? 'grab' : 'default';

  const resizeBounds = {
    minWidth: AUDIO_NODE_MIN_WIDTH,
    minHeight: AUDIO_NODE_MIN_HEIGHT,
  } as const;

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="audio"
      data-selected={selected || undefined}
      sx={{
        position: 'relative',
        minWidth: AUDIO_NODE_MIN_WIDTH,
        p: 1,
        borderRadius: 2,
        bgcolor: 'background.paper',
        outline: selected ? '2px solid' : '1px solid transparent',
        outlineColor: selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor,
        transition: 'outline-color 120ms ease',
        '&:hover': { outlineColor: selected ? undefined : alpha(theme.palette.primary.main, 0.35) },
        '&:hover .block-delete-button': { opacity: 1 },
      }}
    >
      {resizable && (
        <>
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

      <AudioBlockEditor block={block} readOnly={readOnly} />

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
              top: 4,
              right: 4,
              opacity: 0,
              transition: 'opacity 120ms',
              bgcolor: 'background.elevated',
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
}

export const AudioNode = memo(AudioNodeInner);