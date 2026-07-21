import { useQuery } from '@tanstack/react-query';
import { roleAuditApi } from '../api/roleAuditApi';
import type { RoleAuditSearchRequest } from '../types/roleAudit.types';

export function useRoleAudit(roleCode: string, filters: RoleAuditSearchRequest) {
  return useQuery({
    queryKey: ['roleAudit', roleCode, filters],
    queryFn: () => roleAuditApi.getRoleAudit(roleCode, filters),
    placeholderData: (prev) => prev,
  });
}
