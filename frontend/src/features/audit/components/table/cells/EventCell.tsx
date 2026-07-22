import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditEventType } from '../../../../../shared/audit/generated/AuditEventType';
import type { AuditEventCategory } from '../../../../../shared/audit/generated/AuditEventCategory';
import { AUDIT_CATEGORY_CONFIG } from '../../../config/categories';
import { AUDIT_EVENT_META } from '../../../../../shared/audit/generated/AuditEventMeta';
import { AUDIT_EVENT_LABELS } from '../../../i18n/generated/auditEventLabels';
import { EntityChip } from '../../../../../shared/components/EntityChip';
import { getEventIcon } from '../../../config/icons';

interface EventCellProps {
  eventType: AuditEventType;
}

export const EventCell: React.FC<EventCellProps> = ({ eventType }) => {
  const { t } = useTranslation();
  const meta = AUDIT_EVENT_META[eventType];
  const catConfig = meta
    ? AUDIT_CATEGORY_CONFIG[meta.category as AuditEventCategory]
    : undefined;
  const color = catConfig?.color ?? '#6B7280';
  const labelKey = AUDIT_EVENT_LABELS[eventType];
  const label = labelKey ? t(labelKey as 'audit.eventLoginSuccess') : eventType;
  const icon = getEventIcon(eventType);

  return <EntityChip icon={icon} chipColor={color} label={label} />;
};
