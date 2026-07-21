import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Box, Tabs, Tab } from '@mui/material';

const TABS = [
  { label: 'Session', path: '/system/developer' },
  { label: 'Archived Users', path: '/system/developer/archived' },
];

export const DeveloperLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const currentTab = TABS.findIndex((t) => location.pathname === t.path);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5, pb: 2 }}>
      <Tabs
        value={currentTab >= 0 ? currentTab : 0}
        onChange={(_, index) => navigate(TABS[index].path)}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        {TABS.map((tab) => (
          <Tab key={tab.path} label={tab.label} />
        ))}
      </Tabs>
      <Outlet />
    </Box>
  );
};
