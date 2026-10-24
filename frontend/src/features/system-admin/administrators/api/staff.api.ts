import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import { NotFoundError } from '../../../../shared/api/errors';
import type { StaffStats, StaffDetails, StaffAuditEvent, StaffListResponse, StaffListRequest, ResetPasswordResponse } from '../types/staff.types';

const ENDPOINT = API_ENDPOINTS.admin.staff;

function buildListParams(req: StaffListRequest): string {
  const params = new URLSearchParams();
  if (req.page !== undefined) params.append('page', String(req.page));
  if (req.size !== undefined) params.append('size', String(req.size));
  if (req.search) params.append('search', req.search);
  if (req.status && req.status !== 'ALL') params.append('status', req.status);
  return params.toString();
}

const EMPTY_LIST: StaffListResponse = { content: [], totalElements: 0, totalPages: 0, size: 50, number: 0 };
const EMPTY_STATS: StaffStats = { total: 0, active: 0, locked: 0, assignedLast30Days: 0 };
const EMPTY_DETAILS: StaffDetails = {
  id: 0, userId: 0, firstName: '', lastName: '', email: '', status: 'ACTIVE',
  assignedAt: '', lastLogin: null, lastActivity: null, roles: [], effectivePermissions: [],
};

export const staffApi = {
  list: async (request: StaffListRequest): Promise<StaffListResponse> => {
    try {
      const qs = buildListParams(request);
      return await apiClient.get<StaffListResponse>(`${ENDPOINT}?${qs}`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_LIST;
      throw err;
    }
  },

  getStats: async (): Promise<StaffStats> => {
    try {
      return await apiClient.get<StaffStats>(`${ENDPOINT}/stats`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_STATS;
      throw err;
    }
  },

  getById: async (id: number): Promise<StaffDetails> => {
    try {
      return await apiClient.get<StaffDetails>(`${ENDPOINT}/${id}`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_DETAILS;
      throw err;
    }
  },

  assign: async (userId: number, roleCode: string): Promise<void> => {
    try {
      await apiClient.post(ENDPOINT, { userId, roleCode });
    } catch (err) {
      if (!NotFoundError.isInstance(err)) throw err;
    }
  },

  removeRole: async (userId: number, roleCode: string): Promise<void> => {
    try {
      await apiClient.delete(`${ENDPOINT}/${userId}/roles/${roleCode}`);
    } catch (err) {
      if (!NotFoundError.isInstance(err)) throw err;
    }
  },

  lock: async (id: number, reason: string): Promise<void> => {
    try {
      await apiClient.post(`${ENDPOINT}/${id}/lock`, { reason });
    } catch (err) {
      if (!NotFoundError.isInstance(err)) throw err;
    }
  },

  unlock: async (id: number): Promise<void> => {
    try {
      await apiClient.post(`${ENDPOINT}/${id}/unlock`);
    } catch (err) {
      if (!NotFoundError.isInstance(err)) throw err;
    }
  },

  resetPassword: async (userId: number, newPassword: string): Promise<ResetPasswordResponse> => {
    if (!userId) {
      throw new Error('User id is required for password reset');
    }
    return await apiClient.post<ResetPasswordResponse>(API_ENDPOINTS.admin.staffPasswordReset(userId), { newPassword });
  },

  getAuditLog: async (id: number): Promise<StaffAuditEvent[]> => {
    try {
      return await apiClient.get<StaffAuditEvent[]>(`${ENDPOINT}/${id}/audit`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return [];
      throw err;
    }
  },
};
