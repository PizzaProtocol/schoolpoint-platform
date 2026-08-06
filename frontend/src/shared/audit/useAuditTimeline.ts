import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../../features/audit/api/audit.api';
import { queryKeys } from '../api/query/queryKeys';

export const useAuditTimeline = (resourceType: string, resourceId: string | number) =>
  useQuery({
    queryKey: queryKeys.audit.timeline(resourceType, resourceId),
    queryFn: () => auditApi.getTimeline(resourceType, resourceId),
    enabled: resourceType != null && resourceId != null,
    placeholderData: (prev) => prev,
  });
