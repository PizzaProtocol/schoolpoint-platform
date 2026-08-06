import React from 'react';
import { Box, IconButton, Typography, Tooltip, Divider, useTheme } from '@mui/material';
import { KeyboardArrowUp as CollapseIcon } from '@mui/icons-material';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { useSidebarState } from '../hooks/useSidebarState';
import { SidebarContent } from './SidebarContent';
import type { NavigationNode } from '../api/navigationApi';

interface ModuleRendererProps {
  item: NavigationNode;
  collapsed: boolean;
}

export const ModuleRenderer: React.FC<ModuleRendererProps> = React.memo(({ item, collapsed }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const { expanded, toggle } = useSidebarState(item.code, true);
  const label = React.useMemo(() => NavigationLabelResolver.resolveLabel(item, t), [item, t]);

  if (label === null) return null;

  if (collapsed) {
    return (
      <Box sx={{ my: 1.5 }}>
        <Tooltip title={label} placement="right">
          <Box sx={{ mx: 1.5, height: 1, bgcolor: 'divider' }} />
        </Tooltip>
      </Box>
    );
  }

  return (
    <Box sx={{ pt: theme.spacing(2), pb: theme.spacing(1.5) }}>
      <Box sx={{ px: 2, mb: 0.5 }}>
        <Divider sx={{ mb: 1 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
          <Typography
            variant="overline"
            sx={{
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: 'text.secondary',
              lineHeight: 1.2,
            }}
          >
            {label}
          </Typography>
          <IconButton
            onClick={toggle}
            size="small"
            aria-label={expanded ? t('navigation.collapseModule') : t('navigation.expandModule')}
            sx={{ width: 24, height: 24, color: 'text.disabled' }}
          >
            <motion.div
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
            >
              <CollapseIcon sx={{ fontSize: 18 }} />
            </motion.div>
          </IconButton>
        </Box>
      </Box>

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
            <SidebarContent items={item.children} depth={0} collapsed={collapsed} />
          </motion.div>
        )}
      </AnimatePresence>
    </Box>
  );
});
