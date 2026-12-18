import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { HorizontalRule as DividerIcon } from '@mui/icons-material';
import type { DividerBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createDividerBlock } from '../../model/adapters';
import {
  DIVIDER_LINE_HEIGHT,
  DIVIDER_VERTICAL_MARGIN,
} from '../../model/constants';

export interface DividerLineProps {
  /** Optional accent override. When omitted, a neutral theme-aware color is used. */
  accentColor?: string;
}

const DIVIDER_FALLBACK_DARK = 'rgba(255, 255, 255, 0.22)';
const DIVIDER_FALLBACK_LIGHT = 'rgba(0, 0, 0, 0.18)';

/**
 * Shared visual divider line used by both the canvas node and the preview
 * renderer. The line paints via `currentColor`, so any accent format (HEX,
 * RGB, CSS variable) works; otherwise it falls back to a neutral tone that
 * stays legible on the active light/dark surface.
 */
export function DividerLine({ accentColor }: DividerLineProps): ReactNode {
  const theme = useTheme();
  const accent = typeof accentColor === 'string' ? accentColor.trim() : '';
  const fallbackColor =
    theme.palette.mode === 'dark' ? DIVIDER_FALLBACK_DARK : DIVIDER_FALLBACK_LIGHT;

  return (
    <Box
      component="hr"
      sx={{
        border: 'none',
        height: `${DIVIDER_LINE_HEIGHT}px`,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        display: 'block',
        flexShrink: 0,
        m: 0,
        p: 0,
        color: accent || fallbackColor,
        background: 'linear-gradient(90deg, transparent 0%, currentColor 15%, currentColor 85%, transparent 100%)',
        opacity: accent ? 0.65 : 1,
      }}
    />
  );
}

export function DividerBlockRenderer({ accentColor }: DividerLineProps): ReactNode {
  return (
    <Box sx={{ width: '100%', maxWidth: '100%', minWidth: 0, px: 0, py: `${DIVIDER_VERTICAL_MARGIN}px`, boxSizing: 'border-box' }}>
      <DividerLine accentColor={accentColor} />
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