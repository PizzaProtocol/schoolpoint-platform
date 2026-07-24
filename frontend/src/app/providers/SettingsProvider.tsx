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
import { useAuth } from './AuthProvider';
import { preferencesApi } from '../../features/account/api/preferences-api';
import { applyAccentColor } from '../../features/account/managers/AccentColorManager';
import { mapProfilePreferencesToUserSettings } from '../../shared/utils/preferences-mapper';
import type { UserSettings, UserSettingsPatch, Language, ThemeMode } from '../../shared/types/settings';
import { SUPPORTED_LANGUAGES } from '../../shared/types/settings';
import { STORAGE_KEYS } from '../../shared/utils/storageKeys';

const SETTINGS_CACHE_KEY = STORAGE_KEYS.SETTINGS_CACHE;

const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

const isThemeMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

const detectBrowserLanguage = (): Language => {
  if (typeof navigator === 'undefined') return 'EN';
  const nav = navigator.language?.slice(0, 2).toUpperCase();
  if ((SUPPORTED_LANGUAGES as readonly string[]).includes(nav)) {
    return nav as Language;
  }
  return 'EN';
};

const detectBrowserTimezone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz || tz === 'UTC') return 'Europe/Moscow';
    return tz;
  } catch {
    return 'Europe/Moscow';
  }
};


/**
 * Absolute fallback used ONLY when the user has never interacted with the app
 * AND there is no cache AND the backend is unreachable.
 */
const ABSOLUTE_FALLBACK: UserSettings = {
  language: detectBrowserLanguage(),
  theme: 'light',
  timezone: detectBrowserTimezone(),
  dateFormat: 'DD_MM_YYYY',
  sidebarCollapsed: false,
  emailNotificationsEnabled: true,
  pushNotificationsEnabled: false,
  accentColor: 'GREEN',
};

const isUserSettings = (value: unknown): value is UserSettings => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    isLanguage(v.language) &&
    isThemeMode(v.theme) &&
    typeof v.timezone === 'string' &&
    typeof v.dateFormat === 'string' &&
    typeof v.sidebarCollapsed === 'boolean' &&
    typeof v.emailNotificationsEnabled === 'boolean' &&
    typeof v.pushNotificationsEnabled === 'boolean' &&
    typeof v.accentColor === 'string'
  );
};

const readCache = (): UserSettings | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    
    // Migration: Purge invalid UTC timezone from legacy cache
    if (parsed && parsed.timezone === 'UTC') {
      parsed.timezone = detectBrowserTimezone();
      window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(parsed));
    }

    // Migration: Normalize legacy dateFormat to backend enum format
    if (parsed && parsed.dateFormat === 'dd.MM.yyyy') {
      parsed.dateFormat = 'DD_MM_YYYY';
      window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(parsed));
    }

    // Migration: Normalize legacy lowercase language to uppercase
    if (parsed && typeof parsed.language === 'string') {
      const upperLang = parsed.language.toUpperCase() as Language;
      if ((SUPPORTED_LANGUAGES as readonly string[]).includes(upperLang)) {
        parsed.language = upperLang;
        window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(parsed));
      }
    }

    // Migration: Fallbacks for new fields
    if (!parsed.dateFormat) parsed.dateFormat = 'DD_MM_YYYY';
    if (typeof parsed.sidebarCollapsed !== 'boolean') parsed.sidebarCollapsed = false;

    return isUserSettings(parsed) ? (parsed as unknown as UserSettings) : null;
  } catch {
    return null;
  }
};

const writeCache = (settings: UserSettings): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
};

interface SettingsContextValue {
  settings: UserSettings;
  isReady: boolean;
  isAuthenticated: boolean;
  /** Optimistic local update ONLY. Persistence is handled by PreferencesStore. */
  updateSettings: (patch: UserSettingsPatch) => void;
  updateSettingsVersion: (version: number) => void;
  refresh: () => Promise<UserSettings | null>;
  /** Latest version confirmed by the server. Used for optimistic locking. */
  settingsVersion: number;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, isAuthenticated: isAuth, isLoading: isAuthLoading } = useAuth();

  const [settings, setSettings] = useState<UserSettings>(() => readCache() ?? ABSOLUTE_FALLBACK);
  const [isReady, setIsReady] = useState(false);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const fetchIdRef = useRef(0);
  
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (isAuthLoading) {
      setIsReady(false);
      return;
    }

    const myFetchId = ++fetchIdRef.current;

    if (!isAuth) {
      setIsReady(true);
      return () => { fetchIdRef.current++; };
    }

    preferencesApi.get()
      .then((serverPrefs) => {
        if (myFetchId !== fetchIdRef.current) return;
        
        if (serverPrefs) {
          if (serverPrefs.accentColor) {
            applyAccentColor(serverPrefs.accentColor);
          }

          setSettingsVersion(serverPrefs.version);
          const mappedSettings = mapProfilePreferencesToUserSettings(serverPrefs);
          setSettings(mappedSettings);
          writeCache(mappedSettings);
        } else {
          const seed = readCache() ?? settingsRef.current;
          setSettings(seed);
          writeCache(seed);
        }
      })
      .catch((error) => {
        if (myFetchId !== fetchIdRef.current) return;
        console.error('SettingsProvider: failed to load settings, using cache', error);
      })
      .finally(() => {
        if (myFetchId === fetchIdRef.current) {
          setIsReady(true);
        }
      });

    return () => {
      void myFetchId;
      fetchIdRef.current++;
    };
    }, [isAuth, isAuthLoading, user?.id]);

  const updateSettings = useCallback(
    (patch: UserSettingsPatch): void => {
      const previous = settings;
      let safePatchTimezone = patch.timezone;
      if (safePatchTimezone === 'UTC') safePatchTimezone = detectBrowserTimezone();
      
      const optimistic: UserSettings = { ...previous, ...patch, ...(safePatchTimezone && { timezone: safePatchTimezone }) };
      setSettings(optimistic);
      writeCache(optimistic);
      
      // Removed all HTTP / PUT logic from SettingsProvider as requested.
    },
    [settings]
  );

  const updateSettingsVersion = useCallback(
    (version: number): void => {
      setSettingsVersion(version);
    },
    []
  );

  const refresh = useCallback(async (): Promise<UserSettings | null> => {
    if (!isAuth) return null;
    
    try {
      const serverPrefs = await preferencesApi.get();
      if (serverPrefs) {
        if (serverPrefs.accentColor) {
          applyAccentColor(serverPrefs.accentColor);
        }

        setSettingsVersion(serverPrefs.version);
        const mappedSettings = mapProfilePreferencesToUserSettings(serverPrefs);
        setSettings(mappedSettings);
        writeCache(mappedSettings);
        return mappedSettings;
      }
    } catch {
      // silent
    }
    
    return null;
  }, [isAuth]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      isReady,
      isAuthenticated: isAuth,
      updateSettings,
      updateSettingsVersion,
      refresh,
      settingsVersion,
    }),
    [settings, isReady, isAuth, updateSettings, updateSettingsVersion, refresh, settingsVersion]
  );

  if (!isReady) {
    return null;
  }

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export const useSettings = (): SettingsContextValue => {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return ctx;
};
