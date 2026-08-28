import React from 'react';
import { Chip, type ChipProps } from '@mui/material';
import type { HomeworkStatus } from '../types/Homework';

const STATUS_CONFIG: Record<HomeworkStatus, { color: ChipProps['color']; label: string }> = {
  DRAFT: { color: 'default', label: 'Черновик' },
  ARCHIVED: { color: 'warning', label: 'В архиве' },
};

interface HomeworkStatusBadgeProps {
  status: HomeworkStatus;
}

export const HomeworkStatusBadge: React.FC<HomeworkStatusBadgeProps> = ({ status }) => {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG.DRAFT;
  return (
    <Chip
      size="small"
      label={config.label}
      color={config.color}
      variant="outlined"
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};
