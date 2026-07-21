/**
 * Single source of truth for user settings.
 *
 * The backend (`/api/v1/profile/preferences`) is the canonical authority for
 * these values. The SettingsProvider caches them in `localStorage` only as a
 * graceful-degradation fallback for guest sessions and short backend outages.
 *
 * Language values MUST match the backend enum exactly (uppercase).
 *
 * Any new field added here MUST be mirrored in:
 *  - `src/features/account/api/preferences-api.ts` (`get` / `put`)
 */

export type Language = 'EN' | 'RU' | 'HE' | 'DE' | 'FR' | 'ES';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['EN', 'RU', 'HE', 'DE', 'FR', 'ES'];

export type ThemeMode = 'light' | 'dark' | 'system';

export type ThemePreference = ThemeMode;

export type DateFormat = 'DD_MM_YYYY' | 'MM_DD_YYYY' | 'YYYY_MM_DD';

export type AccentColor = 'GREEN' | 'BLUE' | 'ORANGE' | 'PURPLE' | 'PINK' | 'RED';

export interface UserSettings {
  language: Language;
  theme: ThemeMode;
  timezone: string;
  dateFormat: DateFormat;
  /** Backend-native boolean: false = expanded, true = collapsed */
  sidebarCollapsed: boolean;
  emailNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
  accentColor: AccentColor;
}

export type UserSettingsPatch = Partial<UserSettings>;
