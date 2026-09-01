import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import type { InlineIconNode } from '../model/types';
import { getInlineIcon } from '../model/inlineIconRegistry';

/**
 * Renders an inline icon node as a small 20×20 image within the text flow.
 * Falls back to a placeholder square if the icon ID is unknown.
 */
export function InlineIconNodeView({ node }: { node: InlineIconNode }): ReactNode {
  const def = getInlineIcon(node.iconId);
  if (!def) return <Box component="span" sx={{ display: 'inline-block', width: 20, height: 20, bgcolor: 'action.hover', borderRadius: 0.5, verticalAlign: 'middle' }} />;
  return (
    <Box
      component="img"
      src={def.asset}
      alt={def.label}
      title={def.label}
      sx={{
        width: 20,
        height: 20,
        verticalAlign: 'middle',
        display: 'inline-block',
        mx: 0.25,
      }}
    />
  );
}
