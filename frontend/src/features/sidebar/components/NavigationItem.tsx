import React from 'react';
import { Box, ListItemButton, ListItemIcon, ListItemText, Tooltip, Chip, useTheme } from '@mui/material';
import { OpenInNew as OpenInNewIcon } from '@mui/icons-material';
import { motion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { resolveIconWithFallback } from '../services/IconResolver';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { useNodeRoute } from '../hooks/useNodeRoute';
import { getNavigationIndex } from '../../../shared/navigation/services';
import type { NavigationNode } from '../api/navigationApi';

const R = { inner: 2 };

interface NavigationItemProps {
  item: NavigationNode;
  depth: number;
  collapsed: boolean;
  isLast?: boolean;
}

export const NavigationItem: React.FC<NavigationItemProps> = React.memo(({ item, depth, collapsed, isLast }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();

  const route = useNodeRoute(item.code);
  const isExternal = item.nodeType === 'external';
  const IconComponent = React.useMemo(() => resolveIconWithFallback(item.icon), [item.icon]);
  const label = React.useMemo(() => NavigationLabelResolver.resolveLabel(item, t), [item, t]);

  const handleClick = React.useCallback(() => {
    if (isExternal && route) {
      window.open(route, '_blank', 'noopener,noreferrer');
      return;
    }
    if (route) {
      navigate(route);
    }
  }, [route, navigate, isExternal]);

  const isActive = React.useMemo(() => {
    if (!route) return false;
    const index = getNavigationIndex();
    const activeNode = index.getByRoute(location.pathname);
    return activeNode?.code === item.code;
  }, [route, location.pathname, item.code]);

  if (label === null) return null;

  if (collapsed) {
    return (
      <Tooltip title={label} placement="right">
        <ListItemButton
          onClick={handleClick}
          selected={isActive}
          aria-current={isActive ? 'page' : undefined}
          sx={{
            justifyContent: 'center',
            minHeight: 38,
            mx: 0.75,
            borderRadius: R.inner,
            color: isActive ? 'primary.main' : 'text.secondary',
            '&.Mui-selected': {
              bgcolor: 'action.selected',
              color: 'primary.main',
              '&:hover': { bgcolor: 'action.selected' },
            },
          }}
        >
          <ListItemIcon sx={{ minWidth: 0, justifyContent: 'center', color: 'inherit' }}>
            <IconComponent sx={{ fontSize: 20 }} />
          </ListItemIcon>
        </ListItemButton>
      </Tooltip>
    );
  }

  return (
    <Box sx={{ position: 'relative' }}>
      {depth > 0 && (
        <Box
          sx={{
            position: 'absolute',
            left: theme.spacing(3.5 + (depth - 1) * 2),
            top: 0,
            bottom: isLast ? '50%' : 0,
            width: 1,
            bgcolor: 'divider',
          }}
        />
      )}

      {depth > 0 && (
        <Box
          sx={{
            position: 'absolute',
            left: theme.spacing(3.5 + (depth - 1) * 2),
            top: '50%',
            width: theme.spacing(2),
            height: 1,
            bgcolor: 'divider',
          }}
        />
      )}

      <ListItemButton
        onClick={handleClick}
        selected={isActive}
        aria-current={isActive ? 'page' : undefined}
        sx={{
          position: 'relative',
          height: 36,
          borderRadius: R.inner,
          mx: 0.75,
          pl: theme.spacing(1.5 + depth * 2),
          pr: 1.5,
          color: isActive ? 'primary.main' : 'text.secondary',
          '&.Mui-selected': {
            bgcolor: 'transparent',
            color: 'primary.main',
            '&:hover': { bgcolor: 'action.hover' },
          },
          '&:hover': {
            bgcolor: 'action.hover',
          },
          '&.Mui-focusVisible': {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: -2,
          },
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: 20,
            mr: 1,
            justifyContent: 'center',
            color: isActive ? 'primary.main' : 'text.secondary',
          }}
        >
          <IconComponent sx={{ fontSize: 16 }} />
        </ListItemIcon>

        <ListItemText
          primary={label}
          primaryTypographyProps={{
            variant: 'body2',
            fontWeight: isActive ? 600 : 400,
            fontSize: '0.825rem',
            noWrap: true,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        />

        {item.badge && (
          <Chip label={item.badge} size="small" sx={{ height: 18, fontSize: '0.6rem', ml: 0.5, borderRadius: R.inner }} />
        )}

        {item.beta && (
          <Chip label="BETA" size="small" color="info" sx={{ height: 16, fontSize: '0.55rem', ml: 0.5, borderRadius: R.inner }} />
        )}

        {item.deprecated && (
          <Chip label="DEPRECATED" size="small" color="warning" sx={{ height: 16, fontSize: '0.55rem', ml: 0.5, borderRadius: R.inner }} />
        )}

        {isExternal && <OpenInNewIcon sx={{ fontSize: 13, ml: 0.5, color: 'text.disabled' }} />}
      </ListItemButton>

      {isActive && (
        <motion.div
          layoutId="active-indicator"
          style={{
            position: 'absolute',
            left: 0,
            top: '12%',
            bottom: '12%',
            width: 3,
            borderRadius: '0 2px 2px 0',
            backgroundColor: theme.palette.primary.main,
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        />
      )}
    </Box>
  );
});
