import React from 'react';
import { Box, Typography } from '@mui/material';

const ScenariosListPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Сценарии</Typography>
      <Typography variant="body2" color="text.secondary">Сценарии уроков. Будет реализовано в Sprint 2.</Typography>
    </Box>
  );
};

export default ScenariosListPage;
