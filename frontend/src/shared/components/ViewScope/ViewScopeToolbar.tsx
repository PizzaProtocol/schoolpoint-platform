import React from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { Visibility as VisibilityIcon } from '@mui/icons-material';
import { useSchoolViewMode } from '../../context/useContext';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * ViewScopeToolbar provides a unified UI for displaying view scope.
 *
 * ARCHITECTURE:
 * Tenant-scope UI was removed by product decision (school-view only).
 * This toolbar now only reflects view.schoolMode from Zustand and
 * creates no tenant state. It currently has no external consumers.
 */

interface ViewScopeToolbarProps {
  showSchool?: boolean;
  showIndicator?: boolean;
  disabled?: boolean;
  variant?: 'compact' | 'full';
}

export const ViewScopeToolbar: React.FC<ViewScopeToolbarProps> = ({
  showSchool = false,
  showIndicator = true,
  variant = 'compact',
}) => {
  const { t } = useTranslation();
  const schoolMode = useSchoolViewMode();

  const indicator =
    showIndicator && showSchool ? (
      <Stack direction="row" spacing={1} alignItems="center">
        <VisibilityIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
          {t('viewScope.viewing')}:
        </Typography>
        <Chip
          label={schoolMode === 'ALL' ? t('viewScope.allSchools') : t('viewScope.currentSchool')}
          size="small"
          color={schoolMode === 'ALL' ? 'primary' : 'default'}
          variant={schoolMode === 'ALL' ? 'filled' : 'outlined'}
        />
      </Stack>
    ) : null;

  if (variant === 'compact') {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          px: 2,
          py: 1,
          borderRadius: 1,
          border: '1px solid',
          borderColor: 'divider',
          backgroundColor: 'background.paper',
        }}
      >
        {indicator}
      </Box>
    );
  }

  return (
    <Stack
      spacing={1}
      sx={{
        px: 2,
        py: 1.5,
        borderRadius: 1,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper',
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {t('viewScope.title')}
      </Typography>
      {indicator}
    </Stack>
  );
};
