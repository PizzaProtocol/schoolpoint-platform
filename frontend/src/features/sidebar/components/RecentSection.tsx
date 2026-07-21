import React, { useMemo, useCallback } from 'react';
import { Box, Typography, ListItemButton, ListItemIcon, ListItemText, Tooltip } from '@mui/material';
import { History as HistoryIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationHistoryService } from '../../../shared/navigation/services/NavigationHistoryService';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { resolveIconWithFallback } from '../services/IconResolver';

const R = { inner: 2, chip: '6px' };

interface RecentSectionProps {
  collapsed: boolean;
}

export const RecentSection: React.FC<RecentSectionProps> = React.memo(({ collapsed }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const recent = useMemo(() => {
    const entries = NavigationHistoryService.list();
    if (entries.length === 0) return [];
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];
    return entries
      .map((e) => ({ node: index.getByCode(e.featureCode), entry: e }))
      .filter((n): n is { node: NonNullable<typeof n.node>; entry: typeof n.entry } => n.node !== undefined)
      .slice(0, 10);
  }, []);

  const handleClick = useCallback(
    (route: string | undefined | null) => {
      if (route) navigate(route);
    },
    [navigate],
  );

  if (recent.length === 0) return null;

  if (collapsed) {
    return (
      <Box sx={{ px: 1, pb: 1 }}>
        <Tooltip title={t('navigation.recent' as any) || 'Recent'} placement="right">
          <Box sx={{ display: 'flex', justifyContent: 'center', color: 'text.secondary' }}>
            <HistoryIcon sx={{ fontSize: 18 }} />
          </Box>
        </Tooltip>
      </Box>
    );
  }

  return (
    <Box sx={{ px: 1.5, pb: 0.5 }}>
      <Typography
        variant="caption"
        sx={{ display: 'block', px: 0.5, mb: 0.25, fontWeight: 600, color: 'text.disabled', textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.6rem' }}
      >
        {t('navigation.recent' as any) || 'Recent'}
      </Typography>
      {recent.map(({ node }) => (
        <ListItemButton
          key={node.code}
          onClick={() => handleClick(node.resolvedRoute)}
          sx={{ borderRadius: R.inner, height: 32, px: 1, '&:hover': { bgcolor: 'action.hover' } }}
        >
          <ListItemIcon sx={{ minWidth: 22, mr: 1, justifyContent: 'center', color: 'text.secondary' }}>
            {React.createElement(resolveIconWithFallback(node.icon), { sx: { fontSize: 15 } })}
          </ListItemIcon>
          <ListItemText
            primary={NavigationLabelResolver.resolveLabel(node, t)}
            primaryTypographyProps={{ variant: 'body2', fontSize: '0.8rem', noWrap: true }}
          />
        </ListItemButton>
      ))}
    </Box>
  );
});
