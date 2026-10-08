import { useCallback } from 'react';
import { useLanguage } from '../../app/providers/LanguageProvider';
import { en } from './translations/en';
import { ru } from './translations/ru';

const LANGUAGE_TO_DICT: Record<string, string> = {
  EN: 'en',
  RU: 'ru',
  HE: 'en',
  DE: 'en',
  FR: 'en',
  ES: 'en',
};

type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & (string | number)]: ObjectType[Key] extends object
    ? `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : `${Key}`;
}[keyof ObjectType & (string | number)];

export type TranslationKeys = NestedKeyOf<typeof en>;

/**
 * Module-level dictionary table: `en`/`ru` imports are themselves stable, so
 * looking them up through a stable container keeps `dictionary` (and hence
 * the memoized `t`) referentially stable across renders until the selected
 * language actually changes. A per-render factory here produced a new `t`
 * identity on every render, re-triggering any `useEffect(..., [t, ...])`
 * downstream.
 */
const DICTIONARIES = {
  en: en as unknown as Record<string, unknown>,
  ru: ru as unknown as Record<string, unknown>,
};

export const useTranslation = () => {
  const { language } = useLanguage();
  const dictKey = LANGUAGE_TO_DICT[language] || 'en';
  const dictionary = (DICTIONARIES as Record<string, Record<string, unknown>>)[dictKey] ?? DICTIONARIES.en;

  const t = useCallback((key: string, params?: Record<string, string | number>): string => {
    const keys = key.split('.');
    let value: unknown = dictionary;

    for (const k of keys) {
      if (value && typeof value === 'object' && k in (value as Record<string, unknown>)) {
        value = (value as Record<string, unknown>)[k];
      } else {
        return key;
      }
    }

    if (typeof value !== 'string') return key;

    if (!params) return value;

    return value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const replacement = params[name];
      return replacement != null ? String(replacement) : `{{${name}}}`;
    });
  }, [dictionary]);

  return { t };
};
