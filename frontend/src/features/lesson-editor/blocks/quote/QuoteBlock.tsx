import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { FormatQuote as QuoteIcon } from '@mui/icons-material';
import type { QuoteBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createQuoteBlock } from '../../model/adapters';
import { ChildrenBlockEditor } from '../shared/ChildrenBlockEditor';
import { ParagraphNodesView } from '../../components/InlineNodesView';

function QuoteBlockRenderer({ block }: { block: QuoteBlock }): ReactNode {
  return (
    <Box
      component="blockquote"
      sx={{
        m: 0,
        pl: 2.5,
        py: 0.5,
        borderLeft: '4px solid',
        borderColor: 'primary.main',
        color: 'text.secondary',
        fontStyle: 'italic',
        '& p': { m: 0 },
        '& p + p': { mt: 0.75 },
      }}
    >
      <ParagraphNodesView children={block.data.children} />
    </Box>
  );
}

export const quoteBlockDefinition: BlockDefinition<QuoteBlock> = {
  type: 'QUOTE',
  label: 'Цитата',
  description: 'Выделенная цитата',
  icon: <QuoteIcon fontSize="small" />,
  createDefault: () => createQuoteBlock(),
  render: (block) => <QuoteBlockRenderer block={block} />,
  editor: (props) => <ChildrenBlockEditor {...props} block={props.block} placeholder="Цитата…" />,
};