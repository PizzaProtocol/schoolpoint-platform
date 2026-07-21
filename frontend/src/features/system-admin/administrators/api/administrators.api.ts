import { axiosClient } from '../../../../shared/api/axios-client';
import type { AdministratorStats, AdministratorDetails, AdministratorAuditEvent, AdministratorListResponse, AdministratorListRequest } from '../types/administrators.types';

const ENDPOINT = '/api/v1/admin/administrators';

function buildListParams(req: AdministratorListRequest): string {
  const params = new URLSearchParams();
  if (req.page !== undefined) params.append('page', String(req.page));
  if (req.size !== undefined) params.append('size', String(req.size));
  if (req.search) params.append('search', req.search);
  if (req.status && req.status !== 'ALL') params.append('status', req.status);
  return params.toString();
}

const EMPTY_LIST: AdministratorListResponse = { content: [], totalElements: 0, totalPages: 0, size: 50, number: 0 };
const EMPTY_STATS: AdministratorStats = { total: 0, active: 0, locked: 0, assignedLast30Days: 0 };
const EMPTY_DETAILS: AdministratorDetails = {
  id: 0, userId: 0, firstName: '', lastName: '', email: '', status: 'ACTIVE',
  assignedAt: '', lastLogin: null, lastActivity: null, roles: [], effectivePermissions: [],
};

function isNotFound(err: unknown): boolean {
  return (err as { response?: { status?: number } })?.response?.status === 404;
}

export const administratorsApi = {
  list: async (request: AdministratorListRequest): Promise<AdministratorListResponse> => {
    try {
      const qs = buildListParams(request);
      const response = await axiosClient.get<AdministratorListResponse>(`${ENDPOINT}?${qs}`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_LIST;
      throw err;
    }
  },

  getStats: async (): Promise<AdministratorStats> => {
    try {
      const response = await axiosClient.get<AdministratorStats>(`${ENDPOINT}/stats`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_STATS;
      throw err;
    }
  },

  getById: async (id: number): Promise<AdministratorDetails> => {
    try {
      const response = await axiosClient.get<AdministratorDetails>(`${ENDPOINT}/${id}`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return EMPTY_DETAILS;
      throw err;
    }
  },

  assign: async (userId: number): Promise<void> => {
    try {
      await axiosClient.post(ENDPOINT, { userId });
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }
  },

  removeRole: async (id: number): Promise<void> => {
    try {
      await axiosClient.delete(`${ENDPOINT}/${id}/role`);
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

  getAuditLog: async (id: number): Promise<AdministratorAuditEvent[]> => {
    try {
      const response = await axiosClient.get<AdministratorAuditEvent[]>(`${ENDPOINT}/${id}/audit`);
      return response.data;
    } catch (err) {
      if (isNotFound(err)) return [];
      throw err;
    }
  },
};
