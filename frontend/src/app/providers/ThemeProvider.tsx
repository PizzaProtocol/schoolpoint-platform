import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import { ruRU } from '@mui/material/locale';
import CssBaseline from '@mui/material/CssBaseline';
import { lightTheme, darkTheme } from '../../shared/design-system/themes';
import { readAppAccentPrimary, getAccentContrastText } from '../../shared/design-system/appAccent';
import { useSettings } from './SettingsProvider';
import type { ThemeMode } from '../../shared/types/settings';

export type { ThemeMode };
export type ThemePreference = ThemeMode;

interface ThemeContextValue {
  mode: 'light' | 'dark';
  preference: ThemeMode;
  setPreference: (pref: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const resolveMode = (
  preference: ThemeMode,
): 'light' | 'dark' => {
  if (preference === 'system') {
    if (typeof window === 'undefined') return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return preference;
};

const readAccentPrimary = (): string => readAppAccentPrimary();

interface AppThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<AppThemeProviderProps> = ({ children }) => {
  const { settings, updateSettings } = useSettings();
  const preference = settings.theme;
  const [mode, setMode] = useState<'light' | 'dark'>(() => resolveMode(preference));
  const [accentPrimary, setAccentPrimary] = useState<string>(readAccentPrimary);
  const accentPrimaryRef = useRef(accentPrimary);

  useEffect(() => {
    accentPrimaryRef.current = accentPrimary;
  }, [accentPrimary]);

  useEffect(() => {
    setMode(resolveMode(preference));
  }, [preference]);

  // Listen for system color scheme when in SYSTEM mode
  useEffect(() => {
    if (preference !== 'system') return;
    if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setMode(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [preference]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.spTheme = mode;
    }
  }, [mode]);

  // Watch for accent color changes on :root so MUI can recalculate alpha() correctly.
  // Uses accentPrimaryRef to avoid re-creating the observer on every accent change.
  // Source of truth: AccentColorManager.applyAccentColor writes `--accent-primary`
  // as an inline style on documentElement, so observing `style` is sufficient;
  // this provider never writes `style` itself (only `data-sp-theme`), hence no loop.
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      const next = readAccentPrimary();
      if (next !== accentPrimaryRef.current) setAccentPrimary(next);
    });
    observer.observe(document.documentElement, { attributeFilter: ['style'], attributes: true });
    return () => observer.disconnect();
  }, []);

  const setPreference = useCallback(
    (next: ThemeMode) => {
      void updateSettings({ theme: next });
    },
    [updateSettings]
  );

  // We rebuild the theme dynamically here to inject the raw hex color
  // into primary.main, bypassing the var() which crashes MUI's color manipulator.
  // contrastText is derived from the live accent (WCAG ratio between the two
  // existing tokens) instead of a fixed value.
  const theme = useMemo(
    () =>
      createTheme(mode === 'light' ? lightTheme : darkTheme, {
        palette: {
          primary: {
            main: accentPrimary,
            contrastText: getAccentContrastText(accentPrimary),
          },
        },
      }, ruRU),
    [mode, accentPrimary]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, preference, setPreference }),
    [mode, preference, setPreference]
  );

  return (
    <ThemeContext.Provider value={value}>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </MuiThemeProvider>
    </ThemeContext.Provider>
  );
};

export const useThemeMode = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemeMode must be used within a ThemeProvider');
  }
  return ctx;
};

/**
 * Tolerant variant for components that may be mounted outside the app theme
 * provider (unit tests, standalone PDF harnesses). Returns undefined instead
 * of throwing so optional UI controls can hide themselves cleanly.
 */
export const useOptionalThemeMode = (): ThemeContextValue | undefined =>
  useContext(ThemeContext);
