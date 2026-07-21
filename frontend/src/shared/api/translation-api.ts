import { axiosClient } from './axios-client';
import type { Language } from '../types/settings';

export interface TranslationDictionary {
  [key: string]: string;
}

export const TranslationApi = {
  async loadDictionary(language: Language): Promise<TranslationDictionary> {
    const response = await axiosClient.get<TranslationDictionary>('/api/v1/translations/export/json', {
      params: { language },
    });
    return response.data;
  },

  async loadLanguages(): Promise<Language[]> {
    const response = await axiosClient.get<Language[]>('/api/v1/translations/languages');
    return response.data;
  },
};
