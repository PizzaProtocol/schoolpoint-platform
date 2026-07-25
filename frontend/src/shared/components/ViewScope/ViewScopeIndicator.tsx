import React from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { Visibility as VisibilityIcon } from '@mui/icons-material';
import { useTenantViewMode, useSchoolViewMode } from '../../context/useContext';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * ViewScopeIndicator displays the current view scope mode.
 * Purely informational - does not modify any state.
 */

interface ViewScopeIndicatorProps {
  showSchool?: boolean;
  size?: 'small' | 'medium';
}

export const ViewScopeIndicator: React.FC<ViewScopeIndicatorProps> = ({
  showSchool = false,
  size = 'small',
}) => {
  const { t } = useTranslation();
  const tenantMode = useTenantViewMode();
  const schoolMode = useSchoolViewMode();

  const getTenantLabel = () => {
    switch (tenantMode) {
      case 'ALL':
        return t('viewScope.allTenants');
      case 'CURRENT':
      default:
        return t('viewScope.currentTenant');
    }
  };

  const getSchoolLabel = () => {
    switch (schoolMode) {
      case 'ALL':
        return t('viewScope.allSchools');
      case 'CURRENT':
      default:
        return t('viewScope.currentSchool');
    }
  };

  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <VisibilityIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
        {t('viewScope.viewing')}:
      </Typography>
      <Chip
        label={getTenantLabel()}
        size={size}
        color={tenantMode === 'ALL' ? 'primary' : 'default'}
        variant={tenantMode === 'ALL' ? 'filled' : 'outlined'}
      />
      {showSchool && (
        <Chip
          label={getSchoolLabel()}
          size={size}
          color={schoolMode === 'ALL' ? 'primary' : 'default'}
          variant={schoolMode === 'ALL' ? 'filled' : 'outlined'}
        />
      )}
    </Stack>
  );
};
