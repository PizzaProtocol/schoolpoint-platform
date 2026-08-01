import React from 'react';
import {
  Box,
  TextField,
  Typography,
  Paper,
  Skeleton,
  Chip as MuiChip,
  Stack,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { RoleDetailsResponse } from '../api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';

interface RoleDetailsPanelProps {
  roleDetails: RoleDetailsResponse | null;
  loading: boolean;
  selectedRoleCode: RoleCode | null;
  permissionSearch: string;
  onPermissionSearchChange: (value: string) => void;
}

export const RoleDetailsPanel: React.FC<RoleDetailsPanelProps> = ({
  roleDetails,
  loading,
  selectedRoleCode,
  permissionSearch,
  onPermissionSearchChange,
}) => {
  const { t } = useTranslation();

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, fontSize: '0.875rem' }}>
        {t('roleAssignment.roleDetails')}
      </Typography>

      {loading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={24} sx={{ mb: 1 }} />
        ))
      ) : roleDetails && selectedRoleCode ? (
        <>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
            {roleDetails.displayName}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
            {roleDetails.code}
          </Typography>
          {roleDetails.description && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, lineHeight: 1.4 }}>
              {roleDetails.description}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            {t('roleAssignment.totalPermissions')}: {roleDetails.permissions.length}
          </Typography>

          <TextField
            fullWidth
            size="small"
            placeholder={t('roleAssignment.searchPermissions')}
            value={permissionSearch}
            onChange={(e) => onPermissionSearchChange(e.target.value)}
            sx={{ mb: 1.5 }}
            slotProps={{ input: { 'aria-label': t('roleAssignment.searchPermissions') } }}
          />

          <Box sx={{ maxHeight: 400, overflowY: 'auto' }}>
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5}>
              {roleDetails.permissions
                .filter((p) =>
                  permissionSearch ? p.toLowerCase().includes(permissionSearch.toLowerCase()) : true,
                )
                .map((perm) => (
                  <MuiChip
                    key={perm}
                    label={perm}
                    size="small"
                    variant="outlined"
                    sx={{ borderRadius: 1, fontFamily: 'monospace', fontSize: '0.65rem', height: 22 }}
                  />
                ))}
            </Stack>
          </Box>
        </>
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 200 }}>
          <Typography variant="body2" color="text.disabled" sx={{ textAlign: 'center' }}>
            {t('roleAssignment.selectRolePrompt')}
          </Typography>
        </Box>
      )}
    </Paper>
  );
};
