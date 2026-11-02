import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditEventType } from '../../../../../shared/audit/generated/AuditEventType';
import { resolveEventDisplay } from '../../../resolver/auditEventResolver';
import { translateEventType } from '../../../../../shared/lib/auditLocalization';
import { EntityChip } from '../../../../../shared/components/EntityChip';

interface EventCellProps {
  eventType: AuditEventType;
}

export const EventCell: React.FC<EventCellProps> = ({ eventType }) => {
  const { t } = useTranslation();
  const display = resolveEventDisplay(t, eventType);
  const label = translateEventType(eventType ?? undefined);

  return <EntityChip icon={display.icon} chipColor={display.color} label={label} />;
};
