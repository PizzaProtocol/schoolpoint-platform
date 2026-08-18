import { memo } from 'react';
import type { ReactNode } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import type { Node, NodeProps } from '@xyflow/react';
import { renderBlock } from '../registry/blockRegistry';
import { useEditorSelectionIds } from '../model/editorStore';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Static canvas node for block types without a canvas implementation yet
 * (everything except TEXT in V1 of the canvas editor).
 *
 * The block is rendered through its registered definition `render` — the
 * same editor-independent renderer the document renderer uses. It is
 * deliberately NOT editable on the canvas and carries a "read-only" badge,
 * so content already present in a lesson document stays visible and
 * faithful while the other block types are still palette placeholders.
 */

const CANVAS_TYPES: ReadonlySet<string> = new Set(['TEXT']);

function StaticBlockNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const block = data.kind === 'block' ? (data.block ?? null) : null;
  // Selection is editor state, not canvas node state (see canvasAdapter).
  // Task 5: the ring honors the full multi-selection set.
  const selectedBlockIds = useEditorSelectionIds();
  const selected = block != null && selectedBlockIds.includes(block.id);
  if (block == null) return null;

  const isPlaceholder = CANVAS_TYPES.has(block.type);

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="static"
      sx={{
        minWidth: 260,
        maxWidth: 380,
        p: 1.5,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: selected ? 'primary.main' : 'divider',
        borderRadius: 2,
        boxShadow: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.2 }}>
          {block.type}
        </Typography>
        <Chip size="small" label="Доступно позже" sx={{ height: 18, fontSize: '0.6rem' }} />
      </Box>
      <Box sx={{ opacity: isPlaceholder ? 1 : 0.9 }}>{renderBlock(block)}</Box>
    </Box>
  );
}

export const StaticBlockNode = memo(StaticBlockNodeInner);
