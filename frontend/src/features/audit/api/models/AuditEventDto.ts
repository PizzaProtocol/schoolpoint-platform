import type { AuditEventCategory } from '../../../../shared/audit/generated/AuditEventCategory';
import type { AuditEventType } from '../../../../shared/audit/generated/AuditEventType';
import type { RiskLevel } from '../../../../shared/audit/generated/RiskLevel';
import type { ResourceType } from '../../../../shared/audit/generated/ResourceType';
import type { ActorType } from '../../../../shared/audit/generated/ActorType';
import type { AuditActorDto } from './AuditActorDto';
import type { AuditTargetDto } from './AuditTargetDto';

export type AuditResult = 'SUCCESS' | 'FAILURE' | 'WARNING';

export interface ChangeEntry {
  type: 'ADD' | 'REMOVE' | 'UPDATE' | 'INFO';
  label: string;
  value: string | null;
  oldValue: string | null;
  newValue: string | null;
}

export interface AuditEventDto {
  id: number;
  eventId: string;
  occurredAt: string;
  category: AuditEventCategory;
  eventType: AuditEventType;
  result: AuditResult;
  riskLevel: RiskLevel;
  actor: AuditActorDto | null;
  actorType: ActorType | null;
  resourceType: ResourceType | null;
  target: AuditTargetDto | null;
  eventDisplayName: string | null;
  resultDisplay: string | null;
  actorDisplay: string | null;
  targetDisplay: string | null;
  errorDescription: string | null;
  details: Record<string, unknown> | null;
  httpMethod: string | null;
  requestPath: string | null;
  correlationId: string | null;
  ipAddress: string | null;
  userAgent: string | null;

  summary: string | null;
  entityDisplayName: string | null;
  entityDisplayType: string | null;
  changeSet: ChangeEntry[] | null;
}
