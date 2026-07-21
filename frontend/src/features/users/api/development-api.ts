import { axiosClient } from '../../../shared/api';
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
    const response = await axiosClient.post<HardDeleteReport>(`${DEV_ENDPOINT}/${id}/hard-delete${params}`);
    return response.data;
  },
};
