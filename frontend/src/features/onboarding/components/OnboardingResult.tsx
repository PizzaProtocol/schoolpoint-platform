import React from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Stack,
  Typography,
} from '@mui/material';
import {
  EmojiEvents as TrophyIcon,
  Stars as StarsIcon,
  LocalFireDepartment as StreakIcon,
} from '@mui/icons-material';
import type { SubmitResponse } from '../types';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface OnboardingResultProps {
  result: SubmitResponse;
  onFinish: () => void;
}

export const OnboardingResult: React.FC<OnboardingResultProps> = ({
  result,
  onFinish,
}) => {
  const { t } = useTranslation();

  return (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <TrophyIcon sx={{ fontSize: 80, color: 'primary.main', mb: 2 }} />
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 700 }}>
        {t('onboarding.onboardingCompleted')}
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        {t('onboarding.onboardingCompletedDesc')}
      </Typography>

      <Stack
        direction="row"
        spacing={2}
        justifyContent="center"
        sx={{ mb: 4 }}
      >
        <Card variant="outlined" sx={{ minWidth: 140 }}>
          <CardContent>
            <StarsIcon sx={{ fontSize: 36, color: 'warning.main', mb: 0.5 }} />
            <Typography variant="h5" fontWeight={700}>
              {result.totalXp}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('onboarding.xpEarned')}
            </Typography>
          </CardContent>
        </Card>
        <Card variant="outlined" sx={{ minWidth: 140 }}>
          <CardContent>
            <TrophyIcon sx={{ fontSize: 36, color: 'primary.main', mb: 0.5 }} />
            <Typography variant="h5" fontWeight={700}>
              {result.level}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('onboarding.yourLevel')}
            </Typography>
          </CardContent>
        </Card>
        <Card variant="outlined" sx={{ minWidth: 140 }}>
          <CardContent>
            <StreakIcon sx={{ fontSize: 36, color: 'error.main', mb: 0.5 }} />
            <Typography variant="h5" fontWeight={700}>
              {result.currentStreak}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('onboarding.streak')}
            </Typography>
          </CardContent>
        </Card>
      </Stack>

      <Button variant="contained" size="large" onClick={onFinish}>
        {t('onboarding.goToProfile')}
      </Button>
    </Box>
  );
};
