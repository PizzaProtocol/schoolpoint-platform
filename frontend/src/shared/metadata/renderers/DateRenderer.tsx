import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Typography } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

function formatDateValue(value: unknown, type: string): string {
  if (!value) return '';
  try {
    const date = new Date(String(value));
    if (isNaN(date.getTime())) return String(value);
    const options: Intl.DateTimeFormatOptions = {};
    if (type === 'date') { options.year = 'numeric'; options.month = 'short'; options.day = 'numeric'; }
    else if (type === 'time') { options.hour = '2-digit'; options.minute = '2-digit'; }
    else { options.year = 'numeric'; options.month = 'short'; options.day = 'numeric'; options.hour = '2-digit'; options.minute = '2-digit'; }
    return date.toLocaleDateString('en-US', options);
  } catch {
    return String(value);
  }
}

const DateRenderer: FC<RendererContext> = ({ field, value }) => {
  const formatted = formatDateValue(value, field.type);
  if (!formatted) return <Typography color="text.secondary">—</Typography>;
  return <Typography variant="body2">{formatted}</Typography>;
};

rendererRegistry.register({
  name: 'date',
  component: DateRenderer,
  fieldTypes: ['date'],
  priority: 0,
});

rendererRegistry.register({
  name: 'datetime',
  component: DateRenderer,
  fieldTypes: ['datetime'],
  priority: 0,
});

rendererRegistry.register({
  name: 'time',
  component: DateRenderer,
  fieldTypes: ['time'],
  priority: 0,
});

export default DateRenderer;
