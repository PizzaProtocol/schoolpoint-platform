import { memo } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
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
 * Player interaction (per-control press shield, the ImageNode precedent):
 * the player-zone wrapper carries no `nodrag`, so a press on any empty card
 * area starts the ordinary node drag — the block is grabbed from any part
 * of the player. Presses on interactive controls are stopped at the wrapper
 * (`shouldShieldAudioPress` in `AudioBlock`), so play/seek/rename/menu never
 * drag the node. Empty areas of the frame drag it too.
 *
 * The node is move-only (no resize controls by explicit user decision):
 * previously stored overlay sizes still project through the adapter.
 */

export const AUDIO_NODE_MIN_WIDTH = 260;
export const AUDIO_NODE_MIN_HEIGHT = 72;
/**
 * Compact footprint cap of the detached (content-driven) audio frame:
 * the waveform card caps itself at 400 (`DETACHED_CARD_MAX_WIDTH` in
 * `SchoolPointAudioPlayer`) plus the frame padding (`p: 1` → 8px per side).
 * A manually resized node (explicit `node.width` from the layout overlay)
 * lifts the cap (`maxWidth: 'none'`) and the frame fills the whole box —
 * the TextNode `fixedWidth` precedent. Pinned bands never use this node.
 */
export const AUDIO_NODE_COMPACT_WIDTH = 416;

function AudioNodeInner({ data, width, dragging }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const blockId = data.kind === 'audio' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as AudioBlock | undefined;
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();

  if (block == null || block.type !== 'AUDIO') return null;

  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // A node with a stored user size (layout overlay → canvasAdapter) is an
  // exact box: the frame stretches to the whole node (TextNode `fixedWidth`
  // precedent). Without one the node keeps its compact content-driven size
  // (capped below), so the detached card never spans the working area.
  const fixedWidth = typeof width === 'number';
  // Variant № 9: the single purple contour lives on the player's own outer
  // container (`AudioBlockEditor`, detached card only), so this frame
  // stays transparent with no outline of its own — otherwise the frame
  // outline reads as a second outer frame around the player. Selection keeps
  // working through the store/RF state, `data-selected` and the selected
  // contour state on the card; the cursor keeps the grab/grabbing
  // affordance. Resize controls are intentionally absent (explicit user
  // decision: the node is move-only) — previously stored overlay sizes still
  // project through the adapter and keep rendering.
  const isDragging = dragging === true;
  const cursor = isDragging ? 'grabbing' : tool === 'select' && !temporaryPan ? 'grab' : 'default';

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="audio"
      data-selected={selected || undefined}
      sx={{
        position: 'relative',
        // After a user resize the node is an exact box: the frame fills it.
        // Without one the frame keeps its compact content-driven size
        // (capped) instead of stretching across the working area.
        width: fixedWidth ? '100%' : undefined,
        minWidth: fixedWidth ? undefined : AUDIO_NODE_MIN_WIDTH,
        maxWidth: fixedWidth ? 'none' : AUDIO_NODE_COMPACT_WIDTH,
        p: 1,
        borderRadius: 2,
        // Transparent frame (view-only): the detached player card carries its
        // own single purple contour (player-zone wrapper, waveform only), so
        // the frame draws no outline or glow of its own — those rendered as
        // a second outer frame. Padding stays as the node grab zone.
        // Pinned bands never use this node.
        bgcolor: 'transparent',
        cursor,
        '&:hover .block-delete-button': { opacity: 1 },
      }}
    >
      {/* Detached canvas presentation: the compact card with a thin linear
          progress bar and no waveform (view-only; geometry, pin logic and
          store writes are untouched — the `waveform` prop only selects the
          player visualization). Pinned and takeover bands render the same
          editor without it (full-width waveform). The node is
          move-only with no separate move icon (explicit user decision): the
          move affordance is the grab cursor over the node — the whole player
          card stays intentionally `nodrag` (waveform drag-seek and every
          transport control must never start a node drag), so a drag starts
          from the frame areas around it through the ordinary React Flow
          gesture. No custom DnD, no player/editor changes, pinned bands
          unaffected. */}
      <AudioBlockEditor block={block} readOnly={readOnly} waveform selected={selected} />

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