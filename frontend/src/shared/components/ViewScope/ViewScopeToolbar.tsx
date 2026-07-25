import React from 'react';
import { Box, Divider, Stack, Typography } from '@mui/material';
import { TenantViewModeSwitch } from './TenantViewModeSwitch';
import { ViewScopeIndicator } from './ViewScopeIndicator';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * ViewScopeToolbar provides a unified UI for controlling view scope.
 *
 * ARCHITECTURE:
 * Currently only modifies view.tenantMode in Zustand.
 * Backend integration will be implemented in Stage 2B.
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
  disabled = false,
  variant = 'compact',
}) => {
  const { t } = useTranslation();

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
        <TenantViewModeSwitch disabled={disabled} />
        {showIndicator && (
          <>
            <Divider orientation="vertical" flexItem />
            <ViewScopeIndicator showSchool={showSchool} />
          </>
        )}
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
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'stretch', sm: 'center' }}>
        <TenantViewModeSwitch disabled={disabled} />
        {showIndicator && (
          <>
            <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
            <ViewScopeIndicator showSchool={showSchool} />
          </>
        )}
      </Stack>
    </Stack>
  );
};
