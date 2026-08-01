import React from 'react';
import { Box, Typography } from '@mui/material';

const DraftsPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Черновики</Typography>
      <Typography variant="body2" color="text.secondary">Единая очередь черновиков. Будет реализовано в Sprint 3.</Typography>
    </Box>
  );
};

export default DraftsPage;
