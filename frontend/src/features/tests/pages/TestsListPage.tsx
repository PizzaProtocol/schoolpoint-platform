import React from 'react';
import { Box, Typography } from '@mui/material';

const TestsListPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Тесты</Typography>
      <Typography variant="body2" color="text.secondary">Поиск и переиспользование тестов. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default TestsListPage;
