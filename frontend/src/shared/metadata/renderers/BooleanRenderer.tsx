import type { FC } from 'react';
import type { RendererContext } from '../registries/RendererRegistry';
import { Chip } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import { rendererRegistry } from '../registries/RendererRegistry';

const BooleanRenderer: FC<RendererContext> = ({ value }) => {
  if (value === null || value === undefined) return <span>—</span>;
  const bool = Boolean(value);
  return (
    <Chip
      icon={bool ? <CheckCircleIcon /> : <CancelIcon />}
      label={bool ? 'Yes' : 'No'}
      color={bool ? 'success' : 'default'}
      size="small"
      variant="outlined"
    />
  );
};

rendererRegistry.register({
  name: 'boolean',
  component: BooleanRenderer,
  fieldTypes: ['boolean'],
  priority: 0,
});

export default BooleanRenderer;
