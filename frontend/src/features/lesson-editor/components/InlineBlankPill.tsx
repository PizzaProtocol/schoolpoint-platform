import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useEditorStore } from '../model/editorStore';
import type { InlineAnswerNode } from '../model/types';

interface Props {
  node: InlineAnswerNode;
  blockId?: string;
}

export function InlineBlankPill({ node, blockId }: Props): ReactNode {
  const open = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (blockId) {
      useEditorStore.getState().openInlineBlank(blockId, node.id);
    }
  };

  return (
    <Box
      component="span"
      data-inline-blank-id={node.id}
      data-answer-id={node.id}
      contentEditable={false}
      className="inline-blank-pill"
      onDoubleClick={open}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 92,
        maxWidth: 260,
        height: 28,
        px: 1.5,
        borderRadius: '14px',
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        color: 'text.secondary',
        fontSize: '0.875rem',
        lineHeight: 1,
        verticalAlign: 'middle',
        cursor: 'pointer',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        transition: 'border-color 120ms ease, background-color 120ms ease',
        '&:hover': {
          borderColor: 'primary.main',
          bgcolor: 'action.selected',
        },
      }}
    >
      Введите ответ...
    </Box>
  );
}
