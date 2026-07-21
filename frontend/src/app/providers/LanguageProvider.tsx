import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { useSettings } from './SettingsProvider';
import type { Language } from '../../shared/types/settings';

export type { Language };

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

interface LanguageProviderProps {
  children: ReactNode;
}

/**
 * Thin adapter over `useSettings()`. The `SettingsProvider` is the only
 * component that reads from / writes to `localStorage` for language.
 * This provider exists so existing `useLanguage()` call sites keep working
 * unchanged; it just forwards the canonical value.
 */
export const LanguageProvider: React.FC<LanguageProviderProps> = ({ children }) => {
  const { settings, updateSettings } = useSettings();

  const setLanguage = useCallback(
    (lang: Language) => {
      void updateSettings({ language: lang });
    },
    [updateSettings]
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = settings.language.toLowerCase();
    }
  }, [settings.language]);

  const value = useMemo<LanguageContextValue>(
    () => ({ language: settings.language, setLanguage }),
    [settings.language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextValue => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
};
