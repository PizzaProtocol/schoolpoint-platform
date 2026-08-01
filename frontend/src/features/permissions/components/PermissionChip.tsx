import React from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { getLocalizedPermissionDisplayName } from '../../../shared/rbac/utils/localizePermission';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

interface PermissionChipProps {
  permission: PermissionResponse;
  color?: 'primary' | 'default';
}

export const PermissionChip: React.FC<PermissionChipProps> = ({ permission, color }) => {
  const { t } = useTranslation();
  const localizedName = getLocalizedPermissionDisplayName(t, permission.code, permission.displayName ?? permission.code);

  return (
    <Box sx={{ mb: 0.5 }}>
      <Chip
        label={permission.code}
        size="small"
        color={color ?? 'default'}
        variant="outlined"
        sx={{ borderRadius: 1, fontFamily: 'monospace', fontSize: '0.65rem', height: 22 }}
      />
      <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5, fontSize: '0.65rem' }}>
        {localizedName}
      </Typography>
      <Typography variant="caption" color="text.disabled" sx={{ ml: 0.5, fontSize: '0.6rem' }}>
        {permission.category}
      </Typography>
    </Box>
  );
};
