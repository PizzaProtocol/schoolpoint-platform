import React from 'react';
import { Box, Typography } from '@mui/material';

const LessonsListPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Уроки</Typography>
      <Typography variant="body2" color="text.secondary">Поиск уроков. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default LessonsListPage;
