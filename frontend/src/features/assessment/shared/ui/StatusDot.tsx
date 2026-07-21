import React from 'react';
import { Box, Tooltip } from '@mui/material';
import { QuestionStatus } from '../../core/enums';

const COLORS: Record<QuestionStatus, string> = {
  [QuestionStatus.DRAFT]: '#9e9e9e',
  [QuestionStatus.IN_REVIEW]: '#ff9800',
  [QuestionStatus.PUBLISHED]: '#4caf50',
  [QuestionStatus.ARCHIVED]: '#f44336',
};

const LABELS: Record<QuestionStatus, string> = {
  [QuestionStatus.DRAFT]: 'Draft',
  [QuestionStatus.IN_REVIEW]: 'In Review',
  [QuestionStatus.PUBLISHED]: 'Published',
  [QuestionStatus.ARCHIVED]: 'Archived',
};

interface StatusDotProps {
  status: QuestionStatus;
  size?: number;
}

export const StatusDot: React.FC<StatusDotProps> = ({ status, size = 12 }) => (
  <Tooltip title={LABELS[status]} arrow>
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        bgcolor: COLORS[status] ?? '#9e9e9e',
        display: 'inline-block',
        flexShrink: 0,
        transition: 'background-color 0.2s',
      }}
    />
  </Tooltip>
);
