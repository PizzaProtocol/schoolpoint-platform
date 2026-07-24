export const STORAGE_KEYS = {
  /** Auth */
  ACCESS_TOKEN: 'accessToken',
  USER: 'user',

  /** Settings & preferences */
  SETTINGS_CACHE: 'sp.settings.cache.v1',
  PROFILE_PREFERENCES: 'sp.profile.preferences.v1',
  LANGUAGE_PREFERENCE: 'sp.language.preference',
  ACCENT_COLOR: 'sp_accent_color',

  /** Context */
  CONTEXT: 'sp.context.v1',
  EDUCATION_SYSTEM: 'sp.education.system.v1',

  /** Navigation */
  NAV_FAVORITES: 'nav-favorites',
  NAV_HISTORY: 'nav-history',
  SIDEBAR_MODULES: 'sidebar-modules',
  SIDEBAR_GROUPS: 'sidebar-groups',

  /** Pending actions */
  PENDING_EMAIL_TARGET: 'sp_pending_email_target',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
