import React, { type ReactNode } from 'react';
import { Alert, Box, Typography, CircularProgress } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { EducationSystemRouteProvider, useEducationSystemRoute } from '../context/EducationSystemRouteContext';
import { EducationSystemBreadcrumbs } from './EducationSystemBreadcrumbs';

interface EducationSystemLayoutInnerProps {
  children: ReactNode;
}

const EducationSystemLayoutInner: React.FC<EducationSystemLayoutInnerProps> = ({ children }) => {
  const { t } = useTranslation();
  const { educationSystem, isLoading, isError } = useEducationSystemRoute();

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
        <Alert severity="error" sx={{ borderRadius: 1.5 }}>
          {t('educationSystems.errorLoad')}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
      <EducationSystemBreadcrumbs />
      <Typography variant="h5" sx={{ fontWeight: 600, color: 'text.primary' }}>
        {educationSystem.name}
      </Typography>
      {children}
    </Box>
  );
};

interface EducationSystemLayoutProps {
  children: ReactNode;
}

export const EducationSystemLayout: React.FC<EducationSystemLayoutProps> = ({ children }) => (
  <EducationSystemRouteProvider>
    <EducationSystemLayoutInner children={children} />
  </EducationSystemRouteProvider>
);