import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface SubjectTypeStatusChipProps {
  active: boolean;
}

export const SubjectTypeStatusChip: React.FC<SubjectTypeStatusChipProps> = ({ active }) => {
  const { t } = useTranslation();
  return (
    <Chip
      size="small"
      label={active ? t('subjectTypes.statusActive') : t('subjectTypes.statusInactive')}
      color={active ? 'success' : 'default'}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
