import React from 'react';
import { SettingsSection } from '../../components/SettingsLayout';
import { SectionCard } from '../../../../shared/design-system';
import { ProfilePasswordForm } from '../../components/ProfilePasswordForm';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

/**
 * Profile · Security tab.
 *
 * Embeds the user-initiated `ProfilePasswordForm` (which carries the
 * password show/hide toggles, the canonical payload, and the same
 * validation contract as the auth flows). The `mustChangePassword=true`
 * flow has its own dedicated page at `/change-password-required` and
 * MUST NOT be reachable from here.
 */
export const ProfileSecuritySection: React.FC = () => {
  const { t } = useTranslation();

  return (
    <SettingsSection>
      <SectionCard
        index={0}
        title={t('profile.security.title')}
        description={t('profile.security.description')}
      >
        <ProfilePasswordForm />
      </SectionCard>
    </SettingsSection>
  );
};
