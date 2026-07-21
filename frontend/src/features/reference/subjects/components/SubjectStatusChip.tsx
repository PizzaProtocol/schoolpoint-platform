import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface SubjectStatusChipProps {
  active: boolean;
}

export const SubjectStatusChip: React.FC<SubjectStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();

  return (
    <Chip
      size="small"
      label={active ? t('subjects.statusActive') : t('subjects.statusInactive')}
      color={active ? 'success' : 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
