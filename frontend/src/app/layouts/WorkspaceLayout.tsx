import React, { useMemo, useCallback, Suspense } from 'react';
import { AppBar, Box, Drawer, Toolbar, Typography, alpha } from '@mui/material';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UserMenu } from '../../features/account/components/UserMenu';
import { Sidebar } from '../../features/sidebar/components/Sidebar';
import { tokens } from '../../shared/design-system';
import { useSettings } from '../../app/providers/SettingsProvider';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';
import { PageLoader } from './PageLoader';
interface WorkspaceLayoutProps {
  titleKey: string;
  children: React.ReactNode;
}

const CUBIC_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

const getDrawerWidth = (collapsed: boolean) =>
  collapsed ? tokens.layout.sidebar.width.collapsed : tokens.layout.sidebar.width.expanded;

export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  titleKey,
  children,
}) => {
  const location = useLocation();
  const { t } = useTranslation();
  const { settings, updateSettings } = useSettings();
  const collapsed = settings.sidebarCollapsed;

  const handleToggleCollapse = useCallback(() => {
    updateSettings({ sidebarCollapsed: !collapsed });
  }, [collapsed, updateSettings]);

  const currentWidth = useMemo(() => getDrawerWidth(collapsed), [collapsed]);

  const displayTitle = useMemo(
    () => t(titleKey as TranslationKeys),
    [t, titleKey],
  );

  return (
    <Box sx={{ display: 'flex', width: '100%', minHeight: '100vh', backgroundColor: 'background.default', overflow: 'hidden' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={(theme) => ({
          width: `calc(100% - ${currentWidth}px)`,
          marginLeft: `${currentWidth}px`,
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
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontSize: { xs: '0.95rem', md: '1rem' }, fontWeight: 600 }}>
              {displayTitle}
            </Typography>
          </Box>
          <UserMenu />
        </Toolbar>
      </AppBar>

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
              boxShadow: '2px 0 12px rgba(0,0,0,0.08)',
            },
          }}
        >
            <Sidebar collapsed={collapsed} onToggleCollapse={handleToggleCollapse} />
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          overflowX: 'hidden',
          pt: { xs: '72px', md: '76px' },
          pb: `${tokens.spacing.s5}px`,
          px: { xs: 2, md: 3 },
        }}
      >
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}
        >
          {/* Suspense lives HERE (not above WorkspaceRouter): a suspending lazy
              chunk swaps only the outlet content with the loader — the layout,
              the guards and the editor subtree stay mounted. A boundary above
              the router unmounted the whole workspace tree on every suspend. */}
          <Suspense fallback={<PageLoader />}>{children}</Suspense>
        </motion.div>
      </Box>
    </Box>
  );
};
