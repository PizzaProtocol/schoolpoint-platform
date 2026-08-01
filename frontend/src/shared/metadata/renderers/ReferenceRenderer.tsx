import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Chip, Typography } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

const ReferenceRenderer: FC<RendererContext> = ({ value }) => {
  if (!value) return <Typography color="text.secondary">—</Typography>;
  if (typeof value === 'object' && value !== null) {
    const label = (value as Record<string, unknown>).name ?? (value as Record<string, unknown>).label ?? (value as Record<string, unknown>).title ?? JSON.stringify(value);
    return (
      <Chip
        label={String(label)}
        size="small"
        variant="outlined"
        color="primary"
      />
    );
  }
  return <Typography variant="body2">{String(value)}</Typography>;
};

rendererRegistry.register({
  name: 'reference',
  component: ReferenceRenderer,
  fieldTypes: ['autocomplete', 'reference', 'tree'],
  priority: 0,
});

export default ReferenceRenderer;
