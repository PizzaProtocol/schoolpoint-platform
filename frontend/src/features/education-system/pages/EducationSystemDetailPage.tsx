import React from 'react';
import {
  Alert, Box, Button, Typography, Card, CardContent, CardActions, CircularProgress, Grid,
} from '@mui/material';
import { OpenInNew as OpenIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { ROUTES } from '../../../app/router/routes';
import { EducationSystemBreadcrumbs } from '../components/EducationSystemBreadcrumbs';
import { EducationSystemRouteProvider, useEducationSystemRoute } from '../context/EducationSystemRouteContext';

interface SectionCardConfig {
  key: string;
  title: string;
  description: string;
  path: string;
  href?: string;
}

const SECTIONS: SectionCardConfig[] = [
  {
    key: 'learning-areas',
    title: 'Образовательные области',
    description: 'Управление образовательными областями',
    path: 'learning-areas',
  },
  {
    key: 'subject-types',
    title: 'Типы предметов',
    description: 'Управление типами предметов',
    path: 'subject-types',
  },
  {
    key: 'subjects',
    title: 'Предметы',
    description: 'Управление предметами',
    path: 'subjects',
  },
  {
    key: 'curriculum',
    title: 'Учебные планы',
    description: 'Управление учебными планами',
    path: 'curriculum',
    href: `${ROUTES.content}/programs`,
  },
  {
    key: 'programs',
    title: 'Образовательные программы',
    description: 'Управление образовательными программами',
    path: 'programs',
    href: `${ROUTES.content}/programs`,
  },
];

const EducationSystemDetailInner: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { educationSystem, isLoading, isError, educationSystemId } = useEducationSystemRoute();

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isError || !educationSystem) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <EducationSystemBreadcrumbs />
        <Alert severity="error" sx={{ borderRadius: 1.5 }}>
          {t('educationSystems.errorLoad')}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <EducationSystemBreadcrumbs />
      <Typography variant="h4" sx={{ fontWeight: 600 }}>
        {educationSystem.name}
      </Typography>
      {educationSystem.description && (
        <Typography variant="body1" color="text.secondary">
          {educationSystem.description}
        </Typography>
      )}
      <Grid container spacing={2} sx={{ mt: 1 }}>
        {SECTIONS.map((section) => (
          <Grid item xs={12} sm={6} md={4} key={section.key}>
            <Card sx={{ borderRadius: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flex: 1 }}>
                <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>
                  {section.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {section.description}
                </Typography>
              </CardContent>
              <CardActions sx={{ px: 2, pb: 2 }}>
                <Button
                  size="small"
                  variant="outlined"
                  endIcon={<OpenIcon />}
                  onClick={() => navigate(
                    section.href ?? `${ROUTES.admin}/education-systems/${educationSystemId}/${section.path}`,
                  )}
                >
                  Открыть
                </Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export const EducationSystemDetailPage: React.FC = () => (
  <EducationSystemRouteProvider>
    <EducationSystemDetailInner />
  </EducationSystemRouteProvider>
);