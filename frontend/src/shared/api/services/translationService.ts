import { apiClient } from '../client/ApiClient';

export const translationService = {
  loadDictionary: async (lang: string): Promise<Record<string, string>> => {
    return apiClient.get<Record<string, string>>(`/api/v1/translations/${lang}`);
  },

  loadLanguages: async (): Promise<Array<{ code: string; name: string }>> => {
    return apiClient.get<Array<{ code: string; name: string }>>('/api/v1/languages');
  },
};
