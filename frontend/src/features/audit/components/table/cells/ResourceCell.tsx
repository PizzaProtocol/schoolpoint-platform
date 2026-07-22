import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { ResourceType } from '../../../../../shared/audit/generated/ResourceType';
import { RESOURCE_CONFIG } from '../../../config/resources';
import { MaterialSymbol } from '../../../../../shared/design-system/components/MaterialSymbol';
import { Box, Typography } from '@mui/material';

interface ResourceCellProps {
  resourceType: ResourceType | null;
}

export const ResourceCell: React.FC<ResourceCellProps> = ({ resourceType }) => {
  const { t } = useTranslation();
  if (!resourceType) return <Typography color="text.disabled">—</Typography>;
  const config = RESOURCE_CONFIG[resourceType];
  if (!config) return <Typography variant="body2">{resourceType}</Typography>;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <MaterialSymbol name={config.icon} size={16} />
      <Typography variant="body2">{t(config.labelKey as 'audit.targetTypeUser')}</Typography>
    </Box>
  );
};
