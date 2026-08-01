import React from 'react';
import { Box, Typography } from '@mui/material';

const TopicDetailPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Тема</Typography>
      <Typography variant="body2" color="text.secondary">Детали темы и её уроки. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default TopicDetailPage;
