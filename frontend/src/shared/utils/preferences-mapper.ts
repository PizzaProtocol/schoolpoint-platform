import { themeToLower } from './theme-mapper';
import type { Language, UserSettings } from '../types/settings';
import type { ProfilePreferences } from '../../features/account/types/preferences.types';
import { SUPPORTED_LANGUAGES } from '../types/settings';

const detectBrowserTimezone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz || tz === 'UTC') return 'Europe/Moscow';
    return tz;
  } catch {
    return 'Europe/Moscow';
  }
};

const detectBrowserLanguage = (): Language => {
  if (typeof navigator === 'undefined') return 'EN';
  const nav = navigator.language?.slice(0, 2).toUpperCase();
  if ((SUPPORTED_LANGUAGES as readonly string[]).includes(nav)) {
    return nav as Language;
  }
  return 'EN';
};

export function mapProfilePreferencesToUserSettings(prefs: ProfilePreferences | null | undefined): UserSettings {
  const language = prefs?.language?.toUpperCase();
  const theme = prefs?.theme;
  const tz = prefs?.timezone;
  const dateFormat = prefs?.dateFormat;
  const emailEnabled = prefs?.emailNotificationsEnabled;
  const pushEnabled = prefs?.pushNotificationsEnabled;
  const accent = prefs?.accentColor;

  return {
    language: ((SUPPORTED_LANGUAGES as readonly string[]).includes(language as string) ? language : detectBrowserLanguage()) as Language,
    theme: theme ? themeToLower(theme) : 'light',
    timezone: (!tz || tz === 'UTC') ? detectBrowserTimezone() : tz,
    dateFormat: dateFormat || 'DD_MM_YYYY',
    sidebarCollapsed: prefs?.sidebarCollapsed ?? false,
    emailNotificationsEnabled: emailEnabled ?? true,
    pushNotificationsEnabled: pushEnabled ?? false,
    accentColor: accent || 'GREEN',
  };
}
