import { apiClient } from '../../../shared/api/client/ApiClient';
import { UnauthorizedError, ForbiddenError } from '../../../shared/api/errors';
import { DEVELOPER_API_PREFIX } from '../constants/developer';
import { DeveloperSessionUnavailableError } from './developerApi';
import type { DeveloperSessionStatus } from '../types/developer';

async function handleResponse<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof DeveloperSessionUnavailableError) throw err;
    if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
      throw new DeveloperSessionUnavailableError(
        `Developer session unavailable (HTTP ${err.status})`,
        err.status,
      );
    }
    throw err;
  }
}

export const developerSessionApi = {
  getSession: (): Promise<DeveloperSessionStatus> =>
    handleResponse(apiClient.get<DeveloperSessionStatus>(`${DEVELOPER_API_PREFIX}/session`)),

  enableSession: (): Promise<void> =>
    handleResponse(apiClient.post<void>(`${DEVELOPER_API_PREFIX}/session/enable`)),

  disableSession: (): Promise<void> =>
    handleResponse(apiClient.post<void>(`${DEVELOPER_API_PREFIX}/session/disable`)),
};
