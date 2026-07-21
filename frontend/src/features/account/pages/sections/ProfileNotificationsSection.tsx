import React from 'react';
import { Box, Typography, Chip } from '@mui/material';
import { SectionCard, MaterialSymbol, tokens } from '../../../../shared/design-system';
import { SettingsSection } from '../../components/SettingsLayout';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

/**
 * Profile · Notifications tab.
 *
 * Placeholder section. There is intentionally no API call, no business
 * logic, and no business settings stored here — the detailed notification
 * controls are scheduled for a later iteration. The card explicitly tells
 * the user that "Coming soon" so the empty state is not mistaken for a bug.
 */
export const ProfileNotificationsSection: React.FC = () => {
  const { t } = useTranslation();

  return (
    <SettingsSection>
      <SectionCard
        index={0}
        title={t('profile.notifications.title')}
        description={t('profile.notifications.description')}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            py: { xs: tokens.spacing.s4, sm: tokens.spacing.s5 },
            px: { xs: tokens.spacing.s2, sm: tokens.spacing.s3 },
            gap: tokens.spacing.s2,
          }}
        >
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'primary.main',
              backgroundColor: tokens.brand.primarySoft,
            }}
          >
            <MaterialSymbol name="notifications" size={28} />
          </Box>
          <Typography variant="h4" sx={{ fontSize: tokens.font.h4 }}>
            {t('profile.notifications.title')}
          </Typography>
          <Chip
            label={t('profile.notifications.comingSoon')}
            size="small"
            color="primary"
            variant="outlined"
          />
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ maxWidth: 420 }}
          >
            {t('profile.notifications.description')}
          </Typography>
        </Box>
      </SectionCard>
    </SettingsSection>
  );
};
