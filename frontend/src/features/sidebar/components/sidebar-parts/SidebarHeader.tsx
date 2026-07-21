import React from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import { ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon } from '@mui/icons-material';
import { AnimatePresence, motion } from 'framer-motion';
import { LogoMark, tokens } from '../../../../shared/design-system';

const R = { inner: 2, chip: '6px' };

interface SidebarHeaderProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({ collapsed, onToggleCollapse }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      px: collapsed ? 0.5 : 2,
      height: tokens.layout.appBarHeight,
      flexShrink: 0,
    }}
  >
    <Box sx={{ display: 'flex', alignItems: 'center', gap: collapsed ? 0 : 1.5, minWidth: 0 }}>
      <LogoMark size={28} showWordmark={false} />
      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '0.95rem', whiteSpace: 'nowrap', letterSpacing: '-0.01em' }}>
              SchoolPoint
            </Typography>
          </motion.div>
        )}
      </AnimatePresence>
    </Box>
    <IconButton
      onClick={onToggleCollapse}
      size="small"
      sx={{
        width: 28,
        height: 28,
        borderRadius: R.chip,
        color: 'text.disabled',
        '&:hover': { bgcolor: 'action.hover', color: 'text.secondary' },
      }}
    >
      {collapsed ? <ChevronRightIcon sx={{ fontSize: 18 }} /> : <ChevronLeftIcon sx={{ fontSize: 18 }} />}
    </IconButton>
  </Box>
);
