import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { ResourceType } from '../../../../../shared/audit/generated/ResourceType';
import { resolveResourceDisplay } from '../../../resolver/auditResourceResolver';
import { translateResourceType } from '../../../../../shared/lib/auditLocalization';
import { MaterialSymbol } from '../../../../../shared/design-system/components/MaterialSymbol';
import { Box, Typography } from '@mui/material';

interface ResourceCellProps {
  resourceType: ResourceType | null;
}

export const ResourceCell: React.FC<ResourceCellProps> = ({ resourceType }) => {
  const { t } = useTranslation();
  const display = resolveResourceDisplay(t, resourceType);
  const label = translateResourceType(resourceType ?? undefined);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <MaterialSymbol name={display.icon} size={16} />
      <Typography variant="body2">{label}</Typography>
    </Box>
  );
};
