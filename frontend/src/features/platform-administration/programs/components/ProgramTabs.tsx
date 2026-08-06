import React, { type SyntheticEvent } from 'react';
import { Box, Tabs, Tab } from '@mui/material';
import { tokens } from '../../../../shared/design-system';

export interface ProgramTabItem {
  id: string;
  label: string;
}

interface ProgramTabsProps {
  tabs: readonly ProgramTabItem[];
  value: string;
  onChange: (event: SyntheticEvent, newValue: string) => void;
  mb?: number;
}

export const ProgramTabs: React.FC<ProgramTabsProps> = ({
  tabs,
  value,
  onChange,
  mb = tokens.spacing.s3,
}) => {
  return (
    <Box
      sx={{
        borderBottom: '1px solid',
        borderColor: 'divider',
        mb,
        width: '100%',
      }}
    >
      <Tabs
        value={value}
        onChange={onChange}
        textColor="inherit"
        variant="scrollable"
        scrollButtons="auto"
        sx={{
          minHeight: 36,
          '& .MuiTabs-indicator': {
            backgroundColor: 'primary.main',
            height: 2,
          },
          '& .MuiTab-root': {
            minHeight: 36,
            textTransform: 'none',
            fontWeight: 500,
            fontSize: '0.875rem',
            color: 'text.secondary',
            px: 2,
            pb: 1,
            '&.Mui-selected': {
              color: 'text.primary',
              fontWeight: 600,
            },
          },
        }}
      >
        {tabs.map((tab) => (
          <Tab key={tab.id} value={tab.id} label={tab.label} />
        ))}
      </Tabs>
    </Box>
  );
}