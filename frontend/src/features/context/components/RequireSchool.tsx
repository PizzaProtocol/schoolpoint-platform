import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { useExecutionSchool } from '../../../shared/context/useContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { requireSchoolContainerSx } from './contextStyles';

interface RequireSchoolProps {
  children: ReactNode;
}

export const RequireSchool = ({ children }: RequireSchoolProps) => {
  const { t } = useTranslation();
  const school = useExecutionSchool();

  if (!school) {
    return (
      <Box sx={requireSchoolContainerSx}>
        <Typography variant="body1" color="text.secondary" textAlign="center">
          {t('context.requireSchool')}
        </Typography>
      </Box>
    );
  }

  return children;
};
