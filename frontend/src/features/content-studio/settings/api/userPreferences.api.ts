import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type {
  UpdateUserPreferencesRequest,
  UserPreferences,
} from '../types/userPreferences';

export const userPreferencesApi = {
  get: (): Promise<UserPreferences> => {
    return apiClient.get<UserPreferences>(API_ENDPOINTS.users.preferences);
  },

  update: (data: UpdateUserPreferencesRequest): Promise<UserPreferences> => {
    return apiClient.patch<UserPreferences>(API_ENDPOINTS.users.preferences, data);
  },
};
