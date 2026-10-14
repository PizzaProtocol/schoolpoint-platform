import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import { NotFoundError } from '../../../../shared/api/errors';
import type { AdministratorStats, AdministratorDetails, AdministratorAuditEvent, AdministratorListResponse, AdministratorListRequest } from '../types/administrators.types';

const ENDPOINT = API_ENDPOINTS.admin.administrators;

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

export const administratorsApi = {
  list: async (request: AdministratorListRequest): Promise<AdministratorListResponse> => {
    try {
      const qs = buildListParams(request);
      return await apiClient.get<AdministratorListResponse>(`${ENDPOINT}?${qs}`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_LIST;
      throw err;
    }
  },

  getStats: async (): Promise<AdministratorStats> => {
    try {
      return await apiClient.get<AdministratorStats>(`${ENDPOINT}/stats`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_STATS;
      throw err;
    }
  },

  getById: async (id: number): Promise<AdministratorDetails> => {
    try {
      return await apiClient.get<AdministratorDetails>(`${ENDPOINT}/${id}`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return EMPTY_DETAILS;
      throw err;
    }
  },

  assign: async (userId: number): Promise<void> => {
    try {
      await apiClient.post(ENDPOINT, { userId });
    } catch (err) {
      if (!NotFoundError.isInstance(err)) throw err;
    }
  },

  removeRole: async (id: number): Promise<void> => {
    try {
      await apiClient.delete(`${ENDPOINT}/${id}/role`);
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

  getAuditLog: async (id: number): Promise<AdministratorAuditEvent[]> => {
    try {
      return await apiClient.get<AdministratorAuditEvent[]>(`${ENDPOINT}/${id}/audit`);
    } catch (err) {
      if (NotFoundError.isInstance(err)) return [];
      throw err;
    }
  },
};
