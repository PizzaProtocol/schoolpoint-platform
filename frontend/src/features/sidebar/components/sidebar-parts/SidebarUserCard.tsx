import React, { useState, useCallback, useMemo } from 'react';
import {
  Avatar,
  Box,
  Chip,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Logout as LogoutIcon,
  Person as PersonIcon,
  Settings as SettingsIcon,
  SwapHoriz as SwapHorizIcon,
  Circle as CircleIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { User } from '../../../../shared/types';
import { getUserDisplayName } from '../../../../shared/utils/userHelpers';

const R = { card: 3, inner: 2, chip: '6px' };

interface SidebarUserCardProps {
  collapsed: boolean;
  user: User | null;
  initials: string;
  onLogout: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  online: 'success.main',
  busy: 'error.main',
  away: 'warning.main',
  offline: 'text.disabled',
};

type TFunction = (key: string) => string;

function formatLogin(dateStr: string | undefined | null, t: TFunction): string {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / 86400000);
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (diffDays === 0) return `${t('common.today')}, ${time}`;
    if (diffDays === 1) return `${t('common.yesterday')}, ${time}`;
    return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + time;
  } catch {
    return '';
  }
}

const UserStatusDot: React.FC<{ user: User | null }> = React.memo(({ user }) => {
  const status = user?.userStatus?.toLowerCase() ?? '';
  const color = STATUS_COLORS[status];
  if (!color) return null;

  return <CircleIcon sx={{ fontSize: 8, color, flexShrink: 0 }} />;
});

const UserRoleLine: React.FC<{ user: User | null }> = React.memo(({ user }) => {
  const role = user?.primaryRoleTitle;
  if (!role) return null;

  return (
    <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary', fontSize: '0.8rem' }}>
      {role}
    </Typography>
  );
});

const OrganizationLine: React.FC<{ user: User | null }> = React.memo(({ user }) => {
  const org = user?.organizationName;
  if (!org) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <UserStatusDot user={user} />
      <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.775rem' }}>
        {org}
      </Typography>
    </Box>
  );
});

const WorkspaceChip: React.FC<{ user: User | null }> = React.memo(({ user }) => {
  const ws = user?.activeWorkspaceTitle;
  if (!ws) return null;

  return (
    <Chip
      label={ws}
      size="small"
      variant="outlined"
      sx={{
        height: 20,
        fontSize: '0.65rem',
        fontWeight: 600,
        borderRadius: R.chip,
        borderColor: 'primary.main',
        color: 'primary.main',
        '& .MuiChip-label': { px: 0.75 },
      }}
    />
  );
});

