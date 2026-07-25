import React from 'react';
import { Box, FormControl, FormControlLabel, Radio, RadioGroup, Typography } from '@mui/material';
import { useTenantViewMode, useSetTenantViewMode } from '../../context/useContext';
import type { TenantViewMode } from '../../context/context.types';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * TenantViewModeSwitch allows toggling between viewing data from
 * the current tenant only or all tenants.
 *
 * ARCHITECTURE NOTE:
 * This component ONLY modifies view.tenantMode in Zustand.
 * Backend integration will be implemented in Stage 2B.
 */

interface TenantViewModeSwitchProps {
  disabled?: boolean;
  size?: 'small' | 'medium';
}

export const TenantViewModeSwitch: React.FC<TenantViewModeSwitchProps> = ({
  disabled = false,
  size = 'small',
}) => {
  const { t } = useTranslation();
  const tenantMode = useTenantViewMode();
  const setTenantMode = useSetTenantViewMode();

  const handleChange = (_event: React.ChangeEvent<HTMLInputElement>, value: string) => {
    setTenantMode(value as TenantViewMode);
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.5 }}
      >
        {t('viewScope.tenant')}:
      </Typography>
      <FormControl component="fieldset" disabled={disabled}>
        <RadioGroup
          row
          value={tenantMode}
          onChange={handleChange}
          sx={{ gap: 0.5 }}
        >
          <FormControlLabel
            value="CURRENT"
            control={<Radio size={size} />}
            label={
              <Typography variant="body2">
                {t('viewScope.currentTenant')}
              </Typography>
            }
            sx={{ m: 0 }}
          />
          <FormControlLabel
            value="ALL"
            control={<Radio size={size} />}
            label={
              <Typography variant="body2">
                {t('viewScope.allTenants')}
              </Typography>
            }
            sx={{ m: 0 }}
          />
        </RadioGroup>
      </FormControl>
    </Box>
  );
};
