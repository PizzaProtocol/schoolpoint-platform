import type { AuditEventType } from '../../../shared/audit/generated/AuditEventType';
import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import { AUDIT_CATEGORY_CONFIG } from './categories';
import { AUDIT_EVENT_META } from '../../../shared/audit/generated/AuditEventMeta';

export const EVENT_ICON_OVERRIDES: Partial<Record<AuditEventType, MaterialSymbolName>> = {
  LOGIN_SUCCESS: 'login',
  LOGIN_FAILED: 'login',
  LOGOUT: 'logout',
  ROLE_CREATED: 'shield',
  ROLE_UPDATED: 'shield',
  ROLE_DELETED: 'shield',
  ROLE_ASSIGNED: 'assignment',
  ROLE_REMOVED: 'assignment',
  SUBJECT_CREATED: 'menu_book',
  SUBJECT_UPDATED: 'menu_book',
  SUBJECT_DELETED: 'menu_book',
  QUESTION_CREATED: 'quiz',
  QUESTION_UPDATED: 'quiz',
  QUESTION_DELETED: 'quiz',
  SYSTEM_STARTUP: 'server',
  SYSTEM_SHUTDOWN: 'server',
  IMPORT_STARTED: 'upload',
  IMPORT_COMPLETED: 'upload',
  EXPORT_STARTED: 'download',
  EXPORT_COMPLETED: 'download',
  BACKUP_CREATED: 'backup',
  SYSTEM_HEALTH_WARNING: 'warning',
  SYSTEM_HEALTH_CRITICAL: 'critical',
  ACCESS_DENIED: 'block',
  EMAIL_SENT: 'mail',
  CACHE_CLEARED: 'cache',
};

export function getEventIcon(eventType: AuditEventType): MaterialSymbolName {
  const override = EVENT_ICON_OVERRIDES[eventType];
  if (override) return override;
  const cat = AUDIT_EVENT_META[eventType]?.category;
  if (cat) return AUDIT_CATEGORY_CONFIG[cat as AuditEventCategory]?.icon ?? 'event';
  return 'event';
}
