import { describe, expect, it, vi, beforeEach } from 'vitest';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import { userPreferencesApi } from './userPreferences.api';

describe('userPreferencesApi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('GETs /api/v1/users/me/preferences', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ defaultLessonsPerTopic: 5 });

    await expect(userPreferencesApi.get()).resolves.toEqual({
      defaultLessonsPerTopic: 5,
    });
    expect(getSpy).toHaveBeenCalledWith(API_ENDPOINTS.users.preferences);
    expect(API_ENDPOINTS.users.preferences).toBe('/api/v1/users/me/preferences');
  });

  it('PATCHes /api/v1/users/me/preferences with defaultLessonsPerTopic', async () => {
    const patchSpy = vi
      .spyOn(apiClient, 'patch')
      .mockResolvedValue({ defaultLessonsPerTopic: 8 });

    await expect(
      userPreferencesApi.update({ defaultLessonsPerTopic: 8 }),
    ).resolves.toEqual({ defaultLessonsPerTopic: 8 });
    expect(patchSpy).toHaveBeenCalledWith(API_ENDPOINTS.users.preferences, {
      defaultLessonsPerTopic: 8,
    });
  });
});
