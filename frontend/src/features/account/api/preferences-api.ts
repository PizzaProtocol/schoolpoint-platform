import { apiClient } from '../../../shared/api/client/ApiClient';
import type { ProfilePreferences } from '../types/preferences.types';

const ENDPOINT = '/api/v1/profile/preferences';

export const preferencesApi = {
  get: async (): Promise<ProfilePreferences> => {
    const data = await apiClient.get<ProfilePreferences>(ENDPOINT);
    return {
      ...data,
      emailNotificationsEnabled: data.emailNotificationsEnabled ?? false,
      pushNotificationsEnabled: data.pushNotificationsEnabled ?? false,
    };
  },

  put: async (data: ProfilePreferences): Promise<ProfilePreferences> => {
    return apiClient.put<ProfilePreferences>(ENDPOINT, data);
  },
};
