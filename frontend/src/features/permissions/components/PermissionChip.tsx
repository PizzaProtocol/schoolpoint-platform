import React from 'react';
import { Box, Chip, Typography } from '@mui/material';
import type { PermissionResponse } from '../../../shared/api/permissions-dto.types';

interface PermissionChipProps {
  permission: PermissionResponse;
  color?: 'primary' | 'default';
}

export const PermissionChip: React.FC<PermissionChipProps> = ({ permission, color }) => (
  <Box sx={{ mb: 0.5 }}>
    <Chip
      label={permission.code}
      size="small"
      color={color ?? 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, fontFamily: 'monospace', fontSize: '0.65rem', height: 22 }}
    />
    <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5, fontSize: '0.65rem' }}>
      {permission.displayName ?? permission.code}
    </Typography>
    <Typography variant="caption" color="text.disabled" sx={{ ml: 0.5, fontSize: '0.6rem' }}>
      {permission.category}
    </Typography>
  </Box>
);
