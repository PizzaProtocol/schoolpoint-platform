import React, { useEffect } from 'react';
import { Box, Typography } from '@mui/material';
import { useContentStudioCrumb } from '../../content-studio/layout/ContentStudioLayout';

interface TestsListPageProps {
  /** Режим создания (маршрут /content/tests/new): breadcrumb «… › Тесты › Новый тест». */
  createMode?: boolean;
}

const TestsListPage: React.FC<TestsListPageProps> = ({ createMode = false }) => {
  const setCrumb = useContentStudioCrumb();

  useEffect(() => {
    if (!createMode) return;
    setCrumb({ label: 'Новый тест' });
    return () => setCrumb(null);
  }, [createMode, setCrumb]);

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Тесты</Typography>
      <Typography variant="body2" color="text.secondary">Поиск и переиспользование тестов. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default TestsListPage;