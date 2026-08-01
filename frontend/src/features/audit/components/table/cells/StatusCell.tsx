import React from 'react';
import { Tooltip } from '@mui/material';
import { MaterialSymbol } from '../../../../../shared/design-system/components/MaterialSymbol';
import type { AuditResult } from '../../../api/models/AuditEventDto';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import { resolveResultDisplay } from '../../../resolver/auditResultResolver';

interface StatusCellProps {
  result: AuditResult;
}

export const StatusCell: React.FC<StatusCellProps> = ({ result }) => {
  const { t } = useTranslation();
  const display = resolveResultDisplay(t, result);

  return (
    <Tooltip title={display.label} arrow>
      <MaterialSymbol name={display.icon} size={18} style={{ color: display.color }} />
    </Tooltip>
  );
};
