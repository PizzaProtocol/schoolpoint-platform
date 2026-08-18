import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { CanvasViewport } from './CanvasViewport';

/**
 * LessonEditor: the editor surface. Hosts the spatial canvas viewport and
 * fills the remaining page height below the editor header.
 */
export function LessonEditor(): ReactNode {
  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <CanvasViewport />
    </Box>
  );
}