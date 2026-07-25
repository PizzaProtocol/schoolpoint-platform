// AUTO-GENERATED from audit-event-types.yaml. DO NOT EDIT.
import { AuditEventCategory } from './../../../../shared/audit/generated/AuditEventCategory.ts';

export const AUDIT_CATEGORY_LABELS: Record<AuditEventCategory, string> = {
  [AuditEventCategory.AUTHENTICATION]: 'audit.categoryAuthentication',
  [AuditEventCategory.USER_MANAGEMENT]: 'audit.categoryUserManagement',
  [AuditEventCategory.SECURITY]: 'audit.categorySecurity',
  [AuditEventCategory.CONTENT]: 'audit.categoryContent',
  [AuditEventCategory.ASSESSMENT]: 'audit.categoryAssessment',
  [AuditEventCategory.GAMIFICATION]: 'audit.categoryGamification',
  [AuditEventCategory.ORGANIZATION]: 'audit.categoryOrganization',
  [AuditEventCategory.SYSTEM]: 'audit.categorySystem',
  [AuditEventCategory.REFERENCE_DATA]: 'audit.categoryReferenceData',
};
