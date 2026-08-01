import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Typography } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

const TextRenderer: FC<RendererContext> = ({ value }) => {
  if (value === null || value === undefined) return <Typography color="text.secondary">—</Typography>;
  return <Typography variant="body2">{String(value)}</Typography>;
};

rendererRegistry.register({
  name: 'text',
  component: TextRenderer,
  fieldTypes: ['text', 'textarea', 'email', 'phone', 'url', 'password', 'markdown', 'richtext'],
  priority: 0,
});

export default TextRenderer;
