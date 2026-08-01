import { apiClient } from '../../../shared/api/client/ApiClient';
import type { HardDeleteReport } from '../types/users.types';
import type { UserId } from '../../../shared/types';

function assertValidId(id: UserId): asserts id is number {
  if (!Number.isFinite(id)) {
    throw new Error(`Invalid user id: ${id}`);
  }
}

const DEV_ENDPOINT = '/api/dev/users';

export const developmentApi = {
  hardDelete: async (id: UserId, dryRun: boolean): Promise<HardDeleteReport> => {
    assertValidId(id);
    const params = dryRun ? '?dryRun=true' : '';
    return apiClient.post<HardDeleteReport>(`${DEV_ENDPOINT}/${id}/hard-delete${params}`);
  },
};
