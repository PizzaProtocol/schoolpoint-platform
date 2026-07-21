import React from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';

interface OperationCardProps {
  icon: React.ReactElement;
  label: string;
  description: string;
  count?: number;
  onClick: () => void;
}

export const OperationCard: React.FC<OperationCardProps> = ({
  icon,
  label,
  description,
  count,
  onClick,
}) => {
  return (
    <Paper
      variant="outlined"
      onClick={onClick}
      sx={{
        p: 3,
        borderRadius: 2,
        cursor: 'pointer',
        transition: 'box-shadow 0.2s, background-color 0.2s',
        '&:hover': {
          boxShadow: 2,
          backgroundColor: 'action.hover',
        },
      }}
    >
      <Stack spacing={1.5} alignItems="flex-start">
        <Box sx={{ color: 'primary.main', lineHeight: 0 }}>{icon}</Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {label}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.4 }}>
          {description}
        </Typography>
        {count !== undefined && (
          <Typography variant="caption" color="text.disabled">
            Выполнено: {count}
          </Typography>
        )}
      </Stack>
    </Paper>
  );
};
