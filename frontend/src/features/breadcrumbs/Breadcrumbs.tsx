import React from 'react';
import { Box, Breadcrumbs as MuiBreadcrumbs, Link, Typography } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from '../../shared/i18n/useTranslation';
import { NavigationLabelResolver } from '../../shared/navigation/services/NavigationLabelResolver';
import { getNavigationIndex } from '../../shared/navigation/services/NavigationIndexService';

export const Breadcrumbs: React.FC = React.memo(() => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const crumbs = React.useMemo(() => {
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];
    return index.getBreadcrumbs(location.pathname);
  }, [location.pathname]);

  if (crumbs.length === 0) return null;

  return (
    <Box sx={{ px: { xs: 2, md: 3 }, pt: 1 }}>
      <MuiBreadcrumbs aria-label="breadcrumb" separator="›">
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;

          if (isLast || !crumb.route || !crumb.titleKey) {
            return (
              <Typography
                key={(crumb.titleKey ?? '') + i}
                variant="body2"
                color="text.primary"
                sx={{ fontWeight: isLast ? 600 : 400 }}
              >
                {crumb.titleKey ? NavigationLabelResolver.resolveRaw(crumb.titleKey, t as (key: string) => string) : ''}
              </Typography>
            );
          }

          return (
            <Link
              key={crumb.titleKey + i}
              variant="body2"
              color="text.secondary"
              underline="hover"
              sx={{ cursor: 'pointer' }}
              onClick={() => navigate(crumb.route!)}
            >
              {NavigationLabelResolver.resolveRaw(crumb.titleKey, t as (key: string) => string)}
            </Link>
          );
        })}
      </MuiBreadcrumbs>
    </Box>
  );
});
