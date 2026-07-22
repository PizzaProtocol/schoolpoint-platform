import type { AuditEventCategory } from '../../../../shared/audit/generated/AuditEventCategory';
import type { AuditEventType } from '../../../../shared/audit/generated/AuditEventType';
import type { RiskLevel } from '../../../../shared/audit/generated/RiskLevel';
import type { ResourceType } from '../../../../shared/audit/generated/ResourceType';
import type { ActorType } from '../../../../shared/audit/generated/ActorType';
import type { AuditResult } from './AuditEventDto';

export type AuditSortOrder = 'asc' | 'desc';

export interface AuditSearchRequest {
  category?: AuditEventCategory | null;
  eventType?: AuditEventType | null;
  result?: AuditResult | null;
  riskLevel?: RiskLevel | null;
  actorId?: number | null;
  actorType?: ActorType | null;
  resourceType?: ResourceType | null;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  targetType?: string | null;
  targetId?: string | null;
  errorDescription?: string | null;
  correlationId?: string | null;
  eventId?: number | null;
  page?: number;
  size?: number;
  sortBy?: string;
  sortOrder?: AuditSortOrder;
}
