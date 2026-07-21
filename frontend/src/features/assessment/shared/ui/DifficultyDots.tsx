import React from 'react';
import { Box, Tooltip } from '@mui/material';
import type { DifficultyLevel } from '../../core/enums';

const LABELS: Record<DifficultyLevel, string> = {
  1: 'Very Easy',
  2: 'Easy',
  3: 'Medium',
  4: 'Hard',
  5: 'Very Hard',
};

interface DifficultyDotsProps {
  level: DifficultyLevel;
  size?: number;
}

export const DifficultyDots: React.FC<DifficultyDotsProps> = ({ level, size = 10 }) => (
  <Tooltip title={LABELS[level]} arrow>
    <Box sx={{ display: 'flex', gap: 0.25, alignItems: 'center' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Box
          key={i}
          sx={{
            width: size,
            height: size,
            borderRadius: '50%',
            bgcolor: i <= level ? 'text.primary' : 'action.disabledBackground',
            transition: 'background-color 0.2s',
          }}
        />
      ))}
    </Box>
  </Tooltip>
);
