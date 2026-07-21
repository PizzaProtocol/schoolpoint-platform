import React, { useEffect, useRef } from 'react';
import { Box, Skeleton, Alert, Button, Typography } from '@mui/material';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../../app/providers/AuthProvider';
import { useNavigationStore } from '../store/navigationStore';
import { navigationService } from '../service/navigationService';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { SidebarHeader } from './sidebar-parts/SidebarHeader';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { SidebarSearch } from './SidebarSearch';
import { FavoritesSection } from './FavoritesSection';
import { RecentSection } from './RecentSection';
import { SidebarContent } from './SidebarContent';
import { SidebarUserCard } from './sidebar-parts/SidebarUserCard';
import { getUserInitials } from '../../../shared/utils/userHelpers';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const R = { inner: 2 };

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggleCollapse }) => {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const location = useLocation();

  const tree = useNavigationStore((s) => s.tree);
  const loading = useNavigationStore((s) => s.loading);
  const loaded = useNavigationStore((s) => s.loaded);
  const error = useNavigationStore((s) => s.error);
  const loadNavigation = useNavigationStore((s) => s.loadNavigation);
  const setWorkspace = useNavigationStore((s) => s.setWorkspace);
  const clearNavigation = useNavigationStore((s) => s.clearNavigation);

  console.log('[SIDEBAR] render, loaded:', loaded, 'tree length:', tree.length, 'hasDev:', tree.some(n => n.target === 'DEVELOPER' || n.code === 'developer'));

  useEffect(() => {
    if (!loaded && !loading) {
      const m = location.pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
      loadNavigation(m?.[1]);
    }
  }, [loaded, loading, loadNavigation, location.pathname]);

  const prevWorkspace = useRef<string | undefined>(undefined);

  useEffect(() => {
    const m = location.pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
    const ws = m?.[1];
    if (ws && ws !== prevWorkspace.current) {
      prevWorkspace.current = ws;
      setWorkspace(ws);
    }
  }, [location.pathname, setWorkspace]);

  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState !== 'visible') return;
      const version = useNavigationStore.getState().version;
      if (version === null) return;
      const hasUpdate = await navigationService.checkVersionUpdate(version);
      if (hasUpdate) {
        useNavigationStore.getState().refreshNavigation();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const initials = React.useMemo(
    () => user ? getUserInitials(user) || 'U' : 'U',
    [user],
  );

  const renderSkeleton = () => (
    <Box sx={{ p: 2 }}>
      <Skeleton variant="rounded" height={24} sx={{ mb: 2 }} />
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} variant="rounded" height={28} sx={{ mb: 1 }} />
      ))}
    </Box>
  );

  const renderNavigation = () => {
    if (loading && !loaded) return renderSkeleton();

    if (error) {
      return (
        <Box sx={{ p: 2, textAlign: 'center' }}>
          <Alert severity="error" sx={{ mb: 2, borderRadius: R.inner }}>{error}</Alert>
          <Button variant="outlined" size="small" onClick={() => {
            const m = location.pathname.match(/^\/(system|admin|content|teacher|student|parent)/);
            loadNavigation(m?.[1]);
          }}>
            {t('common.retry')}
          </Button>
        </Box>
      );
    }

    if (loaded && tree.length === 0) {
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', px: 3 }}>
          <Typography variant="body2" color="text.secondary" textAlign="center">
            {t('common.noAvailableSections' as any)}
          </Typography>
        </Box>
      );
    }

    return <SidebarContent items={tree} depth={0} collapsed={collapsed} />;
  };

  return (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'background.paper',
        overflow: 'hidden',
        position: 'relative',
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          bgcolor: 'primary.main',
          opacity: 0.5,
          zIndex: 1,
        },
      }}
    >
      <Box sx={{ flexShrink: 0 }}>
        <SidebarHeader collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
        {!loading && <WorkspaceSwitcher collapsed={collapsed} user={user} />}
        {!collapsed && !loading && <SidebarSearch collapsed={collapsed} />}
        {!loading && <FavoritesSection collapsed={collapsed} />}
        {!loading && <RecentSection collapsed={collapsed} />}
      </Box>

      <Box
        component="nav"
        role="navigation"
        aria-label={NavigationLabelResolver.resolveRaw('navigation.main', t)}
        sx={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          minHeight: 0,
          '&::-webkit-scrollbar': { width: 4 },
          '&::-webkit-scrollbar-track': { bgcolor: 'transparent' },
          '&::-webkit-scrollbar-thumb': { borderRadius: 2, bgcolor: 'action.hover', '&:hover': { bgcolor: 'action.selected' } },
        }}
      >
        {renderNavigation()}
      </Box>

      {!loading && (
        <SidebarUserCard
          collapsed={collapsed}
          user={user}
          initials={initials}
          onLogout={() => {
            clearNavigation();
            void logout();
          }}
        />
      )}
    </Box>
  );
};
