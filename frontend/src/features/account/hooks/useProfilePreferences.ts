import { useCallback, useEffect, useState } from 'react';
import type { Language, ThemeMode } from '../../../shared/types/settings';
import { SUPPORTED_LANGUAGES } from '../../../shared/types/settings';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

const STORAGE_KEY = STORAGE_KEYS.PROFILE_PREFERENCES;

interface StoredPreferences {
  theme: ThemeMode;
  language: Language;
}

const DEFAULT_PREFERENCES: StoredPreferences = {
  theme: 'light',
  language: 'EN',
};

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

const readStored = (): StoredPreferences => {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      isThemeMode((parsed as Record<string, unknown>).theme) &&
      isLanguage((parsed as Record<string, unknown>).language)
    ) {
      return parsed as StoredPreferences;
    }
  } catch {
    /* ignore — fall through to defaults */
  }
  return DEFAULT_PREFERENCES;
};

const writeStored = (next: StoredPreferences): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* localStorage may be unavailable; ignore */
  }
};

export interface ProfilePreferencesValue {
  /** Local (in-memory) preference state, seeded from localStorage or defaults. */
  theme: ThemeMode;
  language: Language;
  /** Persist + apply a new theme. */
  setTheme: (next: ThemeMode) => void;
  /** Persist + apply a new language. */
  setLanguage: (next: Language) => void;
  /**
   * On mount, push the localStorage-resolved preferences into the
   * `SettingsProvider` so the rest of the app (ThemeProvider / LanguageProvider)
   * reflects the same value on first paint. This is a fire-and-forget sync.
   */
  syncToSettings: (apply: (patch: Partial<StoredPreferences>) => void) => void;
}

/**
 * Local preferences for the Profile · Preferences tab.
 *
 * The Preferences tab stores its values in `localStorage` under a single key
 * (`sp.profile.preferences.v1`). The SettingsProvider caches the same values
 * under `sp.settings.cache.v1`, so on mount we push the localStorage-resolved
 * values into SettingsProvider; the tab itself writes ONLY to the
 * `sp.profile.preferences.v1` key (no backend call). This keeps the section
 * decoupled from the server settings API and is safe to ship without
 * coordinating a backend change.
 */
export const useProfilePreferences = (): ProfilePreferencesValue => {
  const [prefs, setPrefs] = useState<StoredPreferences>(() => readStored());

  useEffect(() => {
    setPrefs(readStored());
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setPrefs((prev) => {
      const updated: StoredPreferences = { ...prev, theme: next };
      writeStored(updated);
      return updated;
    });
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setPrefs((prev) => {
      const updated: StoredPreferences = { ...prev, language: next };
      writeStored(updated);
      return updated;
    });
  }, []);

  const syncToSettings = useCallback(
    (apply: (patch: Partial<StoredPreferences>) => void) => {
      apply(prefs);
    },
    [prefs]
  );

  return {
    theme: prefs.theme,
    language: prefs.language,
    setTheme,
    setLanguage,
    syncToSettings,
  };
};
