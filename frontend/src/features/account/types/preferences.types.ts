export type ThemeMode = 'LIGHT' | 'DARK' | 'SYSTEM';

export type AccentColor = 'GREEN' | 'BLUE' | 'ORANGE' | 'PURPLE' | 'PINK' | 'RED';

export type DateFormat = 'DD_MM_YYYY' | 'MM_DD_YYYY' | 'YYYY_MM_DD';

export type TimeFormat = 'FORMAT_12H' | 'FORMAT_24H';

export type UiDensity = 'COMPACT' | 'COMFORTABLE' | 'SPACIOUS';

export type LandingPage = 'DASHBOARD' | 'CALENDAR' | 'MESSAGES' | 'PROFILE';

export interface AccentPalette {
  primary: string;
  hover: string;
  active: string;
  soft: string;
}

export interface ProfilePreferences {
  language: string;
  theme: ThemeMode;
  accentColor: AccentColor;
  timezone: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  uiDensity: UiDensity;
  landingPage: LandingPage;
  sidebarCollapsed: boolean;
  emailNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
  version: number;

  selectedEducationSystemId?: number | null;
  selectedEducationSystemName?: string | null;
  selectedProgramId?: number | null;
  selectedProgramName?: string | null;
  selectedSubjectId?: number | null;
  selectedSubjectName?: string | null;
  selectedGradeId?: number | null;
  selectedGradeName?: string | null;
}

export interface PreferencesState {
  data: ProfilePreferences | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
}
