import { useCallback } from 'react';
import {
  Box,
  FormControl,
  MenuItem,
  Select,
  Typography,
  Chip,
  Tooltip,
  type SelectChangeEvent,
} from '@mui/material';
import {
  Public as PublicIcon,
} from '@mui/icons-material';
import { useEducationSystemsList } from '../../reference/education-systems/hooks/useEducationSystems';
import { useEducationSystemState, useEducationSystemActions } from '../context/EducationSystemContext';
import { useNotifier } from '../../../app/providers/NotifierProvider';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { EducationSystem } from '../../reference/education-systems/types/educationSystem';

interface WorkspaceSelectorProps {
  collapsed?: boolean;
}

export const WorkspaceSelector = ({ collapsed = false }: WorkspaceSelectorProps) => {
  const { t } = useTranslation();
  const { notifySuccess } = useNotifier();
  const { data: systems, isLoading } = useEducationSystemsList();
  const { current, isSet } = useEducationSystemState();
  const { setCurrent } = useEducationSystemActions();

  const systemsMap = new Map<string, EducationSystem>();
  if (systems) {
    for (const system of systems) {
      systemsMap.set(system.code, system);
    }
  }

  const handleChange = useCallback(
    (e: SelectChangeEvent<string>) => {
      const system = systemsMap.get(e.target.value);
      if (system) {
        setCurrent({ id: system.id, code: system.code, name: system.name });
        notifySuccess(`${t('educationSystems.switcherChanged')}\n${system.name}`);
      }
    },
    [systemsMap, setCurrent, notifySuccess, t],
  );

  const selectedCode = current?.code ?? '';

  if (collapsed) {
    return (
      <Box sx={{ px: 1, pb: 1 }}>
        <Tooltip
          title={
            isLoading
              ? t('educationSystems.switcherPlaceholder')
              : current
                ? `${t('navigation.workspace')}\n${current.name}`
                : t('educationSystems.switcherPlaceholder')
          }
          placement="right"
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              color: isSet ? 'primary.main' : 'text.disabled',
            }}
          >
            <PublicIcon />
          </Box>
        </Tooltip>
      </Box>
    );
  }

  return (
    <Box sx={{ px: 1.5, pb: 1 }}>
      <Typography
        variant="caption"
        sx={{
          display: 'block',
          px: 1,
          pb: 0.5,
          color: 'text.secondary',
          fontWeight: 500,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          fontSize: '0.65rem',
        }}
      >
        {t('navigation.workspace')}
      </Typography>
      <FormControl size="small" fullWidth>
        <Select
          value={selectedCode}
          onChange={handleChange}
          displayEmpty
          disabled={isLoading || !systems?.length}
          renderValue={(code) => {
            if (!code || !isSet) {
              return (
                <Typography variant="body2" color="text.disabled">
                  {isLoading ? '…' : t('educationSystems.switcherPlaceholder')}
                </Typography>
              );
            }
            const system = systemsMap.get(code);
            return (
              <Chip
                icon={<PublicIcon sx={{ fontSize: 16 }} />}
                label={system?.name ?? code}
                size="small"
                variant="outlined"
                color="primary"
                sx={{
                  height: 24,
                  fontWeight: 600,
                  fontSize: '0.75rem',
                  '& .MuiChip-icon': { ml: 0.25 },
                }}
              />
            );
          }}
          sx={{
            '& .MuiSelect-select': {
              py: 0.5,
              display: 'flex',
              alignItems: 'center',
            },
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: 'divider',
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: 'primary.main',
            },
          }}
        >
          {systems?.map((system) => (
            <MenuItem key={system.id} value={system.code}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <PublicIcon sx={{ fontSize: 16, color: 'primary.main' }} />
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
