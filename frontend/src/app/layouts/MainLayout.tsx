import React, { useState, useCallback } from 'react';
import {
  AppBar,
  Box,
  Drawer,
  IconButton,
  Toolbar,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Menu as MenuIcon } from '@mui/icons-material';
import { useLocation, Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UserMenu } from '../../features/account/components/UserMenu';
import { Sidebar } from '../../features/sidebar/components/Sidebar';
import { tokens } from '../../shared/design-system';
import { useTranslation } from '../../shared/i18n/useTranslation';
import { useSettings } from '../../app/providers/SettingsProvider';
import { getNavigationIndex } from '../../shared/navigation/services/NavigationIndexService';
import { NavigationLabelResolver } from '../../shared/navigation/services/NavigationLabelResolver';

const CUBIC_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const SPRING_SIDEBAR = { type: 'spring' as const, stiffness: 120, damping: 26, mass: 1.3 };

const getDrawerWidth = (collapsed: boolean) =>
  collapsed ? tokens.layout.sidebar.width.collapsed : tokens.layout.sidebar.width.expanded;

export const MainLayout: React.FC = () => {
  const theme = useTheme();
  const isLg = useMediaQuery(theme.breakpoints.up('lg'));
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const location = useLocation();
  const { t } = useTranslation();
  const { settings, updateSettings } = useSettings();
  const collapsed = settings.sidebarCollapsed;

  const [mobileOpen, setMobileOpen] = useState(false);

  const effectiveCollapsed = isLg ? collapsed : true;

  const handleToggleCollapse = useCallback(() => {
    updateSettings({ sidebarCollapsed: !collapsed });
  }, [collapsed, updateSettings]);

  const handleDrawerOpen = useCallback(() => setMobileOpen(true), []);
  const handleDrawerClose = useCallback(() => setMobileOpen(false), []);

  const currentWidth = getDrawerWidth(effectiveCollapsed);

  const displayTitle = React.useMemo(() => {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return '';
    const node = index.getByRoute(location.pathname);
    if (node) {
      return NavigationLabelResolver.resolveLabel(node, t);
    }
    if (location.pathname.startsWith('/profile')) {
      return t('profileMenu.accountSettings');
    }
    return '';
  }, [location.pathname, t]);

  return (
    <Box sx={{ display: 'flex', width: '100%', minHeight: '100vh', backgroundColor: 'background.default', overflow: 'hidden' }}>
        <AppBar
          position="fixed"
          elevation={0}
          sx={(theme) => ({
            width: isMobile ? '100%' : `calc(100% - ${currentWidth}px)`,
            marginLeft: isMobile ? 0 : `${currentWidth}px`,
            zIndex: theme.zIndex.appBar,
            transition: `width 450ms ${CUBIC_EASE}, margin-left 450ms ${CUBIC_EASE}`,
            boxShadow: `0 0 8px ${alpha(theme.palette.primary.main, 0.10)}`,
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 2,
              backgroundColor: theme.palette.primary.main,
              pointerEvents: 'none',
            },
          })}
        >
          <Toolbar sx={{ minHeight: { xs: 56, md: 60 }, px: { xs: 2, md: 4 }, gap: 1 }}>
            {isMobile && (
              <IconButton color="inherit" edge="start" onClick={handleDrawerOpen} sx={{ mr: 0.5 }}><MenuIcon /></IconButton>
            )}
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="h6" sx={{ fontSize: { xs: '0.95rem', md: '1rem' }, fontWeight: 600, lineHeight: 1.2 }}>{displayTitle}</Typography>
            </Box>
            <UserMenu />
          </Toolbar>
        </AppBar>

        {!isMobile ? (
          <Box component="nav" sx={{ width: currentWidth, flexShrink: 0, transition: `width 450ms ${CUBIC_EASE}` }}>
            <Drawer
              variant="permanent"
              open
              sx={{
                '& .MuiDrawer-paper': {
                  boxSizing: 'border-box',
                  width: currentWidth,
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  overflowX: 'hidden',
                  transition: `width 450ms ${CUBIC_EASE}`,
                  boxShadow: '0 4px 12px rgba(0,0,0,.15)',
                },
              }}
            >
              <Sidebar collapsed={effectiveCollapsed} onToggleCollapse={handleToggleCollapse} />
            </Drawer>
          </Box>
        ) : (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={handleDrawerClose}
            sx={{ '& .MuiDrawer-paper': { width: 280, borderRight: '1px solid', borderColor: 'divider' } }}
          >
            <motion.div
              initial={{ x: -40, opacity: 0, scale: 0.985 }}
              animate={{ x: 0, opacity: 1, scale: 1 }}
              exit={{ x: -30, opacity: 0, scale: 0.99 }}
              transition={SPRING_SIDEBAR}
              style={{ height: '100%', width: '100%', filter: 'blur(0px)' }}
            >
              <Sidebar collapsed={effectiveCollapsed} onToggleCollapse={handleToggleCollapse} />
            </motion.div>
          </Drawer>
        )}

      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          overflowX: 'hidden',
          pt: { xs: '72px', md: '76px' },
          pb: tokens.spacing.s5,
          px: { xs: 2, md: 3 },
          transition: `opacity 350ms ease, transform 350ms ease`,
          opacity: isMobile && mobileOpen ? 0.96 : 1,
          transform: isMobile && mobileOpen ? 'scale(0.998)' : 'scale(1)',
        }}
      >
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}
        >
          <Outlet />
        </motion.div>
      </Box>
    </Box>
  );
};
