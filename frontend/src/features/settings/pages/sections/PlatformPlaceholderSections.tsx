import React from 'react';
import { Box, Typography } from '@mui/material';
import { SectionCard, MaterialSymbol, tokens } from '../../../../shared/design-system';
import { SettingsSection } from '../../../account/components/SettingsLayout';
import { EmailSettingsSection } from '../../components/EmailSettingsSection';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface PlaceholderSectionProps {
  title: string;
  description: string;
  icon?: 'schedule' | 'history' | 'devices' | 'notifications' | 'mail' | 'lock' | 'extension' | 'science' | 'business';
  index?: number;
}

const PlaceholderSection: React.FC<PlaceholderSectionProps> = ({
  title,
  description,
  icon = 'schedule',
  index = 0,
}) => (
  <SettingsSection>
    <SectionCard index={index}>
      <Box
        sx={{
          textAlign: 'center',
          py: { xs: tokens.spacing.s4, sm: tokens.spacing.s5 },
          px: { xs: tokens.spacing.s2, sm: tokens.spacing.s3 },
        }}
      >
        <Box
          sx={{
            width: { xs: 56, sm: 64 },
            height: { xs: 56, sm: 64 },
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'primary.main',
            backgroundColor: tokens.brand.primarySoft,
            mb: tokens.spacing.s2,
          }}
        >
          <MaterialSymbol name={icon} size={28} />
        </Box>
        <Typography
          variant="h4"
          sx={{
            fontSize: { xs: '18px', sm: tokens.font.h4 },
            mb: tokens.spacing.s1,
          }}
        >
          {title}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ maxWidth: 420, mx: 'auto' }}
        >
          {description}
        </Typography>
      </Box>
    </SectionCard>
  </SettingsSection>
);

export const PlatformEmailSection: React.FC = () => (
  <SettingsSection>
    <EmailSettingsSection />
  </SettingsSection>
);

export const PlatformSmtpSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PlaceholderSection
      title={t('platformSettings.smtp')}
      description={t('platformSettings.smtpDesc')}
      icon="mail"
    />
  );
};

export const PlatformSecuritySection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PlaceholderSection
      title={t('platformSettings.securityPolicies')}
      description={t('platformSettings.securityPoliciesDesc')}
      icon="lock"
    />
  );
};

export const PlatformIntegrationsSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PlaceholderSection
      title={t('platformSettings.integrations')}
      description={t('platformSettings.integrationsDesc')}
      icon="extension"
    />
  );
};

export const PlatformFeatureFlagsSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PlaceholderSection
      title={t('platformSettings.featureFlags')}
      description={t('platformSettings.featureFlagsDesc')}
      icon="science"
    />
  );
};

export const PlatformOrganizationSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <PlaceholderSection
      title={t('platformSettings.organization')}
      description={t('platformSettings.organizationDesc')}
      icon="business"
    />
  );
};
