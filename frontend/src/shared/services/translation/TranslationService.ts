import { TranslationCache } from './TranslationCache';
import { TranslationApi } from '../../api/translation-api';
import type { Language } from '../../types/settings';
import type { TranslationKey } from '../../types/translation-keys';

export class TranslationService {
  private cache = new TranslationCache();
  private currentLanguage: Language | null = null;

  async load(language: Language): Promise<void> {
    const dictionary = await TranslationApi.loadDictionary(language);
    this.cache.clear();
    this.cache.setAll(dictionary);
    this.currentLanguage = language;
  }

  async reload(): Promise<void> {
    if (!this.currentLanguage) {
      throw new Error('Cannot reload: no language loaded');
    }
    await this.load(this.currentLanguage);
  }

  translate(key: TranslationKey, params?: Record<string, string | number>): string {
    const value = this.cache.get(key);

    if (!value) {
      return key;
    }

    if (!params) {
      return value;
    }

    return value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const replacement = params[name];
      return replacement != null ? String(replacement) : `{{${name}}}`;
    });
  }

  translateMany(keys: TranslationKey[]): string[] {
    return keys.map((key) => this.translate(key));
  }

  getCurrentLanguage(): Language | null {
    return this.currentLanguage;
  }
}
