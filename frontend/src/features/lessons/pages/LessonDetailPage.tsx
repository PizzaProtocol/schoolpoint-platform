import React from 'react';
import { Box, Typography } from '@mui/material';

const LessonDetailPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Редактор урока</Typography>
      <Typography variant="body2" color="text.secondary">Главный редактор урока. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default LessonDetailPage;
