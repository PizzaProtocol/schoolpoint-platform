import { axiosClient } from '../../../../shared/api/axios-client';
import type { StaffStats, StaffDetails, StaffAuditEvent, StaffListResponse, StaffListRequest, ResetPasswordResponse } from '../types/staff.types';

const ENDPOINT = '/api/v1/admin/staff';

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

function isNotFound(err: unknown): boolean {
  return (err as { response?: { status?: number } })?.response?.status === 404;
}

export const staffApi = {
  list: async (request: StaffListRequest): Promise<StaffListResponse> => {
    try {
      const qs = buildListParams(request);
      const response = await axiosClient.get<StaffListResponse>(`${ENDPOINT}?${qs}`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_LIST;
      throw err;
    }
  },

  getStats: async (): Promise<StaffStats> => {
    try {
      const response = await axiosClient.get<StaffStats>(`${ENDPOINT}/stats`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_STATS;
      throw err;
    }
  },

  getById: async (id: number): Promise<StaffDetails> => {
    try {
      const response = await axiosClient.get<StaffDetails>(`${ENDPOINT}/${id}`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_DETAILS;
      throw err;
    }
  },

  assign: async (userId: number, roleCode: string): Promise<void> => {
    try {
      await axiosClient.post(ENDPOINT, { userId, roleCode });
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  },

  removeRole: async (userId: number, roleCode: string): Promise<void> => {
    try {
      await axiosClient.delete(`${ENDPOINT}/${userId}/roles/${roleCode}`);
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  },

  lock: async (id: number, reason: string): Promise<void> => {
    try {
      await axiosClient.post(`${ENDPOINT}/${id}/lock`, { reason });
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  },

  unlock: async (id: number): Promise<void> => {
    try {
      await axiosClient.post(`${ENDPOINT}/${id}/unlock`);
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  },

  resetPassword: async (userId: number, newPassword: string): Promise<ResetPasswordResponse> => {
    if (!userId) {
      throw new Error('User id is required for password reset');
    }
    console.log('Reset password userId:', userId);
    const response = await axiosClient.post<ResetPasswordResponse>(`/api/v1/admin/staff/${userId}/password-reset`, { newPassword });
    return response.data;
  },

  getAuditLog: async (id: number): Promise<StaffAuditEvent[]> => {
    try {
      const response = await axiosClient.get<StaffAuditEvent[]>(`${ENDPOINT}/${id}/audit`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return [];
      throw err;
    }
  },
};