export const SidebarUserCard: React.FC<SidebarUserCardProps> = React.memo(({ collapsed, user, initials, onLogout }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleOpenMenu = useCallback((e: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(e.currentTarget);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const handleNavigation = useCallback(
    (path: string) => {
      setAnchorEl(null);
      navigate(path);
    },
    [navigate],
  );

  const userMenuItems = useMemo(
    () => [
      { icon: PersonIcon, label: t('profileMenu.myProfile'), path: '/profile' },
      { icon: SettingsIcon, label: t('profileMenu.settings'), path: '/profile/preferences' },
      { icon: SwapHorizIcon, label: t('profileMenu.switchWorkspace'), path: '/profile/workspaces' },
    ],
    [t],
  );

  if (!user) return null;

  if (collapsed) {
    const tooltipContent = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, py: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{user.displayName || user.username}</Typography>
        {user.primaryRoleTitle && <Typography variant="caption" color="text.secondary">{user.primaryRoleTitle}</Typography>}
        {user.organizationName && <Typography variant="caption" color="text.secondary">{user.organizationName}</Typography>}
        {user.activeWorkspaceTitle && <Typography variant="caption" color="primary">{user.activeWorkspaceTitle}</Typography>}
        {formatLogin(user.lastLoginAt, t as TFunction) && <Typography variant="caption" color="text.disabled">{formatLogin(user.lastLoginAt, t as TFunction)}</Typography>}
      </Box>
    );

    return (
      <Box sx={{ flexShrink: 0, borderTop: '1px solid', borderColor: 'divider', py: 0.75 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
          <Tooltip title={tooltipContent} placement="right" arrow>
            <Avatar
              src={user.avatarUrl ?? undefined}
              onClick={handleOpenMenu}
              sx={{ width: 28, height: 28, fontSize: '0.65rem', bgcolor: 'primary.main', fontWeight: 600, cursor: 'pointer' }}
              aria-haspopup="true"
              aria-expanded={Boolean(anchorEl)}
            >
              {!user.avatarUrl && initials}
            </Avatar>
          </Tooltip>
          <Tooltip title={t('common.logout')} placement="right">
            <Box
              component="button"
              onClick={onLogout}
              sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: 28, height: 28, borderRadius: R.chip, border: 'none', bgcolor: 'transparent', color: 'text.disabled', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover', color: 'text.secondary' } }}
              aria-label={t('common.logout')}
            >
              <LogoutIcon sx={{ fontSize: 14 }} />
            </Box>
          </Tooltip>
        </Box>

        <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleCloseMenu} transformOrigin={{ horizontal: 'left', vertical: 'top' }} slotProps={{ paper: { sx: { minWidth: 200, borderRadius: R.card } } }}>
          {userMenuItems.map((item) => (
            <MenuItem key={item.path} onClick={() => handleNavigation(item.path)}>
              <ListItemIcon><item.icon sx={{ fontSize: 18 }} /></ListItemIcon>
              <ListItemText>{item.label}</ListItemText>
            </MenuItem>
          ))}
          <Divider />
          <MenuItem onClick={() => { setAnchorEl(null); onLogout(); }}>
            <ListItemIcon><LogoutIcon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>{t('common.logout')}</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
    );
  }

  return (
    <Box sx={{ flexShrink: 0, borderTop: '1px solid', borderColor: 'divider', px: 1.25, py: 0.75 }}>
      <Paper
        elevation={0}
        onClick={handleOpenMenu}
        sx={{
          borderRadius: R.card,
          p: 0.75,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'transparent',
          cursor: 'pointer',
          transition: 'box-shadow 200ms ease',
          '&:hover': { boxShadow: 1, bgcolor: 'action.hover' },
        }}
        aria-haspopup="true"
        aria-expanded={Boolean(anchorEl)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Avatar
            src={user?.avatarUrl ?? undefined}
            sx={{ width: 28, height: 28, fontSize: '0.7rem', bgcolor: 'primary.main', fontWeight: 700, flexShrink: 0 }}
          >
            {!user?.avatarUrl && initials}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '0.8rem', lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {getUserDisplayName(user)}
              </Typography>
              {user?.activeWorkspaceTitle && <WorkspaceChip user={user} />}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <UserRoleLine user={user} />
              <OrganizationLine user={user} />
            </Box>
          </Box>
          <Box
            component="button"
            onClick={(e) => { e.stopPropagation(); onLogout(); }}
            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: R.chip, border: 'none', bgcolor: 'transparent', color: 'text.disabled', cursor: 'pointer', flexShrink: 0, '&:hover': { bgcolor: 'action.hover', color: 'text.secondary' } }}
            aria-label={t('common.logout')}
          >
            <LogoutIcon sx={{ fontSize: 12 }} />
          </Box>
        </Box>
      </Paper>

      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleCloseMenu} transformOrigin={{ horizontal: 'right', vertical: 'bottom' }} anchorOrigin={{ horizontal: 'right', vertical: 'top' }} slotProps={{ paper: { sx: { minWidth: 220, borderRadius: R.card } } }}>
        {userMenuItems.map((item) => (
          <MenuItem key={item.path} onClick={() => handleNavigation(item.path)}>
            <ListItemIcon><item.icon sx={{ fontSize: 18 }} /></ListItemIcon>
            <ListItemText>{item.label}</ListItemText>
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={() => { setAnchorEl(null); onLogout(); }}>
          <ListItemIcon><LogoutIcon sx={{ fontSize: 18 }} /></ListItemIcon>
          <ListItemText>{t('common.logout')}</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
});
