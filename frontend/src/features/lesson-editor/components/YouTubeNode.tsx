import { memo, type ReactNode } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import type { YoutubeBlock } from '../model/types';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { YouTubeBlockPreview } from '../blocks/youtube/YouTubeBlockPreview';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
} from '../model/editorStore';

/**
 * Canvas node for YOUTUBE blocks (YT-5).
 * Wraps the unified YouTubeBlockPreview with selection/readOnly handling.
 */

export const YouTubeNode = memo(function YouTubeNodeInner({
  id,
  data,
  selected = false,
}: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const blockId =
    data.kind === 'youtube' ? (data.blockId ?? data.block?.id ?? id) : id;
  const blockFromData =
    data.kind === 'youtube' && data.block?.type === 'YOUTUBE'
      ? (data.block as YoutubeBlock)
      : undefined;
  const blockFromStore = useEditorBlock(blockId) as YoutubeBlock | undefined;
  const block =
    blockFromStore?.type === 'YOUTUBE' ? blockFromStore : blockFromData;

  // Selection from editor store (multi-select), not React Flow node selection.
  const selectedBlockIds = useEditorSelectionIds();
  const focusedBlockId = useEditorFocusedBlockId();
  const readOnly = useEditorReadOnly();
  const isSelected =
    selected || selectedBlockIds.includes(blockId) || focusedBlockId === blockId;

  if (!block) return null;

  return (
    <YouTubeBlockPreview
      id={id}
      data={data}
      selected={isSelected}
      block={block}
      readOnly={readOnly}
    />
  );
});
