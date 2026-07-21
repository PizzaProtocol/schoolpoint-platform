import React, { useState, useCallback } from 'react';
import {
  Box,
  Typography,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Tooltip,
} from '@mui/material';
import {
  KeyboardArrowDown as ArrowDownIcon,
  WorkspacePremium as WorkspaceIcon,
  SwapHoriz as SwapIcon,
  History as HistoryIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import type { User } from '../../../shared/types';

const R = { inner: 2, chip: '6px' };

interface WorkspaceSwitcherProps {
  collapsed: boolean;
  user: User | null;
}

export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = React.memo(({ collapsed, user }) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const wsTitle = user?.activeWorkspaceTitle;
  const wsId = user?.activeWorkspace;

  const handleOpen = useCallback((e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget), []);
  const handleClose = useCallback(() => setAnchorEl(null), []);

  if (collapsed) {
    if (!wsTitle) return null;
    return (
      <Box sx={{ px: 1, pb: 1 }}>
        <Tooltip title={wsTitle} placement="right">
          <Box
            onClick={handleOpen}
            sx={{ display: 'flex', justifyContent: 'center', cursor: 'pointer', color: 'primary.main' }}
            aria-haspopup="true"
            aria-expanded={Boolean(anchorEl)}
          >
            <WorkspaceIcon sx={{ fontSize: 20 }} />
          </Box>
        </Tooltip>
        <WorkspaceMenu anchorEl={anchorEl} onClose={handleClose} wsTitle={wsTitle} wsId={wsId} />
      </Box>
    );
  }

  return (
    <Box sx={{ px: 1.5, pb: 1 }}>
      <Box
        onClick={handleOpen}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          cursor: 'pointer',
          borderRadius: R.chip,
          px: 1,
          py: 0.5,
          '&:hover': { bgcolor: 'action.hover' },
          '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
        aria-haspopup="true"
        aria-expanded={Boolean(anchorEl)}
      >
        <WorkspaceIcon sx={{ fontSize: 16, color: 'primary.main' }} />
        <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, fontSize: '0.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {wsTitle || 'Workspace'}
        </Typography>
        <ArrowDownIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
      </Box>
      <WorkspaceMenu anchorEl={anchorEl} onClose={handleClose} wsTitle={wsTitle} wsId={wsId} />
    </Box>
  );
});

const R_MENU = { card: 3 };

const WorkspaceMenu: React.FC<{
  anchorEl: HTMLElement | null;
  onClose: () => void;
  wsTitle?: string | null;
  wsId?: string | null;
}> = React.memo(({ anchorEl, onClose, wsTitle, wsId }) => (
  <Menu
    anchorEl={anchorEl}
    open={Boolean(anchorEl)}
    onClose={onClose}
    transformOrigin={{ horizontal: 'left', vertical: 'top' }}
    slotProps={{ paper: { sx: { minWidth: 240, borderRadius: R_MENU.card } } }}
  >
    {wsTitle && (
      <Box sx={{ px: 2, py: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.85rem' }}>{wsTitle}</Typography>
        {wsId && <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>{wsId}</Typography>}
      </Box>
    )}
    <MenuItem onClick={onClose}>
      <ListItemIcon><SwapIcon sx={{ fontSize: 18 }} /></ListItemIcon>
      <ListItemText>Switch workspace</ListItemText>
    </MenuItem>
    <MenuItem onClick={onClose}>
      <ListItemIcon><HistoryIcon sx={{ fontSize: 18 }} /></ListItemIcon>
      <ListItemText>Workspace history</ListItemText>
    </MenuItem>
    <MenuItem onClick={onClose}>
      <ListItemIcon><CloseIcon sx={{ fontSize: 18 }} /></ListItemIcon>
      <ListItemText>Close</ListItemText>
    </MenuItem>
  </Menu>
));
