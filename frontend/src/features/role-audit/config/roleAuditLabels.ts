import type { RoleAuditEventType } from '../types/roleAudit.types';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import type { TranslationKeys } from '../../../shared/i18n/useTranslation';

export interface EventTypeStyle {
  icon: MaterialSymbolName;
  color: string;
  labelKey: TranslationKeys;
}

export const EVENT_TYPE_STYLES: Record<RoleAuditEventType, EventTypeStyle> = {
  ROLE_PERMISSIONS_REPLACED: {
    icon: 'lock',
    color: 'primary.main',
    labelKey: 'roleAudit.permissionsUpdated',
  },
  ROLE_ASSIGNED: {
    icon: 'person_add',
    color: 'success.main',
    labelKey: 'roleAudit.roleAssigned',
  },
  ROLE_REMOVED: {
    icon: 'person_remove',
    color: 'warning.main',
    labelKey: 'roleAudit.roleRemoved',
  },
  ROLE_CREATED: {
    icon: 'add_circle',
    color: 'info.main',
    labelKey: 'roleAudit.roleCreated',
  },
  ROLE_UPDATED: {
    icon: 'edit',
    color: 'info.main',
    labelKey: 'roleAudit.roleUpdated',
  },
  ROLE_DELETED: {
    icon: 'delete',
    color: 'error.main',
    labelKey: 'roleAudit.roleDeleted',
  },
  ROLE_RESTORED: {
    icon: 'restore',
    color: 'info.main',
    labelKey: 'roleAudit.roleRestored',
  },
};

export const ROLE_AUDIT_EVENT_TYPES: RoleAuditEventType[] = [
  'ROLE_PERMISSIONS_REPLACED',
  'ROLE_ASSIGNED',
  'ROLE_REMOVED',
  'ROLE_CREATED',
  'ROLE_UPDATED',
  'ROLE_DELETED',
  'ROLE_RESTORED',
];

/**
 * Parse the raw details field into a typed object.
 * Backend may return details as a JSON object or as a JSON string.
 * Handle both cases.
 */
export function parseDetails(raw: unknown): unknown {
  if (raw == null) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return null;
}
