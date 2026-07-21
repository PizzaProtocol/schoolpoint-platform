import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface CurriculumStatusChipProps {
  active: boolean;
}

export const CurriculumStatusChip: React.FC<CurriculumStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();

  return (
    <Chip
      size="small"
      label={active ? t('curriculum.statusPublished') : t('curriculum.statusArchived')}
      color={active ? 'success' : 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
