export const STORAGE_KEYS = {
  /** Auth */
  ACCESS_TOKEN: 'sp.auth.access-token.v1',
  USER: 'sp.auth.user.v1',

  /** Settings & preferences */
  SETTINGS_CACHE: 'sp.settings.cache.v1',
  PROFILE_PREFERENCES: 'sp.profile.preferences.v1',
  LANGUAGE_PREFERENCE: 'sp.language.preference.v1',
  ACCENT_COLOR: 'sp.ui.accent-color.v1',
  /** PDF shell theme preference (display-only, never document state) */
  PDF_THEME: 'sp.pdf.theme.v1',
  /** PDF page night mode (display-only, independent from shell theme) */
  PDF_NIGHT: 'sp.pdf.night.v1',

  /** Execution context (school, education system) */
  EXECUTION_CONTEXT: 'sp.execution.context.v1',
  EDUCATION_SYSTEM: 'sp.education.system.v1',

  /** Navigation */
  NAV_FAVORITES: 'sp.navigation.favorites.v1',
  NAV_HISTORY: 'sp.navigation.history.v1',
  SIDEBAR_MODULES: 'sp.sidebar.modules.v1',
  SIDEBAR_GROUPS: 'sp.sidebar.groups.v1',

  /** Pending actions */
  PENDING_EMAIL_TARGET: 'sp.auth.pending-email.v1',

  /** Academic Context */
  ACADEMIC_CONTEXT: 'sp.academic.context.v1',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
