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
import { School as SchoolIcon } from '@mui/icons-material';
import { contextQueryKeys } from '../../../shared/api/queryKeys';
import { contextApi } from '../../../shared/context/context.api';
import { useTenant, useSchool, useSetSchool } from '../../../shared/context/useContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { SchoolContext } from '../../../shared/context/context.types';
import { labelSx, selectSx, collapsedCaptionSx, menuItemBoxSx, iconSx, selectedValueSx, itemLabelSx, collapsedBoxSx, expandedBoxSx, schoolCollapsedValueSx } from './contextStyles';

interface SchoolSelectorProps {
  collapsed?: boolean;
}

export const SchoolSelector = ({ collapsed = false }: SchoolSelectorProps) => {
  const { t } = useTranslation();
  const tenant = useTenant();
  const school = useSchool();
  const setSchool = useSetSchool();

  const { data: schools, isLoading } = useQuery({
    queryKey: contextQueryKeys.schools(tenant?.id),
    queryFn: () => {
      if (!tenant) {
        throw new Error('Tenant is required to load schools.');
      }
      return contextApi.getSchoolsByTenant(tenant.id);
    },
    enabled: !!tenant?.id,
  });

  const schoolsMap = useMemo(() => {
    const map = new Map<string, SchoolContext>();
    schools?.forEach((item) => map.set(String(item.id), item));
    return map;
  }, [schools]);

  const handleChange = useCallback(
    (e: SelectChangeEvent<string>) => {
      const selected = schoolsMap.get(e.target.value);
      if (selected) {
        setSchool(selected);
      }
    },
    [schoolsMap, setSchool],
  );

  const selectedId = school ? String(school.id) : '';
  const disabled = !tenant?.id || isLoading;

  if (collapsed) {
    return (
      <Box sx={collapsedBoxSx}>
        <Typography variant="caption" sx={collapsedCaptionSx}>
          SC
        </Typography>
        <Typography
          variant="body2"
          sx={{ ...schoolCollapsedValueSx, color: school ? 'primary.main' : 'text.disabled' }}
        >
          {school?.name?.slice(0, 4) ?? '…'}
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={expandedBoxSx}>
      <Typography variant="caption" sx={labelSx}>
        {t('context.school')}
      </Typography>
      <FormControl size="small" fullWidth>
        <Select
          value={selectedId}
          onChange={handleChange}
          displayEmpty
          disabled={disabled}
          renderValue={(id) => {
            if (!id) {
              return (
                <Typography variant="body2" color="text.disabled">
                  {!tenant?.id
                    ? t('context.noTenant')
                    : isLoading
                      ? t('context.loading')
                      : t('context.selectSchool')}
                </Typography>
              );
            }
            const selected = schoolsMap.get(id);
            return (
              <Typography variant="body2" sx={selectedValueSx}>
                {selected?.name ?? id}
              </Typography>
            );
          }}
          sx={selectSx}
        >
          {schools?.map((item) => (
            <MenuItem key={item.id} value={String(item.id)}>
              <Box sx={menuItemBoxSx}>
                <SchoolIcon sx={iconSx} />
                <Typography variant="body2" sx={itemLabelSx}>
                  {item.name}
                </Typography>
              </Box>
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
  );
};
