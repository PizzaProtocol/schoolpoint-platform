/**
 * Audit API contracts.
 *
 * Must stay synchronized with backend DTOs.
 *
 * Backend AuditEventResponse uses nested DTOs:
 *   actor: AuditActorDto | null
 *   target: TargetDto | null
 *   details: AuditDetails (polymorphic, JSONB)
 */

import type { AuditSortField } from '../config/audit.constants';

export type AuditSortOrder = 'asc' | 'desc';

export const AUDIT_CATEGORIES = [
  'AUTHENTICATION',
  'USER_MANAGEMENT',
  'SYSTEM',
] as const;
export type AuditEventCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_EVENT_TYPES = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGOUT',
  'EMAIL_CHANGED',
  'EMAIL_VERIFIED',
  'PASSWORD_CHANGED',
  'USER_BLOCKED',
  'USER_UNBLOCKED',
  'SYSTEM_SETTING_CHANGED',
] as const;
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

export const AUDIT_RESULTS = [
  'SUCCESS',
  'FAILURE',
  'WARNING',
] as const;
export type AuditResult = (typeof AUDIT_RESULTS)[number];

/** Backend AuditActorDto — nested inside AuditEventResponse. */
export interface AuditActor {
  /** User ID (null for anonymous/system events) */
  id: number | null;
  /** Login at the moment of event */
  username: string | null;
  /** Display name at the moment of event */
  displayName: string | null;
  /** Granted roles at the moment of event */
  roles: string[] | null;
}

/** Backend TargetDto — nested inside AuditEventResponse. */
export interface AuditTarget {
  /** Entity type (USER, ROLE, etc.) */
  type: string | null;
  /** Technical identifier */
  id: string | null;
  /** Stable business identifier */
  code: string | null;
  /** Human-readable entity name at the moment of event */
  name: string | null;
}

/**
 * Backend `details` is a polymorphic JSONB value serialized via Jackson
 * JsonSubTypes. The `schema` field acts as the type discriminator.
 *
 * Common schemas:
 *   "legacy_string@1" — simple string details with `message` field
 *   "permission_changed" — PermissionDelta
 *   "role_assignment" — RoleAssignmentDelta
 *   "role_permission" — RolePermissionDelta
 */
export interface AuditDetails {
  schema: string;
  message?: string;
  [key: string]: unknown;
}

export type ActorType = 'USER' | 'SYSTEM' | 'SYSTEM_ADMIN' | 'ADMINISTRATOR' | 'ANONYMOUS' | 'UNAUTHORIZED';

export interface AuditEvent {
  id: number;
  category: AuditEventCategory;
  eventType: AuditEventType;
  result: AuditResult;
  actor: AuditActor | null;
  target: AuditTarget | null;
  /** Human-readable initiator name resolved by backend */
  actorDisplay: string | null;
  /** Actor type discriminator: USER, SYSTEM, ANONYMOUS, UNAUTHORIZED */
  actorType: ActorType | null;
  /** Human-readable error reason resolved by backend */
  errorDescription: string | null;
  details: AuditDetails | null;
  httpMethod: string | null;
  requestPath: string | null;
  correlationId: string | null;
  ipAddress: string | null;
  occurredAt: string;
}

export interface AuditSearchRequest {
  category?: AuditEventCategory | null;
  eventType?: AuditEventType | null;
  result?: AuditResult | null;
  actorId?: number | null;
  targetType?: string | null;
  targetId?: string | null;
  errorDescription?: string | null;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  size?: number;
  sortBy?: AuditSortField;
  sortOrder?: AuditSortOrder;
}

export interface AuditPageResponse {
  content: AuditEvent[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
}

export type AuditSearchResponse = AuditPageResponse;
