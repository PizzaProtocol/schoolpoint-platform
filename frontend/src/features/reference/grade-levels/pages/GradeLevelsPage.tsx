import React from 'react';
import { Box } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../../shared/design-system';
import { GradeLevelTab } from '../../classes/components/GradeLevelTab';

const GradeLevelsPage: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader title={t('menu.reference_grades')} />
      <GradeLevelTab />
    </Box>
  );
};

export default GradeLevelsPage;
