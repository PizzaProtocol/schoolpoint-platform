import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { HorizontalRule as DividerIcon } from '@mui/icons-material';
import type { DividerBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createDividerBlock } from '../../model/adapters';

function DividerBlockRenderer(): ReactNode {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 1.5 }}>
      <Box sx={{ flex: 1, height: 1, bgcolor: 'divider', borderRadius: 1 }} />
      <Box sx={{ width: 40, mx: 1.5, textAlign: 'center', color: 'text.disabled', fontSize: 12 }} aria-hidden="true">
        ● ● ●
      </Box>
      <Box sx={{ flex: 1, height: 1, bgcolor: 'divider', borderRadius: 1 }} />
    </Box>
  );
}

/** DIVIDER — visual separator, never meaningful (backend R4). */
export const dividerBlockDefinition: BlockDefinition<DividerBlock> = {
  type: 'DIVIDER',
  label: 'Разделитель',
  description: 'Горизонтальный разделитель',
  icon: <DividerIcon fontSize="small" />,
  createDefault: () => createDividerBlock(),
  render: () => <DividerBlockRenderer />,
  editor: undefined,
};