import React, { useMemo } from 'react';
import { Outlet } from 'react-router-dom';
import {
  SettingsLayout,
  type SettingsNavSection,
} from '../../account/components/SettingsLayout';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const PlatformSettingsContent: React.FC = () => {
  const { t } = useTranslation();

  const platformSections: SettingsNavSection[] = useMemo(
    () => [
      {
        heading: t('platformSettings.workspace'),
        items: [
          {
            id: 'general',
            label: t('platformSettings.general'),
            icon: 'school',
            available: true,
            description: t('platformSettings.generalDesc'),
          },
          {
            id: 'organization',
            label: t('platformSettings.organization'),
            icon: 'business',
            available: false,
            description: t('platformSettings.organizationDesc'),
          },
        ],
      },
      {
        heading: t('platformSettings.communication'),
        items: [
          {
            id: 'smtp',
            label: t('platformSettings.smtp'),
            icon: 'mail',
            available: false,
            description: t('platformSettings.smtpDesc'),
          },
        ],
      },
      {
        heading: t('platformSettings.securityGroup'),
        items: [
          {
            id: 'security',
            label: t('platformSettings.securityPolicies'),
            icon: 'lock',
            available: false,
            description: t('platformSettings.securityPoliciesDesc'),
          },
        ],
      },
      {
        heading: t('platformSettings.platformGroup'),
        items: [
          {
            id: 'integrations',
            label: t('platformSettings.integrations'),
            icon: 'extension',
            available: false,
            description: t('platformSettings.integrationsDesc'),
          },
          {
            id: 'feature-flags',
            label: t('platformSettings.featureFlags'),
            icon: 'science',
            available: false,
            description: t('platformSettings.featureFlagsDesc'),
          },
        ],
      },
    ],
    [t]
  );

  return (
    <SettingsLayout
      eyebrow={t('platformSettings.eyebrow')}
      title={t('platformSettings.title')}
      subtitle={t('platformSettings.description')}
      sections={platformSections}
    >
      <Outlet />
    </SettingsLayout>
  );
};

export const PlatformSettingsPage: React.FC = () => (
  <PermissionGuard permission={PermissionCode.SETTINGS_VIEW} behavior="redirect">
    <PlatformSettingsContent />
  </PermissionGuard>
);
