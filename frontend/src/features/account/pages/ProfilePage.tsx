import React, { useMemo } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  SettingsLayout,
  type SettingsNavSection,
} from '../components/SettingsLayout';
import { useAuth } from '../../../app/providers/AuthProvider';
import { ROUTES } from '../../../app/router/routes';
import { useTranslation } from '../../../shared/i18n/useTranslation';

/**
 * Single entry point for everything personal.
 *
 * Tabs (left nav):
 *   - General       — read-only identity & status (ProfileHeader, role, joined, etc.)
 *   - Contacts      — change email (reuses EmailSettingsSection + ChangeEmailModal)
 *   - Security      — change password (current password → new password)
 *   - Preferences   — theme (light/dark/system) and language (en/ru), localStorage
 *   - Notifications — placeholder, no API, no business logic
 *
 * The user-initiated password change lives HERE. The first-login forced
 * change (`mustChangePassword=true`) lives at `/change-password-required`
 * and uses its own dedicated page so the two flows never share UI.
 */
export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useTranslation();

  const profileSections: SettingsNavSection[] = useMemo(
    () => [
      {
        heading: t('profile.sections.account'),
        items: [
          {
            id: 'general',
            label: t('profile.tabs.general'),
            icon: 'person',
            available: true,
          },
          {
            id: 'contacts',
            label: t('profile.tabs.contacts'),
            icon: 'mail',
            available: true,
          },
          {
            id: 'security',
            label: t('profile.tabs.security'),
            icon: 'shield',
            available: true,
          },
        ],
      },
      {
        heading: t('profile.sections.personal'),
        items: [
          {
            id: 'preferences',
            label: t('profile.tabs.preferences'),
            icon: 'palette',
            available: true,
          },
          {
            id: 'notifications',
            label: t('profile.tabs.notifications'),
            icon: 'notifications',
            available: true,
          },
        ],
      },
    ],
    [t]
  );

  if (!user) return null;

  return (
    <SettingsLayout
      eyebrow={t('profile.eyebrow')}
      title={t('profile.title')}
      subtitle={t('profile.subtitle')}
      sections={profileSections}
    >
      <Outlet />
    </SettingsLayout>
  );
};

/**
 * Convenience redirect — `/account` used to host the same personal
 * settings, so deep-links from emails/old bookmarks keep working. We
 * preserve the original suffix so that e.g. `/account/security/change-password`
 * lands on `/profile/security` (the closest equivalent in the new layout).
 */
export const LegacyAccountRedirect: React.FC = () => {
  const { pathname } = useLocation();
  const destination = pathname.includes('change-password')
    ? ROUTES.profileSecurity
    : pathname.match(/\/(security|preferences|notifications|contacts)/)
      ? `${ROUTES.profile}/${pathname.match(/\/(security|preferences|notifications|contacts)/)![1]}`
      : ROUTES.profile;
  return <Navigate to={destination} replace />;
};
