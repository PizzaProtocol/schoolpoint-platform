import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type {
  BulkPasswordResetRequest,
  BulkPasswordResetResponse,
  BulkUnlockRequest,
  SendResetLinksRequest,
  SendResetLinksResponse,
  RecoveryHistoryResponse,
} from '../types';

export const accessRecoveryApi = {
  bulkResetPasswords: async (data: BulkPasswordResetRequest): Promise<BulkPasswordResetResponse> => {
    return apiClient.post<BulkPasswordResetResponse>(API_ENDPOINTS.admin.accessRecovery.bulkResetPasswords, data);
  },

  bulkUnlock: async (data: BulkUnlockRequest): Promise<void> => {
    await apiClient.post(API_ENDPOINTS.admin.accessRecovery.bulkUnlock, data);
  },

  sendResetLinks: async (data: SendResetLinksRequest): Promise<SendResetLinksResponse> => {
    return apiClient.post<SendResetLinksResponse>(API_ENDPOINTS.admin.accessRecovery.sendResetLinks, data);
  },

  getHistory: async (page = 0, size = 20): Promise<RecoveryHistoryResponse> => {
    return apiClient.get<RecoveryHistoryResponse>(API_ENDPOINTS.admin.accessRecovery.history(page, size));
  },
};
