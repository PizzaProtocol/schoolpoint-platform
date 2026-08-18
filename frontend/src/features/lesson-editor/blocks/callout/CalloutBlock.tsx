import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { Lightbulb as CalloutIcon } from '@mui/icons-material';
import type { CalloutBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createCalloutBlock } from '../../model/adapters';
import { ChildrenBlockEditor } from '../shared/ChildrenBlockEditor';
import { ParagraphNodesView } from '../../components/InlineNodesView';

function CalloutBlockRenderer({ block }: { block: CalloutBlock }): ReactNode {
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1.5,
        p: 1.75,
        borderRadius: 2,
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        '& p': { m: 0 },
        '& p + p': { mt: 0.75 },
      }}
    >
      <CalloutIcon sx={{ color: 'warning.main', fontSize: 22, flexShrink: 0, mt: 0.25 }} aria-hidden="true" />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ParagraphNodesView children={block.data.children} />
      </Box>
    </Box>
  );
}

export const calloutBlockDefinition: BlockDefinition<CalloutBlock> = {
  type: 'CALLOUT',
  label: 'Важно',
  description: 'Выделенный блок-вставка',
  icon: <CalloutIcon fontSize="small" />,
  createDefault: () => createCalloutBlock(),
  render: (block) => <CalloutBlockRenderer block={block} />,
  editor: (props) => <ChildrenBlockEditor {...props} block={props.block} placeholder="Важное замечание…" />,
};

export type { CalloutBlock };