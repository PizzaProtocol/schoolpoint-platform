import React from 'react';
import { Box, Breadcrumbs as MuiBreadcrumbs, Link, Typography } from '@mui/material';
import { NavigateNext as NavigateNextIcon } from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_ROUTES } from '../../../app/router/routes';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useEducationSystemRoute } from '../context/EducationSystemRouteContext';

const PAGE_LABELS: Record<string, string> = {
  'learning-areas': 'Образовательные области',
  'subject-types': 'Типы предметов',
  subjects: 'Предметы',
  curriculum: 'Учебные планы',
  programs: 'Образовательные программы',
};

export const EducationSystemBreadcrumbs: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { educationSystem } = useEducationSystemRoute();

  const pathParts = location.pathname.split('/').filter(Boolean);
  const lastSegment = pathParts[pathParts.length - 1] ?? '';
  const currentLabel = PAGE_LABELS[lastSegment] ?? '';

  return (
    <Box sx={{ mb: 1 }}>
      <MuiBreadcrumbs
        separator={<NavigateNextIcon sx={{ fontSize: 14, color: 'text.disabled' }} />}
        aria-label="breadcrumb"
      >
        <Link
          underline="hover"
          color="text.secondary"
          sx={{ fontSize: '0.8125rem', cursor: 'pointer' }}
          onClick={(e) => { e.preventDefault(); navigate(ADMIN_ROUTES.referenceEducationSystems); }}
        >
          {t('educationSystems.title')}
        </Link>
        {educationSystem && (
          <Link
            underline="hover"
            color={currentLabel ? 'text.secondary' : 'text.primary'}
            sx={{ fontSize: '0.8125rem', cursor: 'pointer', fontWeight: currentLabel ? 400 : 500 }}
            onClick={(e) => { e.preventDefault(); navigate(`${ADMIN_ROUTES.educationSystems}/${educationSystem.id}`); }}
          >
            {educationSystem.name}
          </Link>
        )}
        {currentLabel && (
          <Typography color="text.primary" sx={{ fontSize: '0.8125rem', fontWeight: 500 }}>
            {currentLabel}
          </Typography>
        )}
      </MuiBreadcrumbs>
    </Box>
  );
};