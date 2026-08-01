import { apiClient } from '../../../shared/api/client/ApiClient';
import type { RoleAuditPageResponse, RoleAuditSearchRequest } from '../types/roleAudit.types';

const ENDPOINT = '/api/v1/system/roles';

export const roleAuditApi = {
  getRoleAudit: async (
    roleCode: string,
    request: RoleAuditSearchRequest,
  ): Promise<RoleAuditPageResponse> => {
    const params = new URLSearchParams();
    const backendPage = request.page != null ? Math.max(0, request.page - 1) : 0;
    params.append('page', String(backendPage));
    params.append('size', String(request.size ?? 10));

    if (request.sortBy) params.append('sort', `${request.sortBy},${request.sortOrder ?? 'desc'}`);
    if (request.eventType) params.append('eventType', request.eventType);
    if (request.result) params.append('result', request.result);
    if (request.actorId != null) params.append('actorId', String(request.actorId));
    if (request.search) params.append('search', request.search);
    if (request.dateFrom) params.append('dateFrom', request.dateFrom);
    if (request.dateTo) params.append('dateTo', request.dateTo);

    return apiClient.get<RoleAuditPageResponse>(
      `${ENDPOINT}/${encodeURIComponent(roleCode)}/audit?${params.toString()}`,
    );
  },
};
