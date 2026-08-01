import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Chip, Typography } from '@mui/material';
import { rendererRegistry } from '../registries/RendererRegistry';

const SelectRenderer: FC<RendererContext> = ({ field, value }) => {
  if (value === null || value === undefined) return <Typography color="text.secondary">—</Typography>;

  if (Array.isArray(value)) {
    return (
      <>
        {value.map((v) => {
          const opt = field.options?.find((o) => o.value === v);
          return (
            <Chip
              key={String(v)}
              label={opt?.label ?? String(v)}
              size="small"
              sx={{ mr: 0.5, mb: 0.5 }}
            />
          );
        })}
      </>
    );
  }

  const option = field.options?.find((o) => o.value === value);
  return (
    <Chip
      label={option?.label ?? String(value)}
      size="small"
      variant="outlined"
    />
  );
};

rendererRegistry.register({
  name: 'select',
  component: SelectRenderer,
  fieldTypes: ['select'],
  priority: 0,
});

rendererRegistry.register({
  name: 'multiselect',
  component: SelectRenderer,
  fieldTypes: ['multiselect'],
  priority: 0,
});

export default SelectRenderer;
