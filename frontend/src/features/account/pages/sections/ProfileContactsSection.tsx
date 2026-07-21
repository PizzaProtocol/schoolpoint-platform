import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SettingsSection } from '../../components/SettingsLayout';
import { SectionCard } from '../../../../shared/design-system';
import { EmailSettingsSection } from '../../../settings/components/EmailSettingsSection';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { SCHOOLPOINT_CHANNEL, EMAIL_VERIFIED_EVENT } from '../../../../shared/lib/browser/broadcast-channel';

export const ProfileContactsSection: React.FC = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(SCHOOLPOINT_CHANNEL);
      channel.onmessage = (event) => {
        if (event.data?.type === EMAIL_VERIFIED_EVENT) {
          queryClient.invalidateQueries({ queryKey: ['user-me'] });
          queryClient.invalidateQueries({ queryKey: ['email-change'] });
        }
      };
    } catch {
      // BroadcastChannel not supported
    }
    return () => {
      channel?.close();
    };
  }, [queryClient]);

  return (
    <SettingsSection>
      <SectionCard
        index={0}
        title={t('profile.contacts.title')}
        description={t('profile.contacts.description')}
      >
        <EmailSettingsSection />
      </SectionCard>
    </SettingsSection>
  );
};
