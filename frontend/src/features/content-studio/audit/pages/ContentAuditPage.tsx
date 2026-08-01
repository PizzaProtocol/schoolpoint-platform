import React from 'react';
import { Box, Typography } from '@mui/material';

const ContentAuditPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>История изменений</Typography>
      <Typography variant="body2" color="text.secondary">Audit контента. Будет реализовано в Sprint 3.</Typography>
    </Box>
  );
};

export default ContentAuditPage;
