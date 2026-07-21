import { axiosClient } from '../../../shared/api/axios-client';
import type { ProfilePreferences } from '../types/preferences.types';

const ENDPOINT = '/api/v1/profile/preferences';

export const preferencesApi = {
  get: async (): Promise<ProfilePreferences> => {
    const response = await axiosClient.get<ProfilePreferences>(ENDPOINT);
    const data = response.data;
    // Normalize nullable notification fields to boolean for new users
    return {
      ...data,
      emailNotificationsEnabled: data.emailNotificationsEnabled ?? false,
      pushNotificationsEnabled: data.pushNotificationsEnabled ?? false,
    };
  },

  put: async (data: ProfilePreferences): Promise<ProfilePreferences> => {
    const response = await axiosClient.put<ProfilePreferences>(ENDPOINT, data);
    return response.data;
  },
};
