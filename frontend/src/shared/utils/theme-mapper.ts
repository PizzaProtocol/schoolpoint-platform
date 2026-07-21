import type { ThemeMode as GlobalThemeMode } from '../types/settings';
import type { ThemeMode as BackendThemeMode } from '../../features/account/types/preferences.types';

export const themeToUpper = (t: GlobalThemeMode): BackendThemeMode =>
  t === 'light' ? 'LIGHT' : t === 'dark' ? 'DARK' : 'SYSTEM';

export const themeToLower = (t: BackendThemeMode): GlobalThemeMode =>
  t === 'LIGHT' ? 'light' : t === 'DARK' ? 'dark' : 'system';
