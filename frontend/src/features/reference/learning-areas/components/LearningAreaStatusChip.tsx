import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface LearningAreaStatusChipProps {
  active: boolean;
}

export const LearningAreaStatusChip: React.FC<LearningAreaStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();
  return (
    <Chip
      size="small"
      label={active ? t('learningAreas.statusActive') : t('learningAreas.statusInactive')}
      color={active ? 'success' : 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
