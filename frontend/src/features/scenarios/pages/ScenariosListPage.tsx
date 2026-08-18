import React, { useEffect } from 'react';
import { Box, Typography } from '@mui/material';
import { useContentStudioCrumb } from '../../content-studio/layout/ContentStudioLayout';

interface ScenariosListPageProps {
  /** Режим «создать сценарий» (маршрут /content/scenarios/new): breadcrumb «… › Сценарии › Новый сценарий». */
  createMode?: boolean;
}

const ScenariosListPage: React.FC<ScenariosListPageProps> = ({ createMode = false }) => {
  const setCrumb = useContentStudioCrumb();

  useEffect(() => {
    if (!createMode) return;
    setCrumb({ label: 'Новый сценарий' });
    return () => setCrumb(null);
  }, [createMode, setCrumb]);

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Сценарии</Typography>
      <Typography variant="body2" color="text.secondary">Сценарии уроков. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default ScenariosListPage;