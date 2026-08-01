import React from 'react';
import { Box, Typography } from '@mui/material';

const SuggestionsPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Предложения</Typography>
      <Typography variant="body2" color="text.secondary">Approval workflow. Будет реализовано в Sprint 3.</Typography>
    </Box>
  );
};

export default SuggestionsPage;
