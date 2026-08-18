import type { ReactNode } from 'react';
import { Typography } from '@mui/material';
import type { TextBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { TextFields as TextIcon } from '@mui/icons-material';
import { createTextBlock } from '../../model/adapters';
import { ChildrenBlockEditor } from '../shared/ChildrenBlockEditor';
import { ParagraphNodesView } from '../../components/InlineNodesView';

/**
 * TEXT — paragraph-based rich text block (SchoolPoint Text AST).
 * Editing: shared contentEditable AST surface. Rendering: shared inline renderer.
 */

function TextBlockRenderer({ block }: { block: TextBlock }): ReactNode {
  const hasContent = block.data.children.some(
    (child) =>
      (child.type === 'paragraph' && child.children.length > 0) ||
      child.type === 'text' ||
      child.type === 'link',
  );
  if (!hasContent) {
    return (
      <Typography variant="body1" color="text.disabled" sx={{ minHeight: '1.2em' }}>
        Пустой абзац
      </Typography>
    );
  }
  return (
    <div className="schoolpoint-text-block">
      <ParagraphNodesView children={block.data.children} />
    </div>
  );
}

export const textBlockDefinition: BlockDefinition<TextBlock> = {
  type: 'TEXT',
  label: 'Текст',
  description: 'Обычный текст с форматированием',
  icon: <TextIcon fontSize="small" />,
  createDefault: () => createTextBlock(),
  render: (block) => <TextBlockRenderer block={block} />,
  editor: (props) => <ChildrenBlockEditor {...props} block={props.block} />,
};