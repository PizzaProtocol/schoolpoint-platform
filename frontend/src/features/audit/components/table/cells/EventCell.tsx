import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditEventType } from '../../../../../shared/audit/generated/AuditEventType';
import { resolveEventDisplay } from '../../../resolver/auditEventResolver';
import { EntityChip } from '../../../../../shared/components/EntityChip';

interface EventCellProps {
  eventType: AuditEventType;
}

export const EventCell: React.FC<EventCellProps> = ({ eventType }) => {
  const { t } = useTranslation();
  const display = resolveEventDisplay(t, eventType);

  return <EntityChip icon={display.icon} chipColor={display.color} label={display.label} />;
};
