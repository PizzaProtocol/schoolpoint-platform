import { apiClient } from '../../../shared/api/client/ApiClient';
import type {
  BulkPasswordResetRequest,
  BulkPasswordResetResponse,
  BulkUnlockRequest,
  SendResetLinksRequest,
  SendResetLinksResponse,
  RecoveryHistoryResponse,
} from '../types';

const ENDPOINT = '/api/v1/admin/access-recovery';

export const accessRecoveryApi = {
  bulkResetPasswords: async (data: BulkPasswordResetRequest): Promise<BulkPasswordResetResponse> => {
    return apiClient.post<BulkPasswordResetResponse>(`${ENDPOINT}/bulk-reset-passwords`, data);
  },

  bulkUnlock: async (data: BulkUnlockRequest): Promise<void> => {
    await apiClient.post(`${ENDPOINT}/bulk-unlock`, data);
  },

  sendResetLinks: async (data: SendResetLinksRequest): Promise<SendResetLinksResponse> => {
    return apiClient.post<SendResetLinksResponse>(`${ENDPOINT}/send-reset-links`, data);
  },

  getHistory: async (page = 0, size = 20): Promise<RecoveryHistoryResponse> => {
    return apiClient.get<RecoveryHistoryResponse>(`${ENDPOINT}/history?page=${page}&size=${size}`);
  },
};
