import { useCallback, useMemo } from 'react';
import {
  Box,
  FormControl,
  Select,
  MenuItem,
  Typography,
  type SelectChangeEvent,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Public as PublicIcon } from '@mui/icons-material';
import { contextQueryKeys } from '../../../shared/api/queryKeys';
import { contextApi } from '../../../shared/context/context.api';
import { useTenant, useSetTenant } from '../../../shared/context/useContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { TenantContext } from '../../../shared/context/context.types';
import { labelSx, selectSx, collapsedCaptionSx, menuItemBoxSx, iconSx, selectedValueSx, itemLabelSx, collapsedBoxSx, expandedBoxSx, tenantCollapsedValueSx } from './contextStyles';

interface TenantSelectorProps {
  collapsed?: boolean;
}

export const TenantSelector = ({ collapsed = false }: TenantSelectorProps) => {
  const { t } = useTranslation();
  const tenant = useTenant();
  const setTenant = useSetTenant();

  const { data: tenants, isLoading } = useQuery({
    queryKey: contextQueryKeys.tenants,
    queryFn: () => contextApi.getTenants(),
  });

  const tenantsMap = useMemo(() => {
    const map = new Map<string, TenantContext>();
    tenants?.forEach((item) => map.set(item.code, item));
    return map;
  }, [tenants]);

  const handleChange = useCallback(
    (e: SelectChangeEvent<string>) => {
      const selected = tenantsMap.get(e.target.value);
      if (selected) {
        setTenant(selected);
      }
    },
    [tenantsMap, setTenant],
  );

  const selectedCode = tenant?.code ?? '';

  if (collapsed) {
    return (
      <Box sx={collapsedBoxSx}>
        <Typography variant="caption" sx={collapsedCaptionSx}>
          TN
        </Typography>
        <Typography variant="body2" sx={tenantCollapsedValueSx}>
          {tenant?.code ?? '…'}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={expandedBoxSx}>
      <Typography variant="caption" sx={labelSx}>
        {t('context.tenant')}
      </Typography>
      <FormControl size="small" fullWidth>
        <Select
          value={selectedCode}
          onChange={handleChange}
          displayEmpty
          disabled={isLoading}
          renderValue={(code) => {
            if (!code) {
              return (
                <Typography variant="body2" color="text.disabled">
                  {isLoading ? t('context.loading') : t('context.selectTenant')}
                </Typography>
              );
            }
            const selected = tenantsMap.get(code);
            return (
              <Typography variant="body2" sx={selectedValueSx}>
                {selected?.name ?? code}
              </Typography>
            );
          }}
          sx={selectSx}
        >
          {tenants?.map((item) => (
            <MenuItem key={item.id} value={item.code}>
              <Box sx={menuItemBoxSx}>
                <PublicIcon sx={iconSx} />
                <Box>
                  <Typography variant="body2" sx={itemLabelSx}>
                    {item.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {item.code}
                  </Typography>
                </Box>
              </Box>
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
  );
};
