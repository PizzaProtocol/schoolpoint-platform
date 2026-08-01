import React from 'react';
import { Button, FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useEducationSystemsList } from '../../education-systems/hooks/useEducationSystems';

interface GradeLevelsFiltersProps {
  educationSystemId: string;
  onEducationSystemChange: (value: string) => void;
  isActive: string;
  onIsActiveChange: (value: string) => void;
  onResetFilters: () => void;
}

export const GradeLevelsFilters: React.FC<GradeLevelsFiltersProps> = ({
  educationSystemId, onEducationSystemChange,
  isActive, onIsActiveChange,
  onResetFilters,
}) => {
  const { t } = useTranslation();
  const { data: educationSystems = [] } = useEducationSystemsList();

  const hasActiveFilters = educationSystemId !== '' || isActive !== '';

  return (
    <>
      <FormControl size="small" sx={{ minWidth: 180 }}>
        <InputLabel>{t('gradeLevels.filters.educationSystem')}</InputLabel>
        <Select
          value={educationSystemId}
          label={t('gradeLevels.filters.educationSystem')}
          onChange={(e) => onEducationSystemChange(e.target.value)}
        >
          <MenuItem value="">{t('gradeLevels.filters.all')}</MenuItem>
          {educationSystems.map((es) => (
            <MenuItem key={es.id} value={String(es.id)}>{es.name}</MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 140 }}>
        <InputLabel>{t('gradeLevels.filters.active')}</InputLabel>
        <Select
          value={isActive}
          label={t('gradeLevels.filters.active')}
          onChange={(e) => onIsActiveChange(e.target.value)}
        >
          <MenuItem value="">{t('gradeLevels.filters.all')}</MenuItem>
          <MenuItem value="true">{t('gradeLevels.status.active')}</MenuItem>
          <MenuItem value="false">{t('gradeLevels.status.inactive')}</MenuItem>
        </Select>
      </FormControl>

      {hasActiveFilters && (
        <Button size="small" onClick={onResetFilters}>
          {t('gradeLevels.buttons.resetFilters')}
        </Button>
      )}
    </>
  );
};
