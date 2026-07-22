// AUTO-GENERATED from audit-event-types.yaml. DO NOT EDIT.

export const AuditEventCategory = {
  AUTHENTICATION: 'AUTHENTICATION',
  USER_MANAGEMENT: 'USER_MANAGEMENT',
  SECURITY: 'SECURITY',
  CONTENT: 'CONTENT',
  ASSESSMENT: 'ASSESSMENT',
  GAMIFICATION: 'GAMIFICATION',
  ORGANIZATION: 'ORGANIZATION',
  SYSTEM: 'SYSTEM',
  REFERENCE_DATA: 'REFERENCE_DATA',
} as const;

export type AuditEventCategory = (typeof AuditEventCategory)[keyof typeof AuditEventCategory];
