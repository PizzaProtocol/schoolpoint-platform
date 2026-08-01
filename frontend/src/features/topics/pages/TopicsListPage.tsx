import React from 'react';
import { Box, Typography } from '@mui/material';

const TopicsListPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Темы</Typography>
      <Typography variant="body2" color="text.secondary">Список тем выбранного контекста. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default TopicsListPage;
