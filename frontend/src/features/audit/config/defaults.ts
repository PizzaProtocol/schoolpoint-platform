export const AUDIT_SORT_FIELDS = [
  'occurredAt',
  'eventType',
  'category',
  'result',
  'riskLevel',
  'actorId',
] as const;

export type AuditSortField = (typeof AUDIT_SORT_FIELDS)[number];

export const DEFAULT_AUDIT_SORT_FIELD: AuditSortField = 'occurredAt';
export const DEFAULT_AUDIT_SORT_ORDER = 'desc' as const;
export const DEFAULT_AUDIT_PAGE_SIZE = 10;
