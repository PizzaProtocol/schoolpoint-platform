import type { AuditEventType } from '../../../shared/audit/generated/AuditEventType';
import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import { AUDIT_EVENT_META } from '../../../shared/audit/generated/AuditEventMeta';
import { AUDIT_EVENT_LABELS } from '../i18n/generated/auditEventLabels';
import { EVENT_ICON_OVERRIDES } from '../config/icons';
import { AUDIT_CATEGORY_CONFIG } from '../config/categories';

export interface EventDisplayInfo {
  label: string;
  icon: MaterialSymbolName;
  color: string;
}

export function resolveEventLabel(
  t: (key: string) => string,
  eventType: AuditEventType | null | undefined,
): string {
  if (!eventType) return '\u2014';
  const labelKey = AUDIT_EVENT_LABELS[eventType];
  if (labelKey) return t(labelKey);
  return eventType;
}

export function resolveEventIcon(eventType: AuditEventType | null | undefined): MaterialSymbolName {
  if (!eventType) return 'event';
  const override = EVENT_ICON_OVERRIDES[eventType];
  if (override) return override;
  const meta = AUDIT_EVENT_META[eventType];
  if (meta) {
    const cat = meta.category as AuditEventCategory;
    return AUDIT_CATEGORY_CONFIG[cat]?.icon ?? 'event';
  }
  return 'event';
}

export function resolveEventColor(eventType: AuditEventType | null | undefined): string {
  if (!eventType) return '#6B7280';
  const meta = AUDIT_EVENT_META[eventType];
  if (meta) {
    const cat = meta.category as AuditEventCategory;
    return AUDIT_CATEGORY_CONFIG[cat]?.color ?? '#6B7280';
  }
  return '#6B7280';
}

export function resolveEventDisplay(
  t: (key: string) => string,
  eventType: AuditEventType | null | undefined,
): EventDisplayInfo {
  return {
    label: resolveEventLabel(t, eventType),
    icon: resolveEventIcon(eventType),
    color: resolveEventColor(eventType),
  };
}
