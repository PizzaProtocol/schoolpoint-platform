import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { AuditSearchRequest } from './models/AuditSearchRequest';
import type { AuditSearchResponse } from './models/AuditSearchResponse';

const ENDPOINT = API_ENDPOINTS.admin.audit.events;

export const auditApi = {
  search: async (request: AuditSearchRequest): Promise<AuditSearchResponse> => {
    const params = new URLSearchParams();

    const backendPage = request.page != null ? Math.max(0, request.page - 1) : 0;
    params.append('page', String(backendPage));
    params.append('size', String(request.size ?? 10));

    if (request.category) params.append('category', request.category);
    if (request.eventType) params.append('eventType', request.eventType);
    if (request.result) params.append('result', request.result);
    if (request.riskLevel) params.append('riskLevel', request.riskLevel);
    if (request.actorId != null) params.append('actorId', String(request.actorId));
    if (request.actorType) params.append('actorType', request.actorType);
    if (request.resourceType) params.append('resourceType', request.resourceType);
    if (request.targetType) params.append('targetType', request.targetType);
    if (request.targetId) params.append('targetId', request.targetId);
    if (request.errorDescription) params.append('errorDescription', request.errorDescription);
    if (request.correlationId) params.append('correlationId', request.correlationId);
    if (request.eventId != null) params.append('eventId', String(request.eventId));
    if (request.search) params.append('search', request.search);
    if (request.dateFrom) params.append('dateFrom', request.dateFrom);
    if (request.dateTo) params.append('dateTo', request.dateTo);
    if (request.sortBy) params.append('sort', `${request.sortBy},${request.sortOrder ?? 'desc'}`);

    return await apiClient.get<AuditSearchResponse>(`${ENDPOINT}?${params.toString()}`);
  },

  getTimeline: async (
    resourceType: string,
    resourceId: string | number,
  ): Promise<AuditSearchResponse> => {
    const url = API_ENDPOINTS.admin.audit.timeline(resourceType, resourceId);
    return await apiClient.get<AuditSearchResponse>(url);
  },
};
