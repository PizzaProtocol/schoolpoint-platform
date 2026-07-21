import { axiosClient } from '../../../shared/api/axios-client';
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
    const response = await axiosClient.post<BulkPasswordResetResponse>(`${ENDPOINT}/bulk-reset-passwords`, data);
    return response.data;
  },

  bulkUnlock: async (data: BulkUnlockRequest): Promise<void> => {
    await axiosClient.post(`${ENDPOINT}/bulk-unlock`, data);
  },

  sendResetLinks: async (data: SendResetLinksRequest): Promise<SendResetLinksResponse> => {
    const response = await axiosClient.post<SendResetLinksResponse>(`${ENDPOINT}/send-reset-links`, data);
    return response.data;
  },

  getHistory: async (page = 0, size = 20): Promise<RecoveryHistoryResponse> => {
    const response = await axiosClient.get<RecoveryHistoryResponse>(`${ENDPOINT}/history?page=${page}&size=${size}`);
    return response.data;
  },
};
