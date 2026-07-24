import { useCallback, useEffect, useMemo } from 'react';
import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
  Tooltip,
  type SelectChangeEvent,
} from '@mui/material';
import {
  School as SchoolIcon,
} from '@mui/icons-material';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { useEducationSystemState, useEducationSystemActions } from '../context/EducationSystemContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { EducationSystem } from '../../reference/education-systems/types/educationSystem';

interface EducationSystemSwitcherProps {
  collapsed?: boolean;
}

export const EducationSystemSwitcher = ({ collapsed = false }: EducationSystemSwitcherProps) => {
  const { t } = useTranslation();
  const { data: systems, isLoading } = useEducationSystemsList();
  const { current, isSet } = useEducationSystemState();
  const { setCurrent, clear } = useEducationSystemActions();

  const systemsMap = useMemo(() => {
    const map = new Map<string, EducationSystem>();
    if (systems) {
      for (const system of systems) {
        map.set(system.code, system);
      }
    }
    return map;
  }, [systems]);

  const availableSystemCodes = useMemo(() => new Set(systems?.map(s => s.code) ?? []), [systems]);

  // Auto-clear selection if the current system is no longer available
  useEffect(() => {
    if (current && !availableSystemCodes.has(current.code) && availableSystemCodes.size > 0) {
      clear();
    }
  }, [current, availableSystemCodes, clear]);

  const handleChange = useCallback(
    (e: SelectChangeEvent) => {
      const system = systemsMap.get(e.target.value);
      if (system) {
        setCurrent({ id: system.id, code: system.code, name: system.name });
      }
    },
    [systemsMap, setCurrent],
  );

  const selectedCode = current?.code ?? '';

  const renderValue = useCallback(
    (code: string) => {
      if (!code) {
        return (
          <Typography variant="body2" color="text.disabled">
            {t('educationSystems.switcherPlaceholder')}
          </Typography>
        );
      }
      const system = systemsMap.get(code);
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <SchoolIcon fontSize="small" color="primary" />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {system?.name ?? code}
          </Typography>
        </Box>
      );
    },
    [systemsMap, t],
  );

  if (collapsed) {
    return (
      <Box sx={{ px: 1, pb: 1 }}>
        <Tooltip title={current?.name ?? t('educationSystems.switcherLabel')} placement="right">
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              color: isSet ? 'primary.main' : 'text.disabled',
            }}
          >
            <SchoolIcon color={isSet ? 'primary' : 'disabled'} />
          </Box>
        </Tooltip>
      </Box>
    );
  }

  return (
    <Box sx={{ px: 1.5, pb: 1 }}>
      <FormControl size="small" fullWidth>
        <InputLabel id="education-system-label" shrink>
          {t('educationSystems.switcherLabel')}
        </InputLabel>
        <Select
          labelId="education-system-label"
          value={selectedCode}
          onChange={handleChange}
          label={t('educationSystems.switcherLabel')}
          notched
          displayEmpty
          disabled={isLoading || !systems?.length}
          renderValue={renderValue}
          sx={{
            '& .MuiSelect-select': {
              py: 0.75,
            },
          }}
        >
          {systems?.map((system) => (
            <MenuItem key={system.id} value={system.code}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <SchoolIcon fontSize="small" color="primary" />
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {system.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {system.code}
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
