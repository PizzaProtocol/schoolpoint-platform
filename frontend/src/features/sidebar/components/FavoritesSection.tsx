import React, { useMemo, useCallback } from 'react';
import { Box, Typography, ListItemButton, ListItemIcon, ListItemText, Tooltip } from '@mui/material';
import { Star as StarIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationFavoritesService } from '../../../shared/navigation/services/NavigationFavoritesService';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { resolveIconWithFallback } from '../services/IconResolver';

const R = { inner: 2, chip: '6px' };

interface FavoritesSectionProps {
  collapsed: boolean;
}

export const FavoritesSection: React.FC<FavoritesSectionProps> = React.memo(({ collapsed }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const favorites = useMemo(() => {
    const codes = NavigationFavoritesService.list();
    if (codes.length === 0) return [];
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];
    return codes
      .map((c) => index.getByCode(c))
      .filter((n): n is NonNullable<typeof n> => n !== undefined)
      .slice(0, 10);
  }, []);

  const handleClick = useCallback(
    (route: string | undefined | null) => {
      if (route) navigate(route);
    },
    [navigate],
  );

  if (favorites.length === 0) return null;

  if (collapsed) {
    return (
      <Box sx={{ px: 1, pb: 1 }}>
        <Tooltip title={t('navigation.favorites' as any) || 'Favorites'} placement="right">
          <Box sx={{ display: 'flex', justifyContent: 'center', color: 'warning.main' }}>
            <StarIcon sx={{ fontSize: 18 }} />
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
        {t('navigation.favorites' as any) || 'Favorites'}
      </Typography>
      {favorites.map((node) => (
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
