export type RoleAuditEventType =
  | 'ROLE_PERMISSIONS_REPLACED'
  | 'ROLE_ASSIGNED'
  | 'ROLE_REMOVED'
  | 'ROLE_CREATED'
  | 'ROLE_UPDATED'
  | 'ROLE_DELETED'
  | 'ROLE_RESTORED';

export type RoleAuditResult = 'SUCCESS' | 'FAILURE';

export interface RolePermissionDelta {
  added: string[];
  removed: string[];
}

export interface RoleAssignmentDelta {
  previousRole: string | null;
  newRole: string | null;
  username?: string;
  displayName?: string;
}

export interface RoleUpdateDelta {
  changes: Record<string, { from: unknown; to: unknown }>;
}

export interface RoleAuditActor {
  id: number | null;
  displayName: string | null;
  username: string | null;
  roles: string[];
}

export interface RoleAuditTarget {
  type: string;
  id: string | null;
  name: string | null;
  code: string | null;
}

export interface RoleAuditEvent {
  id: number;
  eventId: string;
  occurredAt: string;
  eventType: RoleAuditEventType;
  category: string;
  result: RoleAuditResult;
  actor: RoleAuditActor | null;
  target: RoleAuditTarget | null;
  details: unknown;
  correlationId: string | null;
  ipAddress: string | null;
}

export interface RoleAuditPageResponse {
  content: RoleAuditEvent[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export type RoleAuditSortField = 'occurredAt' | 'eventType' | 'result' | 'actorId';
export type RoleAuditSortOrder = 'asc' | 'desc';

export interface RoleAuditSearchRequest {
  page?: number;
  size?: number;
  sortBy?: RoleAuditSortField;
  sortOrder?: RoleAuditSortOrder;
  eventType?: RoleAuditEventType | null;
  result?: RoleAuditResult | null;
  actorId?: number | null;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}
