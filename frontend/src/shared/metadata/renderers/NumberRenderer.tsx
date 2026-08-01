import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Typography } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

const NumberRenderer: FC<RendererContext> = ({ field, value }) => {
  if (value === null || value === undefined) return <Typography color="text.secondary">—</Typography>;
  const num = Number(value);
  if (isNaN(num)) return <Typography variant="body2">{String(value)}</Typography>;
  const formatted = field.decimal !== undefined ? num.toFixed(field.decimal) : num.toLocaleString();
  return <Typography variant="body2">{field.prefix}{formatted}{field.suffix}</Typography>;
};

rendererRegistry.register({
  name: 'number',
  component: NumberRenderer,
  fieldTypes: ['number', 'decimal', 'currency'],
  priority: 0,
});

export default NumberRenderer;
