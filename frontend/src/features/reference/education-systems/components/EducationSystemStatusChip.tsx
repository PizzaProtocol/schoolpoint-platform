import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface EducationSystemStatusChipProps {
  active: boolean;
}

export const EducationSystemStatusChip: React.FC<EducationSystemStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();
  return (
    <Chip
      label={active ? t('educationSystems.statusActive') : t('educationSystems.statusInactive')}
      color={active ? 'success' : 'default'}
      size="small"
      variant="outlined"
    />
  );
};
