import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Chip } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

const STATUS_COLORS: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
  active: 'success',
  inactive: 'default',
  pending: 'warning',
  archived: 'error',
  draft: 'info',
  published: 'success',
  deleted: 'error',
};

const StatusRenderer: FC<RendererContext> = ({ field, value }) => {
  if (!value) return <span>—</span>;
  const strVal = String(value).toLowerCase();
  const color = STATUS_COLORS[strVal] ?? 'default';
  const option = field.options?.find((o) => String(o.value).toLowerCase() === strVal);
  return (
    <Chip
      label={option?.label ?? String(value)}
      color={color}
      size="small"
      variant="filled"
    />
  );
};

rendererRegistry.register({
  name: 'status',
  component: StatusRenderer,
  fieldTypes: ['status'],
  priority: 0,
});

export default StatusRenderer;
