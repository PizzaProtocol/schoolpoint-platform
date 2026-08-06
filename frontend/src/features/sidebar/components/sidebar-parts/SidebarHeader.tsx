import React from 'react';
import { Box, IconButton, Typography } from '@mui/material';
import { ChevronLeft as ChevronLeftIcon, ChevronRight as ChevronRightIcon } from '@mui/icons-material';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import { LogoMark, tokens } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

const R = { inner: 2, chip: '6px' };

interface SidebarHeaderProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({ collapsed, onToggleCollapse }) => {
  const location = useLocation();
  const { t } = useTranslation();
  const workspaceRoot = '/' + location.pathname.split('/')[1];

  return (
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
      <Box
        component={Link}
        to={workspaceRoot}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: collapsed ? 0 : 1.5,
          minWidth: 0,
          textDecoration: 'none',
          color: 'inherit',
          borderRadius: 1,
          '&:hover': { bgcolor: 'action.hover' },
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        }}
        aria-label={t('navigation.goHome')}
      >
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
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
        aria-label={collapsed ? t('navigation.expandSidebar') : t('navigation.collapseSidebar')}
      >
        {collapsed ? <ChevronRightIcon sx={{ fontSize: 18 }} /> : <ChevronLeftIcon sx={{ fontSize: 18 }} />}
      </IconButton>
    </Box>
  );
};
