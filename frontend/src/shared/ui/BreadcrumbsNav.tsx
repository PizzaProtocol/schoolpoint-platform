import React from 'react';
import { Box, Typography, Breadcrumbs as MuiBreadcrumbs, Link } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { NavigateNext as NavigateNextIcon } from '@mui/icons-material';
import { useTranslation } from '../i18n/useTranslation';

interface BreadcrumbSegment {
  label: string;
  path: string | null;
}

const SEGMENT_KEYS: Record<string, string> = {
  dashboard: 'breadcrumbs.dashboard',
  users: 'breadcrumbs.users',
  settings: 'breadcrumbs.settings',
  profile: 'breadcrumbs.profile',
  general: 'breadcrumbs.general',
  contacts: 'breadcrumbs.contacts',
  security: 'breadcrumbs.security',
  preferences: 'breadcrumbs.preferences',
  notifications: 'breadcrumbs.notifications',
  smtp: 'breadcrumbs.smtp',
  integrations: 'breadcrumbs.integrations',
  'feature-flags': 'breadcrumbs.feature-flags',
  organization: 'breadcrumbs.organization',
  administrators: 'breadcrumbs.administrators',
  'system-health': 'breadcrumbs.system-health',
};

const getKey = (segment: string): string =>
  SEGMENT_KEYS[segment] ?? `breadcrumbs.${segment}`;

const buildBreadcrumbs = (pathname: string): BreadcrumbSegment[] => {
  const parts = pathname.split('/').filter(Boolean);
  const result: BreadcrumbSegment[] = [
    { label: 'breadcrumbs.administration', path: '/dashboard' },
  ];

  let current = '';
  for (let i = 0; i < parts.length; i++) {
    current += `/${parts[i]}`;
    const isLast = i === parts.length - 1;
    result.push({
      label: getKey(parts[i]),
      path: isLast ? null : current,
    });
  }

  return result;
};

interface BreadcrumbsNavProps {
  pathname: string;
}

export const BreadcrumbsNav: React.FC<BreadcrumbsNavProps> = ({ pathname }) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const crumbs = buildBreadcrumbs(pathname);

  if (crumbs.length <= 1) return null;

  return (
    <Box sx={{ mb: 1 }}>
      <MuiBreadcrumbs
        separator={<NavigateNextIcon sx={{ fontSize: 14, color: 'text.disabled' }} />}
        aria-label="breadcrumb"
      >
        {crumbs.map((crumb) =>
          crumb.path ? (
            <Link
              key={crumb.path}
              underline="hover"
              color="text.secondary"
              href="#"
              onClick={(e) => { e.preventDefault(); navigate(crumb.path!); }}
              sx={{ fontSize: '0.8125rem', cursor: 'pointer' }}
            >
              {t(crumb.label as 'breadcrumbs.dashboard')}
            </Link>
          ) : (
            <Typography
              key={crumb.label}
              color="text.primary"
              sx={{ fontSize: '0.8125rem', fontWeight: 500 }}
            >
              {t(crumb.label as 'breadcrumbs.dashboard')}
            </Typography>
          ),
        )}
      </MuiBreadcrumbs>
    </Box>
  );
};
