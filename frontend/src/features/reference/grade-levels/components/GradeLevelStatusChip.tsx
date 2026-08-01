import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface GradeLevelStatusChipProps {
  active: boolean;
}

export const GradeLevelStatusChip: React.FC<GradeLevelStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();

  return (
    <Chip
      size="small"
      label={active ? t('gradeLevels.status.active') : t('gradeLevels.status.inactive')}
      color={active ? 'success' : 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
