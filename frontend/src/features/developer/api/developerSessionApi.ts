import { DEVELOPER_API_PREFIX } from '../constants/developer';
import { developerAxiosClient, DeveloperSessionUnavailableError } from './developerApi';
import type { DeveloperSessionStatus } from '../types/developer';

async function handleResponse<T>(promise: Promise<{ data: T }>): Promise<T> {
  try {
    const response = await promise;
    return response.data;
  } catch (err: unknown) {
    if (err instanceof DeveloperSessionUnavailableError) {
      throw err;
    }
    if (err && typeof err === 'object' && 'response' in err) {
      const axiosErr = err as { response?: { status?: number } };
      const status = axiosErr.response?.status;
      if (status === 401 || status === 403) {
        throw new DeveloperSessionUnavailableError(
          `Developer session unavailable (HTTP ${status})`,
          status ?? 0,
        );
      }
    }
    throw err;
  }
}

export const developerSessionApi = {
  getSession: (): Promise<DeveloperSessionStatus> =>
    handleResponse(
      developerAxiosClient.get<DeveloperSessionStatus>(`${DEVELOPER_API_PREFIX}/session`),
    ),

  enableSession: (): Promise<void> =>
    handleResponse(
      developerAxiosClient.post<void>(`${DEVELOPER_API_PREFIX}/session/enable`),
    ),

  disableSession: (): Promise<void> =>
    handleResponse(
      developerAxiosClient.post<void>(`${DEVELOPER_API_PREFIX}/session/disable`),
    ),
};
