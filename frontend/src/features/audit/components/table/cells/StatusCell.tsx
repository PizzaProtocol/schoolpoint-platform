import React from 'react';
import { MaterialSymbol } from '../../../../../shared/design-system/components/MaterialSymbol';
import type { AuditResult } from '../../../api/models/AuditEventDto';
import { getResultColor } from '../../../config/colors';

interface StatusCellProps {
  result: AuditResult;
}

export const StatusCell: React.FC<StatusCellProps> = ({ result }) => {
  const color = getResultColor(result);
  const iconName = result === 'SUCCESS' ? 'check_circle'
    : result === 'FAILURE' ? 'error'
    : 'warning';

  const muiColor = color === 'success' ? '#22C55E'
    : color === 'error' ? '#EF4444'
    : '#F59E0B';

  return <MaterialSymbol name={iconName} size={18} style={{ color: muiColor }} />;
};
