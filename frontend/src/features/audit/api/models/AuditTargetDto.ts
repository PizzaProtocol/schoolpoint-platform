import type { ResourceType } from '../../../../shared/audit/generated/ResourceType';

export interface AuditTargetDto {
  type: ResourceType | null;
  id: string | null;
  code: string | null;
  name: string | null;
}
