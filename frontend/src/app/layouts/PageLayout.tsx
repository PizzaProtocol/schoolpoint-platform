import React from 'react';
import { Box } from '@mui/material';
import { Outlet } from 'react-router-dom';

export const PageLayout: React.FC = () => (
  <Box sx={{ px: { xs: 2, md: 4, lg: 6 }, width: '100%', display: 'flex', flexDirection: 'column', flex: 1 }}>
    <Outlet />
  </Box>
);
