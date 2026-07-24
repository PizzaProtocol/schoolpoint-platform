import React, { useEffect } from 'react';
import { Box, ListItemButton, ListItemIcon, Tooltip, Typography, useTheme } from '@mui/material';
import { ChevronRight as ChevronRightIcon } from '@mui/icons-material';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { resolveIconWithFallback } from '../services/IconResolver';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { useSidebarState } from '../hooks/useSidebarState';
import { SidebarContent } from './SidebarContent';
import type { NavigationNode } from '../api/navigationApi';

interface GroupRendererProps {
  item: NavigationNode;
  depth: number;
  collapsed: boolean;
}

export const GroupRenderer: React.FC<GroupRendererProps> = React.memo(({ item, depth, collapsed }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const theme = useTheme();
  const { expanded, toggle, set } = useSidebarState(item.code, false);

  const anyChildActive = React.useMemo(() => {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return false;
    const active = index.getByRoute(location.pathname);
    if (!active) return false;
    if (active.code === item.code) return true;
    let currentId = index.getParent(active.id)?.id;
    while (currentId !== undefined) {
      const ancestor = index.getById(currentId);
      if (!ancestor) break;
      if (ancestor.code === item.code) return true;
      currentId = index.getParent(currentId)?.id;
    }
    return false;
  }, [item.code, location.pathname]);

  useEffect(() => {
    if (anyChildActive && !expanded) set(true);
  }, [anyChildActive, expanded, set]);

  const IconComponent = React.useMemo(() => resolveIconWithFallback(item.icon), [item.icon]);
  const label = React.useMemo(() => NavigationLabelResolver.resolveLabel(item, t), [item, t]);

  if (label === null) return null;

  if (collapsed) {
    return (
      <Tooltip title={t(label as any)} placement="right">
        <ListItemButton
          onClick={toggle}
          selected={anyChildActive}
          sx={{ justifyContent: 'center', minHeight: 40, mx: 0.5, borderRadius: 1 }}
        >
          <ListItemIcon sx={{ minWidth: 0, justifyContent: 'center' }}>
            <IconComponent sx={{ fontSize: 20 }} />
          </ListItemIcon>
        </ListItemButton>
      </Tooltip>
    );
  }

  return (
    <Box>
      <ListItemButton
        onClick={toggle}
        selected={anyChildActive}
        aria-expanded={expanded}
        sx={{
          borderRadius: 1,
          mx: 0.5,
          pl: theme.spacing(1.5 + depth * 2),
          pr: 1,
          py: 0.625,
          '&:hover': { bgcolor: 'action.hover' },
          '&.Mui-selected': {
            bgcolor: 'action.selected',
            '&:hover': { bgcolor: 'action.selected' },
          },
          '&.Mui-focusVisible': {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: -2,
          },
        }}
      >
        <ListItemIcon
          sx={{ minWidth: 22, mr: 1, justifyContent: 'center', color: anyChildActive ? 'primary.main' : 'text.secondary' }}
        >
          <IconComponent sx={{ fontSize: 17 }} />
        </ListItemIcon>

        <Typography
          variant="subtitle2"
          sx={{
            flex: 1,
            fontWeight: 600,
            color: anyChildActive ? 'primary.main' : 'text.primary',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {t(label as any)}
        </Typography>

        <motion.div
          animate={{ rotate: expanded ? 90 : 0 }}
          transition={{ duration: 0.2, ease: 'easeInOut' }}
          style={{ display: 'flex' }}
        >
          <ChevronRightIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
        </motion.div>
      </ListItemButton>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            style={{ overflow: 'hidden' }}
          >
            <SidebarContent items={item.children} depth={depth + 1} collapsed={collapsed} />
          </motion.div>
        )}
      </AnimatePresence>
    </Box>
  );
});
