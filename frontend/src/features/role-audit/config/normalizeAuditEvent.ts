import type { RoleAuditEvent, RoleAuditActor, RoleAuditTarget } from '../types/roleAudit.types';

export interface NormalizedAuditEvent {
  id: number;
  eventId: string;
  occurredAt: string;
  eventType: string;
  category: string;
  result: string;
  actor: NormalizedActor | null;
  target: NormalizedTarget | null;
  details: unknown;
  correlationId: string | null;
  ipAddress: string | null;
}

interface NormalizedActor {
  id: number | null;
  displayName: string | null;
  username: string | null;
  roles: string[];
}

interface NormalizedTarget {
  type: string;
  id: string | null;
  name: string | null;
  code: string | null;
}

function normalizeActor(raw: RoleAuditActor | null | undefined): NormalizedActor | null {
  if (!raw) return null;
  return {
    id: raw.id ?? null,
    displayName: raw.displayName ?? null,
    username: raw.username ?? null,
    roles: Array.isArray(raw.roles) ? raw.roles : [],
  };
}

function normalizeTarget(raw: RoleAuditTarget | null | undefined): NormalizedTarget | null {
  if (!raw) return null;
  return {
    type: raw.type ?? '',
    id: raw.id ?? null,
    name: raw.name ?? null,
    code: raw.code ?? null,
  };
}

export function normalizeAuditEvent(raw: RoleAuditEvent | null | undefined): NormalizedAuditEvent | null {
  if (!raw) return null;

  return {
    id: raw.id ?? 0,
    eventId: raw.eventId ?? '',
    occurredAt: raw.occurredAt ?? '',
    eventType: raw.eventType ?? '',
    category: raw.category ?? '',
    result: raw.result ?? 'SUCCESS',
    actor: normalizeActor(raw.actor),
    target: normalizeTarget(raw.target),
    details: raw.details ?? null,
    correlationId: raw.correlationId ?? null,
    ipAddress: raw.ipAddress ?? null,
  };
}
