import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { HorizontalRule as DividerIcon } from '@mui/icons-material';
import type { DividerBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createDividerBlock } from '../../model/adapters';

/**
 * Shared visual divider line used by both the canvas node and the preview
 * renderer. Adapts automatically to the current MUI theme (light/dark).
 */
export function DividerLine(): ReactNode {
  return (
    <Box
      component="hr"
      sx={{
        border: 'none',
        height: '1px',
        bgcolor: 'divider',
        m: 0,
        width: '100%',
      }}
    />
  );
}

function DividerBlockRenderer(): ReactNode {
  return (
    <Box sx={{ width: '100%', px: 1, py: 2 }}>
      <DividerLine />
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